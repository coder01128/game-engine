---
name: game-art
description: Make the art for a new game theme (title background, vehicle or character concept and sheets, painted in-game scenery in Figma, then lightweight Three.js models built in code). Use when starting a new theme such as motocross, or when asked for 3D game assets or title art for a web game.
---

# Game art

Takes a theme ("Moto Multiply: motocross") to art that runs in the game. Worked out on Sum Racer (Dec 2026). Pair it with the `web-games` skill for the game itself.

**Proven on:** a race car, and a dirt bike with a jointed rider and painted scenery (Moto Multiply). Characters on foot are untested; improve this file after the first one.

## 0. Settle the brief
Take from the request or the project docs: game name, theme, hero names, one colour pair and number or emblem per hero, audience age, game folder. Ask once only for what is missing and cannot be defaulted. Before writing prompts, look up how similar games look, so the art does not copy them.

## 1. Fixed rules
- Original designs only: no real brands, teams, sponsors or licensed characters.
- No paid tools beyond the owner's Figma AI credits. Say how many images were generated.
- Do not use image-to-3D services without re-checking their licence (see `references/lessons.md`).
- Vehicles and characters are never flat sprites in 3D games; their four-angle sheet is a modelling reference only. Plants and rocks as camera-facing cards are fine (step 6).

## 2. Generate pictures (Figma connector)
Prompts are in `references/prompts.md`. Create one Figma file per game, "<Game> art" (`create_new_file`, `create_session`, `generate_image`).

Order, to avoid wasting credits:
1. **Concept** of the first hero. STOP and get the owner's approval of the look.
2. **Four-angle sheet** of the approved design.
3. **Title background**.
4. **Scenery set** for 3D games (three images, step 6). Do not wait to be asked: a painted title followed by a flat-colour race looks like two different games.

**Save them yourself; the owner does not export by hand.**
- With open network access (Claude Code on the PC): download `image.url` from the `generate_image` result with curl.
- In a sandbox that blocks figma.com: call `get_screenshot` with `enableBase64Response: true` and `maxDimension` set to the image's size; the full-size PNG is saved locally by the tool.
- Only if both fail: ask the owner to select the image and press Ctrl+Shift+E.

Save into `<game>/art/`.

## 3. Split the sheet
`python scripts/split_sheet.py <sheet.png> <out folder> <hero>` writes front, side, rear and three-quarter images. It finds the white gaps; never cut at the midpoint, the views are not centred. Look at all four.

## 4. Build the model in code
Study `examples/bolt.js` (a finished car, about 34k triangles and 30 meshes).
- Body: lofted cross-sections along the length, not stacked boxes.
- Livery: one canvas texture projected from the side.
- Moving parts stay separate; everything else is merged by material.
- Nose points to -z, ground at y = 0. Spinning wheels in `model.userData.wheels`.
- Export the model from a small file as `export default () => model` for the compare script.

**Bike and rider** (see `examples/moto.js`, about 9.9k triangles and 31 meshes):
- Take proportions from the side view in pixels and convert with one scale factor.
- Bike with its own front-fork group and rear swingarm; rider as jointed limbs with two-bone IK, so one `pose(stand, lean)` call sits, stands over jumps and leans into turns.
- Vertex colours and two materials, to keep draw calls down. Bake opponents into a few meshes with the wheels left free.
- Check custom flat patches are not inside-out (invisible from the front).
- Finish ONE bike and rider, get approval, then make the others as colour and number variants.

## 5. Compare and fix
`python scripts/compare_views.py <model entry.js> <views folder> <hero> <out.png>`
(run with `three` and `esbuild` installed in the game project). It renders the model from the same four angles beside the reference. Look at it, fix the biggest difference, repeat until the silhouette and colours read as the same vehicle. Then look from the game's chase camera, which is what the player sees most.

## 6. Paint the scenery
This is what makes the playing view look like the title painting. Prompts are in `references/prompts.md`; match the title art's style and palette.
1. Generate three images: **horizon** (far sky and hills, no foreground), **plants sheet** (separate items on one flat colour), **ground** (track surface left half, verge right half, seen from directly above).
2. `python scripts/prep_scenery.py horizon.png plants.png ground.png <game>/art --names pineTall,pineBroad,pineYoung,bush,fern,tuft,rock --lanes 3`
3. Use `examples/scenery.js`: `paintedSky` for the horizon, `plantCards` for trees and undergrowth. Put the ground textures on unlit materials.
4. Set the fog colour to the horizon picture's colour at eye level. Bake slope shading into the track's vertex colours so ramps and hills still read without lighting.
5. Add the cheap details the painting has: wooden fence rails, and dirt or dust thrown by the wheels (off for `prefers-reduced-motion`).

Keep models for anything that moves or is part of play. Each image stays under 200 KB; Moto's four came to about 300 KB in total.

## 7. Check in the game
Title screen and mid-race, portrait phone, landscape and a short landscape (844x390). No console errors, draw calls under 100, nothing on the camera's path filling the lens, the track not folding or crossing itself (check the layout by code, simulated races do not catch it), text 13px or more at 4.5:1 contrast. Then the owner judges it on his phone.

## Setup on Windows (once)
Installs go on E:, not C:. In Command Prompt, one line at a time:

    setx PLAYWRIGHT_BROWSERS_PATH E:\ms-playwright

It answers `SUCCESS: Specified value was saved.` Close that window and open a new one.

    pip install pillow numpy scipy playwright

It ends with `Successfully installed`.

    python -m playwright install chromium

It shows download bars and returns to the prompt.
