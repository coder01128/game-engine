// All sound is made in code with Web Audio: no files, nothing to license.
let ac = null, master, out, hissGain, hissBand, carveGain, windGain, windLow, rumbleGain;
let muted = false;
try { muted = localStorage.getItem('snow-muted') === '1'; } catch {}
const VOL = 0.7;

function noiseBuffer(secs) {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * secs), ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function filter(type, freq, q = 1) {
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}
function gain(v, to) {
  const g = ac.createGain();
  g.gain.value = v;
  g.connect(to);
  return g;
}

// must be called from a tap or key press, or the browser keeps the page silent
export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    out = ac.createAnalyser();
    out.fftSize = 2048;
    out.connect(ac.destination);
    master = gain(muted ? 0 : VOL, out);

    const noise = noiseBuffer(2);
    const loop = (to) => {
      const src = ac.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.loopStart = Math.random();
      src.connect(to);
      src.start(0, Math.random() * 2);
    };
    // the board running over groomed snow: a bright hiss
    hissGain = gain(0, master);
    hissBand = filter('bandpass', 2600, 0.5);
    hissBand.connect(hissGain);
    const hp = filter('highpass', 900);
    hp.connect(hissBand);
    loop(hp);
    // the edge biting in on a turn: a lower, crunchy scrape that judders
    carveGain = gain(0, master);
    const judder = gain(1, carveGain);
    const lfo = ac.createOscillator();
    lfo.frequency.value = 14;
    lfo.connect(gain(0.35, judder.gain));
    lfo.start();
    const scrape = filter('bandpass', 750, 1.1);
    scrape.connect(judder);
    loop(scrape);
    // wind past the helmet, loudest in the air
    windGain = gain(0, master);
    windLow = filter('lowpass', 500, 0.8);
    windLow.connect(windGain);
    loop(windLow);
    // deep powder off the side of the run
    rumbleGain = gain(0, master);
    const band = filter('bandpass', 260, 0.7);
    band.connect(rumbleGain);
    loop(band);
  }
  if (ac.state === 'suspended' && !document.hidden) ac.resume();
}

// speed 0..1.4, running = a race is on screen, carve 0..1 = how hard the board is turning
export function ride(speed, running, offroad = false, air = false, carve = 0) {
  if (!ac) return;
  const now = ac.currentTime;
  const on = running && !air && speed > 0.05;
  hissGain.gain.setTargetAtTime(on ? 0.05 + speed * 0.11 : 0, now, 0.06);
  hissBand.frequency.setTargetAtTime(1900 + speed * 1900, now, 0.1);
  carveGain.gain.setTargetAtTime(on ? carve * 0.3 * Math.min(1, speed * 1.5) : 0, now, 0.05);
  windGain.gain.setTargetAtTime(running ? (air ? 0.2 : 0.035 * speed) : 0, now, 0.12);
  windLow.frequency.setTargetAtTime(air ? 950 : 380 + 260 * speed, now, 0.2);
  rumbleGain.gain.setTargetAtTime(on && offroad ? 0.45 : 0, now, 0.05);
}

function tone(hz, when, dur, type = 'triangle', vol = 0.3, slideTo) {
  const o = ac.createOscillator();
  const g = gain(0, master);
  const t = ac.currentTime + when;
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function burst(dur, from, to, vol) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(dur);
  const f = filter('bandpass', from, 1.2);
  const g = gain(0, master);
  const t = ac.currentTime;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f);
  f.connect(g);
  src.start(t);
}

const FX = {
  count: () => tone(440, 0, 0.18, 'square', 0.18),
  go: () => tone(880, 0, 0.45, 'square', 0.22),
  sum: () => { tone(660, 0, 0.14); tone(990, 0.1, 0.2); },
  right: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.22, 'triangle', 0.35)); burst(0.7, 400, 3200, 0.35); },
  wrong: () => { tone(300, 0, 0.18, 'square', 0.2); tone(210, 0.18, 0.32, 'square', 0.2); },
  bump: () => { tone(100, 0, 0.22, 'sine', 0.7, 45); burst(0.3, 700, 200, 0.45); },
  skid: () => burst(0.65, 3200, 650, 0.5),
  jump: () => burst(0.45, 420, 2400, 0.28),
  land: () => { tone(80, 0, 0.18, 'sine', 0.6, 40); burst(0.35, 1500, 300, 0.5); },
  spin: () => burst(0.35, 600, 2800, 0.2),
  style: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.18, 'triangle', 0.28)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 5 ? 0.7 : 0.2, 'triangle', 0.38)),
  finish: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.16, 0.35)),
};
export function play(name) {
  if (ac && !muted && ac.state === 'running') FX[name]();
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('snow-muted', m ? '1' : '0'); } catch {}
  if (ac) master.gain.setTargetAtTime(m ? 0 : VOL, ac.currentTime, 0.02);
}
// loudness right now (for tests)
export function level() {
  if (!ac) return -1;
  const d = new Float32Array(out.fftSize);
  out.getFloatTimeDomainData(d);
  return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
}
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) ac.suspend();
  else ac.resume();
});
