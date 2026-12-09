# Design

## The look
- **Bright, friendly, calm.** Warm cream backgrounds, saturated but not neon colours, thick dark outlines, rounded shapes. Chunky Fredoka lettering throughout.
- **Not generic.** No purple-to-blue gradients, glassmorphism, floating blobs, stock 3D emoji, or "AI app" sparkle icons. Every screen should look like it belongs to *this* site.
- **One mascot family**, original. Never a known character or anything close to one.
- Text in Fredoka (Open Font License, served from our own domain) for headings and numbers; a plain system font stack for parent pages.

## Tokens (`packages/game-kit/src/theme.ts`, shared by the site and games)
Keep every text/background pair at 4.5:1 or better. A test checks each pair.
| Token | Value | Use |
|---|---|---|
| ink | #23304A | text, outlines |
| cream | #FFF6E3 | panels, cards |
| coral | #BE3F2B | main buttons (white text) |
| teal | #14696A | add, secondary accents (white text) |
| violet | #46498F | multiply (white text) |
| gold | #F6B93B | divide, stars (ink text) |
| green | #2E7D4F | correct (white text) |
| red | #B3362B | wrong (white text) |
Operation colours stay the same everywhere: add teal, subtract coral, multiply violet, divide gold.

## Children's screens
- Readable without reading for K–1: icons with words, numbers big, at most 6 words on a button.
- Text at least 16px in games and 20px on answer choices; touch targets at least 56px; answer choices at least 120px tall on phones.
- Every button: filled or coloured border, pointer cursor and a visible hover/press change.
- No countdown timers in practice. Races show positions, not a clock.
- Wrong answers are gentle: the correct answer is shown, a soft low tone, no buzzers or red flashes over the whole screen.
- Modals centred, never anchored to the bottom.
- Works at every size from 320×568 to 2560×1440, both orientations, and keeps its state when resized.
- `prefers-reduced-motion` turns off shakes, spins and parallax.

## Rewards (to keep kids playing, without manipulation)
- Stars for correct answers, a bonus for streaks of 3+, badges for milestones (first secure skill, 7 days played, Teach Me finished and then 5 right).
- Rewards for effort and improvement, not just speed.
- Never: loot boxes, random paid rewards, daily-login guilt, countdown offers, anything that looks like gambling.

## Sound
- Short sounds made with Web Audio (no audio files needed), as in the `web-games` skill's `sfx.ts`.
- Sound only from something the child did. A sound setting per child, saved.

## Art
How files are built and the size budgets: `ASSETS.md`.
- Code-drawn shapes for anything the child interacts with (cards, gates, buttons), so it's sharp at any size and light to download.
- Images (backgrounds, mascot, logo) as WebP, power-of-two sizes when they'll be scaled, under 200 KB each.
- 3D: low-poly models made in code or small glTF files (under 500 KB each, Draco or meshopt compressed), baked lighting where possible.

## Parent pages
Calm and trustworthy rather than playful: the same palette, more white space, system font, real numbers in tables and simple charts. Same 4.5:1 and 13px minimums.
