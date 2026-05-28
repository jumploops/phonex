import {
  PracticeStateSnapshotSchema,
  type PracticeNextExpectedAction,
  type PracticeStateSnapshot,
} from "@phonex/shared/api";
import { WordPlanSchema } from "@phonex/shared/phonics";
import { audioRenderTargetsForWordPlan } from "@phonex/phonics";
import { desc, eq } from "drizzle-orm";

import { db } from "../db/client.js";
import { activities } from "../db/schema.js";
import { getAvailableAudioAssetRefsForWordPlan } from "./audio.js";
import { getOrCreateCurrentActivity } from "./activities.js";
import { conductorSnapshot } from "./conductorState.js";

export async function getPracticeStateSnapshot(input: {
  nextExpectedAction?: PracticeNextExpectedAction;
  sessionId: string;
}): Promise<PracticeStateSnapshot> {
  const bundle = await getOrCreateCurrentActivity(input.sessionId);
  const wordPlan = WordPlanSchema.parse(bundle.activity.wordPlanJson);
  const activeStep = wordPlan.blendSteps[0] ?? null;
  const readyAudioAssets = await getAvailableAudioAssetRefsForWordPlan(wordPlan);
  const conductor = conductorSnapshot({
    activityId: bundle.activity.id,
    readyCount: readyAudioAssets.length,
    requiredCount: audioRenderTargetsForWordPlan(wordPlan).length,
    sessionId: bundle.session.id,
    wordPlan,
  });
  const recentRows = await db.query.activities.findMany({
    where: eq(activities.sessionId, input.sessionId),
    orderBy: [desc(activities.createdAt)],
    limit: 8,
  });

  const recentHistory = recentRows
    .filter((row) => row.id !== bundle.activity.id)
    .slice(0, 5)
    .map((row) => {
      const historyWordPlan = WordPlanSchema.parse(row.wordPlanJson);

      return {
        activityId: row.id,
        sequenceIndex: row.sequenceIndex,
        status: row.status,
        phase: row.phase,
        word: historyWordPlan.displayWord,
        completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      };
    });

  return PracticeStateSnapshotSchema.parse({
    sessionId: bundle.session.id,
    stateRevision: bundle.session.stateRevision,
    currentActivity: {
      id: bundle.activity.id,
      sequenceIndex: bundle.activity.sequenceIndex,
      status: bundle.activity.status,
      phase: bundle.activity.phase,
      word: wordPlan.displayWord,
      activeStepId: activeStep?.id ?? null,
      activeStepLabel: activeStep?.label ?? null,
      hintLevel: 0,
    },
    conductorPhase: conductor.conductorPhase,
    learnerTarget: conductor.learnerTarget,
    audioReadiness: conductor.audioReadiness,
    recentHistory,
    nextExpectedAction: input.nextExpectedAction ?? "get_current_activity",
  });
}
