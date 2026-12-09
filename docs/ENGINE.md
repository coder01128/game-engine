# The learning engine and the game contract

The engine (`packages/engine`) is the part every game shares. If this doc and the code disagree, fix one of them in the same change.

## Words used here
- **Skill:** one thing a child can get better at, such as "add two-digit numbers with regrouping". Each maps to a Common Core standard.
- **Question:** one sum the child answers.
- **Mistake type:** the reason behind a specific wrong answer, such as "forgot to carry". Every wrong choice the engine offers is tagged with one.
- **Attempt:** one answer from a child, right or wrong, with timing.
- **Mastery:** the engine's view of how well a child knows a skill.
- **Session:** one sitting in one game, from start to results screen.

## Types (the contract)
```ts
// ids are stable strings; never rename one once it is in real data
export type SkillId = string;        // e.g. 'add.2d.regroup'
export type MistakeId = string;      // e.g. 'add.no-carry'
export type Op = 'add' | 'sub' | 'mul' | 'div';
export type Grade = 0 | 1 | 2 | 3 | 4 | 5; // 0 = kindergarten

export interface Skill {
  id: SkillId;
  op: Op;
  grade: Grade;                      // the grade where Common Core expects it
  standards: string[];               // e.g. ['2.NBT.B.5']
  title: string;                     // for parents: "Adding two-digit numbers with regrouping"
  kidTitle: string;                  // for children: "Big adding"
  fluencyMs: number;                 // a quick, confident answer takes about this long
  mistakes: MistakeId[];             // mistake types this skill's wrong answers can show
  lesson: string;                    // id of the default Teach Me lesson for this skill
  working: Working['kind'];          // how the engine works this skill's sums out (see "The working-out")
  generate(rng: Rng): Operands;      // pure; see CURRICULUM.md for each skill's ranges
}

export interface Operands { op: Op; a: number; b: number }  // division: a ÷ b

export interface Question {
  id: string;                        // unique within a session
  skill: SkillId;
  op: Op; a: number; b: number;
  answer: number;
  text: string;                      // '38 + 45'
  choices: Choice[];                 // always 4, shuffled; exactly one correct
  isRetest: boolean;                 // brought back after an earlier miss
}

export interface Choice { value: number; correct: boolean; mistake?: MistakeId }

export interface Attempt {
  sessionId: string;
  questionId: string;
  skill: SkillId;
  a: number; b: number; op: Op;
  given: number | null;              // null = timed out or skipped
  correct: boolean;
  mistake?: MistakeId;               // set when the wrong answer matches a known mistake
  ms: number;                        // time from question shown to answer
  game: string;                      // 'racing'
  mode: 'solo' | 'race';
  afterTeachMe: boolean;             // answered after a Teach Me lesson on this skill in this session
  at: string;                        // ISO time, passed in by the host
}
```

## The working-out
The engine doesn't only know the answer; it knows **how a child gets there**, step by step. This is what Teach Me shows (`TEACH-ME.md`), and because the same code also produces the wrong answers, a lesson can never disagree with the sum it explains.

```ts
work(q: Operands): Working                        // the correct method, step by step
workMistake(q: Operands, m: MistakeId): Working   // the same method, done the way that mistake does it

export type Working =
  | { kind: 'make-ten'; a: number; b: number; toTen: number; rest: number }        // 8 + 5 = 8 + 2 + 3
  | { kind: 'count'; start: number; hops: number; dir: 1 | -1 }                    // number line
  | { kind: 'column-add'; columns: AddColumn[] }
  | { kind: 'column-sub'; columns: SubColumn[] }
  | { kind: 'array'; rows: number; cols: number }                                  // 7 × 8 as 7 rows of 8
  | { kind: 'groups'; total: number; groups: number; each: number }               // 56 ÷ 8
  | { kind: 'times-tens'; a: number; tens: number }                                // 6 × 40 = 6 × 4 tens
  | { kind: 'long-mult'; rows: PartialProduct[]; total: number }                   // area model and written rows
  | { kind: 'short-div'; steps: DivStep[]; quotient: number };

interface AddColumn { place: number; top: number; bottom: number; carryIn: number; total: number; write: number; carryOut: number }
interface SubColumn { place: number; top: number; bottom: number; borrowed: boolean; lentFrom: boolean; topAfter: number; write: number }
interface PartialProduct { digit: number; place: number; product: number; shifted: boolean }
interface DivStep { place: number; bring: number; times: number; remainder: number }
```
- Every `Working` has a result. Tests check that `work(q)` always gives the right answer and that `workMistake(q, m)` always gives the same number the mistake rule offered as a wrong choice. That's the guarantee that lessons are correct.
- The wrong-answer rules in `CURRICULUM.md` are implemented *as* `workMistake`: the wrong choice is the result of the faulty working-out, so there is one source for both. `near-miss` has no working-out; a near miss gets the skill's default lesson, shown with `work()` only.
- `workMistake` marks the step where it goes wrong (for example the tens column where the carry was dropped), so a lesson can point at exactly that step.
- Each skill in the engine's skill table names its `Working` kind (the `working` field on `Skill`).

## Choosing what to ask
`createSession({ skills, rng, now, history, options })` returns a `Session`.
- `skills`: what the child picked (one grade and one operation give a list of skills from `CURRICULUM.md`).
- `history`: the child's earlier attempts and mastery from the `ProgressStore`, so a new session knows what to retest.
- `session.next(): Question` picks in this order:
  1. a **retest** that is due (a question missed 3 to 6 questions ago in this session, or one due from an earlier day);
  2. otherwise the skill in the picked set with the **lowest mastery** that isn't secure, 60% of the time;
  3. otherwise a random skill from the set, so practice stays mixed.
- Never the same fact twice in a row; never a fact already on screen. a + b and b + a count as the same fact, and so do a × b and b × a.
- Retests are the same numbers, not a similar sum, so the child can show they've fixed that exact one.

## Wrong answers
- Exactly three wrong choices, each a positive whole number, all different, none equal to the answer.
- Each skill lists the mistake types it can show, in order of how common they are (`CURRICULUM.md`). The engine computes the wrong answer each mistake would give for these numbers, keeps the ones that are valid and different, and fills any gaps with near misses (±1, ±2, ±10) tagged `near-miss`.
- How many wrong choices are below the correct answer is random, so its position among the four, smallest to largest, gives nothing away. (An earlier game found that pairing ±1 made the answer always the middle number.)
- Games that use a typed answer instead of choices still get `mistake` tagging: the engine checks the typed number against each mistake rule.

## Answering
```ts
session.answer(questionId, given, ms): AnswerResult

interface AnswerResult {
  correct: boolean;
  answer: number;
  mistake?: MistakeId;
  streak: number;                     // correct in a row this session
  teachMe?: { lesson: string; mistake?: MistakeId; reason: 'two-misses' | 'same-mistake-twice' };
  mastery: { skill: SkillId; before: MasteryLevel; after: MasteryLevel };
}
```
Points, speed boosts and crashes are the game's business, not the engine's. The engine only says right or wrong, why, and what to do next.

## When Teach Me is due
`teachMe` is set on a result when either:
- the child has missed **two questions of the same skill** in this session since the last lesson on it, or
- the child has made **the same mistake type twice** in this session (even across skills).

Then the lesson is the one for that mistake if there is one, else the skill's default. After a lesson the engine puts the missed questions back in the retest queue, 2 to 4 questions later. It won't offer the same lesson again in the same session; the third miss brings an easier skill (the prerequisite in `CURRICULUM.md`) into the mix instead.

## Mastery
**Attempts are the record; mastery is worked out from them.** A child's mastery of a skill is a pure function, `deriveMastery(attempts, baseline, now)`, of their answers on that skill. It's never edited by hand or stored as the only copy (DEC-011). So if the thresholds below are tuned later, everyone's levels are recalculated from what they actually answered and no history is lost.

Simple and explainable to a parent:

| Level | Meaning | How it's reached |
|---|---|---|
| `new` | Not tried | — |
| `learning` | Getting some right | Any attempt |
| `practising` | Mostly right | At least 70% of the last 10 right |
| `secure` | Right and quick | At least 90% of the last 10 right, and the median time of the right ones under `fluencyMs` |
| `mastered` | Still secure after a break | Secure again on a later day, at least 3 days after first becoming secure |

- A level only drops by one step at a time, and only after 3 misses in the last 5.
- Secure and mastered skills come back for review after 1, 3, 7, 21 and 60 days. A miss on review moves it down a level and resets the review spacing.
- All thresholds live in one `MASTERY` constant with a `MASTERY_VERSION` number. Any change bumps the version and is a line in `DECISIONS.md`.
- The saved mastery rows are a **cache** with the version that made them. When the app loads a child whose cache has an older version, it recalculates from their attempts.
- Attempts older than the retention limit (`PRIVACY.md`) are deleted. Before they go, each skill's level and dates at that point are kept as a small **baseline** row, and later calculations start from it. A skill the child hasn't touched for over a year starts from its baseline, then their new answers.

## The game contract
Every game exports one function:
```ts
export function mount(container: HTMLElement, host: GameHost): Game;

export interface Game {
  start(options: { mode: 'solo' | 'race'; seed: number }): void;
  pause(): void;                     // stop the loop, timers and sound; keep state
  resume(): void;
  resize(width: number, height: number, dpr: number): void;
  destroy(): void;                   // free GPU memory, listeners, audio
}

export interface GameHost {
  readonly skillsLabel: string;      // 'Grade 2 · Adding'
  readonly settings: { sound: boolean; reducedMotion: boolean; answerInput: 'choices' | 'keypad' };
  nextQuestion(): Question;
  answer(questionId: string, given: number | null, ms: number): AnswerResult;
  showAnswerPad?(question: Question): Promise<number>; // shared DOM pad, for games without their own way of answering
  teachMeButton(visible: boolean): void;
  sfx: { correct(): void; wrong(): void; tick(): void; win(): void };
  finish(summary: { score: number; extra?: Record<string, number | string> }): void;
  race?: RaceLink;                   // present only in multiplayer races (MULTIPLAYER.md)
}
```
- The game never stores progress, never opens Teach Me itself, never reads the URL or storage.
- `seed` makes everything random in the game repeatable, which matters for races (everyone gets the same questions in the same order) and for tests.

## Events (for the parent dashboard and tests)
The session emits: `question-shown`, `answered`, `teach-me-opened`, `teach-me-finished`, `mastery-changed`, `session-finished`. The `ProgressStore` listens and saves. Tests listen to check behaviour.

## Testing the engine
- Every skill: 5,000 generated questions stay in range, answers are whole and positive, choices are valid and different.
- Every mistake rule: hand-written examples (38 + 45 forgetting to carry gives 73; 52 − 27 taking smaller from larger gives 35).
- Answer position among choices is spread evenly across many questions.
- Retests come back 3 to 6 questions later; a + b and b + a never both on screen.
- Working-out: for 5,000 random sums per skill, `work()` gives the answer and `workMistake()` gives exactly the wrong choice each mistake rule makes.
- Mastery: recalculating from the same attempts always gives the same levels; changing `MASTERY_VERSION` triggers a recalculation.
- Mastery: scripted attempt histories give the expected levels, including drops and reviews.
- Sessions are repeatable: the same seed and inputs give the same questions.
