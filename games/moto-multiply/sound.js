// All sound is made in code with Web Audio: no files, nothing to license.
let ac = null, master, out, engGain, engA, engB, rumbleGain;
let muted = false;
try { muted = localStorage.getItem('moto-muted') === '1'; } catch {}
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

    engGain = gain(0, master);
    const lp = filter('lowpass', 1100, 2);
    lp.connect(engGain);
    engA = ac.createOscillator();
    engA.type = 'sawtooth';
    // detuned and buzzy: a small dirt bike rather than a race car
    engB = ac.createOscillator();
    engB.type = 'square';
    engA.connect(lp);
    engB.connect(gain(0.5, lp));
    engA.start();
    engB.start();

    rumbleGain = gain(0, master);
    const grass = ac.createBufferSource();
    grass.buffer = noiseBuffer(1);
    grass.loop = true;
    const band = filter('bandpass', 260, 0.7);
    grass.connect(band);
    band.connect(rumbleGain);
    grass.start();
  }
  if (ac.state === 'suspended' && !document.hidden) ac.resume();
}

// speed 0..1.4, running = a race is on screen
export function engine(speed, running, offroad, air) {
  if (!ac) return;
  const now = ac.currentTime;
  const gears = speed * 3;
  const rev = gears - Math.floor(Math.min(gears, 2.999));
  const hz = air ? 205 : 74 + rev * 96 + Math.min(2, Math.floor(gears)) * 16;
  engA.frequency.setTargetAtTime(hz, now, 0.06);
  engB.frequency.setTargetAtTime(hz / 2, now, 0.06);
  engGain.gain.setTargetAtTime(running ? 0.05 + speed * 0.05 : 0, now, 0.08);
  rumbleGain.gain.setTargetAtTime(running && offroad && speed > 0.08 ? 0.5 : 0, now, 0.05);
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
  bump: () => { tone(110, 0, 0.22, 'sine', 0.8, 45); burst(0.18, 900, 200, 0.5); },
  skid: () => { burst(0.55, 2400, 450, 0.42); tone(170, 0, 0.28, 'sawtooth', 0.1, 320); },
  jump: () => burst(0.5, 300, 1800, 0.3),
  spin: () => burst(0.35, 600, 2800, 0.2),
  style: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.18, 'triangle', 0.28)),
  land: () => { tone(95, 0, 0.2, 'sine', 0.7, 40); burst(0.2, 600, 150, 0.4); },
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 5 ? 0.7 : 0.2, 'triangle', 0.38)),
  finish: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.16, 0.35)),
};
export function play(name) {
  if (ac && !muted && ac.state === 'running') FX[name]();
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('moto-muted', m ? '1' : '0'); } catch {}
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
