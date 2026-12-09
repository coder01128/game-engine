// Visual models drawn in SVG (docs/TEACH-ME.md, "Visual models").
// Each model is mounted once per sum and then moved between phases, so blocks and dots
// slide from one step to the next instead of the picture being redrawn.
(function (root) {
  'use strict';
  const TM = root.TM || (root.TM = {});
  const SVG = 'http://www.w3.org/2000/svg';

  const C = {
    ink: '#23304A', cream: '#FFF6E3', coral: '#BE3F2B', teal: '#14696A',
    violet: '#46498F', violetLight: '#9A9CD8', gold: '#F6B93B', glow: '#FFE2A0',
  };

  function el(tag, attrs, parent) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }

  function makeSvg(container, w, h, label) {
    const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label, class: 'tm-svg' });
    container.appendChild(svg);
    return svg;
  }

  // Moves a shape to a box. Shapes are unit-sized and placed by CSS transform so the
  // browser can animate the change; strokes keep their width whatever the scale.
  function place(node, box, delayMs) {
    node.style.transitionDelay = (delayMs || 0) + 'ms';
    node.style.transform = `translate(${box.x}px, ${box.y}px) scale(${box.w}, ${box.h})`;
  }

  /* ---------- base-ten blocks with a written column sum beside them ---------- */

  const B = { w: 320, h: 156, top: 44, tensX: 10, onesX: 186, rodW: 15, rodPitch: 18.5, seg: 10, cube: 18, cubePitch: 21.5, perRow: 6 };

  function rodBox(slot, k) {
    return { x: B.tensX + slot * B.rodPitch, y: B.top + k * B.seg, w: B.rodW, h: B.seg };
  }

  function cubeBox(i) {
    return { x: B.onesX + (i % B.perRow) * B.cubePitch, y: B.top + Math.floor(i / B.perRow) * B.cubePitch, w: B.cube, h: B.cube };
  }

  // Unit list for adding: first number teal, second gold.
  function addUnits(w, phase) {
    const [o, t] = w.columns;
    const units = [];
    const ones = [];
    for (let r = 0; r < t.top; r++) for (let k = 0; k < 10; k++) units.push({ id: `a-t${r}-${k}`, fill: C.teal, box: rodBox(r, k) });
    for (let r = 0; r < t.bottom; r++) for (let k = 0; k < 10; k++) units.push({ id: `b-t${r}-${k}`, fill: C.gold, box: rodBox(t.top + r, k) });
    for (let i = 0; i < o.top; i++) ones.push({ id: `a-o${i}`, fill: C.teal });
    for (let i = 0; i < o.bottom; i++) ones.push({ id: `b-o${i}`, fill: C.gold });
    const carried = phase !== 'start' && o.carryOut === 1;
    ones.forEach((u, i) => {
      if (carried && i < 10) units.push({ ...u, box: rodBox(t.top + t.bottom, 9 - i), moving: true });
      else units.push({ ...u, box: cubeBox(carried ? i - 10 : i) });
    });
    return units;
  }

  // Unit list for taking away: one number, coral; taken units fade.
  function subUnits(w, phase) {
    const [o, t] = w.columns;
    const order = ['start', 'borrow', 'ones', 'tens', 'done'];
    const at = order.indexOf(phase);
    const broken = at >= 1 && o.borrowIn === 1;
    const onesTaken = at >= 2;
    const tensTaken = at >= 3;
    const units = [];
    const rodsKept = broken ? t.top - 1 : t.top;
    for (let r = 0; r < t.top; r++) {
      const isBroken = broken && r === t.top - 1;
      const taken = tensTaken && !isBroken && r >= rodsKept - t.bottom;
      for (let k = 0; k < 10; k++) {
        const id = `t${r}-${k}`;
        if (isBroken) units.push({ id, fill: C.coral, box: cubeBox(o.top + k), moving: true, taken: onesTaken && o.top + k >= o.topAfter - o.bottom });
        else units.push({ id, fill: C.coral, box: rodBox(r, k), taken });
      }
    }
    for (let i = 0; i < o.top; i++) {
      units.push({ id: `o${i}`, fill: C.coral, box: cubeBox(i), taken: onesTaken && i >= o.topAfter - o.bottom });
    }
    return units;
  }

  function columnSum(w, phase) {
    const [o, t] = w.columns;
    const isAdd = w.kind === 'add2';
    const order = isAdd ? ['start', 'ones', 'tens', 'done'] : ['start', 'borrow', 'ones', 'tens', 'done'];
    const at = order.indexOf(phase);
    const onesDone = order.indexOf('ones') <= at;
    const tensDone = order.indexOf('tens') <= at;
    const hl = phase === 'ones' || phase === 'borrow' ? 'ones' : phase === 'tens' ? 'tens' : '';
    const borrowShown = !isAdd && at >= 1 && o.borrowIn === 1;
    const cell = (col, text, cls) => `<span class="cs-cell ${cls || ''} ${hl === col ? 'is-hl' : ''}">${text}</span>`;
    const blank = (col) => `<span class="cs-cell cs-blank ${hl === col ? 'is-hl' : ''}"></span>`;
    const marksTens = isAdd ? (onesDone && o.carryOut ? '1' : '') : (borrowShown ? String(t.topAfter) : '');
    const marksOnes = borrowShown ? String(o.topAfter) : '';
    return `
      <div class="colsum" aria-hidden="true">
        <span class="cs-cell cs-op"></span>${cell('tens', marksTens, 'cs-mark')}${cell('ones', marksOnes, 'cs-mark')}
        <span class="cs-cell cs-op"></span>${cell('tens', t.top, borrowShown ? 'is-struck' : '')}${cell('ones', o.top, borrowShown ? 'is-struck' : '')}
        <span class="cs-cell cs-op">${isAdd ? '+' : '−'}</span>${cell('tens', t.bottom)}${cell('ones', o.bottom)}
        <span class="cs-rule"></span>
        <span class="cs-cell cs-op"></span>${tensDone ? cell('tens', t.digit, 'cs-answer') : blank('tens')}${onesDone ? cell('ones', o.digit, 'cs-answer') : blank('ones')}
      </div>`;
  }

  function mountBaseTen(container, w) {
    container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'bt-wrap';
    container.appendChild(wrap);
    const svg = makeSvg(wrap, B.w, B.h, w.kind === 'add2' ? `${w.a} plus ${w.b} in tens and ones` : `${w.a} minus ${w.b} in tens and ones`);
    const hlTens = el('rect', { x: 2, y: 2, width: 176, height: B.h - 4, rx: 14, class: 'bt-col' }, svg);
    const hlOnes = el('rect', { x: 180, y: 2, width: 138, height: B.h - 4, rx: 14, class: 'bt-col' }, svg);
    el('text', { x: 90, y: 33, class: 'bt-head', 'text-anchor': 'middle' }, svg).textContent = 'tens';
    el('text', { x: 249, y: 33, class: 'bt-head', 'text-anchor': 'middle' }, svg).textContent = 'ones';
    const layer = el('g', {}, svg);
    const sumBox = document.createElement('div');
    sumBox.className = 'bt-sum';
    wrap.appendChild(sumBox);
    const nodes = new Map();

    function set(phase) {
      const units = w.kind === 'add2' ? addUnits(w, phase) : subUnits(w, phase);
      let moved = 0;
      for (const u of units) {
        let node = nodes.get(u.id);
        if (!node) {
          node = el('rect', { width: 1, height: 1, class: 'unit', 'vector-effect': 'non-scaling-stroke' }, layer);
          nodes.set(u.id, node);
          place(node, u.box, 0);
        } else {
          const before = node.style.transform;
          place(node, u.box, 0);
          if (node.style.transform !== before) place(node, u.box, (moved++) * 45);
        }
        node.setAttribute('fill', u.fill);
        node.classList.toggle('is-taken', !!u.taken);
      }
      const hl = phase === 'ones' || phase === 'borrow' ? 'ones' : phase === 'tens' ? 'tens' : '';
      hlTens.classList.toggle('is-hl', hl === 'tens');
      hlOnes.classList.toggle('is-hl', hl === 'ones');
      sumBox.innerHTML = columnSum(w, phase);
    }
    return { set };
  }

  /* ---------- array of dots ---------- */

  const A = { pitch: 22, r: 8.5, pad: 12, labelW: 200 };

  // opts.ghost reserves a row for the neighbour fact the child gave (only when showing their mistake).
  function mountArray(container, w, opts) {
    container.innerHTML = '';
    const ghostRows = opts && opts.ghost ? 1 : 0;
    const width = A.pad * 2 + w.cols * A.pitch + A.labelW;
    const height = A.pad * 2 + (w.rows + ghostRows) * A.pitch;
    const svg = makeSvg(container, width, height, `${w.rows} rows of ${w.cols} dots`);
    const dots = [];
    const cx = (c) => A.pad + c * A.pitch + A.pitch / 2;
    const cy = (r) => A.pad + r * A.pitch + A.pitch / 2;
    for (let r = 0; r < w.rows + ghostRows; r++) {
      for (let c = 0; c < w.cols; c++) {
        dots.push({ r, node: el('circle', { cx: cx(c), cy: cy(r), r: A.r, class: r === w.rows ? 'dot dot-ghost' : 'dot', 'vector-effect': 'non-scaling-stroke' }, svg) });
      }
    }
    const labelX = A.pad + w.cols * A.pitch + 20;
    function bracket(fromRow, toRow, cls) {
      const g = el('g', { class: 'arr-label ' + cls }, svg);
      const y1 = A.pad + fromRow * A.pitch + 4;
      const y2 = A.pad + toRow * A.pitch - 4;
      el('path', { d: `M ${labelX - 8} ${y1} h 8 V ${y2} h -8`, class: 'arr-bracket' }, g);
      const t = el('text', { x: labelX + 8, y: (y1 + y2) / 2 + 11, class: 'arr-text' }, g);
      return { g, t };
    }
    const anchor = bracket(0, w.anchorRows, 'is-anchor');
    anchor.t.textContent = `${w.anchorRows} × ${w.cols} = ${w.anchor}`;
    const rest = w.restRows > 0 ? bracket(w.anchorRows, w.rows, 'is-rest') : null;
    if (rest) rest.t.textContent = `${w.restRows} × ${w.cols} = ${w.rest}`;
    const ghost = ghostRows ? bracket(w.rows, w.rows + 1, 'is-ghost') : null;
    if (ghost) ghost.t.textContent = `${w.rows + 1} rows = ${(w.rows + 1) * w.cols}`;

    function set(phase) {
      const order = ['start', 'anchor', 'rest', 'ghost', 'done'];
      const at = order.indexOf(phase);
      for (const d of dots) {
        const isGhost = d.r === w.rows;
        d.node.classList.toggle('is-shown', isGhost ? phase === 'ghost' : true);
        d.node.classList.toggle('is-anchor', !isGhost && at >= 1 && d.r < w.anchorRows);
        d.node.classList.toggle('is-rest', !isGhost && at >= 2 && d.r >= w.anchorRows);
      }
      anchor.g.classList.toggle('is-shown', at >= 1);
      if (rest) rest.g.classList.toggle('is-shown', at >= 2);
      if (ghost) ghost.g.classList.toggle('is-shown', phase === 'ghost');
    }
    return { set };
  }

  /* ---------- two ten-frames ---------- */

  const F = { cell: 44, gap: 30, pad: 6, labelH: 52, r: 16 };

  function mountTenFrame(container, w) {
    container.innerHTML = '';
    const frameW = F.cell * 5;
    const width = F.pad * 2 + frameW * 2 + F.gap;
    const height = F.pad * 2 + F.cell * 2 + F.labelH;
    const svg = makeSvg(container, width, height, `${w.a} plus ${w.b} on two ten-frames`);
    const frameX = [F.pad, F.pad + frameW + F.gap];
    const cellBox = (frame, i) => ({ x: frameX[frame] + (i % 5) * F.cell, y: F.pad + Math.floor(i / 5) * F.cell });
    const needCells = [];
    for (let frame = 0; frame < 2; frame++) {
      for (let i = 0; i < 10; i++) {
        const b = cellBox(frame, i);
        const cellNode = el('rect', { x: b.x, y: b.y, width: F.cell, height: F.cell, class: 'tf-cell' }, svg);
        if (frame === 0 && i >= w.a) needCells.push(cellNode);
      }
      el('rect', { x: frameX[frame], y: F.pad, width: frameW, height: F.cell * 2, class: 'tf-frame' }, svg);
    }
    const dotAt = (frame, i) => {
      const b = cellBox(frame, i);
      return { x: b.x + F.cell / 2 - F.r, y: b.y + F.cell / 2 - F.r, w: F.r * 2, h: F.r * 2 };
    };
    const dots = [];
    for (let i = 0; i < w.a; i++) dots.push({ node: el('rect', { width: 1, height: 1, rx: 0.5, fill: C.teal, class: 'unit tf-dot', 'vector-effect': 'non-scaling-stroke' }, svg), home: dotAt(0, i) });
    for (let i = 0; i < w.b; i++) {
      dots.push({
        node: el('rect', { width: 1, height: 1, rx: 0.5, fill: C.gold, class: 'unit tf-dot', 'vector-effect': 'non-scaling-stroke' }, svg),
        home: dotAt(1, i), moved: i < w.need ? dotAt(0, w.a + i) : null,
      });
    }
    dots.forEach((d) => place(d.node, d.home, 0));
    const labelY = F.pad + F.cell * 2 + 38;
    const label1 = el('text', { x: frameX[0] + frameW / 2, y: labelY, class: 'tf-label', 'text-anchor': 'middle' }, svg);
    const label2 = el('text', { x: frameX[1] + frameW / 2, y: labelY, class: 'tf-label', 'text-anchor': 'middle' }, svg);

    function set(phase) {
      const moved = phase === 'moved' || phase === 'done';
      let n = 0;
      for (const d of dots) {
        const target = moved && d.moved ? d.moved : d.home;
        const before = d.node.style.transform;
        place(d.node, target, 0);
        if (d.node.style.transform !== before) place(d.node, target, (n++) * 120);
      }
      needCells.forEach((c) => c.classList.toggle('is-need', phase === 'need'));
      label1.textContent = phase === 'need' ? `${w.a} + ${w.need} = 10` : moved ? '10' : String(w.a);
      label2.textContent = moved ? String(w.rest) : String(w.b);
    }
    return { set };
  }

  TM.models = {
    'base-ten': mountBaseTen,
    array: mountArray,
    'ten-frame': mountTenFrame,
  };
})(typeof window !== 'undefined' ? window : globalThis);
