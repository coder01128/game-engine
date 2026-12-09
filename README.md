# Multi-Agent Framework Automation Using Open-Source Models via OpenRouter

An experiment in building a reskinnable kids' math game engine with a team of AI agents, run mostly on open-source models, and in measuring what those models cost against what they can do compared with Claude.

**Play it:** https://mathchase.vercel.app/

![Motocross theme: a 3D rider on a dirt bike in front of a painted forest track](docs/motocross.webp)

## What the experiment set out to test
1. **One engine, many games.** The racing engine owns how a game plays: speed, steering, boost, slides, jumps and the answer gantries. A game is a theme on top: painted scenery, a vehicle and rider built in code, a track, and sounds. Copy the engine, swap the theme, and you get a new game that plays the same way.
2. **A build workflow that runs itself.** The whole pipeline, art included, runs as an automation driven by Claude Code skills and per-folder agent rules. A person steps in only at review points: approving the art, playing a build, signing off a milestone.
3. **Cost versus capability.** The same build tasks were given to open-source models (through OpenRouter) and to Claude, to see where the cheaper models are good enough and where they are not.

## The games so far
| Game | Theme | Sums | Folder |
|---|---|---|---|
| Moto Multiply | Motocross on a looping dirt track | Times tables | `games/moto-multiply` |
| Snowboard Subtraction | Floodlit night run down a mountain | Subtraction | `games/snowboard-subtraction` |

Snowboard Subtraction was made from the engine template by following its brief (`games/snowboard-subtraction/BRIEF.md`): an open downhill track instead of a closed loop, night lighting, a snowboarder model instead of a bike, and new scenery, with the driving feel left untouched.

![Snowboard Subtraction on a desktop screen, rider in the air over a kicker](docs/screenshots/desktop-air.png)

## What's in this repo
| Folder | What it is |
|---|---|
| `engine/` | The clean engine template. Start a new game by copying it. Its README lists exactly what to change for a new theme and which settings hold the feel |
| `games/moto-multiply/` | The first game, built on the engine |
| `games/snowboard-subtraction/` | The second game, reskinned from the template, with its brief, agent rules, browser test and art tools |
| `teach-me/` | Prototype of the step-by-step lessons that explain a sum the child got wrong |
| `skills/web-games/` | Claude Code skill: website games in Three.js or Phaser (sizing for phones and desktop, sound, pausing, performance budgets, design rules, browser tests) |
| `skills/game-art/` | Claude Code skill: art for a new theme (image prompts, splitting a four-angle character sheet, building a lightweight 3D model in code and comparing it with the pictures) |
| `docs/` | Design docs: the learning engine contract, curriculum, lessons, assets, testing and design rules, plus a blank game brief |

## How the build is automated
- **A skill per discipline.** `web-games` holds the engineering rules and test templates; `game-art` holds the art pipeline from image prompt to 3D model. An agent loads the skill before it writes anything.
- **A brief per game.** `BRIEF.md` says what the new theme must look like and what must not change. The target picture is set before any code is written.
- **Rules per folder.** Each game folder has a `CLAUDE.md` that scopes the agent: what to build, what not to touch, which tools are allowed, and how to check its own work.
- **The agent checks its own work.** `tests/check.py` drives the built game in a real browser at several screen sizes, plays it, takes screenshots and fails on console errors, a track that folds over itself or too little time to answer.
- **A person reviews at fixed points.** The art is approved before it is built in 3D, the game is played on a phone and a PC, and a comparison picture of the 3D model against the concept art is checked before the game is signed off.

## How the agents are organised
Each milestone is split into tasks, and each task has an owner:

| Agent | Job |
|---|---|
| **Director** | Plans milestones, hands out tasks, reviews every result in the source and in the browser, and sends fixes back |
| **Coder** | Writes the game and engine code |
| **Art director** | Produces the theme art: title background, character and vehicle sheets, painted scenery |
| **Asset packer** | Converts and compresses art and checks the bundle against size budgets |
| **Certifier** | Audits each milestone against a written rule list and reports PASS or FAIL per rule |

A milestone closes only when the certifier passes it. Typical findings that sent work back: text contrast below 4.5:1, a button that stopped responding after a screen resize, a listener that leaked on every restart, a guard that a `|| true` quietly disabled.

## Run a game locally
Needs Node.js and Python 3. From a game folder:

    npm install three@0.187.0 esbuild@0.28.2
    pip install pillow numpy scipy playwright
    python build.py

`build.py` bundles the game with esbuild into one self-contained HTML file: open it in a browser. For the browser test, run `python -m playwright install chromium` once, then `python tests/check.py` (Snowboard Subtraction and the engine template).

## The engine contract
`docs/ENGINE.md` is the contract every game will use once the games move onto the shared learning engine: a **skill** (one thing a child can get better at, mapped to a Common Core standard), a **question** (always four choices, exactly one right) and an **attempt** (the child's answer with timing). Every wrong choice is tagged with the mistake it represents, such as forgetting to carry, so the engine knows why an answer was wrong, not just that it was. The same code that makes the wrong answers also produces the step-by-step working for lessons, so a lesson can never disagree with the sum it explains. The two demo games still make their own sums; wiring them to this contract is the next step.

## What was learned
- **Open-source models handle well-scoped tasks.** Scaffolding, wiring, testable game logic and fixes from a precise list of findings all got done.
- **Review is where quality comes from.** Most defects were caught by the director and certifier, not avoided by the coder. A strong reviewer over a cheaper builder was the productive pattern.
- **Limits show up as step caps and token budgets.** Long tasks ran out of steps or credits mid-way and had to be split into smaller rounds.

## Status
Experiment. Both games are playable on the site above. Not yet measured: frame rate on a real phone.
