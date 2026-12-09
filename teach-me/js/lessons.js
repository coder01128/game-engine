// The four M2 lessons as data (docs/TEACH-ME.md, "How lessons are built").
// A lesson picks a model, the steps to show and short lines with slots. Every slot is
// filled from the working-out, so one lesson covers every sum of its kind.
(function (root) {
  'use strict';
  const TM = root.TM || (root.TM = {});

  TM.fill = function fill(template, slots) {
    return template.replace(/\{(\w+)\}/g, (_, key) => {
      const v = slots[key];
      if (v === undefined || v === null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) {
        throw new Error('Empty slot {' + key + '} in "' + template + '"');
      }
      return String(v);
    });
  };

  function addSlots(w) {
    const [o, t] = w.columns;
    return {
      a: w.a, b: w.b, answer: w.answer,
      onesTop: o.top, onesBottom: o.bottom, onesTotal: o.total,
      tensTop: t.top, tensBottom: t.bottom, tensTotal: t.total,
    };
  }

  function subSlots(w) {
    const [o, t] = w.columns;
    return {
      a: w.a, b: w.b, answer: w.answer,
      onesTop: o.top, onesBottom: o.bottom, onesAfter: o.topAfter, onesDigit: o.digit,
      tensAfter: t.topAfter, tensBottom: t.bottom, tensDigit: t.digit,
    };
  }

  function mulSlots(w) {
    return {
      rows: w.rows, cols: w.cols, answer: w.answer,
      anchorRows: w.anchorRows, anchor: w.anchor, restRows: w.restRows, rest: w.rest,
      rowWord: w.restRows === 1 ? 'row' : 'rows',
    };
  }

  function tenSlots(w) {
    return { a: w.a, b: w.b, answer: w.answer, need: w.need, rest: w.rest };
  }

  function uniqueChoices(answer, candidates) {
    const out = [answer];
    for (const c of candidates) {
      if (out.length === 3) break;
      if (c > 0 && Number.isInteger(c) && !out.includes(c)) out.push(c);
    }
    for (let d = 1; out.length < 3; d++) {
      if (!out.includes(answer + d)) out.push(answer + d);
    }
    return out;
  }

  TM.lessons = [
    {
      id: 'lesson.add.make-ten',
      label: 'Make ten',
      op: 'add',
      kind: 'make10',
      model: 'ten-frame',
      mistake: 'add.counted-start',
      preset: { spot: { a: 8, b: 5 }, tryOne: { a: 9, b: 4 }, own: { a: 7, b: 6 } },
      slots: tenSlots,
      spot: '{a} + {b}. You wrote {given}. Let’s make a ten.',
      show: [
        { phase: 'start', say: '{a} + {b}' },
        { phase: 'need', say: '{a} needs {need} more to make 10.' },
        { phase: 'moved', say: 'Move {need} over.' },
        { phase: 'done', say: '10 and {rest} make {answer}.' },
      ],
      end: '{a} + {b} = {answer}',
      tryOne: { preDone: 1 },
      choices: (w) => uniqueChoices(w.answer, [w.answer - 1, w.answer + 1]),
    },
    {
      id: 'lesson.add.no-carry',
      label: 'Carry',
      op: 'add',
      kind: 'add2',
      model: 'base-ten',
      mistake: 'add.no-carry',
      preset: { spot: { a: 38, b: 45 }, tryOne: { a: 27, b: 46 }, own: { a: 56, b: 29 } },
      slots: addSlots,
      spot: '{a} + {b}. You wrote {given}. Let’s look at the {wrongPlace}.',
      show: [
        { phase: 'start', say: 'Here are {a} and {b} in tens and ones.' },
        { phase: 'ones', say: '{onesTop} + {onesBottom} = {onesTotal} ones! Ten of them make one ten. Carry it over.' },
        { phase: 'tens', say: 'Don’t forget the one we carried: {tensTop} + {tensBottom} + 1 = {tensTotal} tens.' },
        { phase: 'done', say: '{a} + {b} = {answer}' },
      ],
      end: '{a} + {b} = {answer}',
      tryOne: { preDone: 1 },
      choices: (w, mistaken) => uniqueChoices(w.answer, [mistaken.given, w.answer + 10, w.answer - 10]),
    },
    {
      id: 'lesson.sub.borrow',
      label: 'Borrow',
      op: 'sub',
      kind: 'sub2',
      model: 'base-ten',
      mistake: 'sub.smaller-from-larger',
      preset: { spot: { a: 52, b: 27 }, tryOne: { a: 63, b: 28 }, own: { a: 71, b: 36 } },
      slots: subSlots,
      spot: '{a} − {b}. You wrote {given}. Let’s look at the {wrongPlace}.',
      show: [
        { phase: 'start', say: 'Here is {a}. We take away {b}.' },
        { phase: 'borrow', say: '{onesTop} − {onesBottom}? Not enough ones. Break one ten into 10 ones.' },
        { phase: 'ones', say: '{onesAfter} − {onesBottom} = {onesDigit} ones.' },
        { phase: 'tens', say: '{tensAfter} − {tensBottom} = {tensDigit} tens.' },
        { phase: 'done', say: '{a} − {b} = {answer}' },
      ],
      end: '{a} − {b} = {answer}',
      tryOne: { preDone: 2 },
      choices: (w, mistaken) => uniqueChoices(w.answer, [mistaken.given, w.answer + 10, w.answer - 10]),
    },
    {
      id: 'lesson.mul.array',
      label: 'Times',
      op: 'mul',
      kind: 'mul',
      model: 'array',
      mistake: 'mul.neighbour-fact',
      preset: { spot: { a: 7, b: 6 }, tryOne: { a: 7, b: 4 }, own: { a: 8, b: 3 } },
      slots: mulSlots,
      spot: '{rows} × {cols}. You wrote {given}. Let’s count the rows.',
      show: [
        { phase: 'start', say: '{rows} × {cols} means {rows} rows of {cols}.' },
        { phase: 'anchor', say: '{anchorRows} rows of {cols} is {anchor}.' },
        { phase: 'rest', say: '{restRows} more {rowWord} is {rest}. {anchor} + {rest} = {answer}.' },
        { phase: 'ghost', say: '{given} is one more row: {neighbourRows} × {cols}.', onlyForMistake: true },
        { phase: 'done', say: '{rows} × {cols} = {answer}' },
      ],
      end: '{rows} × {cols} = {answer}',
      tryOne: { preDone: 1 },
      choices: (w, mistaken) => uniqueChoices(w.answer, [mistaken.given, (w.rows - 1) * w.cols, w.answer + 1]),
    },
  ];

  TM.lessonById = function lessonById(id) {
    const lesson = TM.lessons.find((l) => l.id === id);
    if (!lesson) throw new Error('Unknown lesson: ' + id);
    return lesson;
  };

  function toSum(lesson, pair) {
    return { kind: lesson.kind, a: pair.a, b: pair.b };
  }

  // Everything one lesson needs for one sum: the working, the child's mistake, the lines.
  TM.buildLesson = function buildLesson(lesson, sums) {
    const spotSum = toSum(lesson, sums.spot);
    const mistaken = TM.workMistake(spotSum, lesson.mistake);
    const spotSlots = { ...lesson.slots(mistaken), given: mistaken.given, wrongPlace: mistaken.wrongPlace, neighbourRows: mistaken.neighbourRows };

    const showSteps = lesson.show
      .map((step) => ({ phase: step.phase, say: TM.fill(step.say, spotSlots) }));

    const tryW = TM.work(toSum(lesson, sums.tryOne));
    const tryMistaken = TM.workMistake(toSum(lesson, sums.tryOne), lesson.mistake);
    const trySteps = lesson.show
      .filter((step) => !step.onlyForMistake)
      .map((step) => ({ phase: step.phase, say: TM.fill(step.say, lesson.slots(tryW)) }));

    const ownW = TM.work(toSum(lesson, sums.own));
    const ownMistaken = TM.workMistake(toSum(lesson, sums.own), lesson.mistake);

    return {
      lesson,
      spot: { work: mistaken, text: TM.fill(lesson.spot, spotSlots), given: mistaken.given },
      show: { work: mistaken, steps: showSteps, end: TM.fill(lesson.end, spotSlots) },
      tryOne: {
        work: tryW,
        steps: trySteps,
        preDone: lesson.tryOne.preDone,
        question: TM.fill(lesson.end, lesson.slots(tryW)).replace(/=.*$/, '='),
        answer: tryW.answer,
        choices: lesson.choices(tryW, tryMistaken),
        end: TM.fill(lesson.end, lesson.slots(tryW)),
      },
      own: {
        work: ownW,
        question: TM.fill(lesson.end, lesson.slots(ownW)).replace(/=.*$/, '='),
        answer: ownW.answer,
        choices: lesson.choices(ownW, ownMistaken),
        end: TM.fill(lesson.end, lesson.slots(ownW)),
      },
    };
  };

  // Three different sums of the lesson's kind: the missed one, one to try, one alone.
  TM.randomSums = function randomSums(lesson, rng) {
    const picked = [];
    while (picked.length < 3) {
      const s = TM.randomSum(lesson.kind, rng);
      if (!picked.some((p) => p.a === s.a && p.b === s.b)) picked.push(s);
    }
    return {
      spot: { a: picked[0].a, b: picked[0].b },
      tryOne: { a: picked[1].a, b: picked[1].b },
      own: { a: picked[2].a, b: picked[2].b },
    };
  };

})(typeof window !== 'undefined' ? window : globalThis);
