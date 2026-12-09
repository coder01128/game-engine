// Stand-in for the engine's working-out (docs/ENGINE.md, "The working-out").
// Prototype only: just the four sum kinds the M2 lessons need.
(function (root) {
  'use strict';
  const TM = root.TM || (root.TM = {});

  function placeDigits(n) {
    return { ones: n % 10, tens: Math.floor(n / 10) % 10 };
  }

  function workAdd(a, b) {
    const x = placeDigits(a);
    const y = placeDigits(b);
    const onesTotal = x.ones + y.ones;
    const carry = onesTotal >= 10 ? 1 : 0;
    const tensTotal = x.tens + y.tens + carry;
    return {
      kind: 'add2', a, b, answer: a + b,
      columns: [
        { place: 'ones', top: x.ones, bottom: y.ones, carryIn: 0, total: onesTotal, digit: onesTotal % 10, carryOut: carry },
        { place: 'tens', top: x.tens, bottom: y.tens, carryIn: carry, total: tensTotal, digit: tensTotal % 10, carryOut: tensTotal >= 10 ? 1 : 0 },
      ],
    };
  }

  function workSub(a, b) {
    const x = placeDigits(a);
    const y = placeDigits(b);
    const borrow = x.ones < y.ones ? 1 : 0;
    const onesTop = x.ones + 10 * borrow;
    const tensTop = x.tens - borrow;
    return {
      kind: 'sub2', a, b, answer: a - b,
      columns: [
        { place: 'ones', top: x.ones, bottom: y.ones, borrowIn: borrow, topAfter: onesTop, digit: onesTop - y.ones },
        { place: 'tens', top: x.tens, bottom: y.tens, lent: borrow, topAfter: tensTop, digit: tensTop - y.tens },
      ],
    };
  }

  function workMul(rows, cols) {
    const anchorRows = rows > 5 ? 5 : rows;
    return {
      kind: 'mul', rows, cols, answer: rows * cols,
      anchorRows, anchor: anchorRows * cols,
      restRows: rows - anchorRows, rest: (rows - anchorRows) * cols,
    };
  }

  function workMakeTen(a, b) {
    const need = 10 - a;
    return { kind: 'make10', a, b, answer: a + b, need, rest: b - need };
  }

  TM.work = function work(sum) {
    switch (sum.kind) {
      case 'add2': return workAdd(sum.a, sum.b);
      case 'sub2': return workSub(sum.a, sum.b);
      case 'mul': return workMul(sum.a, sum.b);
      case 'make10': return workMakeTen(sum.a, sum.b);
      default: throw new Error('Unknown sum kind: ' + sum.kind);
    }
  };

  // The child's way of doing the sum, with the place where it went wrong.
  TM.workMistake = function workMistake(sum, mistake) {
    const w = TM.work(sum);
    switch (mistake) {
      case 'add.no-carry': {
        const [ones, tens] = w.columns;
        return { ...w, mistake, given: (tens.top + tens.bottom) * 10 + ones.digit, wrongPlace: 'ones' };
      }
      case 'sub.smaller-from-larger': {
        const [ones, tens] = w.columns;
        return { ...w, mistake, given: Math.abs(tens.top - tens.bottom) * 10 + Math.abs(ones.top - ones.bottom), wrongPlace: 'ones' };
      }
      case 'mul.neighbour-fact':
        return { ...w, mistake, given: (w.rows + 1) * w.cols, neighbourRows: w.rows + 1, wrongPlace: 'rows' };
      case 'add.counted-start':
        return { ...w, mistake, given: w.answer - 1, wrongPlace: 'count' };
      default:
        throw new Error('Unknown mistake: ' + mistake);
    }
  };

  // Seeded random numbers so a set of sums can be replayed.
  TM.makeRng = function makeRng(seed) {
    let s = seed >>> 0;
    return function rng() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function between(rng, lo, hi) {
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  // A sum of the kind each lesson teaches: adding always carries, taking away always borrows.
  TM.randomSum = function randomSum(kind, rng) {
    for (;;) {
      if (kind === 'add2') {
        const a = between(rng, 11, 89);
        const b = between(rng, 11, 89);
        if (a % 10 && b % 10 && a % 10 + b % 10 >= 10 && a + b < 100) return { kind, a, b };
      } else if (kind === 'sub2') {
        const a = between(rng, 21, 98);
        const b = between(rng, 11, a - 1);
        const tensLeft = Math.floor(a / 10) - 1 - Math.floor(b / 10);
        if (b % 10 > a % 10 && tensLeft >= 1) return { kind, a, b };
      } else if (kind === 'mul') {
        return { kind, a: between(rng, 6, 9), b: between(rng, 3, 9) };
      } else if (kind === 'make10') {
        const a = between(rng, 6, 9);
        const b = between(rng, 11 - a, 9);
        return { kind, a, b };
      } else {
        throw new Error('Unknown sum kind: ' + kind);
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
