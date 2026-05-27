Below is how I’d scope **v0** as a local, adult-tested prototype: **Vite web app + Fastify backend + Postgres + OpenAI Realtime + OpenAI TTS + structured lesson generation**.

The core product bet for v0 should be:

> The app feels like a live reading buddy, but the agent can only operate through a deterministic phonics engine and structured backend tools.

OpenAI’s current docs support this direction well: `gpt-realtime-2` is positioned for low-latency speech-to-speech agents with stronger reasoning and tool use, WebRTC is recommended for browser/mobile clients, function tools can be attached to Realtime sessions, and sideband server control lets your backend monitor sessions and respond to tool calls instead of putting business logic in the browser. ([OpenAI Developers][1]) ([OpenAI Developers][2]) ([OpenAI Developers][3]) ([OpenAI Developers][4])

---

# v0 implementation spec

## 1. v0 goal

Build a local prototype where an adult can:

1. Start a voice-based reading session in the browser.
2. Hear a realtime AI reading coach.
3. See a word card like `m a t`.
4. Drag a blend slider that plays TTS-generated phonics audio and highlights letters/graphemes.
5. Say the word aloud.
6. Have the realtime agent listen, call backend scoring tools, and give short feedback.
7. Ask for a custom word, such as “Can I try rocket?”
8. Have the backend either generate a structured word plan or redirect to easier decodable words.
9. Persist progress, attempts, generated word plans, and cached audio in Postgres/local storage.

v0 is **not** a finished child-safe product. It is a technical and pedagogical proof-of-concept used by adults.

---

# 2. Recommended stack

Use a TypeScript monorepo.

```text
reading-buddy/
  apps/
    web/                  # Vite + React + TypeScript
    server/               # Fastify + TypeScript
  packages/
    shared/               # Zod schemas, shared types
    phonics/              # deterministic phonics engine
    prompts/              # realtime + structured output prompts
  prisma-or-drizzle/
  data/
    audio-cache/          # generated TTS files
  docker-compose.yml
  package.json
  pnpm-workspace.yaml
```

I’d choose:

```text
Frontend:   Vite + React + TypeScript
Backend:    Fastify + TypeScript
DB:         Postgres
ORM:        Drizzle or Prisma
Schemas:    Zod
Realtime:   OpenAI Realtime over WebRTC
TTS:        OpenAI gpt-4o-mini-tts
LLM JSON:   Responses API with Structured Outputs
Package mgr: pnpm
```

For the ORM, I’d personally use **Drizzle** for this prototype because the data model will have a lot of JSONB objects: `word_plan_json`, `tool_args_json`, `tool_result_json`, `session_summary_json`. Prisma is also fine.

---

# 3. Architecture

## Recommended v0 architecture

```text
Browser / Vite app
  ├─ React word card
  ├─ blend slider
  ├─ mic controls
  ├─ local playback of cached TTS assets
  ├─ WebRTC audio connection to OpenAI Realtime
  ├─ data channel for realtime events
  └─ SSE/WebSocket connection to Fastify for UI patches

Fastify backend
  ├─ creates Realtime WebRTC call via /v1/realtime/calls
  ├─ opens sideband WebSocket to same Realtime session
  ├─ owns all function tools
  ├─ owns phonics engine
  ├─ owns progression engine
  ├─ owns structured word-plan generation
  ├─ owns TTS generation + audio caching
  └─ writes Postgres records

Postgres
  ├─ profiles
  ├─ sessions
  ├─ activities
  ├─ attempts
  ├─ skill_states
  ├─ words
  ├─ audio_assets
  └─ tool_events

OpenAI
  ├─ gpt-realtime-2 for live tutor
  ├─ gpt-4o-mini-tts for generated audio clips
  └─ structured-output text model for dynamic word plans
```

Use the **unified WebRTC interface** through your Fastify server rather than having the browser mint an ephemeral token directly. The OpenAI WebRTC docs show that the browser can send SDP to a developer-controlled server, and the server can combine that SDP with session configuration when calling `/v1/realtime/calls`. ([OpenAI Developers][2])

The reason I’d choose that over the direct ephemeral-token route for v0: your backend can capture the Realtime `call_id`, open a **sideband control channel**, and execute all tools server-side. OpenAI’s server-controls docs specifically describe this pattern: a sideband connection gives both the client and your application server active connections to the same Realtime session, so the server can monitor the session, update instructions, and respond to tool calls. ([OpenAI Developers][4])

---

# 4. Realtime session flow

## Browser flow

```text
1. User clicks “Start practice”.
2. Browser creates RTCPeerConnection.
3. Browser gets mic stream with getUserMedia().
4. Browser creates data channel: "oai-events".
5. Browser creates SDP offer.
6. Browser POSTs offer.sdp to Fastify: POST /api/realtime/call.
7. Fastify creates OpenAI Realtime call and returns SDP answer.
8. Browser sets remote description.
9. Realtime agent greets user.
10. Backend sideband handles tool calls and pushes UI patches to browser.
```

The Realtime docs note that WebRTC handles most media movement for browser sessions, while non-audio client/server events can be sent and received over the WebRTC data channel. ([OpenAI Developers][2])

## Backend flow

```text
POST /api/realtime/call
  ├─ create or load local practice session
  ├─ build Realtime session config
  ├─ POST multipart form to OpenAI /v1/realtime/calls
  │    ├─ sdp
  │    └─ session JSON
  ├─ read SDP answer
  ├─ read Location header to extract call_id
  ├─ open sideband WebSocket to wss://api.openai.com/v1/realtime?call_id=...
  ├─ register tool handlers
  └─ return SDP answer to browser
```

OpenAI’s sideband docs say the `/v1/realtime/calls` response contains a `Location` header with a unique call ID, and that the server can use that call ID to connect to the same session over WebSocket. ([OpenAI Developers][4])

---

# 5. Realtime session configuration

Use `gpt-realtime-2` and start with low reasoning effort. OpenAI’s realtime prompting guide says to start with `reasoning.effort: "low"` for most production voice agents and tune based on latency and task complexity. ([OpenAI Developers][1])

Approximate session config:

```ts
const realtimeSessionConfig = {
  type: "realtime",
  model: "gpt-realtime-2",
  reasoning: {
    effort: "low",
  },
  output_modalities: ["audio"],
  audio: {
    input: {
      turn_detection: {
        type: "semantic_vad",
      },
    },
    output: {
      voice: "marin",
    },
  },
  instructions: buildRealtimeTutorInstructions({
    profileLabel: "adult tester",
    sessionMode: "practice",
  }),
  tools: realtimeTools,
  tool_choice: "auto",
};
```

For voice, I’d start with `marin` or `cedar`; the current TTS docs list built-in voices and recommend `marin` or `cedar` for best quality. ([OpenAI Developers][5])

---

# 6. Core frontend UI

Keep the child-facing UI simple, even though adults are testing.

## Main practice screen

```text
┌─────────────────────────────────────────────┐
│ Reading Buddy                     ● Live    │
├─────────────────────────────────────────────┤
│                                             │
│                 m   a   t                   │
│                                             │
│              [picture optional]             │
│                                             │
│        mmmmm  →  mmm-aaa  →  mat            │
│                                             │
│         ━━━━━━━━━●━━━━━━━━━━━━               │
│              blend slider                   │
│                                             │
│       [Listen]   [My turn]   [Next]          │
│                                             │
└─────────────────────────────────────────────┘
```

## Debug panel for adult v0

Keep it collapsible, but include it from day one.

```text
Debug
  Realtime status: connected
  Current activity: read_word / cvc_short_a / mat
  Last transcript: "mat"
  Last tool call: score_attempt
  Last outcome: correct_independent
  Current skill states:
    short_a: 4
    m_sound: 3
    t_sound: 2
```

This will be extremely useful while tuning prompts and scoring.

---

# 7. Phonics engine

The phonics engine should be deterministic and local to your backend. It should not rely on the realtime model for progression decisions.

## v0 scope

Start with:

```text
Letters/sounds:
  m, s, t, a, p, f, n, c, b, h, d, r

Vowels:
  short a first
  optionally short i / short o after short-a works

Word shapes:
  VC: am, at
  CVC: mat, sat, Sam, tap, pat, cat, cap, map, fan, pan, bat

Skills:
  letter_sound_m
  letter_sound_s
  letter_sound_t
  short_a
  blend_vc
  blend_cvc_continuous_initial
  blend_cvc_stop_initial
  read_cvc_short_a
```

Use grapheme units, not just individual characters. Even in v0, model the word as graphemes so you can later support `sh`, `ch`, `th`, `ck`, `ee`, and magic-e words.

```ts
type WordPlan = {
  word: string;
  normalized: string;
  level: "vc" | "cvc_short_a" | "custom_explorer";
  decodable: boolean;
  graphemes: GraphemePlan[];
  blendSteps: BlendStep[];
  teachingNotes: string[];
  requiredSkills: string[];
  introducedSkills: string[];
};

type GraphemePlan = {
  id: string;
  text: string;          // "c"
  phonemeKey: string;    // "K"
  ipa: string;           // "/k/"
  soundType: "continuous" | "stop" | "vowel";
  displayLabel: string;  // "c"
};

type BlendStep = {
  id: string;
  label: string;         // "c", "ca", "cat"
  graphemeIds: string[];
  audioAssetKind: "phoneme" | "blend" | "word";
  recommendedPlayback: "tap" | "stretch" | "pop";
};
```

Example:

```json
{
  "word": "mat",
  "normalized": "mat",
  "level": "cvc_short_a",
  "decodable": true,
  "graphemes": [
    {
      "id": "g1",
      "text": "m",
      "phonemeKey": "M",
      "ipa": "/m/",
      "soundType": "continuous",
      "displayLabel": "m"
    },
    {
      "id": "g2",
      "text": "a",
      "phonemeKey": "AE",
      "ipa": "/æ/",
      "soundType": "vowel",
      "displayLabel": "a"
    },
    {
      "id": "g3",
      "text": "t",
      "phonemeKey": "T",
      "ipa": "/t/",
      "soundType": "stop",
      "displayLabel": "t"
    }
  ],
  "blendSteps": [
    {
      "id": "b1",
      "label": "m",
      "graphemeIds": ["g1"],
      "audioAssetKind": "phoneme",
      "recommendedPlayback": "stretch"
    },
    {
      "id": "b2",
      "label": "ma",
      "graphemeIds": ["g1", "g2"],
      "audioAssetKind": "blend",
      "recommendedPlayback": "stretch"
    },
    {
      "id": "b3",
      "label": "mat",
      "graphemeIds": ["g1", "g2", "g3"],
      "audioAssetKind": "word",
      "recommendedPlayback": "tap"
    }
  ],
  "teachingNotes": [
    "Avoid adding a schwa after /t/.",
    "Stretch /m/ into short /a/, then finish with a quick /t/."
  ],
  "requiredSkills": ["letter_sound_m", "short_a", "letter_sound_t"],
  "introducedSkills": ["blend_cvc_short_a"]
}
```

---

# 8. TTS generation and caching

You want to use OpenAI TTS in v0 rather than human recordings. That is reasonable for iteration.

OpenAI’s TTS endpoint generates spoken audio from text and can return audio content or a stream of audio events; the docs show `gpt-4o-mini-tts`, `voice`, `input`, and `instructions` as core parameters. ([OpenAI Developers][6]) ([OpenAI Developers][5])

## Audio asset types

Cache these separately:

```text
phoneme_demo:
  "Say the /m/ sound."

blend_demo:
  "mmmm aaa"

word_demo:
  "mat"

coach_prompt:
  "Your turn. Read the word."

success_prompt:
  "Nice reading. You got it."

hint_prompt:
  "Try the first sound: /m/."
```

## Important TTS caveat

For early phonics, TTS may be weakest at **isolated phonemes**, especially stop consonants like `/k/`, `/t/`, `/p/`, `/b/`, `/d/`. Do not make the whole product depend on perfect isolated stop sounds.

For v0, generate these three categories:

```text
1. Continuous phoneme clips:
   /m/, /s/, /f/, /n/, /r/

2. Blend clips:
   ma, sa, fa, am, at, mat, sat

3. Whole-word clips:
   mat, sat, cat, tap
```

For stop consonants, prefer blend clips over isolated phoneme clips:

```text
Bad v0 dependency:
  isolated "t" must sound perfect

Better:
  play "at"
  play "ta" only if pedagogically appropriate
  show t as a quick pop animation
```

## TTS cache key

```ts
const cacheKey = sha256(JSON.stringify({
  kind: "blend_demo",
  model: "gpt-4o-mini-tts",
  voice: "marin",
  input,
  instructions,
  wordPlanVersion,
  appVersion,
}));
```

Store files locally first:

```text
data/audio-cache/
  8f/
    8f3a....mp3
```

Then store metadata in Postgres.

```sql
audio_assets
  id
  cache_key
  kind
  model
  voice
  input_text
  instructions
  file_path
  mime_type
  duration_ms
  created_at
```

## TTS generation function

```ts
async function getOrCreateAudioAsset(input: {
  kind: AudioAssetKind;
  inputText: string;
  instructions: string;
  voice?: string;
}) {
  const model = "gpt-4o-mini-tts";
  const voice = input.voice ?? "marin";

  const cacheKey = makeAudioCacheKey({
    model,
    voice,
    kind: input.kind,
    inputText: input.inputText,
    instructions: input.instructions,
  });

  const existing = await db.audioAssets.findByCacheKey(cacheKey);
  if (existing) return existing;

  const audio = await openai.audio.speech.create({
    model,
    voice,
    input: input.inputText,
    instructions: input.instructions,
  });

  const buffer = Buffer.from(await audio.arrayBuffer());
  const filePath = await writeAudioCacheFile(cacheKey, buffer, "mp3");

  return db.audioAssets.create({
    cacheKey,
    kind: input.kind,
    model,
    voice,
    inputText: input.inputText,
    instructions: input.instructions,
    filePath,
    mimeType: "audio/mpeg",
  });
}
```

---

# 9. Lesson/activity model

The unit of UI should be an **activity**, not just a word.

```ts
type Activity =
  | LetterSoundActivity
  | BlendSliderActivity
  | ReadWordActivity
  | WordExplorerActivity;

type BaseActivity = {
  id: string;
  sessionId: string;
  type: string;
  status: "queued" | "active" | "completed" | "skipped";
  phase: "intro" | "listen" | "blend" | "try" | "feedback";
  wordPlan?: WordPlan;
  assets: AudioAssetRef[];
};
```

Example activity:

```json
{
  "id": "act_123",
  "sessionId": "sess_123",
  "type": "blend_slider",
  "status": "active",
  "phase": "blend",
  "wordPlan": {
    "word": "mat",
    "level": "cvc_short_a"
  },
  "assets": [
    {
      "kind": "phoneme_demo",
      "label": "m",
      "url": "/api/audio-assets/aud_m"
    },
    {
      "kind": "blend_demo",
      "label": "ma",
      "url": "/api/audio-assets/aud_ma"
    },
    {
      "kind": "word_demo",
      "label": "mat",
      "url": "/api/audio-assets/aud_mat"
    }
  ]
}
```

---

# 10. Agent tool design

Attach function tools to the Realtime session. OpenAI’s Realtime tool docs say function tools are the default when your application owns the business logic; the model emits arguments, your app executes the action, and your app sends back a `function_call_output`. ([OpenAI Developers][3]) ([OpenAI Developers][3])

## v0 tool list

```text
get_next_activity
show_activity
play_phonics_asset
score_attempt
get_hint
explore_word
save_session_event
end_session
```

### `get_next_activity`

The agent calls this when starting or moving on.

```ts
{
  name: "get_next_activity",
  description: "Select the next phonics activity from the deterministic progression engine.",
  parameters: {
    type: "object",
    properties: {
      sessionId: { type: "string" },
      reason: {
        type: "string",
        enum: ["session_start", "after_success", "after_retry", "user_requested_next"]
      }
    },
    required: ["sessionId", "reason"]
  }
}
```

Tool result:

```json
{
  "activity": {
    "id": "act_123",
    "type": "blend_slider",
    "phase": "intro",
    "word": "mat",
    "wordPlan": {}
  },
  "uiPatch": {
    "kind": "show_activity",
    "activityId": "act_123"
  },
  "agentInstruction": "Introduce the word in one short sentence, then ask the user to press Listen."
}
```

### `play_phonics_asset`

The agent calls this when it wants the UI to play an exact cached sound instead of improvising the sound itself.

```ts
{
  name: "play_phonics_asset",
  description: "Ask the app UI to play a cached phonics audio asset and highlight matching graphemes.",
  parameters: {
    type: "object",
    properties: {
      activityId: { type: "string" },
      assetKind: {
        type: "string",
        enum: ["phoneme_demo", "blend_demo", "word_demo"]
      },
      stepId: { type: "string" }
    },
    required: ["activityId", "assetKind", "stepId"]
  }
}
```

Tool result:

```json
{
  "uiPatch": {
    "kind": "play_audio_and_highlight",
    "activityId": "act_123",
    "stepId": "b2",
    "audioAssetId": "aud_ma"
  },
  "agentInstruction": "Do not repeat the sound yourself. Wait for the user to try."
}
```

### `score_attempt`

The realtime model listens to the user and calls this tool with what it thinks it heard.

```ts
{
  name: "score_attempt",
  description: "Score a reading attempt against the active activity. Use only after the user attempts to read the target.",
  parameters: {
    type: "object",
    properties: {
      sessionId: { type: "string" },
      activityId: { type: "string" },
      targetText: { type: "string" },
      heardText: { type: "string" },
      confidence: {
        type: "string",
        enum: ["high", "medium", "low"]
      },
      attemptKind: {
        type: "string",
        enum: ["whole_word", "blend", "letter_sound"]
      }
    },
    required: ["sessionId", "activityId", "targetText", "heardText", "confidence", "attemptKind"]
  }
}
```

Tool result:

```json
{
  "outcome": "correct_independent",
  "feedbackStyle": "celebrate_briefly",
  "uiPatch": {
    "kind": "attempt_result",
    "activityId": "act_123",
    "outcome": "correct_independent"
  },
  "nextRecommendation": {
    "kind": "advance",
    "reason": "Correct whole-word read with high confidence."
  },
  "agentInstruction": "Say: 'You read mat. Nice job!' Then call get_next_activity."
}
```

### `explore_word`

The user says: “I want to try dinosaur.”

```ts
{
  name: "explore_word",
  description: "Handle a user-requested word. Decide whether to teach it now, simplify it, or save it as a big word.",
  parameters: {
    type: "object",
    properties: {
      sessionId: { type: "string" },
      requestedWord: { type: "string" },
      source: {
        type: "string",
        enum: ["spoken", "typed"]
      }
    },
    required: ["sessionId", "requestedWord", "source"]
  }
}
```

Tool result:

```json
{
  "decision": "too_advanced",
  "requestedWord": "dinosaur",
  "reason": "Multisyllable word with advanced vowel patterns.",
  "savedToBigWordBox": true,
  "suggestedAlternatives": ["dog", "dig", "dad"],
  "agentInstruction": "Praise the request, say it is a big word for later, and offer dog, dig, or dad."
}
```

---

# 11. Realtime tutor prompt

Keep the prompt short and strict. The realtime prompting docs recommend clear responsibilities, decision points, tool-calling behavior, and guardrails, and they warn against over-prompting before testing. ([OpenAI Developers][1])

```text
# Role

You are Reading Buddy, a warm, playful early-reading coach.

# Objective

Help the user practice early phonics: letter sounds, blending, and simple decodable words.

# Critical rules

- Keep every spoken turn short: usually one sentence.
- You are not a general chatbot.
- Stay inside reading practice.
- Do not ask for personal information.
- Do not invent lessons, words, scoring, or progress.
- Use tools for all activity selection, custom words, scoring, hints, and UI changes.
- When teaching letter sounds, do not add extra vowel sounds unless the activity plan explicitly says to.
- Do not pronounce isolated phonemes yourself when the app has a phonics audio asset. Call play_phonics_asset instead.
- If audio is unclear, ask for one retry. After two unclear attempts, switch to “let’s say it together.”

# Conversation flow

1. Start:
   - Call get_next_activity with reason "session_start".
   - Briefly introduce the activity.

2. Listen / blend:
   - If the user asks to hear it, call play_phonics_asset.
   - If the user is dragging the slider, let the app handle it.

3. User attempt:
   - When the user tries to read the word, call score_attempt.
   - Use the tool result to decide feedback.

4. Custom word:
   - If the user asks to try a word, call explore_word.
   - Never decide yourself if the word is appropriate.

5. End:
   - If the user wants to stop, call end_session.
```

---

# 12. Structured word-plan generation

For seed words, use hardcoded deterministic plans. For requested/custom words, use a structured-output LLM call and then validate the result.

OpenAI’s Structured Outputs are designed to make model responses adhere to a supplied JSON Schema, avoiding missing required keys or invalid enum-like fields. ([OpenAI Developers][7])

## Word-plan generation flow

```text
explore_word("rocket")
  ├─ normalize requested word
  ├─ check seed word dictionary
  ├─ check denylist / unsupported content
  ├─ if known:
  │    └─ return deterministic WordPlan
  ├─ if unknown:
  │    ├─ call structured-output model
  │    ├─ validate graphemes concatenate to word
  │    ├─ validate phoneme keys are supported
  │    ├─ estimate level
  │    ├─ decide teach_now / too_advanced / unsupported
  │    └─ persist generated plan
```

## Structured output schema

```ts
const GeneratedWordPlanSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    normalizedWord: { type: "string" },
    displayWord: { type: "string" },
    isRealEnglishWord: { type: "boolean" },
    isAgeAppropriate: { type: "boolean" },
    estimatedLevel: {
      type: "string",
      enum: [
        "vc",
        "cvc_short_vowel",
        "digraph",
        "blend",
        "magic_e",
        "vowel_team",
        "multisyllable",
        "irregular",
        "unsupported"
      ]
    },
    decodableForCurrentLevel: { type: "boolean" },
    graphemes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          text: { type: "string" },
          phonemeKey: { type: "string" },
          ipa: { type: "string" },
          soundType: {
            type: "string",
            enum: ["continuous", "stop", "vowel", "r_controlled", "digraph", "other"]
          }
        },
        required: ["text", "phonemeKey", "ipa", "soundType"]
      }
    },
    explanationForAdult: { type: "string" },
    childFriendlyRedirect: { type: "string" },
    suggestedAlternatives: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: [
    "normalizedWord",
    "displayWord",
    "isRealEnglishWord",
    "isAgeAppropriate",
    "estimatedLevel",
    "decodableForCurrentLevel",
    "graphemes",
    "explanationForAdult",
    "childFriendlyRedirect",
    "suggestedAlternatives"
  ]
};
```

## Validation rules

After the LLM returns JSON, do not trust it blindly.

```ts
function validateGeneratedWordPlan(plan: GeneratedWordPlan): ValidationResult {
  const joined = plan.graphemes.map(g => g.text).join("");

  if (joined.toLowerCase() !== plan.normalizedWord.toLowerCase()) {
    return { ok: false, reason: "graphemes_do_not_concatenate" };
  }

  for (const g of plan.graphemes) {
    if (!SUPPORTED_PHONEMES.has(g.phonemeKey)) {
      return { ok: false, reason: `unsupported_phoneme:${g.phonemeKey}` };
    }
  }

  if (!plan.isRealEnglishWord || !plan.isAgeAppropriate) {
    return { ok: false, reason: "not_teachable_word" };
  }

  return { ok: true };
}
```

---

# 13. Progression engine

Keep the v0 progression engine simple.

## Skill state

```ts
type SkillState = {
  profileId: string;
  skillCode: string;
  exposureCount: number;
  correctIndependentCount: number;
  correctWithHintCount: number;
  retryCount: number;
  lastSeenAt: string | null;
  masteryScore: number;
  status: "new" | "introduced" | "practicing" | "mastered";
};
```

## Mastery scoring

For v0:

```text
correct independent:       +2
correct after hint:        +1
close / uncertain:          0
incorrect after retry:     -1
```

A skill becomes `mastered` when:

```text
masteryScore >= 6
AND correctIndependentCount >= 3
AND exposureCount >= 4
AND practiced across at least 3 different words
```

## Planner

```ts
function getNextActivity(profileId: string): Activity {
  const skillStates = loadSkillStates(profileId);

  if (!introduced("letter_sound_m")) {
    return makeLetterSoundActivity("m");
  }

  if (!introduced("short_a")) {
    return makeLetterSoundActivity("a");
  }

  if (!introduced("blend_vc")) {
    return makeBlendActivity("am");
  }

  const dueSkill = chooseWeakestDueSkill(skillStates);

  return makeActivityForSkill(dueSkill);
}
```

For v0, start deterministic:

```text
m → a → t → am → at → mat → sat → Sam → tap → pat → cat
```

Then add branching once the realtime/scoring loop works.

---

# 14. Attempt scoring

The realtime agent can hear the user, but the backend should still decide what the result means.

## v0 scoring categories

```ts
type AttemptOutcome =
  | "correct_independent"
  | "correct_with_hint"
  | "close"
  | "incorrect"
  | "uncertain";
```

## Scoring logic

```ts
function scoreAttempt(input: {
  targetText: string;
  heardText: string;
  confidence: "high" | "medium" | "low";
  attemptKind: "whole_word" | "blend" | "letter_sound";
  currentHintLevel: number;
}): ScoreResult {
  const target = normalize(input.targetText);
  const heard = normalize(input.heardText);

  if (input.confidence === "low") {
    return {
      outcome: "uncertain",
      feedback: "I had trouble hearing that. Try once more.",
      nextAction: "retry_same"
    };
  }

  if (heard === target) {
    return {
      outcome: input.currentHintLevel > 0 ? "correct_with_hint" : "correct_independent",
      feedback: `You read ${target}. Nice job!`,
      nextAction: "advance"
    };
  }

  if (isCloseEnoughForV0(target, heard)) {
    return {
      outcome: "close",
      feedback: "That was close. Let’s try the sounds together.",
      nextAction: "hint_then_retry"
    };
  }

  return {
    outcome: "incorrect",
    feedback: "Let’s try the first sound together.",
    nextAction: "hint_then_retry"
  };
}
```

For adult v0, `heardText` can be enough. Later, for actual child use, you’ll want stronger pronunciation-specific evaluation and calibration.

---

# 15. UI patch protocol

The backend should push deterministic UI changes to the browser.

Use Server-Sent Events for v0 because it is simple:

```text
GET /api/events?sessionId=sess_123
```

Example event:

```json
{
  "type": "ui_patch",
  "patch": {
    "kind": "show_activity",
    "activityId": "act_123",
    "word": "mat",
    "highlightGraphemeIds": []
  }
}
```

Other UI patches:

```ts
type UiPatch =
  | { kind: "show_activity"; activityId: string; word: string }
  | { kind: "set_phase"; activityId: string; phase: ActivityPhase }
  | { kind: "highlight"; activityId: string; graphemeIds: string[] }
  | { kind: "play_audio_and_highlight"; activityId: string; stepId: string; audioAssetUrl: string }
  | { kind: "attempt_result"; activityId: string; outcome: AttemptOutcome }
  | { kind: "show_choices"; choices: string[] }
  | { kind: "debug_event"; message: string };
```

This keeps the realtime voice agent, deterministic backend, and UI synchronized.

---

# 16. Backend API

## Public local API

```text
GET  /health

POST /api/profiles/dev
  Creates or returns adult test profile.

POST /api/sessions
  Creates a practice session.

GET  /api/sessions/:sessionId
  Returns session state.

GET  /api/sessions/:sessionId/events
  SSE stream for UI patches.

POST /api/realtime/call
  Body: SDP offer as application/sdp, plus sessionId.
  Returns: SDP answer, maybe as JSON.

GET  /api/activities/:activityId
  Returns activity and word plan.

POST /api/activities/:activityId/manual-attempt
  For typed/debug scoring without Realtime.

POST /api/word-plans
  Debug endpoint for generating/checking custom word plans.

GET  /api/audio-assets/:audioAssetId
  Serves cached audio.

POST /api/audio-assets/prewarm
  Pre-generates TTS for a word/activity.

POST /api/dev/reset
  Clears adult test data.
```

## `POST /api/realtime/call`

Request:

```http
POST /api/realtime/call?sessionId=sess_123
Content-Type: application/sdp
```

Response:

```json
{
  "sdp": "v=0...",
  "callId": "rtc_abc123",
  "sessionId": "sess_123"
}
```

---

# 17. Database schema

## `profiles`

```sql
id text primary key
label text not null
created_at timestamptz not null default now()
```

## `practice_sessions`

```sql
id text primary key
profile_id text not null references profiles(id)
status text not null
mode text not null
realtime_call_id text
started_at timestamptz not null default now()
ended_at timestamptz
summary_json jsonb
```

## `words`

```sql
id text primary key
text text not null unique
level text not null
source text not null -- seed | generated | requested
decodable boolean not null
word_plan_json jsonb not null
created_at timestamptz not null default now()
```

## `activities`

```sql
id text primary key
session_id text not null references practice_sessions(id)
type text not null
status text not null
phase text not null
word_id text references words(id)
word_plan_json jsonb
created_at timestamptz not null default now()
completed_at timestamptz
```

## `attempts`

```sql
id text primary key
activity_id text not null references activities(id)
target_text text not null
heard_text text
confidence text
attempt_kind text not null
outcome text not null
hint_level int not null default 0
created_at timestamptz not null default now()
```

## `skill_states`

```sql
profile_id text not null references profiles(id)
skill_code text not null
status text not null
exposure_count int not null default 0
correct_independent_count int not null default 0
correct_with_hint_count int not null default 0
retry_count int not null default 0
mastery_score int not null default 0
last_seen_at timestamptz
primary key (profile_id, skill_code)
```

## `audio_assets`

```sql
id text primary key
cache_key text not null unique
kind text not null
model text not null
voice text not null
input_text text not null
instructions text not null
file_path text not null
mime_type text not null
duration_ms int
created_at timestamptz not null default now()
```

## `tool_events`

```sql
id text primary key
session_id text not null references practice_sessions(id)
call_id text
tool_name text not null
args_json jsonb not null
result_json jsonb
created_at timestamptz not null default now()
```

---

# 18. Fastify sideband tool dispatcher

Pseudo-code:

```ts
async function connectSideband(callId: string, sessionId: string) {
  const ws = new WebSocket(
    `wss://api.openai.com/v1/realtime?call_id=${callId}`,
    {
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
    }
  );

  ws.on("open", () => {
    ws.send(JSON.stringify({
      type: "session.update",
      session: {
        type: "realtime",
        instructions: buildRealtimeTutorInstructions({ sessionId }),
        tools: buildRealtimeToolSchemas(),
        tool_choice: "auto",
      },
    }));
  });

  ws.on("message", async raw => {
    const event = JSON.parse(raw.toString());

    const functionCall = extractCompletedFunctionCall(event);
    if (!functionCall) return;

    const result = await dispatchTool({
      sessionId,
      name: functionCall.name,
      args: JSON.parse(functionCall.arguments),
    });

    await db.toolEvents.create({
      sessionId,
      callId: functionCall.call_id,
      toolName: functionCall.name,
      argsJson: JSON.parse(functionCall.arguments),
      resultJson: result,
    });

    ws.send(JSON.stringify({
      type: "conversation.item.create",
      item: {
        type: "function_call_output",
        call_id: functionCall.call_id,
        output: JSON.stringify(result),
      },
    }));

    ws.send(JSON.stringify({ type: "response.create" }));
  });
}
```

The exact event name you listen for should be verified against the current Realtime event reference while implementing, but the semantic flow is: **detect completed function call → run backend tool → send `function_call_output` → create response**. That flow is the one shown in the Realtime tools guide. ([OpenAI Developers][3])

---

# 19. WebRTC call endpoint

Pseudo-code:

```ts
fastify.post("/api/realtime/call", async (request, reply) => {
  const sessionId = String(request.query.sessionId);
  const sdpOffer = request.body as string;

  const sessionConfig = {
    type: "realtime",
    model: "gpt-realtime-2",
    reasoning: { effort: "low" },
    output_modalities: ["audio"],
    audio: {
      input: {
        turn_detection: { type: "semantic_vad" },
      },
      output: {
        voice: "marin",
      },
    },
    instructions: buildRealtimeTutorInstructions({ sessionId }),
    tools: buildRealtimeToolSchemas(),
    tool_choice: "auto",
  };

  const fd = new FormData();
  fd.set("sdp", sdpOffer);
  fd.set("session", JSON.stringify(sessionConfig));

  const openaiResponse = await fetch("https://api.openai.com/v1/realtime/calls", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      // For later child-safe deployment, use a stable privacy-preserving hash.
      "OpenAI-Safety-Identifier": "adult-dev-profile",
    },
    body: fd,
  });

  if (!openaiResponse.ok) {
    const errorText = await openaiResponse.text();
    throw new Error(`Realtime call failed: ${errorText}`);
  }

  const sdpAnswer = await openaiResponse.text();
  const location = openaiResponse.headers.get("Location");
  const callId = location?.split("/").pop();

  if (callId) {
    await db.practiceSessions.updateRealtimeCallId(sessionId, callId);
    void connectSideband(callId, sessionId);
  }

  return reply.send({
    sdp: sdpAnswer,
    callId,
    sessionId,
  });
});
```

The OpenAI docs show `/v1/realtime/calls` for WebRTC session establishment and note that safety identifiers should be set by the trusted backend, not the browser. ([OpenAI Developers][2])

---

# 20. Frontend WebRTC client

```ts
export async function startRealtimeSession(sessionId: string) {
  const pc = new RTCPeerConnection();

  const remoteAudio = document.createElement("audio");
  remoteAudio.autoplay = true;

  pc.ontrack = event => {
    remoteAudio.srcObject = event.streams[0];
  };

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const micTrack = stream.getAudioTracks()[0];
  pc.addTrack(micTrack, stream);

  const dc = pc.createDataChannel("oai-events");

  dc.addEventListener("message", event => {
    const realtimeEvent = JSON.parse(event.data);
    console.log("Realtime event", realtimeEvent);
  });

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const response = await fetch(`/api/realtime/call?sessionId=${sessionId}`, {
    method: "POST",
    headers: { "Content-Type": "application/sdp" },
    body: offer.sdp,
  });

  const { sdp } = await response.json();

  await pc.setRemoteDescription({
    type: "answer",
    sdp,
  });

  return {
    pc,
    dc,
    micTrack,
    mute: () => { micTrack.enabled = false; },
    unmute: () => { micTrack.enabled = true; },
    close: () => pc.close(),
  };
}
```

For v0, I’d use **push-to-talk or tap-to-talk** even though semantic VAD exists. It will make adult testing much easier because you will know exactly which utterance was intended as an attempt.

---

# 21. Slider implementation

The slider maps to `blendSteps`.

```ts
function stepForSliderValue(value: number, steps: BlendStep[]) {
  const index = Math.min(
    steps.length - 1,
    Math.floor(value * steps.length)
  );

  return steps[index];
}
```

On slider movement:

```ts
const step = stepForSliderValue(value, wordPlan.blendSteps);

setHighlightedGraphemes(step.graphemeIds);

if (shouldPlayStep(step)) {
  playAudio(step.audioAssetUrl);
}
```

For v0, avoid continuous scrubbing audio. Use stepped playback:

```text
slider 0.00–0.33 → play /m/
slider 0.34–0.66 → play /ma/
slider 0.67–1.00 → play /mat/
```

Later you can try true audio scrubbing/stretching.

---

# 22. Seed word list

Start tiny. The point is to validate the realtime/tool/UI loop, not build the whole curriculum.

```ts
const seedWords = [
  "am",
  "at",
  "mat",
  "sat",
  "sam",
  "tap",
  "pat",
  "cat",
  "cap",
  "map",
  "pan",
  "fan",
  "bat",
  "hat",
  "dad"
];
```

For each, hand-author the initial `WordPlan`. Then use structured generation only for requested words.

---

# 23. Parent/adult testing dashboard

For v0, call it “Debug dashboard,” not “Parent dashboard.”

Show:

```text
Current session
  duration
  current activity
  realtime connected?
  sideband connected?
  last tool call

Attempts
  target
  heard
  confidence
  outcome
  hint level

Skills
  skill code
  mastery score
  status

Generated words
  requested word
  decision
  generated plan
  validation result

Audio cache
  number of cached clips
  total size
  cache hits/misses
```

This dashboard will help you quickly answer:

```text
Is the agent calling tools correctly?
Is it over-talking?
Is TTS good enough for phoneme demos?
Is scoring too strict?
Is the UI in sync with the spoken coach?
Are custom words being handled safely?
```

---

# 24. v0 milestones

## Milestone 1: Local app shell

Deliverables:

```text
- pnpm monorepo
- Vite React app
- Fastify server
- Postgres via docker-compose
- health endpoint
- dev profile creation
- basic session creation
```

Acceptance:

```text
pnpm dev starts web + server
docker compose starts Postgres
browser can create a practice session
```

---

## Milestone 2: Phonics engine + word card

Deliverables:

```text
- seed WordPlan objects
- getNextActivity()
- React word card
- grapheme highlighting
- blend slider with fake/local placeholder audio
```

Acceptance:

```text
Opening practice shows "m", "a", "t"
Slider highlights m → ma → mat
No OpenAI required yet
```

---

## Milestone 3: TTS audio cache

Deliverables:

```text
- gpt-4o-mini-tts integration
- audio_assets table
- local audio cache
- /api/audio-assets/:id
- prewarm endpoint
```

Acceptance:

```text
POST /api/audio-assets/prewarm for "mat"
Generates and caches phoneme/blend/word clips
Slider plays cached audio
Second run hits cache
```

---

## Milestone 4: Realtime WebRTC tutor

Deliverables:

```text
- browser WebRTC session
- Fastify /api/realtime/call
- gpt-realtime-2 voice response
- data channel event logging
```

Acceptance:

```text
Click Start
Agent greets the user
User can speak
Agent responds with audio
No tools yet
```

---

## Milestone 5: Sideband tool execution

Deliverables:

```text
- backend extracts call_id
- backend opens sideband WebSocket
- tools registered server-side
- get_next_activity tool works
- UI patch SSE works
```

Acceptance:

```text
Agent starts session by calling get_next_activity
Backend selects "mat"
Browser shows "mat"
Agent introduces the activity
```

---

## Milestone 6: Reading attempt scoring

Deliverables:

```text
- score_attempt tool
- attempts table
- skill state updates
- feedback policy
```

Acceptance:

```text
Adult reads "mat"
Agent calls score_attempt
Backend records attempt
Agent gives brief feedback
Correct attempt advances to next activity
```

---

## Milestone 7: Word Explorer

Deliverables:

```text
- explore_word tool
- structured word-plan generation
- validation
- big-word-box behavior
```

Acceptance:

```text
User says "I want to try rocket"
Backend creates/validates plan or redirects
Agent explains briefly
UI updates accordingly
```

---

# 25. What to deliberately exclude from v0

Do not include these yet:

```text
- iOS client
- App Store / Kids Category readiness
- actual child testing
- open-ended general conversation
- child account creation
- raw audio storage
- third-party analytics
- payment/accounts
- full curriculum
- perfect pronunciation scoring
- human-recorded phoneme library
```

---

# 26. v0 acceptance test script

A successful v0 demo should look like this:

```text
1. Adult opens localhost web app.
2. Adult clicks “Start practice.”
3. Realtime tutor says: “Let’s practice a word.”
4. Backend tool selects "mat."
5. UI shows m a t.
6. Tutor says: “Press Listen to hear the sounds.”
7. Adult presses Listen.
8. Slider/audio demonstrates m → ma → mat.
9. Tutor says: “Your turn. Read the word.”
10. Adult says “mat.”
11. Agent calls score_attempt.
12. Backend returns correct_independent.
13. Tutor says: “You read mat. Nice job!”
14. Backend updates skill states.
15. Agent calls get_next_activity.
16. UI advances to next word.
17. Adult says: “Can I try dinosaur?”
18. Agent calls explore_word.
19. Backend saves it as too advanced and suggests dog/dig/dad.
20. Tutor says: “Dinosaur is a big word for later. Want to try dog, dig, or dad?”
```

That demo proves the important system loop.

---

# 27. Core implementation principle

For v0, the realtime agent should be allowed to sound magical, but not to make magical decisions.

```text
Agent owns:
  voice
  warmth
  turn-taking
  natural interaction
  short encouragement
  deciding when to call tools

Backend owns:
  current word
  current skill
  word difficulty
  word-plan validity
  scoring policy
  progression
  audio cache
  persistence
  UI state
```

That division gives you the “I want to try this by myself” experience while preserving the phonics structure you care about.

[1]: https://developers.openai.com/api/docs/guides/realtime-models-prompting "Using realtime models | OpenAI API"
[2]: https://developers.openai.com/api/docs/guides/realtime-webrtc "Realtime API with WebRTC | OpenAI API"
[3]: https://developers.openai.com/api/docs/guides/realtime-mcp "Realtime with tools | OpenAI API"
[4]: https://developers.openai.com/api/docs/guides/realtime-server-controls "Webhooks and server-side controls | OpenAI API"
[5]: https://developers.openai.com/api/docs/guides/text-to-speech "Text to speech | OpenAI API"
[6]: https://developers.openai.com/api/reference/resources/audio/subresources/speech/methods/create/ "Create speech | OpenAI API Reference"
[7]: https://developers.openai.com/api/docs/guides/structured-outputs "Structured model outputs | OpenAI API"

