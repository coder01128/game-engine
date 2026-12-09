# Curriculum: skills, ranges and mistake types

US Common Core State Standards for Mathematics, grades K–5, operations only (DEC-002). Standard codes checked against thecorestandards.org on 2026-12-08. Some US states use their own versions of these standards; the codes are a shared reference point, not a promise of alignment to every state.

Number ranges and timing targets below are **starting values** for Brad and a teacher to review. Change them in the engine's skill table and note the change in `DECISIONS.md`.

## Skills at launch

The id pattern is `op.grade.what`. Ids never change once real children's data uses them.

### Kindergarten
| Id | Standard | What | Numbers | Target |
|---|---|---|---|---|
| `add.k.within5` | K.OA.A.5 | Add within 5 | a, b ≥ 1, sum ≤ 5 | 4 s |
| `sub.k.within5` | K.OA.A.5 | Subtract within 5 | a ≤ 5, answer ≥ 1 | 4 s |

### Grade 1
| Id | Standard | What | Numbers | Target |
|---|---|---|---|---|
| `add.1.within10` | 1.OA.C.6 | Add within 10 (fluency) | sum ≤ 10 | 3 s |
| `sub.1.within10` | 1.OA.C.6 | Subtract within 10 (fluency) | a ≤ 10 | 3 s |
| `add.1.within20` | 1.OA.C.6 | Add within 20 (making ten) | one-digit + one-digit, sum 11–20 | 5 s |
| `sub.1.within20` | 1.OA.C.6 | Subtract within 20 | a 11–20, b ≤ 9 | 5 s |
| `add.1.tens` | 1.NBT.C.4 | Two-digit plus one-digit, or plus a multiple of 10 | sum ≤ 100 | 6 s |
| `sub.1.tens` | 1.NBT.C.6 | Subtract multiples of 10 | 10–90 minus 10–90, answer ≥ 10 | 5 s |

### Grade 2
| Id | Standard | What | Numbers | Target |
|---|---|---|---|---|
| `add.2.facts20` | 2.OA.B.2 | Add within 20 from memory | as `add.1.within20` | 2.5 s |
| `sub.2.facts20` | 2.OA.B.2 | Subtract within 20 from memory | as `sub.1.within20` | 2.5 s |
| `add.2.2d` | 2.NBT.B.5 | Two-digit adding, no regrouping | no column sum ≥ 10, sum ≤ 99 | 6 s |
| `add.2.2d-regroup` | 2.NBT.B.5 | Two-digit adding with regrouping | ones sum ≥ 10, sum ≤ 99 | 8 s |
| `sub.2.2d` | 2.NBT.B.5 | Two-digit subtracting, no regrouping | every top digit ≥ bottom digit | 6 s |
| `sub.2.2d-regroup` | 2.NBT.B.5 | Two-digit subtracting with regrouping | top ones digit < bottom ones digit | 8 s |
| `add.2.3d` | 2.NBT.B.7 | Adding within 1000 | three-digit + two- or three-digit, sum ≤ 999 | 15 s |
| `sub.2.3d` | 2.NBT.B.7 | Subtracting within 1000 | three-digit minus two- or three-digit | 15 s |

Common Core has no × or ÷ signs before grade 3 (grade 2 only builds towards them with arrays and repeated adding, 2.OA.C.3–4). Repeated-adding questions need a different question shape and come after launch.

### Grade 3
| Id | Standard | What | Numbers | Target |
|---|---|---|---|---|
| `mul.3.easy` | 3.OA.C.7 | Times tables 2, 5, 10 | one factor 2, 5 or 10; other 1–10 | 3 s |
| `mul.3.mid` | 3.OA.C.7 | Times tables 3, 4 | one factor 3 or 4; other 1–10 | 3.5 s |
| `mul.3.hard` | 3.OA.C.7 | Times tables 6–9 | both factors 6–9 | 4 s |
| `div.3.easy` | 3.OA.C.7 | Dividing by 2, 5, 10 | the `mul.3.easy` facts backwards | 3.5 s |
| `div.3.mid` | 3.OA.C.7 | Dividing by 3, 4 | the `mul.3.mid` facts backwards | 4 s |
| `div.3.hard` | 3.OA.C.7 | Dividing by 6–9 | the `mul.3.hard` facts backwards | 4.5 s |
| `mul.3.tens` | 3.NBT.A.3 | One-digit × multiple of 10 | 2–9 × 10–90 | 5 s |
| `add.3.3d` | 3.NBT.A.2 | Adding within 1000 (fluency) | three-digit + three-digit, sum ≤ 999 | 12 s |
| `sub.3.3d` | 3.NBT.A.2 | Subtracting within 1000, including across a zero (403 − 128) | three-digit minus three-digit | 12 s |

### Grade 4
| Id | Standard | What | Numbers | Target |
|---|---|---|---|---|
| `add.4.multi` | 4.NBT.B.4 | Multi-digit adding | four-digit + three- or four-digit | 20 s |
| `sub.4.multi` | 4.NBT.B.4 | Multi-digit subtracting | four-digit minus three- or four-digit | 20 s |
| `mul.4.by1` | 4.NBT.B.5 | Two- to four-digit × one-digit | 12–9,999 × 2–9 | 20 s |
| `mul.4.2x2` | 4.NBT.B.5 | Two-digit × two-digit | 11–99 × 11–99 | 30 s |
| `div.4.by1` | 4.NBT.B.6 | Dividing by one digit, whole answers | up to four-digit ÷ 2–9, no remainder | 25 s |

Grade 4 Common Core also expects answers with remainders (4.NBT.B.6). That needs a two-part answer ("37 r 2") and comes after launch.

### Grade 5
| Id | Standard | What | Numbers | Target |
|---|---|---|---|---|
| `mul.5.multi` | 5.NBT.B.5 | Multi-digit multiplying | three-digit × two-digit | 40 s |
| `div.5.by2` | 5.NBT.B.6 | Dividing by two digits, whole answers | up to four-digit ÷ 11–99, no remainder | 40 s |

Grades 4–5 questions are slow to work out in the head. Games must give these skills time (the racing game slows the track down, see its brief), or offer them only in calm modes.

## Prerequisites (used when a child keeps missing a skill)
`add.k.within5 → add.1.within10 → add.1.within20 → add.2.facts20 → add.2.2d → add.2.2d-regroup → add.2.3d → add.3.3d → add.4.multi`, and the same chain for subtraction.
`mul.3.easy → mul.3.mid → mul.3.hard → mul.3.tens → mul.4.by1 → mul.4.2x2 → mul.5.multi`.
Each `div` skill's prerequisite is its matching `mul` skill; `div.4.by1` needs `div.3.hard`; `div.5.by2` needs `div.4.by1`.

## Mistake types
Each rule turns the numbers into the wrong answer that mistake would give. A rule that gives an invalid number (not positive, equal to the answer, or the same as another choice) is skipped for that question. In the "Order" column, 1 is offered first.

| Id | Child's mistake | Rule | Example | Used by |
|---|---|---|---|---|
| `add.no-carry` | Forgot to carry | add each column and write only its ones digit; the leftmost column is written in full | 38 + 45 → 73; 68 + 45 → 103 | add 2-digit and up |
| `add.column-sums-written` | Wrote each column's total side by side | join the column sums as text | 38 + 45 → 713 | add 2-digit and up |
| `add.place-misaligned` | Added the ones to the tens | a + 10b, when b is one digit | 34 + 5 → 84 | `add.1.tens` |
| `add.counted-start` | Counted the starting number when counting on | sum − 1 | 6 + 3 → 8 | add facts |
| `sub.smaller-from-larger` | Took the smaller digit from the larger in each column | absolute difference per column | 52 − 27 → 35 | sub 2-digit and up |
| `sub.borrow-not-reduced` | Borrowed but didn't reduce the next column | borrow in the column, leave the next top digit as it was | 50 − 27 → 33 | sub 2-digit and up |
| `sub.added` | Added instead of subtracting | a + b | 12 − 5 → 17 | sub facts |
| `sub.counted-start` | Counted the starting number when counting back | difference + 1 | 9 − 3 → 7 | sub facts |
| `mul.neighbour-fact` | Remembered the next fact in the table | a × (b ± 1) or (a ± 1) × b | 7 × 8 → 63 | mul facts |
| `mul.added` | Added instead of multiplying | a + b | 6 × 4 → 10 | mul facts |
| `mul.zero-dropped` | Dropped the zero of the tens | a × (b ÷ 10) | 6 × 40 → 24 | `mul.3.tens` |
| `mul.no-carry` | Forgot to carry when multiplying | multiply each digit by b and write only its ones digit; the leftmost product is written in full | 47 × 3 → 121 | `mul.4.by1` and up |
| `mul.one-partial-product` | Multiplied by the ones digit only | a × (ones digit of b) | 23 × 14 → 92 | `mul.4.2x2` and up |
| `mul.no-placeholder` | Forgot the zero on the second row | a × ones + a × tens, without shifting | 23 × 14 → 115 | `mul.4.2x2` and up |
| `div.neighbour-fact` | Remembered the next fact | answer ± 1 | 56 ÷ 8 → 6 | div facts |
| `div.missing-zero` | Left out a zero in the answer | the answer with its inner zeros removed | 618 ÷ 6 → 13 | `div.4.by1` and up |
| `near-miss` | Close guess or slip | ± 1, ± 2, ± 10, ± 100 | — | every skill, to fill gaps |

Each skill's list of mistake types, in order, is in the engine's skill table. A skill offers its own mistake types first, then `near-miss`.

## Adding a curriculum later (CAPS, UK)
Add a grade mapping file that points the same skill ids at that curriculum's grades and codes. Skills stay the same; only the picker and the parent labels change.
