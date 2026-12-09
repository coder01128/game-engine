# Teach Me

The feature that has to make parents believe the site teaches. Package: `packages/teach-me`.

## What a child sees
1. **Spot it.** One line naming the mistake kindly, with their own sum: "38 + 45. You wrote 73. Let's look at the ones."
2. **Show it.** A 20–40 second picture walk-through of *their* sum (not a different example), built from the engine's working-out and drawn with the visual model for that skill. Big, bright, step by step. The child taps "Next" through the steps; nothing moves on by itself.
3. **Try one.** A new sum of the same kind, with the same model on screen and the first step done for them.
4. **On your own.** One more sum, model hidden, answered normally.
5. **Back to the game.** The missed sum comes back in the game 2 to 4 questions later (the engine schedules it).

The whole lesson stays under about 90 seconds. A child can close it at any time with a clear "Back to the game" button; that counts as `teach-me-finished` with `completed: false`.

## When it opens
- By itself: after two misses on the same skill, or the same mistake twice, in one session (DEC-009, `ENGINE.md`).
- By the child: the Teach Me button is always visible during practice, on the current question's skill.
- In races: never during the race. The results screen offers "Teach me what I missed".
- At most once per skill per session by itself; the button still works.

## Visual models
Built as DOM + SVG in the overlay so they work over any game. Each is a component that takes numbers and a step.

| Model | Used for | Shows |
|---|---|---|
| `ten-frame` | K–1 adding and subtracting within 20 | dots in two frames of ten; making ten |
| `number-line` | counting on and back, ±10 | hops along a line |
| `base-ten` | two- and three-digit adding and subtracting, carrying and borrowing | hundreds flats, tens rods, ones cubes in place-value columns; ten ones bundle into a rod |
| `column` | the written method once base-ten is understood | the sum in columns, carried digits above, crossed-out borrowed digits |
| `array` | times tables | rows × columns of dots; the neighbour fact is one more row |
| `groups` | division | sharing dots into equal groups |
| `area` | two-digit × two-digit | a rectangle split into tens and ones parts (the partial products) |

## How lessons are built
A lesson is **the engine's working-out of the child's own sum, drawn by a visual model, with a few lines of wording**. Nobody writes the steps of a sum by hand, so they can't be wrong, and one lesson covers every sum of its kind.

1. **The engine supplies the steps.** `work(sum)` gives the correct method step by step; `workMistake(sum, mistake)` gives the child's way of doing it, with the step where it went wrong marked (`ENGINE.md`, "The working-out").
2. **The visual model draws the steps.** Each model knows how to show each kind of step: `base-ten` turns an `AddColumn` with `carryOut` into ten cubes bundling into a rod; `array` turns rows × columns into dots. Models live in `packages/teach-me/src/models/`.
3. **The lesson only adds wording and order.** It says which model, which steps to show, and short lines with slots filled from the working-out.

```ts
export const addNoCarry: Lesson = {
  id: 'lesson.add.no-carry',
  mistakes: ['add.no-carry', 'add.column-sums-written'],
  model: 'base-ten',
  spot: 'You wrote {given}. Let’s look at the {wrongPlace}.',      // uses workMistake: the step that went wrong
  show: {
    each: 'column',                                                   // one screen per AddColumn, right to left
    say: {
      default: '{top} + {bottom} = {total} {placeName}.',
      carry: '{total} {placeName}! Ten of them make one {nextPlaceName}. Carry it over.',   // when carryOut > 0
      carried: 'Don’t forget the one we carried: {top} + {bottom} + 1 = {total}.',          // when carryIn > 0
    },
    end: '{a} + {b} = {answer}',
  },
  tryOne: { preDone: 1 },                                            // a new sum, first column done for them
};
```
- Slots (`{top}`, `{placeName}`, `{wrongPlace}`, …) come only from the `Working` and the question, never typed in by hand.
- A test renders every lesson for 1,000 random sums of each skill it covers and fails on an empty slot, `undefined`, a wrong number, or text that overflows the overlay at 320px wide.

### Writing new lessons
- Use AI to draft lessons if it helps, **while writing them, never while a child plays**. A person checks every line, and the tests above must pass. Live AI explanations could get the math wrong in front of a child, and would send children's answers to another company, which under the updated US children's privacy rule needs its own separate parental consent.
- Words are short, plain US English for 6-to-10-year-olds.

### Reading aloud (deferred)
Kindergarten and grade 1 children mostly can't read yet, so their lessons will need a voice. This is postponed (DEC-015). Until it's decided, keep lessons for those grades almost word-free: pictures, numbers and short labels, with the model doing the explaining.

## Lessons to write for launch
One per mistake type in `CURRICULUM.md`, plus one default per skill family:

| Lesson | Covers mistakes | Model |
|---|---|---|
| `lesson.add.make-ten` | `add.counted-start`, near misses on facts within 20 | ten-frame |
| `lesson.add.tens-and-ones` | `add.place-misaligned` | base-ten |
| `lesson.add.no-carry` | `add.no-carry`, `add.column-sums-written` | base-ten, then column |
| `lesson.sub.count-back` | `sub.counted-start`, `sub.added` | number-line |
| `lesson.sub.borrow` | `sub.smaller-from-larger`, `sub.borrow-not-reduced` | base-ten, then column |
| `lesson.mul.array` | `mul.neighbour-fact`, `mul.added` | array |
| `lesson.mul.tens` | `mul.zero-dropped` | base-ten |
| `lesson.mul.carry` | `mul.no-carry` | area, then column |
| `lesson.mul.two-rows` | `mul.one-partial-product`, `mul.no-placeholder` | area |
| `lesson.div.share` | `div.neighbour-fact` | groups |
| `lesson.div.zero` | `div.missing-zero` | base-ten |

## Measuring whether it works
This is the evidence parents see, so it must be honest.
- The engine marks attempts after a lesson with `afterTeachMe: true`.
- For each lesson shown, the parent dashboard compares the child's accuracy on that skill in the 10 attempts before the lesson with the 10 after (across sessions if needed). It shows the numbers, not a made-up percentage, and says "not enough answers yet" until there are 5 on each side.
- Internally, keep a report per lesson: how often it was shown, finished, and followed by improvement. Lessons that don't help get rewritten. No child-level data leaves the database for this; it's counts only.

## Rules for the overlay
- Centred modal over the game, never a sheet from the bottom. The game behind is paused and dimmed.
- Every text at least 18px; buttons at least 56px tall with hover feedback.
- Keyboard: Enter or Space for Next, Esc for Back to the game.
- `prefers-reduced-motion`: steps change without animation.
- Works at 320px wide and in landscape phones (models scale; text never overlaps).
