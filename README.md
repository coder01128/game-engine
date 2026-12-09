# Multi-Agent Framework Automation for Game Development

An experiment in building a reskinnable kids' math game engine with a team of AI agents, run mostly on open-source models, and in measuring what those models cost against what they can do compared with Claude.

**Play it:** https://mathchase.vercel.app/

![Motocross theme: a 3D rider on a dirt bike in front of a painted forest track](docs/motocross.webp)

## What the experiment set out to test
1. **One engine, many games.** A single learning engine owns the maths: which sums to ask, the four answer choices, which wrong answers match which mistakes, and how well a child knows each skill. A game is a theme on top: art, a 3D model, a track and some sound. Swap the theme and you get a new game; the learning logic does not change.
2. **A build workflow that runs itself.** The whole pipeline, art included, runs as an automation driven by Claude Code skills. A person steps in only at review points: approving art, checking a milestone, signing off a release.
3. **Cost versus capability.** The same build tasks were given to open-source models (through OpenRouter) and to Claude, to see where the cheaper models are good enough and where they are not.

## The games so far
| Game | Theme | Skill |
|---|---|---|
| Moto Multiply | Motocross | Multiplication |
| Snowboard Subtraction | Snowboarding | Subtraction |
| Wheel of Numbers | Spin a wheel, answer the sum it lands on (a YouTube Playables build) | Add, subtract, multiply and divide, grades 1 to 4 |

## How the agents are organised
Each milestone is split into tasks, and each task has an owner:

| Agent | Job |
|---|---|
| **Director** | Plans milestones, hands out tasks, reviews every result in the source and in the browser, and sends fixes back |
| **Coder** | Writes the game and engine code (TypeScript, Phaser 3 or Three.js, Vite) |
| **Art director** | Produces the theme art: title background, character and vehicle sheets, painted scenery |
| **Asset packer** | Converts and compresses art (WebP, texture atlases, optimised 3D models) and checks the bundle against size budgets |
| **Certifier** | Audits each milestone against a written rule list and reports PASS or FAIL per rule |

A milestone closes only when the certifier passes it. Typical findings that sent work back: text contrast below 4.5:1, a button that stopped responding after a screen resize, a listener that leaked on every restart, a guard that a `|| true` quietly disabled.

## The skills that drive it
The workflow lives in three Claude Code skills, so a new game starts from a short brief rather than from scratch:

| Skill | What it covers |
|---|---|
| `web-games` | Website games in Phaser or Three.js: sizing for phones and desktop, sound, pausing, performance budgets, design rules, browser tests |
| `game-art` | Art for a new theme: image prompts, splitting a four-angle character sheet, building a lightweight 3D model in code and comparing it with the pictures |
| `playables` | YouTube Playables builds: platform rules, a tested starter project, a fake SDK for tests, a bundle checker and a zip packer |

## The engine contract
Every game talks to the engine through the same small set of types: a **skill** (one thing a child can get better at, mapped to a Common Core standard), a **question** (always four choices, exactly one right), and an **attempt** (the child's answer with timing). Every wrong choice is tagged with the mistake it represents, such as forgetting to carry, so the engine knows why an answer was wrong, not just that it was. The same code that makes the wrong answers also produces the step-by-step working for lessons, so a lesson can never disagree with the sum it explains.

## What was learned
- **Open-source models handle well-scoped tasks.** Scaffolding, SDK wiring, testable game logic and fixes from a precise list of findings all got done.
- **Review is where quality comes from.** Most defects were caught by the director and certifier, not avoided by the coder. A strong reviewer over a cheaper builder was the productive pattern.
- **Limits show up as step caps and token budgets.** Long tasks ran out of steps or credits mid-way and had to be split into smaller rounds.

## Status
Experiment. Two themed games are live on the site above; Wheel of Numbers is built and waiting on device testing.
