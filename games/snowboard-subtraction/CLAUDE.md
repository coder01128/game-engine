# Snowboard Subtraction: demo folder rules

## Read this first
This folder is a **standalone game demo**. Build the one game described in `BRIEF.md`, and nothing else.

You will also have loaded the platform's `CLAUDE.md` and `AGENTS.md` from higher up. Those describe the **full learning platform**, which is a later job. **For work in this folder, this file wins.** The differences are intended, so do not stop to report them as a conflict.

## Use the game-art skill
Before writing any code, read `skills\game-art\SKILL.md`, with its `examples\`, `references\` and `scripts\`, and follow it. The pictures are already made (steps 2 and 3, and the three scenery images). **Steps 4 to 7 are yours and none of them is optional.**

**No motorbike, dirt or Moto Multiply wording may appear in anything you show Brad.** Brad has already been shown the new pictures in the old motorbike game once. It is not acceptable.

## Do NOT
- Do not build, scaffold or rebuild the learning platform or website.
- Do not start any platform milestone.
- Do not create `packages\`, `apps\`, `games\`, `supabase\` or a workspace `package.json`.
- Do not convert the code to TypeScript, add `GameHost`, accounts, a database, Teach Me or a dashboard.
- Do not add Phaser, a framework, or any library beyond `three` and `esbuild`.
- Do not rewrite the engine. It already works and Brad has approved how it feels. Change what the brief needs.
- Do not edit anything outside this folder. `engine` and `games\moto-multiply` are finished work.
- Do not generate new art or use any paid tool. The art is in `art\`. If something is missing, make it in code and say so.
- Do not commit, push or deploy. Never run any `vercel` command.
- Never print keys or secrets.

## Still applies
- Text contrast at least 4.5:1, minimum 13px, answer cards large.
- Modals centred, never sheets from the bottom.
- Touch targets at least 56px.
- No gore, no crashes that hurt the rider: this is for young children.
- Installs go on **E:**, not C:.
- No names typed by children, no trackers or analytics.

## Working with Brad
- Short answers, plain words.
- Brad is on Windows. Any command for him: one per line, say where to type it and what appears.
- Do obvious follow-on steps without asking.
- Check your own work (build, tests, screenshots you have actually looked at) before asking him to try it.

## Setup (you run these, from this folder)
    npm install --cache E:\npm-cache three@0.187.0 esbuild@0.28.2
    python -m venv .venv
    .venv\Scripts\python -m pip install --cache-dir E:\pip-cache pillow numpy scipy playwright

Set the environment variable `PLAYWRIGHT_BROWSERS_PATH` to `E:\ms-playwright` before these two:

    .venv\Scripts\python -m playwright install chromium
    .venv\Scripts\python tests\check.py

If Python or Node is not installed, tell Brad before installing anything.

## Build and check
    .venv\Scripts\python build.py
    .venv\Scripts\python tests\check.py

The build is one HTML file in `dist\`. The check takes a few minutes and ends with `PASS`.
