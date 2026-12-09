# Testing

## Layers
| Layer | Tool | What |
|---|---|---|
| Engine | Node's built-in test runner via `tsx` or Vitest | every skill, mistake rule, scheduler and mastery rule (`ENGINE.md` lists the musts) |
| Teach Me lessons | same | every lesson rendered for 1,000 random sums of each skill it covers: no empty slots or `undefined`, numbers match the engine's working-out, text fits at 320px |
| Game-kit, data | same, with a fake storage and a fake Supabase client | guest progress saved and moved to an account; offline queue syncs once online |
| Database | SQL tests run against a local Supabase (`supabase start`) | every RLS policy: a parent can't read another family's children; a child row can't be inserted without consent; deleting a family leaves nothing |
| Games | Playwright, real Chromium | play through, every screen at phone portrait, phone landscape, tablet and desktop; screenshots checked by eye |
| Multiplayer | Playwright with two browser contexts and a local Supabase | two players join with a code, race, both see each other move, results match |

## Test builds of games
Each game has a `test` build mode that adds `window.__game` hooks (state snapshot, positions of buttons in CSS pixels, a way to answer the current question right or wrong) and nothing else. Production builds must not contain them; a check fails the build if `__game` appears in `dist`.

Start from the `web-games` skill's `templates/browser-test.py` (real Chromium at five screen sizes, screenshots, console errors, requests leaving the site) and add each game's checks: wait for `window.__game.ready`, snapshot state, tap buttons at their real positions, answer right or wrong, pause and resize mid-action.

## Every game, before it's called done
- [ ] All screens at 390×844, 844×390, 768×1024, 1920×1080 and 320×568: no text under 13px, nothing off-screen or overlapping, screenshots reviewed.
- [ ] Touch and mouse both work for everything; keyboard works on desktop.
- [ ] Resize and rotate mid-question, mid-animation and mid-Teach-Me: nothing lost.
- [ ] Sound off means no sound at all.
- [ ] Pause really stops the game loop, timers and sound.
- [ ] A full session: attempts recorded with the right skill and mistake tags, Teach Me opened after two misses, retests came back.
- [ ] `npm run assets:check` passes.
- [ ] Load size and frame rate within the budgets in `ARCHITECTURE.md` (Chrome's performance panel with 4× CPU slowdown and "Fast 4G").
- [ ] No console errors or warnings.
