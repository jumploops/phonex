# Validation Checklist: Initial v0 Prototype

Last updated: 2026-05-27

## Environment

- [ ] Local Postgres is running.
- [ ] `DATABASE_URL` points at the local development database.
- [ ] Migrations have been applied.
- [ ] `OPENAI_API_KEY` is configured only for milestones that require OpenAI.
- [ ] `pnpm dev` starts web and server processes.
- [ ] The app is reachable in a browser.

## Product Demo Script

1. Adult opens the local web app.
2. Adult starts a practice session.
3. The UI shows the current activity.
4. The coach greets the user with one short sentence.
5. Backend selects a simple word such as `mat`.
6. UI shows the word as graphemes.
7. Adult taps the listen icon, a grapheme, or a discrete blend step.
8. Step controls demonstrate `m -> ma -> mat` with matching highlighting.
9. Adult presses the speaking control when the turn-state indicator says the app is listening.
10. Adult says `mat`.
11. Agent calls `score_attempt`.
12. Backend records the attempt.
13. Backend returns `correct_independent`.
14. Coach says brief encouraging feedback.
15. Skill state updates.
16. The next activity is selected.
17. Adult asks for a custom word such as `dinosaur`.
18. Agent calls `explore_word`.
19. Backend saves or redirects the request based on validation.
20. UI and coach present the bounded result.
21. Debug dashboard shows the session, attempts, tool events, skill state, word request, and audio cache state.

## Engineering Checks

- [ ] The coach cannot advance or score without backend tool results.
- [ ] Realtime guided progression uses current-state tools and rejects stale activity IDs.
- [ ] Manual previous/next overrides inject fresh current-state context into Realtime without starting a new Realtime session.
- [ ] Realtime startup does not require learner speech before the tutor begins.
- [ ] Realtime post-model invites wait for browser app-audio completion.
- [ ] Realtime does not describe audio as loading when backend/browser audio assets are already ready.
- [ ] Prototype advancement requires structured attempt evidence and repeat progress.
- [ ] The backend can run without OpenAI through Milestone 2.
- [ ] TTS assets are cached and served locally after generation.
- [ ] Repeated TTS prewarm requests hit the cache.
- [ ] Realtime and sideband connection failures are visible in debug state.
- [ ] Realtime automated blend sequences use app-owned audio/highlighting and visible turn state.
- [ ] Manual attempt scoring works as a fallback for local debugging.
- [ ] Session events are persisted enough for adult review.
- [ ] No raw audio is stored by default.
- [ ] No open-ended chat UI is exposed.

## Product Quality Checks

- [ ] The main screen has one obvious next action.
- [ ] The coach stays brief.
- [ ] The coach names the target sound or word instead of saying only "current item."
- [ ] The learner repeats the target 2-3 times before moving on in guided mode.
- [ ] Feedback uses encouraging language.
- [ ] The app redirects advanced custom words without making the user feel dismissed.
- [ ] The app does not claim mastery from one success.
- [ ] The adult debug dashboard is separate from the child-facing practice surface.

## Revisit Log

Use this section after each milestone to record decisions that affect later phases.

- [ ] Milestone 1:
- [ ] Milestone 2:
- [ ] Milestone 3:
- [ ] Milestone 4:
- [ ] Milestone 5:
- [ ] Realtime Guided Progression:
- [ ] Realtime Live Gaps:
- [ ] Milestone 6:
- [ ] Milestone 7:
