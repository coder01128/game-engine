// Renders every lesson's lines for 1,000 random sums and checks them against the working-out.
// Run from the demo folder:  node tests\lessons.test.js
'use strict';
const path = require('path');
const assert = require('assert');

for (const f of ['working.js', 'lessons.js']) require(path.join(__dirname, '..', 'js', f));
const TM = globalThis.TM;

let checked = 0;
const failures = [];

function checkText(where, text) {
  assert.ok(typeof text === 'string' && text.trim().length > 0, `${where}: empty text`);
  assert.ok(!/undefined|NaN|null|\{|\}/.test(text), `${where}: bad text "${text}"`);
}

function checkChoices(where, part) {
  assert.strictEqual(part.choices.length, 3, `${where}: needs 3 choices`);
  assert.strictEqual(new Set(part.choices).size, 3, `${where}: choices repeat ${part.choices}`);
  assert.ok(part.choices.includes(part.answer), `${where}: answer missing from choices`);
  assert.ok(part.choices.every((c) => Number.isInteger(c) && c > 0), `${where}: bad choice ${part.choices}`);
}

function checkArithmetic(w) {
  if (w.kind === 'add2') {
    const [o, t] = w.columns;
    assert.strictEqual(t.digit * 10 + o.digit, w.a + w.b, 'add columns');
    assert.strictEqual(o.carryOut, 1, 'add lesson sums must carry');
  } else if (w.kind === 'sub2') {
    const [o, t] = w.columns;
    assert.strictEqual(t.digit * 10 + o.digit, w.a - w.b, 'sub columns');
    assert.strictEqual(o.borrowIn, 1, 'sub lesson sums must borrow');
    assert.ok(o.digit >= 0 && t.digit >= 1, 'sub digits');
  } else if (w.kind === 'mul') {
    assert.strictEqual(w.anchor + w.rest, w.rows * w.cols, 'mul split');
  } else if (w.kind === 'make10') {
    assert.strictEqual(w.a + w.need, 10, 'make ten');
    assert.ok(w.rest >= 1, 'make ten leaves some over');
    assert.strictEqual(10 + w.rest, w.answer, 'make ten answer');
  }
}

function checkBuilt(where, built) {
  checkText(`${where} spot`, built.spot.text);
  assert.notStrictEqual(built.spot.given, built.show.work.answer, `${where}: the mistake gives the right answer`);
  assert.ok(built.spot.text.includes(String(built.spot.given)), `${where}: spot line misses the child's answer`);
  built.show.steps.forEach((s, i) => checkText(`${where} show ${i}`, s.say));
  assert.ok(built.show.steps[built.show.steps.length - 1].say.replace(/[.!]$/, '').endsWith(String(built.show.work.answer)), `${where}: last step must give the answer`);
  checkText(`${where} end`, built.show.end);
  checkArithmetic(built.show.work);
  checkArithmetic(built.tryOne.work);
  checkArithmetic(built.own.work);
  built.tryOne.steps.forEach((s, i) => checkText(`${where} try ${i}`, s.say));
  assert.ok(built.tryOne.preDone < built.tryOne.steps.length - 1, `${where}: try-one must leave work to do`);
  checkChoices(`${where} try`, built.tryOne);
  checkChoices(`${where} own`, built.own);
  // Text has to fit the overlay at 320px wide: no single word longer than about 14 characters.
  const long = [built.spot.text, ...built.show.steps.map((s) => s.say)].join(' ').split(/\s+/).find((w) => w.length > 14);
  assert.ok(!long, `${where}: word too long to wrap at 320px: ${long}`);
}

for (const lesson of TM.lessons) {
  try {
    checkBuilt(`${lesson.id} preset`, TM.buildLesson(lesson, lesson.preset));
    checked++;
  } catch (e) {
    failures.push(e.message);
  }
  const rng = TM.makeRng(12345);
  for (let i = 0; i < 1000; i++) {
    const sums = TM.randomSums(lesson, rng);
    try {
      checkBuilt(`${lesson.id} ${JSON.stringify(sums.spot)}`, TM.buildLesson(lesson, sums));
      checked++;
    } catch (e) {
      failures.push(e.message);
      if (failures.length > 20) break;
    }
  }
}

// The four example mistakes the prototype opens with.
const expected = { 'lesson.add.make-ten': 12, 'lesson.add.no-carry': 73, 'lesson.sub.borrow': 35, 'lesson.mul.array': 48 };
for (const [id, given] of Object.entries(expected)) {
  const lesson = TM.lessonById(id);
  const got = TM.buildLesson(lesson, lesson.preset).spot.given;
  if (got !== given) failures.push(`${id}: expected the child's answer ${given}, got ${got}`);
}

if (failures.length) {
  console.log(failures.slice(0, 20).join('\n'));
  console.log(`FAIL (${failures.length} problems, ${checked} lessons checked)`);
  process.exit(1);
}
console.log(`${checked} lessons checked`);
console.log('PASS');
