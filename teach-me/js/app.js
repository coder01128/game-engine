// The Teach Me overlay flow: spot it → show it → try one → on your own → back to the game.
(function () {
  'use strict';
  const TM = window.TM;
  const $ = (id) => document.getElementById(id);

  const PHASES = ['spot', 'show', 'try', 'own', 'done'];
  const TITLES = { spot: 'Spot it', show: 'Show me', try: 'Try one', own: 'On your own', done: 'All done' };
  const OP_CLASS = { add: 'op-add', sub: 'op-sub', mul: 'op-mul' };

  const game = {
    lessonIdx: 1,
    random: false,
    rng: TM.makeRng(Date.now()),
    sums: TM.lessons.map((l) => l.preset),
    comesBack: null,
    sound: true,
  };

  let run = null; // the lesson in progress

  /* ---------- sound: short Web Audio tones, only after something the child did ---------- */
  let audio = null;
  function tone(freq, ms, when, gain) {
    if (!game.sound) return;
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audio.currentTime + (when || 0);
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    osc.connect(g).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + ms / 1000 + 0.05);
  }
  const sfx = {
    tick: () => tone(660, 90, 0, 0.06),
    correct: () => { tone(523, 140, 0); tone(784, 220, 0.12); },
    wrong: () => tone(220, 260, 0, 0.08),
  };

  /* ---------- event log, standing in for the engine's session events ---------- */
  function emit(name, data) {
    const li = document.createElement('li');
    li.textContent = `${name} ${JSON.stringify(data)}`;
    $('log').prepend(li);
  }

  /* ---------- the pretend game behind the overlay ---------- */
  function currentLesson() {
    return TM.lessons[game.lessonIdx];
  }

  function questionText(lesson, pair) {
    const sign = { add: '+', sub: '−', mul: '×' }[lesson.op];
    return `${pair.a} ${sign} ${pair.b}`;
  }

  function renderGame() {
    const picker = $('picker');
    picker.innerHTML = '';
    TM.lessons.forEach((lesson, i) => {
      const built = TM.buildLesson(lesson, game.sums[i]);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn btn-scenario ${OP_CLASS[lesson.op]}${i === game.lessonIdx ? ' is-current' : ''}`;
      btn.innerHTML = `<span class="sc-label">${lesson.label}</span><span class="sc-sum">${questionText(lesson, game.sums[i].spot)} = ${built.spot.given}</span>`;
      btn.setAttribute('aria-pressed', String(i === game.lessonIdx));
      btn.addEventListener('click', () => {
        game.lessonIdx = i;
        game.comesBack = null;
        renderGame();
        openTeachMe('same-mistake-twice');
      });
      picker.appendChild(btn);
    });
    const lesson = currentLesson();
    const pair = game.sums[game.lessonIdx].spot;
    const built = TM.buildLesson(lesson, game.sums[game.lessonIdx]);
    $('card').className = `card ${OP_CLASS[lesson.op]}`;
    $('card-q').textContent = `${questionText(lesson, pair)} = ?`;
    $('card-missed').textContent = `Answered ${built.spot.given} twice. Teach Me opens by itself.`;
    const back = $('card-back');
    back.hidden = !game.comesBack;
    if (game.comesBack) back.textContent = `Coming back in 3 questions: ${game.comesBack}`;
    $('sums-mode').textContent = game.random ? 'Random sums' : 'Example sums';
  }

  /* ---------- the overlay ---------- */
  function openTeachMe(reason) {
    const lesson = currentLesson();
    run = {
      lesson,
      built: TM.buildLesson(lesson, game.sums[game.lessonIdx]),
      phase: 'spot',
      step: 0,
      picked: null,
      right: { try: null, own: null },
      model: null,
      returnFocus: document.activeElement,
    };
    $('tm').hidden = false;
    $('game').setAttribute('aria-hidden', 'true');
    $('game').inert = true;
    document.body.classList.add('has-modal');
    emit('teach-me-opened', { lesson: lesson.id, mistake: lesson.mistake, reason });
    render();
  }

  function closeTeachMe() {
    if (!run) return;
    const completed = run.phase === 'done';
    emit('teach-me-finished', { lesson: run.lesson.id, completed, tryOneRight: run.right.try, ownRight: run.right.own });
    game.comesBack = questionText(run.lesson, game.sums[game.lessonIdx].spot);
    const focusBack = run.returnFocus;
    run = null;
    $('tm').hidden = true;
    $('game').removeAttribute('aria-hidden');
    $('game').inert = false;
    document.body.classList.remove('has-modal');
    renderGame();
    // The picker is redrawn on close, so its buttons are new; fall back to Teach me.
    if (focusBack && focusBack !== document.body && document.body.contains(focusBack)) focusBack.focus();
    else $('teach-btn').focus();
  }

  function renderProgress() {
    const at = PHASES.indexOf(run.phase);
    $('tm-progress').innerHTML = PHASES.map((p, i) =>
      `<span class="pip ${i < at ? 'is-done' : i === at ? 'is-now' : ''}"></span>`).join('');
    $('tm-progress').setAttribute('aria-label', `Part ${at + 1} of ${PHASES.length}: ${TITLES[run.phase]}`);
  }

  function mountModel(work, opts) {
    const host = $('tm-model');
    run.model = TM.models[run.lesson.model](host, work, opts);
  }

  function showChoices(choices, answer) {
    const box = $('tm-choices');
    box.innerHTML = '';
    const order = shuffle(choices.slice(), TM.makeRng(answer * 7919 + choices.length));
    for (const value of order) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-choice';
      btn.textContent = String(value);
      btn.addEventListener('click', () => pick(value, answer));
      box.appendChild(btn);
    }
  }

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function pick(value, answer) {
    if (run.picked !== null) return;
    run.picked = value;
    const right = value === answer;
    run.right[run.phase] = right;
    for (const btn of $('tm-choices').children) {
      const v = Number(btn.textContent);
      btn.disabled = true;
      if (v === answer) btn.classList.add('is-right');
      else if (v === value) btn.classList.add('is-wrong');
    }
    const part = run.phase === 'try' ? run.built.tryOne : run.built.own;
    if (right) {
      sfx.correct();
      $('tm-feedback').textContent = `Yes! ${part.end}`;
      $('tm-feedback').className = 'tm-feedback is-right';
    } else {
      sfx.wrong();
      $('tm-feedback').textContent = `Not quite. ${part.end}`;
      $('tm-feedback').className = 'tm-feedback is-wrong';
    }
    if (run.phase === 'try') run.model.set('done');
    $('tm-next').hidden = false;
    $('tm-next').focus();
  }

  function render() {
    const b = run.built;
    const card = $('tm-card');
    card.className = `tm-card ${OP_CLASS[run.lesson.op]} is-${run.phase}`;
    renderProgress();
    $('tm-title').textContent = TITLES[run.phase];
    $('tm-close').hidden = run.phase === 'done';
    $('tm-choices').innerHTML = '';
    $('tm-feedback').textContent = '';
    $('tm-feedback').className = 'tm-feedback';
    $('tm-big').innerHTML = '';
    $('tm-ask').textContent = '';
    $('tm-model').innerHTML = '';
    run.model = null;
    run.picked = null;
    const next = $('tm-next');
    next.hidden = false;

    if (run.phase === 'spot') {
      $('tm-say').textContent = b.spot.text;
      $('tm-big').innerHTML = `<span>${questionText(run.lesson, game.sums[game.lessonIdx].spot)} =</span> <span class="given">${b.spot.given}</span>`;
      next.textContent = 'Show me';
    } else if (run.phase === 'show') {
      const steps = b.show.steps;
      $('tm-title').textContent = `Show me · ${run.step + 1} of ${steps.length}`;
      $('tm-say').textContent = steps[run.step].say;
      mountModel(b.show.work, { ghost: b.show.steps.some((s) => s.phase === 'ghost') });
      run.model.set(steps[0].phase);
      // Let the first picture paint, then move to this step so the change animates.
      if (run.step > 0) requestAnimationFrame(() => requestAnimationFrame(() => run && run.model && run.model.set(steps[run.step].phase)));
      next.textContent = run.step === steps.length - 1 ? 'Try one' : 'Next';
    } else if (run.phase === 'try') {
      const t = b.tryOne;
      $('tm-say').textContent = `Done for you: ${t.steps[t.preDone].say}`;
      $('tm-ask').textContent = `${t.question} ?`;
      mountModel(t.work);
      run.model.set(t.steps[t.preDone].phase);
      showChoices(t.choices, t.answer);
      next.textContent = 'On your own';
      next.hidden = true;
    } else if (run.phase === 'own') {
      const o = b.own;
      $('tm-say').textContent = 'Now this one, all by yourself.';
      $('tm-ask').textContent = `${o.question} ?`;
      showChoices(o.choices, o.answer);
      next.textContent = 'Finish';
      next.hidden = true;
    } else {
      const stars = (run.right.try ? 1 : 0) + (run.right.own ? 1 : 0);
      $('tm-big').innerHTML = `<span class="stars" aria-label="${stars} of 2 stars">${'<span class="star is-on">★</span>'.repeat(stars)}${'<span class="star">★</span>'.repeat(2 - stars)}</span>`;
      $('tm-say').textContent = `${stars === 2 ? 'You got it!' : 'Good work!'} ${questionText(run.lesson, game.sums[game.lessonIdx].spot)} comes back in the game soon.`;
      next.textContent = 'Back to the game';
    }
    $('tm-model').hidden = !run.model;
    $('tm-big').hidden = !$('tm-big').innerHTML;
    $('tm-ask').hidden = !$('tm-ask').textContent;
    // While answers are showing, focus the card, not an answer, so a stray Enter can't pick one.
    (next.hidden ? $('tm-card') : next).focus({ preventScroll: true });
  }

  function advance() {
    if (!run || $('tm-next').hidden) return;
    sfx.tick();
    if (run.phase === 'spot') { run.phase = 'show'; run.step = 0; }
    else if (run.phase === 'show') {
      if (run.step < run.built.show.steps.length - 1) {
        run.step++;
        $('tm-title').textContent = `Show me · ${run.step + 1} of ${run.built.show.steps.length}`;
        $('tm-say').textContent = run.built.show.steps[run.step].say;
        run.model.set(run.built.show.steps[run.step].phase);
        if (run.step === run.built.show.steps.length - 1) $('tm-next').textContent = 'Try one';
        return;
      }
      run.phase = 'try';
    } else if (run.phase === 'try') run.phase = 'own';
    else if (run.phase === 'own') run.phase = 'done';
    else { closeTeachMe(); return; }
    render();
  }

  /* ---------- keyboard: Enter/Space for Next, Esc for Back to the game, Tab stays inside ---------- */
  document.addEventListener('keydown', (e) => {
    if (!run) return;
    if (e.key === 'Escape') { e.preventDefault(); closeTeachMe(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      advance();
      return;
    }
    if (e.key === 'Tab') {
      const focusable = [...$('tm-card').querySelectorAll('button')].filter((b) => !b.hidden && !b.disabled && b.offsetParent);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  $('tm-next').addEventListener('click', advance);
  $('tm-close').addEventListener('click', closeTeachMe);
  $('teach-btn').addEventListener('click', () => openTeachMe('button'));
  $('new-sums').addEventListener('click', () => {
    game.random = true;
    game.sums = TM.lessons.map((l) => TM.randomSums(l, game.rng));
    game.comesBack = null;
    renderGame();
  });
  $('example-sums').addEventListener('click', () => {
    game.random = false;
    game.sums = TM.lessons.map((l) => l.preset);
    game.comesBack = null;
    renderGame();
  });
  $('sound-btn').addEventListener('click', () => {
    game.sound = !game.sound;
    $('sound-btn').textContent = game.sound ? 'Sound: on' : 'Sound: off';
    $('sound-btn').setAttribute('aria-pressed', String(game.sound));
  });

  renderGame();
})();
