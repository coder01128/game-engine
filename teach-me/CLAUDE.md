# Teach Me prototype: demo folder rules

## Read this first
This folder is a **standalone prototype** of the Teach Me lesson overlay described in `docs\TEACH-ME.md`. Its only job is to let Brad see and judge how a lesson looks and feels: the five steps (spot it, show it, try one, on your own, back to the game), the visual models and the wording.

You will also have loaded the platform's `CLAUDE.md` and `AGENTS.md` from higher up. Those describe the **full learning platform**. **For work in this folder, this file wins.** The differences are intended, so do not stop to report them as a conflict.

It is throwaway. It does **not** count toward milestone M2, and none of its code is meant to be copied into `packages\` as-is. What carries over is what Brad decides about the look, the steps and the wording.

## What is here
- `index.html`: the page (a pretend flashcards game behind a centred Teach Me overlay) and its styles.
- `font.css`: Fredoka Bold inlined as a data URI, so the page works when opened straight from disk. Licence in `fonts\OFL.txt`.
- `js\working.js`: a small stand-in for the engine's working-out (`work`, `workMistake`) for the four sum kinds below.
- `js\models.js`: the visual models drawn in SVG: `base-ten` with a written `column` sum beside it, `array`, `ten-frame`.
- `js\lessons.js`: the four M2 lessons as data plus step builders. Every line is filled from the working-out, never typed per sum.
- `js\app.js`: the overlay flow, keyboard, sound.
- `tests\lessons.test.js`: renders every lesson for 1,000 random sums and fails on an empty slot, `undefined`, `NaN` or a wrong number.

## The four lessons
| Lesson | Child's mistake shown | Model |
|---|---|---|
| `lesson.add.make-ten` | 8 + 5 = 12 (counted the start) | ten-frame |
| `lesson.add.no-carry` | 38 + 45 = 73 (forgot to carry) | base-ten + column |
| `lesson.mul.array` | 7 × 6 = 48 (neighbour fact, 8 × 6) | array |
| `lesson.sub.borrow` | 52 − 27 = 35 (took smaller from larger) | base-ten + column |

## Do NOT
- Do not build, scaffold or rebuild the learning platform. No `packages\`, `apps\`, `games\`, `supabase\` or workspace `package.json`.
- Do not start any platform milestone or mark one as done.
- Do not add a framework, a bundler or any npm dependency. Plain HTML, CSS and classic `<script>` files (ES modules don't load from `file://`).
- Do not edit anything outside this folder.
- Do not commit, push or deploy. Never run any `vercel` command.
- Never print keys or secrets.

## Still applies
- Text contrast at least 4.5:1. Every text in the overlay at least 18px; nothing anywhere under 13px.
- Modals centred, never sheets from the bottom. The game behind is dimmed.
- Buttons at least 56px tall, filled or with a coloured border, pointer cursor and a visible hover change.
- Keyboard: Enter or Space for Next, Esc for Back to the game.
- `prefers-reduced-motion`: steps change without animation.
- Works from 320×568 up to desktop, portrait and landscape.
- Colours from `docs\DESIGN.md`: add teal, subtract coral, multiply violet, divide gold.
- No trackers, no analytics, no names typed by children. Installs go on **E:**, not C:.

## Working with Brad
- Short answers, plain words.
- Brad is on Windows. Any command for him: one per line, say where to type it and what appears.
- Check your own work (tests, screenshots you have actually looked at) before asking him to try it.

## Open and check
Open it: double-click `index.html` in File Explorer. It opens in the browser.

Run the lesson test, in Command Prompt, from this folder:

    node tests\lessons.test.js

It ends with `PASS`.
