import { randomUUID } from "node:crypto";

import {
  getSeedWordPlanByIndex,
  seedWordPlans,
  seedWordSequence,
  validateSeedWordPlans,
} from "@phonex/phonics";
import {
  ActivitySchema,
  WordPlanSchema,
  type ActivityNavigationDebug,
  type ActivityType,
  type WordPlan,
} from "@phonex/shared/phonics";
import { and, desc, eq } from "drizzle-orm";

import { db } from "../db/client.js";
import {
  activities,
  practiceSessions,
  words,
  type ActivityRow,
  type PracticeSessionRow,
} from "../db/schema.js";
import { getAvailableAudioAssetRefsForWordPlan } from "./audio.js";
import { incrementPracticeStateRevision, serializeSession } from "./practice.js";

validateSeedWordPlans();

type ActivityBundle = {
  navigation?: ActivityNavigationDebug;
  session: PracticeSessionRow;
  activity: ActivityRow;
};

function wordIdForPlan(plan: WordPlan): string {
  return `word_seed_${plan.normalized}`;
}

function activityTypeForPlan(plan: WordPlan): ActivityType {
  return plan.level === "letter_sound" ? "letter_sound" : "blend_slider";
}

async function ensureSeedWords(): Promise<void> {
  for (const plan of seedWordPlans) {
    await db
      .insert(words)
      .values({
        id: wordIdForPlan(plan),
        text: plan.normalized,
        level: plan.level,
        source: "seed",
        decodable: plan.decodable,
        wordPlanJson: plan,
      })
      .onConflictDoUpdate({
        target: words.id,
        set: {
          text: plan.normalized,
          level: plan.level,
          source: "seed",
          decodable: plan.decodable,
          wordPlanJson: plan,
        },
      });
  }
}

async function getSessionOrThrow(sessionId: string): Promise<PracticeSessionRow> {
  const session = await db.query.practiceSessions.findFirst({
    where: eq(practiceSessions.id, sessionId),
  });

  if (!session) {
    throw new Error(`Session not found: ${sessionId}`);
  }

  return session;
}

async function findActiveActivity(sessionId: string): Promise<ActivityRow | undefined> {
  return db.query.activities.findFirst({
    where: and(eq(activities.sessionId, sessionId), eq(activities.status, "active")),
    orderBy: [desc(activities.createdAt)],
  });
}

async function findHistoricalActivity(
  sessionId: string,
  sequenceIndex: number,
): Promise<ActivityRow | undefined> {
  return db.query.activities.findFirst({
    where: and(eq(activities.sessionId, sessionId), eq(activities.sequenceIndex, sequenceIndex)),
    orderBy: [desc(activities.createdAt)],
  });
}

async function createActivityForSequenceIndex(
  sessionId: string,
  sequenceIndex: number,
): Promise<ActivityRow> {
  await ensureSeedWords();

  const plan = getSeedWordPlanByIndex(sequenceIndex);
  const [activity] = await db
    .insert(activities)
    .values({
      id: `act_${randomUUID()}`,
      sessionId,
      type: activityTypeForPlan(plan),
      status: "active",
      phase: "intro",
      sequenceIndex,
      wordId: wordIdForPlan(plan),
      wordPlanJson: plan,
    })
    .returning();

  if (!activity) {
    throw new Error("Failed to create activity.");
  }

  return activity;
}

export async function getOrCreateCurrentActivity(sessionId: string): Promise<ActivityBundle> {
  const session = await getSessionOrThrow(sessionId);
  const activeActivity = await findActiveActivity(session.id);

  if (activeActivity) {
    return {
      navigation: navigationDebug(activeActivity.sequenceIndex, "current", "initial"),
      session,
      activity: activeActivity,
    };
  }

  const activity = await createActivityForSequenceIndex(session.id, 0);
  const updatedSession = await incrementPracticeStateRevision(session.id);

  return {
    navigation: navigationDebug(activity.sequenceIndex, "current", "new"),
    session: updatedSession,
    activity,
  };
}

export async function advanceToNextActivity(sessionId: string): Promise<ActivityBundle> {
  const session = await getSessionOrThrow(sessionId);
  const currentActivity = await findActiveActivity(session.id);

  if (!currentActivity) {
    const activity = await createActivityForSequenceIndex(session.id, 0);
    const updatedSession = await incrementPracticeStateRevision(session.id);

    return {
      navigation: navigationDebug(activity.sequenceIndex, "current", "new"),
      session: updatedSession,
      activity,
    };
  }

  await db
    .update(activities)
    .set({
      status: "completed",
      phase: "feedback",
      completedAt: new Date(),
    })
    .where(eq(activities.id, currentActivity.id));

  const nextIndex = (currentActivity.sequenceIndex + 1) % seedWordPlans.length;
  const activity = await createActivityForSequenceIndex(session.id, nextIndex);
  const updatedSession = await incrementPracticeStateRevision(session.id);

  return {
    navigation: navigationDebug(activity.sequenceIndex, "next", "new"),
    session: updatedSession,
    activity,
  };
}

export async function navigateToPreviousActivity(sessionId: string): Promise<ActivityBundle> {
  const session = await getSessionOrThrow(sessionId);
  const currentActivity = await findActiveActivity(session.id);

  if (!currentActivity) {
    const activity = await createActivityForSequenceIndex(session.id, 0);
    const updatedSession = await incrementPracticeStateRevision(session.id);

    return {
      navigation: navigationDebug(activity.sequenceIndex, "current", "new"),
      session: updatedSession,
      activity,
    };
  }

  if (currentActivity.sequenceIndex === 0) {
    return {
      navigation: navigationDebug(
        currentActivity.sequenceIndex,
        "previous",
        "blocked",
        "Already at the first seed item.",
      ),
      session,
      activity: currentActivity,
    };
  }

  const previousIndex = currentActivity.sequenceIndex - 1;
  await db
    .update(activities)
    .set({
      status: "queued",
    })
    .where(eq(activities.id, currentActivity.id));

  const historicalActivity = await findHistoricalActivity(session.id, previousIndex);

  if (historicalActivity) {
    const [reactivatedActivity] = await db
      .update(activities)
      .set({
        status: "active",
        phase: "intro",
        completedAt: null,
      })
      .where(eq(activities.id, historicalActivity.id))
      .returning();

    if (!reactivatedActivity) {
      throw new Error(`Failed to reactivate activity: ${historicalActivity.id}`);
    }
    const updatedSession = await incrementPracticeStateRevision(session.id);

    return {
      navigation: navigationDebug(previousIndex, "previous", "history"),
      session: updatedSession,
      activity: reactivatedActivity,
    };
  }

  const activity = await createActivityForSequenceIndex(session.id, previousIndex);
  const updatedSession = await incrementPracticeStateRevision(session.id);

  return {
    navigation: navigationDebug(previousIndex, "previous", "new"),
    session: updatedSession,
    activity,
  };
}

export async function getActivityById(activityId: string): Promise<ActivityRow | undefined> {
  return db.query.activities.findFirst({
    where: eq(activities.id, activityId),
  });
}

export async function serializeActivity(activity: ActivityRow) {
  const wordPlan = WordPlanSchema.parse(activity.wordPlanJson);
  const audioAssets = await getAvailableAudioAssetRefsForWordPlan(wordPlan);

  return ActivitySchema.parse({
    id: activity.id,
    sessionId: activity.sessionId,
    type: activity.type,
    status: activity.status,
    phase: activity.phase,
    sequenceIndex: activity.sequenceIndex,
    wordId: activity.wordId,
    wordPlan,
    audioAssets,
    createdAt: activity.createdAt.toISOString(),
    completedAt: activity.completedAt ? activity.completedAt.toISOString() : null,
  });
}

export function debugForActivity(activity: {
  sequenceIndex: number;
  wordPlan: WordPlan;
}, navigation?: ActivityNavigationDebug) {
  return {
    sequenceIndex: activity.sequenceIndex,
    sequenceLength: seedWordPlans.length,
    progression: seedWordSequence,
    requiredSkills: activity.wordPlan.requiredSkills,
    introducedSkills: activity.wordPlan.introducedSkills,
    navigation: navigation ?? navigationDebug(activity.sequenceIndex, "current", "initial"),
  };
}

export async function serializeActivityResponse(bundle: ActivityBundle) {
  const activity = await serializeActivity(bundle.activity);

  return {
    session: serializeSession(bundle.session),
    activity,
    debug: debugForActivity(activity, bundle.navigation),
  };
}

function navigationDebug(
  sequenceIndex: number,
  direction: ActivityNavigationDebug["direction"],
  source: ActivityNavigationDebug["source"],
  message?: string,
): ActivityNavigationDebug {
  return {
    direction,
    source,
    canGoPrevious: sequenceIndex > 0,
    canGoNext: true,
    ...(message ? { message } : {}),
  };
}
