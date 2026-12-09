# Racer engine template

The shared engine for new games: the speed, steering, boost, slide, jumps and answer gantries that Brad approved on 9 December 2026, as played in **Moto Multiply**. A new game can be a completely different sport, place and track shape; what carries over is how it plays. Next: **Snowboard Subtraction**, a floodlit night run down a mountain.

Keep this folder as the clean copy: start a game by copying it, never by editing it in place.

The track here is a flat two-lap loop. A downhill game needs a new track builder (one long descending run), which this folder does not have yet.

It is **demo code**: plain JavaScript that makes its own times-table sums. It is not yet wired into the full learning platform (see "Not in the template yet").

## What every game gets
- Three riders, two computer opponents, two laps, eight sums (four a lap).
- Three lanes, three answers. The sum and its answers appear well before the ramp; your lane at take-off is your answer.
- Right: trick and speed boost. Wrong: the right answer turns green, the sum is shown, a short slow-down. No crashes.
- Self-cruising vehicle with free steering. Drag or arrow keys: sideways steers, up goes faster, down brakes.
- Flick left-right: the back wheel slides out, dirt sprays, short burst of speed.
- Seven small hops between the answer jumps.
- Painted sky, plants and ground; models built in code; sounds made in code; one HTML file you can send on WhatsApp.

## Start a new game from it (Command Prompt)
Replace `snow` with the game's short name. Type each line and press Enter.

    xcopy /E /I engine games\snow

It ends with a count of files copied.

    cd games\snow

The prompt changes to `...\games\snow>`.

    npm install --cache E:\npm-cache three@0.187.0 esbuild@0.28.2

It ends with `added ... packages`.

    python build.py

It answers `Built ...\dist\Moto Multiply demo.html` (the name follows the page title).

    python tests\check.py

It takes a few minutes and ends with `PASS`. Screenshots are in the `screenshots` folder.

The check and the art script need these once per PC:

    setx PLAYWRIGHT_BROWSERS_PATH E:\ms-playwright

It answers `SUCCESS: Specified value was saved.` Close the window, open a new one, then:

    pip install pillow playwright numpy scipy

It ends with `Successfully installed`.

    python -m playwright install chromium

It shows download bars and returns to the prompt.

## What to change for a new theme
Use the `game-art` skill for the pictures and models. Work down this list.

| What | Where |
|---|---|
| Game name | `shell.html`: `<title>`, the `claude:search` line, the big heading |
| Wording that says "bike" | `shell.html`: the `aria-label` on `stage`, the title-card line, the start hint |
| Rider names and colour dots | `game.js`: `RIDERS`. `shell.html`: the three rider buttons |
| Rider colours, numbers, emblems | `moto.js`: `HEROES` |
| Vehicle and driver model | replace `moto.js` (see "What the game expects from a model") |
| Title picture | `art\title-bg.webp` |
| Sky and hills | `art\horizon.png`, then `python prep.py` |
| Trees, bushes, rocks | `art\plants.png`, then `python prep.py`. It expects seven things in two rows: three tall (`pineTall`, `pineBroad`, `pineYoung`), four small (`bush`, `fern`, `tuft`, `rock`) |
| Track and ground surface | `art\ground.png` (track left, ground right), then `python prep.py`, which also paints the lane dashes |
| Haze colour in the distance | `game.js`: `FOG`, matched to the new horizon painting |
| Flying dirt (snow, sand, spray) | `game.js`: `clods` and `tan` |
| Trackside | `game.js`: fence, bunting, tyre stacks, grandstand, start banner |
| Water under the big jumps | `game.js`: "water under each big jump" |
| Page colours | `shell.html`: `:root` and the sky blue `#8cc3e6` |
| Sounds | `sound.js`: `engine` and the `FX` list |
| Saved settings | rename `moto-level` (`game.js`) and `moto-muted` (`sound.js`) so games don't share them |

Keep the names `prep.py` writes (`pineTall` and so on) even when they hold something else, such as snowy pines or cacti.

## What the game expects from a model
`buildMoto(spec, { rider, stand })` returns a Three.js group with:
- nose pointing to -z, ground at y = 0;
- `userData.wheels`: the groups that spin;
- `userData.fork`: optional group that turns with the steering;
- `userData.pose(stand, shift)`: optional, moves the driver.

Keep the export names `buildMoto` and `HEROES`, or change the import at the top of `game.js`. A vehicle with no wheels (board, boat, sled) still needs `userData.wheels` as an empty list, and needs the slide and lean checked by eye. That case has not been tried.

## Leave these alone unless you are retuning the feel
All at the top of `game.js`, arrived at by playing and by simulated races.

| Setting | Value | What it does |
|---|---|---|
| `CRUISE`, `MAX_V`, `BOOST_V` | 47, 55, 64 | speed: by itself, holding up, after a right answer |
| `STEER`, `ASSIST`, `GUARD` | 14, 0.68, 0.82 | how sharply it turns and how much help it gives in bends |
| `SEE` | 375 | how far ahead the sum appears (about 6.4 s flat out) |
| opponents' `skill` | 49.8, 47.2 | opponent pace; right answers slow them a little, wrong ones speed them up |

If you change the track (`CORNERS`), the jumps and hops move with it. `tests\check.py` fails if the track folds over itself or leaves less than 6 s to choose.

## Not in the template yet
Needed before a game goes on the website (a later platform milestone):
- Sums from the shared engine through `GameHost`. Today `newSum` in `game.js` makes them, and missed sums don't come back.
- TypeScript, in `games\<slug>`.
- Pause, and Teach Me on the results screen.
- The Fredoka font hosted with the site. Today it loads from Google.
- Test hooks (`window.__race`) left out of the release build.
- More thinking time for slow sums. 6.4 s covers single-digit times tables, not larger ones.

A fix made here does not reach games already copied from it. Decide whether to share one copy of the engine before the third game.

## Not measured
Frame rate on a real phone.
