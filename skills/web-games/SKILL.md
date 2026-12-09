---
name: web-games
description: Build browser games for websites (not YouTube Playables) with Phaser 3 or Three.js, TypeScript and Vite, including the kids' math games site. Use when starting, building, testing or reviewing a web game, or adding a game to the math games platform.
---

# Web games

For games that run on a website. For YouTube Playables use the `playables` skill instead: its rules are much stricter.

## 0. Where does this game live?
- **Part of the math games site** (a repo with `docs/00-START-HERE.md` and `packages/engine`): the repo's docs win over this skill. Follow `docs/games/GAME-TEMPLATE.md`, use only `GameHost`, and never generate math questions in the game. Use this skill for the how-to of rendering, input, sizing, sound, performance and testing.
- **A standalone web game:** a single Vite + TypeScript project. Write `AGENTS.md` (copy the design and code-habit rules below), `docs/GAME-BRIEF.md` and `docs/PLAN.md` first.

Before building any new game, search for similar games and write down what this one does better.

## 1. Pick the engine
| Game | Engine | Why |
|---|---|---|
| 2D: cards, puzzles, platformers, top-down, shooters | **Phaser 3** | scenes, input, tweens, particles, cameras built in; light |
| 3D: racing, flying, 3D worlds | **Three.js** | small, flexible, huge community; you write the game loop |
| Very physics-heavy 2D | Phaser 3 with Matter physics | built in |
| Very physics-heavy 3D | Three.js + Rapier (WASM) | fast; adds ~1 MB |
Godot is not the default: its web exports are much heavier downloads, and it can't share TypeScript code with the site. Use it only if the owner decides so with a written reason.

## 2. Set up sizing, sound and pausing (templates in `templates/`)
- **Phaser:** `templates/phaser-viewport.ts`. Canvas = screen × density (`Scale.NONE`), camera zoom = density, and a scale factor so the interface isn't tiny on big screens. Build objects in `create()`, position them in `layout()`, re-run `layout()` on resize. Set `text.setResolution(dpr)`. The `playables` skill's starter shows the full wiring in `main.ts` (ignore its YouTube parts).
- **Three.js:** `templates/three-stage.ts`. Fills its container, caps pixel ratio at 2, `ResizeObserver` resizing, a portrait-friendly field of view, `pause()` that really stops the loop, `destroy()` that frees GPU memory. (Tested in Chromium: pause freezes frames, resize resizes, destroy removes the canvas.)
- **Sound:** `templates/sfx.ts`. Web Audio tones, no files, started only by a tap or key. Hook `setAllowed()` to the player's sound setting.
- **Saving without accounts:** `templates/browserSave.ts`. Versioned, survives blocked or full storage.
- **Pause** must stop the render loop, timers, tweens and sound together. Pausing on tab hide is fine on the web (unlike Playables).

## 3. Rules every game follows
**Design (Brad's rules):**
- Text contrast at least 4.5:1, minimum font size 13px (16px+ in children's games, 20px+ on answer choices).
- No gray-on-gray text on dark backgrounds.
- Buttons are filled or have a coloured border; every interactive thing shows a pointer cursor and a visible hover/press change.
- Touch targets at least 44px (56px for children). Modals centred, never anchored to the bottom.
- No generic "AI slop" look: a clear art direction, original characters, no stock gradients and sparkles.

**Input:** touch, mouse and keyboard all work for everything. No hover-only actions. Never block Esc or browser shortcuts.

**Screens:** every size from 320×568 to 2560×1440, both orientations; resizing or rotating keeps all state.

**Performance (mid-range Android phone on 4G):**
| Measure | Budget |
|---|---|
| Download before play (compressed) | 2D under 2 MB, 3D under 5 MB |
| Time until playable | under 4 s |
| Frame rate | 60 fps target, never under 30 |
| Three.js draw calls | under 100 (use `InstancedMesh`, merge static geometry) |
Images as WebP, power-of-two sizes when scaled down; 3D models as glTF with Draco or meshopt compression; textures as KTX2 when large. Check with Chrome's performance panel at 4× CPU slowdown and "Fast 4G".

**Children's games (any game for under-13s):** no chat or typed names, no links out, no ads or third-party scripts, no countdown pressure in practice modes, gentle feedback on wrong answers, nothing collected about the child unless a parent has consented (US COPPA). On the math games site these are already in its `AGENTS.md` and `docs/PRIVACY.md`.

**Code:** game rules pure (no renderer, no DOM) with unit tests; everything random comes from a seed; test hooks (`window.__game`) only in a `test` build mode, and the production build fails if they appear.

## 4. Test before calling it done
1. Unit tests for the game rules.
2. Build the test mode, then `python templates/browser-test.py <built folder>`: real Chromium at five screen sizes, screenshots, console errors, requests leaving the site. Add the game's own checks where the template says: play a round, pause mid-action, resize mid-action.
3. Look at every screenshot yourself. Fix overlaps, tiny text and anything off-screen.
4. Check the performance budget.
5. The owner plays it on his phone.
