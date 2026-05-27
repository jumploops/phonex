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
7. Adult presses Listen or uses the slider.
8. Slider demonstrates `m -> ma -> mat` with matching highlighting.
9. Adult presses My Turn or uses the configured speaking control.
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
- [ ] The backend can run without OpenAI through Milestone 2.
- [ ] TTS assets are cached and served locally after generation.
- [ ] Repeated TTS prewarm requests hit the cache.
- [ ] Realtime and sideband connection failures are visible in debug state.
- [ ] Manual attempt scoring works as a fallback for local debugging.
- [ ] Session events are persisted enough for adult review.
- [ ] No raw audio is stored by default.
- [ ] No open-ended chat UI is exposed.

## Product Quality Checks

- [ ] The main screen has one obvious next action.
- [ ] The coach stays brief.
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
- [ ] Milestone 6:
- [ ] Milestone 7:
