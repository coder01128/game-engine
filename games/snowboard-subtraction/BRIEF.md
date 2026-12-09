# Snowboard Subtraction: brief

A floodlit night snowboard race down a mountain, with subtraction sums on gantries over the run. For young children, on phones and PCs.

**Play it feels like Moto Multiply.** Brad approved that speed, steering, boost, slide and jump feel. This is a different game on the same engine, not a recolour.

## Where you start
The code here is only the **engine**, copied from Moto Multiply. The new pictures are loaded, but the rider is still a motorbike, the track is still a flat two-lap loop and there are no floodlights. None of that is the snowboard game yet.

## The target: the playing view looks like `art\title-bg.png`
Painted sky, trees and snow are not enough on their own. These are in the painting and must be built in the game:
- tall floodlight towers with bright beams, lighting a brilliant white run against a deep blue night;
- a sculpted snow run: raised banked walls in the turns, big kickers, a real drop ahead;
- red safety netting, orange and blue flags;
- snow pines close to the run, mountains and village lights below.

Put a screenshot of the playing view next to `title-bg.png` and compare them before showing Brad.

## What to build

### 1. One downhill run
- Summit start to a finish arena. One run, no laps.
- Always going down. It must **look and feel** like descending: the slope drops away ahead, the horizon and village sit below, speed builds by itself.
- Banked turns (the engine already has banking), big kickers with the answer gantries, small hops between them. No long dull straights.
- Answer gantries on straight, calm stretches, never in a bend.
- Trees, snow rocks, red netting, orange and blue flags beside the run.

The current track code assumes a closed lap (`CORNERS`, `LEN`, `LAPS`, `% LEN`, `frameAt`, `strip`, the minimap, the "Lap 1/2" label, `heightAt`). The ground, fence, plants and sky also assume a flat world. Make the path open and descending, with a run-out after the finish, and move all of those with it.

### 2. Night, very bright floodlights
Match `art\title-bg.png`: deep blue sky, and a run that is brilliant white.
- Floodlight towers along the run with light cones and glow (additive sprites and meshes).
- Light pools baked into the snow's vertex colours.
- No real-time spotlights or shadows: this has to run on a phone.
- Set `FOG` to the horizon painting's colour at eye level. It is still Moto's green.

### 3. Snowboarder
- Build in code from `art\views\bolt-*.png` (front, side from the nose end, rear, three-quarter rear). `bolt-concept.png` is the approved look.
- Side-on stance, knees bent, arms out. From the chase camera the back and the 7 should read clearly.
- Lean into turns, crouch before kickers, a grab or spin trick for a right answer.
- Sparks (teal, 3, star) and Blaze (red, 9, flame) are colour variants.
- The model interface is `buildMoto(spec, {rider, stand})`: nose to -z, ground y = 0, `userData.wheels` an empty list, optional `userData.pose(stand, shift)`. Rename the file and function if you like. Boards have not been tried in this engine, so check slide and lean by eye.
- Finish Bolt and show Brad before spending time on the others.

### 4. Snow and sound
- White snow spray from the board edge in turns and a bigger plume on a slide, replacing the dirt (`clods`, `tan`).
- Replace the engine noise with board-on-snow hiss, edge carve and wind, made in code.

### 5. Subtraction
Three lanes, three answers, as now. Sum and answers appear together. Replace `LEVELS` and `newSum`, and change "Tables" on the title card.

| Level | Sums | Time to choose, flat out |
|---|---|---|
| Within 10 | a 2 to 10, b 1 to a-1 | at least 6 s |
| Within 20 | a 11 to 20, b 1 to 9 | at least 8 s |
| Two-digit | both two digits, answer at least 1, half need borrowing | at least 12 s |

- Eight gantries for the first two levels. Two-digit may use fewer, at least five, spaced further apart (`SEE` and gantry spacing depend on the level).
- Three different answers, none negative.
- Wrong answers should be real mistakes: took the smaller digit from the larger (52 − 27 → 35), borrowed but didn't reduce the tens (50 − 27 → 33), added instead (12 − 5 → 17), one too many (9 − 3 → 7). Fill any gap with near misses.

## Keep
- The tuned constants at the top of `game.js`: `CRUISE` 47, `MAX_V` 55, `BOOST_V` 64, `STEER` 14, `ASSIST` 0.68, `GUARD` 0.82, and the flick slide. Gravity may add speed on steep parts only if choosing time still holds.
- Controls: arrow keys or WASD, drag anywhere on touch.
- Right: trick and boost. Wrong: the right card turns green, the sum is shown, a short slow-down.
- All right wins; never steering comes last.
- **Fix:** a rider with every answer wrong must not come first. In the current engine a clean-driving one sometimes does (seen in 1 of 2 simulated runs). Tune the opponents' response to right and wrong answers, and add this to `tests\check.py`.
- One HTML file that can be sent on WhatsApp.

## Names to change
`shell.html` (`<title>`, `claude:search` line, heading, wording about bikes and laps), page colours for night, saved settings `moto-level` and `moto-muted` to `snow-level` and `snow-muted`.

Art file names are the engine's: `dirt.webp` is the groomed run, `grass.webp` is the powder beside it, and `fern`, `tuft` in `plants.json` are frosted twigs and a snow drift. `.venv\Scripts\python prep.py` remakes them from the PNGs.

## Done means
1. `build.py` works and `tests\check.py` says `PASS`. Update the check where it assumes laps or Moto levels, and run it for all three levels. Do not loosen its limits (no folds, draw calls under 100, no console errors).
2. You looked at screenshots on desktop, phone upright and phone sideways.
3. A short `HANDOFF.md` here: what it does, what was tested, what was not.
4. Brad plays it on his PC and phone. Frame rate on a real phone has never been measured.

## Order
1. **Bolt, the snowboarder** (skill steps 4 and 5). Run `scripts\compare_views.py` against `art\views` and fix until it reads as the same character. Show Brad the comparison picture.
2. **Downhill floodlit run**, with Bolt riding it (skill step 6 plus the target above). Show Brad.
3. Snow spray and sound.
4. Subtraction sums and levels, then Sparks and Blaze.
