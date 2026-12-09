import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildBoarder, HEROES, RIDE_YAW } from './boarder.js';
import * as sfx from './sound.js';
import horizonUrl from './art/horizon.webp';
import plantsUrl from './art/plants.webp';
import dirtUrl from './art/dirt.webp';
import grassUrl from './art/grass.webp';
import PLANTS from './art/plants.json';

/* Snowboard Subtraction: a floodlit night race down one snow run. Same driving model as Sum Racer (distance
   down the run, and sideways offset d), plus kickers. At each kicker your lane at take-off picks the answer
   gantry you fly through. */

const HW = 6.5; // half track width
const LANES = [-4.33, 0, 4.33]; // one lane per answer
const GRIP = 26; // how fast the computer riders take a bend
const STEER = 14; // sideways speed at full lock
const DRIFT = 0.18; // how hard a bend carries the player outward
const ASSIST = 0.68; // share of that pull removed while steering into the bend
const GUARD = 0.82; // share of the run towards the edge removed while the player is driving
const CRUISE = 47; // the board holds this by itself
const MAX_V = 55; // holding up
const BOOST_V = 64; // after a right answer
const AIR = 110; // length of a big jump: about two seconds in the air, time for a trick
const PEAK = 10; // how much higher than a straight line from lip to landing the rider flies
const HOP_LEN = 19; // a small hop in the twisty parts: you can still steer
const HOOP_AT = 40; // how far past the lip the answer gantry stands
const MIN_AIR_V = 38; // a slow rider still clears the gap
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const RIDERS = [
  { name: 'Bolt', spec: HEROES.bolt },
  { name: 'Sparks', spec: HEROES.sparks },
  { name: 'Blaze', spec: HEROES.blaze },
];
// `see`: how far before the lip the sum appears. Flat out with a boost, that leaves at least 6, 8 and 12 seconds.
// `sites`: which kickers carry a gantry (indexes into SITES): gantries must be at least see + HOOP_AT apart.
const LEVELS = [
  { name: 'Within 10', see: 400, sites: [0, 1, 3, 4, 5, 7, 8, 9] },
  { name: 'Within 20', see: 500, sites: [0, 1, 3, 4, 5, 7, 8, 9] },
  { name: 'Two-digit', see: 730, sites: [0, 2, 4, 6, 8] },
];

/* ---------------- renderer, scene, camera ---------------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0);
const loader = new THREE.TextureLoader();
/** A painted texture, shown in its own colours. */
function painted(url, wrapS = THREE.ClampToEdgeWrapping, wrapT = THREE.ClampToEdgeWrapping) {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = wrapS;
  t.wrapT = wrapT;
  return t;
}
const flatMat = (extra) => new THREE.MeshBasicMaterial({ toneMapped: false, ...extra });
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Fog(0x143aaa, 200, 900); // the horizon painting's blue at eye level
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);

/* the night sky and far mountains are a painting that travels with the camera */
const sky = new THREE.Group();
{
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying float h; void main(){ gl_FragColor = vec4(mix(vec3(0.078, 0.227, 0.667), vec3(0.0, 0.055, 0.255), smoothstep(0.0, 0.45, h)), 1.0); }',
    }),
  );
  dome.renderOrder = -3;
  sky.add(dome);
  const R0 = 800;
  const perPx = (Math.PI * 2 * R0) / 4 / 1536; // four copies, every other one mirrored
  const HORIZON_ROW = 592; // the foot of the far mountains: the valley and village lie below eye level
  const tex = painted(horizonUrl, THREE.MirroredRepeatWrapping);
  tex.repeat.x = 4;
  const hills = new THREE.Mesh(
    new THREE.CylinderGeometry(R0, R0, 864 * perPx, 96, 1, true),
    flatMat({ map: tex, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }),
  );
  hills.position.y = (HORIZON_ROW - 432) * perPx;
  hills.renderOrder = -2;
  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const gx = glow.getContext('2d');
  const g = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,252,236,1)');
  g.addColorStop(0.22, 'rgba(250,246,226,1)');
  g.addColorStop(0.26, 'rgba(200,214,255,.35)');
  g.addColorStop(1, 'rgba(160,180,255,0)');
  gx.fillStyle = g;
  gx.fillRect(0, 0, 128, 128);
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), flatMat({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false, fog: false }));
  moon.position.set(330, 330, -640);
  moon.lookAt(0, 0, 0);
  moon.renderOrder = -1;
  sky.add(hills, moon);
}
scene.add(sky);
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x5060a0, 1.9));
const floodLight = new THREE.DirectionalLight(0xffffff, 1.9); // the floodlights, from behind and above the riders
floodLight.position.set(8, 40, 30);
scene.add(floodLight);

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, ...extra });
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function boxAt(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

/* ---------------- the run: one way down the mountain ---------------- */
// Distances are metres along the run (s), one path point per metre. Every kicker sits on a calm straight;
// bends and small hops fill the gaps between them. The heading never turns more than about 60 degrees
// from straight down the hill, so the run cannot fold back or cross itself.
const START = 40; // start line
const SITES = [0, 540, 810, 1080, 1620, 2160, 2430, 2700, 3240, 3780].map((x) => 560 + x); // kicker lips
const FINISH = SITES[SITES.length - 1] + 200;
const LEN = FINISH + 300; // run-out past the finish
const N = LEN;
const DS = 1;
const CALM_IN = 120, CALM_OUT = AIR + 25; // straight before each lip, and on past the landing
const wrap = (i) => clamp(Math.round(i), 0, N - 1);
let seedR = 5;
const rand = () => ((seedR = (seedR * 16807) % 2147483647) / 2147483647);

const GAPS = [[START + 70, SITES[0] - CALM_IN]];
for (let k = 0; k + 1 < SITES.length; k++) GAPS.push([SITES[k] + CALM_OUT, SITES[k + 1] - CALM_IN]);
const KAPPA = new Float32Array(N); // planned turn, radians per metre (positive turns right)
const GRADE = new Float32Array(N); // planned drop per metre
{
  let heading = 0, flip = 1;
  const bend = (a, b, angle) => {
    for (let s = Math.floor(a); s < b; s++) KAPPA[s] += (angle / (b - a)) * (1 - Math.cos((2 * Math.PI * (s - a)) / (b - a)));
    heading += angle;
  };
  const toward = () => (heading > 0.3 ? -1 : heading < -0.3 ? 1 : (flip = -flip));
  for (const [a, b] of GAPS) {
    const g = b - a;
    const s = toward();
    if (g < 180) { bend(a, b, s * Math.min(0.5, g / 130)); continue; }
    // three linked bends: out, back across, and a little drift so no two gaps look alike
    const drift = heading > 0.3 ? -0.35 : heading < -0.3 ? 0.35 : (rand() - 0.5) * 0.5;
    const third = g / 3;
    bend(a, a + third, s * 0.7);
    bend(a + third, a + 2 * third, -s * 1.1);
    bend(a + 2 * third, b, drift + s * 0.4);
  }
  for (let s = 0; s < N; s++) {
    let g = 0.19;
    if (s < START + 25) g = 0.02; // the summit platform
    else if (s < START + 150) g = 0.34; // the drop-in
    for (const lip of SITES) if (s > lip - CALM_IN && s < lip + CALM_OUT) g = 0.09;
    if (s > FINISH - 160) g = 0.1;
    if (s > FINISH + 20) g = 0.035;
    if (s > LEN - 120) g = 0;
    GRADE[s] = g;
  }
  for (let pass = 0; pass < 2; pass++) {
    const was = GRADE.slice();
    for (let s = 0; s < N; s++) {
      let sum = 0, n = 0;
      for (let k = -24; k <= 24; k++) if (s + k >= 0 && s + k < N) { sum += was[s + k]; n++; }
      GRADE[s] = sum / n;
    }
  }
}
const P = [], T = [], R = [], U = [];
{
  let x = 0, y = 0, z = 0, heading = 0;
  for (let s = 0; s < N; s++) {
    P.push(V3(x, y, z));
    heading += KAPPA[s];
    const fall = Math.atan(GRADE[s]);
    x += Math.sin(heading) * Math.cos(fall);
    z -= Math.cos(heading) * Math.cos(fall);
    y -= Math.sin(fall);
  }
}
const KL = new Float32Array(N), BANK = new Float32Array(N), WALL = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const t = P[wrap(i + 1)].clone().sub(P[wrap(i - 1)]).normalize();
  T.push(t);
  const r = V3().crossVectors(t, UP).normalize();
  R.push(r);
  U.push(V3().crossVectors(r, t).normalize());
}
{
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) raw[i] = T[wrap(i + 1)].clone().sub(T[wrap(i - 1)]).dot(R[i]) / 2;
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let k = -8; k <= 8; k++) s += raw[wrap(i + k)];
    KL[i] = s / 17;
    BANK[i] = clamp(KL[i] * 6, -0.22, 0.22);
    WALL[i] = clamp(Math.abs(KL[i]) * 130, 0, 2.6); // the snow wall on the outside of a bend
  }
}
const AHEAD_K = new Float32Array(N);
for (let i = 0; i < N; i++) {
  let m = 0;
  for (let k = 0; k < 50; k++) m = Math.max(m, Math.abs(KL[wrap(i + k)]));
  AHEAD_K[i] = m;
}
/** Height of the snow wall at the edge of the run on one side (-1 left, 1 right). */
const wallH = (i, side) => 0.45 + (side === -Math.sign(KL[i]) ? WALL[i] : 0);
const wallOut = (i, side) => HW + 1.3 + 0.45 * wallH(i, side);

/* ---------------- kickers and hops ---------------- */
const JUMPS = SITES.map((lip) => ({ lip, runUp: CALM_IN }));
const H = new Float32Array(N);
const raise = (s, h) => { const i = Math.round(s); if (i >= 0 && i < N) H[i] = Math.max(H[i], h); };
for (const j of JUMPS) {
  for (let x = -16; x <= 0; x += 0.5) raise(j.lip + x, 2.6 * ((x + 16) / 16) ** 1.7); // kicker
  for (let x = AIR - 16; x <= AIR - 10; x += 0.5) raise(j.lip + x, 2.2 * ((x - AIR + 16) / 6)); // face of the landing
  for (let x = AIR - 10; x <= AIR + 12; x += 0.5) raise(j.lip + x, 2.2 * ((AIR + 12 - x) / 22)); // landing slope
}
const HOPS = GAPS.filter(([a, b]) => b - a >= 250).map(([a, b]) => (a + b) / 2 - 5);
for (const lip of HOPS) for (let x = -8; x <= 0; x += 0.5) raise(lip + x, 1.15 * ((x + 8) / 8) ** 1.5);
function heightAt(s) {
  const x = clamp(s, 0, N - 1.001);
  const i = Math.floor(x);
  return H[i] + (H[i + 1] - H[i]) * (x - i);
}
/** Height and slope of a rider `u` (0 to 1) of the way through a big jump. */
const flight = (u) => ({ y: 2.6 + (1.0 - 2.6) * u + 4 * PEAK * u * (1 - u), slope: (1.0 - 2.6 + 4 * PEAK * (1 - 2 * u)) / AIR });
/** Distance from s on to the next lip in `lips`, or Infinity. */
const toNext = (lips, s) => lips.reduce((m, l) => (l >= s ? Math.min(m, l - s) : m), Infinity);

function surf(i, d, lift = 0, out = V3()) {
  return out.copy(P[i]).addScaledVector(R[i], d).addScaledVector(U[i], -d * BANK[i] + lift);
}
const fr = { p: V3(), t: V3(), r: V3(), u: V3(), kl: 0, bank: 0, i: 0 };
function frameAt(s) {
  const x = clamp(s, 0, N - 1.001);
  const i0 = Math.floor(x);
  const i1 = i0 + 1;
  const f = x - i0;
  fr.i = i0;
  fr.p.copy(P[i0]).lerp(P[i1], f);
  fr.t.copy(T[i0]).lerp(T[i1], f).normalize();
  fr.r.copy(R[i0]).lerp(R[i1], f).normalize();
  fr.u.copy(U[i0]).lerp(U[i1], f).normalize();
  fr.kl = KL[i0] + (KL[i1] - KL[i0]) * f;
  fr.bank = BANK[i0] + (BANK[i1] - BANK[i0]) * f;
  return fr;
}
/** A strip of quads along the run: `row(i, k, out)` places vertex k (0..cols) of path row i. */
function ribbon(cols, row, { from = 0, to = N - 1, step = 1, uv, colour }) {
  const pos = [], uvs = [], col = [], idx = [];
  const a = V3();
  let rows = 0;
  for (let i = from; ; i += step) {
    const ii = Math.min(i, to);
    for (let k = 0; k <= cols; k++) {
      row(ii, k, a);
      pos.push(a.x, a.y, a.z);
      if (uv) uvs.push(...uv(ii, k));
      if (colour) { const c = colour(ii, k, a); col.push(c.r, c.g, c.b); }
    }
    rows++;
    if (ii >= to) break;
  }
  for (let r = 0; r + 1 < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const a0 = r * (cols + 1) + k, b0 = a0 + cols + 1;
      idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colour) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const world = new THREE.Group();
scene.add(world);

/* ---------------- ground beside the run ---------------- */
const box3 = new THREE.Box3().setFromPoints(P);
const noise = (x, z) => Math.sin(x * 0.021) * 1.6 + Math.cos(z * 0.027) * 1.6 + Math.sin((x + z) * 0.047) * 0.8;
const bigHills = (x, z) => (Math.sin(x * 0.009 + 1.3) + Math.cos(z * 0.011 + 0.4) + 1.2) * 6;
function groundAt(i, dl, x, z) {
  const road = P[i].y - clamp(dl, -HW - 1.5, HW + 1.5) * BANK[i] - 0.3;
  const off = Math.abs(dl);
  const t = smooth(off, HW + 3, HW + 30);
  // the mountainside rises away from the run on both sides
  const far = P[i].y + noise(x, z) + smooth(off, 40, 320) * (off - 40) * 0.2 + smooth(off, 120, 400) * bigHills(x, z);
  return road + (far - road) * t;
}
function nearest(x, z) {
  // the run always heads down the mountain (-z), so start from the point level with z
  let lo = 0, hi = N - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (P[m].z > z) lo = m;
    else hi = m;
  }
  let best = lo, bd = Infinity;
  const test = (i) => {
    const dx = P[i].x - x, dz = P[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  };
  for (let k = -600; k <= 600; k += 6) test(wrap(lo + k));
  const c = best;
  for (let k = -6; k <= 6; k++) test(wrap(c + k));
  return { i: best, dl: (x - P[best].x) * R[best].x + (z - P[best].z) * R[best].z, dist: Math.sqrt(bd) };
}
const FENCE_D = HW + 4.6;
const fenceY = (i, d) => { const p = surf(i, d); return groundAt(i, d, p.x, p.z); };

/* ---------------- floodlights: where they stand, and the pools of light they throw ---------------- */
const TOWER_H = 23;
const towers = [];
for (let s = START + 10, side = 1; s < LEN - 60; s += 100, side = -side) {
  let at = s;
  // keep the masts clear of the gantries
  const near = SITES.find((l) => at > l - 12 && at < l + HOOP_AT + 16);
  if (near !== undefined) at = near + HOOP_AT + 22;
  const i = wrap(at), d = side * (FENCE_D + 2.6);
  const foot = surf(i, d);
  foot.y = fenceY(i, d);
  const head = foot.clone().add(V3(0, TOWER_H, 0));
  const aim = surf(wrap(at + 10), -side * 1.5, H[wrap(at + 10)]);
  towers.push({ s: at, side, foot, head, aim });
}
/** How brightly the floodlights fall on ground at x, z (near path row i). */
function glowAt(x, z, i) {
  let g = 0;
  for (const t of towers) {
    if (Math.abs(t.s - i) > 110) continue;
    const dx = x - t.aim.x, dz = z - t.aim.z;
    g += Math.exp(-(dx * dx + dz * dz) / (2 * 21 * 21));
    const fx = x - t.foot.x, fz = z - t.foot.z;
    g += 0.5 * Math.exp(-(fx * fx + fz * fz) / (2 * 7 * 7));
  }
  return Math.min(g, 1.3);
}
const lit = (base, glow, g, far = 0, dim = V3(0.3, 0.3, 0.12)) => new THREE.Color(
  base.x + glow.x * g - dim.x * far, base.y + glow.y * g - dim.y * far, base.z + glow.z * g - dim.z * far);

/* the groomed run: brilliant white under the lights, cool blue between them; kicker faces shaded */
const runTex = painted(dirtUrl, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping);
const RUN = V3(0.74, 0.81, 1.0), RUN_LIT = V3(0.36, 0.3, 0.1);
const slopeShade = (i) => {
  const lip = SITES.find((l) => i > l + 2 && i < l + AIR - 16); // the gap under a big jump lies in shadow
  return clamp(1 - ((H[wrap(i + 1)] - H[wrap(i - 1)]) / 2) * 0.55, 0.7, 1.15) * (lip ? 0.84 : 1);
};
world.add(new THREE.Mesh(ribbon(6, (i, k, a) => surf(i, -HW + (k * HW) / 3, H[i] + 0.02, a), {
  uv: (i, k) => [k / 6, i / 26],
  colour: (i, k, a) => lit(RUN, RUN_LIT, glowAt(a.x, a.z, i)).multiplyScalar(slopeShade(i)),
}), flatMat({ map: runTex, vertexColors: true })));
/* raised snow walls at the edges, tall on the outside of every bend */
for (const side of [-1, 1]) {
  const shade = [1, 0.95, 0.72];
  const g = ribbon(2, (i, k, a) => {
    if (k === 0) return surf(i, side * HW, H[i] + 0.02, a);
    if (k === 1) return surf(i, side * wallOut(i, side), H[i] + wallH(i, side), a);
    return surf(i, side * (wallOut(i, side) + 1.1), -0.4, a);
  }, {
    uv: (i, k) => [k * 0.15, i / 8],
    colour: (i, k, a) => lit(RUN, RUN_LIT, glowAt(a.x, a.z, i)).multiplyScalar(shade[k]),
  });
  world.add(new THREE.Mesh(g, flatMat({ map: runTex, vertexColors: true, side: THREE.DoubleSide })));
}
/* blue dye across the lip of every kicker and hop, so you see it coming */
{
  const geos = [];
  for (const [lip, wide] of [...SITES.map((l) => [l, 0.7]), ...HOPS.map((l) => [l, 0.45])]) {
    const i = wrap(lip);
    geos.push(ribbon(1, (ii, k, a) => surf(ii, k ? HW : -HW, H[ii] + 0.06, a), { from: wrap(lip - wide * 2), to: i }));
  }
  world.add(new THREE.Mesh(mergeGeometries(geos), flatMat({ color: 0x2f6fe0, side: THREE.DoubleSide })));
}
/* the mountainside: powder snow, dark blue away from the lights */
{
  const STEP = 12;
  const x0 = box3.min.x - 340, x1 = box3.max.x + 340, z0 = box3.min.z - 360, z1 = box3.max.z + 260;
  const cols = Math.ceil((x1 - x0) / STEP), rows = Math.ceil((z1 - z0) / STEP);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cols, rows);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  const col = new Float32Array(pos.count * 3);
  const POWDER = V3(0.7, 0.76, 1.0), POWDER_LIT = V3(0.45, 0.38, 0.1);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), z = pos.getZ(v);
    const n = nearest(x, z);
    const dl = Math.abs(n.dl) > n.dist + 1 ? Math.sign(n.dl) * n.dist : n.dl;
    // keep the coarse ground mesh from poking through the run
    pos.setY(v, groundAt(n.i, dl, x, z) - (n.dist < HW + 10 ? 0.6 : 0));
    const patch = 0.94 + 0.08 * Math.sin(x * 0.05) * Math.cos(z * 0.043);
    const c = lit(POWDER, POWDER_LIT, glowAt(x, z, n.i), smooth(n.dist, 14, 140), V3(0.3, 0.3, 0.14)).multiplyScalar(patch);
    col.set([c.r, c.g, c.b], v * 3);
    uv.setXY(v, x / 15, z / 30);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  world.add(new THREE.Mesh(g, flatMat({ map: painted(grassUrl, THREE.RepeatWrapping, THREE.RepeatWrapping), vertexColors: true })));
}

/* ---------------- floodlight towers: lattice masts, lamp heads, beams and glow ---------------- */
{
  const steel = [], lamps = [], cones = [];
  const glowPos = [];
  const strut = (a, b, r) => {
    const d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r, r, d.length(), 4, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return g;
  };
  const m = new THREE.Matrix4();
  for (const t of towers) {
    const legs = [0, 1, 2].map((k) => {
      const a = (k * Math.PI * 2) / 3 + t.s;
      return [V3(Math.cos(a) * 1.3, -0.6, Math.sin(a) * 1.3).add(t.foot), V3(Math.cos(a) * 0.55, TOWER_H - 1, Math.sin(a) * 0.55).add(t.foot)];
    });
    const legAt = (k, u) => legs[k % 3][0].clone().lerp(legs[k % 3][1], clamp(u, 0, 1));
    for (const [a, b] of legs) steel.push(strut(a, b, 0.09));
    const rungs = 11;
    for (let r = 0; r < rungs; r++) for (let k = 0; k < 3; k++) steel.push(strut(legAt(k, r / rungs), legAt(k + 1, (r + 1) / rungs), 0.045));
    // lamp head: a frame of six lamps tipped down towards the run
    m.lookAt(t.head, t.aim, UP).setPosition(t.head);
    const frame = new THREE.BoxGeometry(4.6, 3.2, 0.35).applyMatrix4(m);
    steel.push(frame, strut(t.head.clone().add(V3(0, -1.6, 0)), t.head.clone().add(V3(0, -2.6, 0)), 0.2));
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) lamps.push(new THREE.BoxGeometry(1.25, 1.2, 0.2).translate(-1.45 + c * 1.45, 0.75 - r * 1.5, -0.25).applyMatrix4(m));
    glowPos.push(...t.head.clone().addScaledVector(t.aim.clone().sub(t.head).normalize(), 1.2).toArray());
    // the beam: an open cone from the lamps to the snow, fading as it falls
    const dir = t.aim.clone().sub(t.head);
    const len = dir.length();
    const cone = new THREE.CylinderGeometry(2.2, 11, len, 18, 6, true).translate(0, -len / 2, 0);
    const p = cone.attributes.position, cols = [];
    for (let v = 0; v < p.count; v++) {
      const u = clamp(-p.getY(v) / len, 0, 1); // 0 at the lamps, 1 on the snow
      const k = 0.12 * Math.sqrt(u) * (1 - u) ** 1.3;
      cols.push(k * 0.9, k * 0.95, k);
    }
    cone.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), dir.normalize()));
    cone.translate(t.head.x, t.head.y, t.head.z);
    cones.push(cone);
  }
  world.add(new THREE.Mesh(mergeGeometries(steel), flatMat({ color: 0x9aa7c8 })));
  world.add(new THREE.Mesh(mergeGeometries(lamps), flatMat({ color: 0xffffff, fog: false })));
  const beamMat = flatMat({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  // a beam fades out as the camera nears it, so flying up through one never washes out the screen
  beamMat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying float vNear;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vNear = smoothstep(15.0, 75.0, -mvPosition.z);');
    shader.fragmentShader = 'varying float vNear;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= vNear;\n#include <opaque_fragment>');
  };
  const beams = new THREE.Mesh(mergeGeometries(cones), beamMat);
  beams.renderOrder = 2;
  world.add(beams);
  const halo = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(225,238,255,.7)');
    g.addColorStop(1, 'rgba(160,190,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
  const glows = new THREE.Points(gg, new THREE.PointsMaterial({ size: 46, map: halo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  glows.renderOrder = 3;
  glows.frustumCulled = false;
  world.add(glows);
}

/* ---------------- red safety netting, orange and blue flags ---------------- */
{
  const net = canvasTexture(64, 64, (ctx) => {
    ctx.strokeStyle = '#ff4a2e';
    ctx.lineWidth = 5;
    for (const k of [4, 36]) {
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, 64); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(64, k); ctx.stroke();
    }
  });
  net.wrapS = net.wrapT = THREE.RepeatWrapping;
  const NET = V3(0.62, 0.6, 0.72), NET_LIT = V3(0.45, 0.4, 0.3);
  const netMat = flatMat({ map: net, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const posts = [];
  for (const side of [-1, 1]) {
    const d = side * FENCE_D;
    world.add(new THREE.Mesh(ribbon(1, (i, k, a) => { surf(i, d, 0, a); a.y = fenceY(i, d) + (k ? 1.55 : 0.05); }, {
      step: 2, from: START - 30,
      uv: (i, k) => [i / 0.85, k ? 3.9 : 0.1],
      colour: (i, k, a) => lit(NET, NET_LIT, glowAt(a.x, a.z, i)),
    }), netMat));
    for (let i = START - 30; i < N; i += 6) {
      const p = surf(i, d);
      posts.push(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 4).translate(p.x, fenceY(i, d) + 0.8, p.z));
    }
  }
  world.add(new THREE.Mesh(mergeGeometries(posts), flatMat({ color: 0xe8452c })));

  // tall banner flags on the snow walls, as in the painting
  const flagGeo = new THREE.PlaneGeometry(1.4, 2.1).translate(0.7, 2.2, 0);
  const spots = [];
  for (let s = START + 20, k = 0; s < FINISH + 40; s += 34, k++) {
    if (SITES.some((l) => s > l - 6 && s < l + HOOP_AT + 6)) continue;
    spots.push([s, k % 2 ? 1 : -1, k % 3 === 1 ? 0x2f6fe0 : 0xff7a1c]);
  }
  const flags = new THREE.InstancedMesh(flagGeo, flatMat({ side: THREE.DoubleSide }), spots.length);
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 4).translate(0, 1.65, 0), flatMat({ color: 0x2b3350 }), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1), c = new THREE.Color();
  spots.forEach(([s, side, colour], n) => {
    const i = wrap(s);
    const p = surf(i, side * (wallOut(i, side) - 0.3), H[i] + wallH(i, side) - 0.1);
    // the flag faces up the run, swung a little outwards
    q.setFromUnitVectors(V3(0, 0, 1), T[i].clone().negate().setY(0).normalize().applyAxisAngle(UP, side * 0.5));
    flags.setMatrixAt(n, m.compose(p, q, one));
    poles.setMatrixAt(n, m.compose(p, q, one));
    const g = glowAt(p.x, p.z, i);
    flags.setColorAt(n, c.set(colour).multiplyScalar(0.7 + 0.35 * g));
  });
  world.add(flags, poles);
}

/* ---------------- snow pines, twigs, drifts and rocks ---------------- */
{
  const sheet = painted(plantsUrl);
  const plantMat = flatMat({ map: sheet, alphaTest: 0.5, side: THREE.DoubleSide });
  plantMat.alphaToCoverage = true;
  plantMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float size = length(instanceMatrix[1].xyz);
      vec3 face = cameraPosition - base;
      face.y = 0.0;
      face = normalize(face);
      vec3 wp = base + vec3(face.z, 0.0, -face.x) * transformed.x * size + vec3(0.0, transformed.y * size, 0.0);
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const lists = Object.fromEntries(Object.keys(PLANTS).map((k) => [k, []]));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** Stand one plant at x,z if it is clear of the run. */
  const sow = (kind, x, z, h, clear) => {
    const near = nearest(x, z);
    if (near.dist < clear) return false;
    if (h > 5 && towers.some((t) => Math.hypot(t.foot.x - x, t.foot.z - z) < 9)) return false;
    const y = groundAt(near.i, Math.sign(near.dl) * near.dist, x, z) - (near.dist < HW + 9 ? 0.45 : 0.1);
    lists[kind].push({ x, y, z, h, far: near.dist, i: near.i });
    return true;
  };
  const pine = (x, z, clear) => {
    const k = rnd();
    const kind = k < 0.4 ? 'pineTall' : k < 0.8 ? 'pineBroad' : 'pineYoung';
    sow(kind, x, z, kind === 'pineYoung' ? 6 + rnd() * 4 : 11 + rnd() * 8, clear);
  };
  const beside = (i, side, d) => [P[i].x + R[i].x * side * d, P[i].z + R[i].z * side * d];
  // pines close beside the run, thicker further out
  for (let n = 0; n < 1500; n++) pine(...beside(Math.floor(rnd() * N), rnd() < 0.5 ? -1 : 1, FENCE_D + 10 + rnd() ** 1.6 * 40), FENCE_D + 9);
  for (let n = 0; n < 420; n++) {
    const i = Math.floor(rnd() * N);
    const [cx, cz] = beside(i, rnd() < 0.5 ? -1 : 1, 60 + rnd() * 260);
    for (let k = 0; k < 5; k++) pine(cx + (rnd() - 0.5) * 30, cz + (rnd() - 0.5) * 30, 50);
  }
  // frosted twigs, drifts, snowy bushes and rocks behind the netting
  for (let i = 0; i < N; i += 3) {
    for (const side of [-1, 1]) {
      const k = rnd();
      const kind = k < 0.25 ? 'bush' : k < 0.5 ? 'fern' : k < 0.85 ? 'tuft' : 'rock';
      sow(kind, ...beside(i, side, FENCE_D + 0.9 + rnd() * 5), 1.2 + rnd() * 1.7, FENCE_D + 0.6);
    }
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
  for (const [kind, list] of Object.entries(lists)) {
    const [x0, y0, x1, y1] = PLANTS[kind];
    const g = new THREE.PlaneGeometry((x1 - x0) / (y1 - y0), 1).translate(0, 0.5, 0);
    const uv = g.attributes.uv;
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (uv.getX(v) ? x1 : x0) / 1024, 1 - (uv.getY(v) ? y0 : y1) / 1024);
    const mesh = new THREE.InstancedMesh(g, plantMat, list.length);
    list.forEach((p, n) => {
      mesh.setMatrixAt(n, m.compose(V3(p.x, p.y, p.z), q, V3(p.h, p.h, p.h)));
      // lit by the floodlights near the run, deep blue further into the night
      const g = glowAt(p.x, p.z, p.i);
      const away = smooth(p.far, 25, 240);
      mesh.setColorAt(n, tint.setRGB(0.55 + 0.45 * g - away * 0.22, 0.62 + 0.4 * g - away * 0.2, 0.95 + 0.12 * g - away * 0.1));
    });
    mesh.frustumCulled = false;
    world.add(mesh);
  }
}
/** Stand a group on the run at distance s, facing back towards the riders. */
function onTrack(group, s) {
  const f = frameAt(s);
  group.position.copy(f.p);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.r, f.u, f.t.clone().negate()));
  world.add(group);
  return group;
}
/** A banner across the run, with a chequered line on the snow. */
function arch(s, text, colour) {
  const checker = canvasTexture(128, 32, (ctx) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#23304a' : '#fff6e3';
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  });
  const banner = canvasTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff6e3';
    ctx.font = '700 40px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
  const g = new THREE.Group();
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 2.4), flatMat({ map: checker }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.08;
  const posts = new THREE.Mesh(mergeGeometries([-1, 1].map((k) => boxAt(0.6, 9, 0.6, k * (HW + 2.6), 4.5, 0))), flatMat({ color: 0x8b98bd }));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 5.8, 1.9), flatMat({ map: banner, side: THREE.DoubleSide }));
  top.position.y = 8.2;
  g.add(line, posts, top);
  return onTrack(g, s);
}
arch(START, 'START', '#2f6fe0');
arch(FINISH, 'FINISH', '#be3f2b');
{
  // grandstands either side of the finish arena
  const steps = [], seats = [[], [], []];
  for (let row = 0; row < 5; row++) {
    steps.push(boxAt(34, 0.7, 1.6, 0, 0.35 + row * 0.7, -row * 1.6));
    for (let k = 0; k < 22; k++) seats[(k + row) % 3].push(boxAt(1.1, 0.7, 0.7, -16 + k * 1.5, 1.05 + row * 0.7, -row * 1.6 - 0.2));
  }
  const steelGeo = mergeGeometries(steps);
  const seatGeos = seats.map((list) => mergeGeometries(list));
  for (const side of [-1, 1]) {
    const stand = new THREE.Group();
    stand.add(new THREE.Mesh(steelGeo, flatMat({ color: 0x8b98bd })));
    [0xd9482f, 0xf6b93b, 0x14a3a0].forEach((c, k) => stand.add(new THREE.Mesh(seatGeos[k], flatMat({ color: c }))));
    const f = frameAt(FINISH + 40);
    const d = side * (FENCE_D + 9);
    stand.position.copy(surf(f.i, d));
    stand.position.y = fenceY(f.i, d);
    // seats face the run
    stand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.t.clone().multiplyScalar(-side).setY(0).normalize(), UP, f.r.clone().multiplyScalar(side)));
    world.add(stand);
  }
}

/* ---------------- answer gantries over the kickers ---------------- */
const OPEN_LO = flight(HOOP_AT / AIR).y - 0.6, OPEN_HI = OPEN_LO + 4.8, OPEN_W = 3.9; // the gap a rider flies through
const CARD_W = 3.9, CARD_H = 2.6;
const BEAM_Y = OPEN_HI + CARD_H + 0.8;
const INK = new THREE.Color(0x23304a), RIGHT = new THREE.Color(0x2e9e5b), PICKED = new THREE.Color(0xf6b93b);
function drawCard(ctx, text, good = false) {
  const w = 256, h = 170;
  ctx.fillStyle = good ? '#2e7d4f' : '#fff6e3';
  ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#23304a';
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = good ? '#ffffff' : text === '?' ? '#be3f2b' : '#23304a';
  ctx.font = `700 ${text.length > 2 ? 104 : 128}px Fredoka, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 8);
}
const gates = JUMPS.map((jump) => {
  const g = new THREE.Group();
  const posts = [-1, 1].map((s) => boxAt(0.6, BEAM_Y + 1, 0.6, s * (HW + 2.4), (BEAM_Y - 1) / 2, 0));
  posts.push(boxAt(HW * 2 + 5.4, 0.5, 0.5, 0, BEAM_Y, 0));
  for (const x of LANES) for (const o of [-1.4, 1.4]) posts.push(boxAt(0.07, BEAM_Y - OPEN_HI, 0.07, x + o, (BEAM_Y + OPEN_HI) / 2, 0));
  g.add(new THREE.Mesh(mergeGeometries(posts), flatMat({ color: 0x8b98bd })));
  const lanes = LANES.map((x) => {
    const frame = new THREE.Mesh(
      mergeGeometries([
        boxAt(0.3, OPEN_HI - OPEN_LO, 0.3, -OPEN_W / 2, (OPEN_HI + OPEN_LO) / 2, 0),
        boxAt(0.3, OPEN_HI - OPEN_LO, 0.3, OPEN_W / 2, (OPEN_HI + OPEN_LO) / 2, 0),
        boxAt(OPEN_W + 0.3, 0.3, 0.3, 0, OPEN_LO, 0),
        boxAt(OPEN_W + 0.3, 0.3, 0.3, 0, OPEN_HI, 0),
      ]),
      new THREE.MeshBasicMaterial({ color: INK.clone(), fog: false, toneMapped: false }),
    );
    frame.position.x = x;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 170;
    drawCard(canvas.getContext('2d'), '?');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    card.position.set(x, OPEN_HI + 0.2 + CARD_H / 2, -0.05);
    g.add(frame, card);
    return { canvas, tex, card, frame };
  });
  onTrack(g, jump.lip + HOOP_AT);
  return { lip: jump.lip, group: g, lanes, on: false, done: false, q: null };
});
/** The gantries this level asks at: lips in riding order. */
const gateLips = () => LEVELS[level].sites.map((k) => SITES[k]);
// cards are oversized while far off and settle onto their hoops as the rider arrives
function sizeCards(gate, toGo) {
  const k = clamp(toGo / 36, 1, 3.1);
  gate.lanes.forEach((l, i) => {
    l.card.scale.setScalar(k);
    l.card.position.set(LANES[i] * k, OPEN_HI + 0.2 + (CARD_H * k) / 2, -0.05);
  });
}
function setCards(gate, values) {
  gate.lanes.forEach((l, k) => {
    drawCard(l.canvas.getContext('2d'), String(values ? values[k] : '?'));
    l.tex.needsUpdate = true;
    l.frame.material.color.copy(INK);
  });
}
let level = 0;
let held = false; // tests freeze the picture with this
const recent = [];
const pickInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
/** One subtraction for this level, with two wrong answers a child could really arrive at. */
function newSum() {
  let a, b, key, tries = 0;
  do {
    if (level === 0) { a = pickInt(2, 10); b = pickInt(1, a - 1); }
    else if (level === 1) { a = pickInt(11, 20); b = pickInt(1, 9); }
    else {
      // both two-digit; half of them need borrowing
      const borrow = Math.random() < 0.5;
      do {
        a = pickInt(20, 99);
        b = pickInt(10, a - 1);
      } while (a - b < 1 || (a % 10 < b % 10) !== borrow);
    }
    key = `${a}-${b}`;
  } while (recent.includes(key) && ++tries < 40);
  recent.push(key);
  if (recent.length > 6) recent.shift();
  const answer = a - b;
  const [ta, ua, tb, ub] = [Math.floor(a / 10), a % 10, Math.floor(b / 10), b % 10];
  const mistakes = [a + b, answer + 1]; // added instead; counted one too many
  if (a >= 10 && ua < ub) {
    mistakes.push(10 * (ta - tb) + (ub - ua)); // took the smaller digit from the larger
    mistakes.push(answer + 10); // borrowed but did not take one off the tens
  }
  const near = [answer - 1, answer + 2, answer - 2, answer + 10, answer - 10];
  const ok = (v, have) => v >= 0 && v !== answer && !have.includes(v);
  const wrong = [];
  for (const v of shuffle(mistakes)) if (wrong.length < 1 && ok(v, wrong)) wrong.push(v);
  for (const v of shuffle([...mistakes, ...near])) if (wrong.length < 2 && ok(v, wrong)) wrong.push(v);
  for (let k = 3; wrong.length < 2; k++) if (ok(answer + k, wrong)) wrong.push(answer + k);
  return { text: `${a} − ${b}`, answer, choices: shuffle([answer, ...wrong]) };
}

/* ---------------- riders ---------------- */
/** Freeze a posed bike into a handful of meshes, keeping the wheels free to spin. */
function bake(model) {
  model.updateMatrixWorld(true);
  const wheels = model.userData.wheels;
  const out = new THREE.Group();
  const byMat = new Map();
  const isWheel = (o) => { for (let p = o; p; p = p.parent) if (wheels.includes(p)) return true; return false; };
  model.traverse((o) => {
    if (!o.isMesh || isWheel(o)) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const flat = g.index ? g.toNonIndexed() : g;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(flat);
  });
  for (const [material, list] of byMat) out.add(new THREE.Mesh(mergeGeometries(list), material));
  out.userData.wheels = wheels.map((w) => {
    const pos = w.getWorldPosition(V3());
    out.add(w);
    w.position.copy(pos);
    return w;
  });
  return out;
}
const shadowTex = canvasTexture(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(18,30,90,.6)');
  g.addColorStop(1, 'rgba(18,30,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});
function blob() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }));
  m.renderOrder = 1;
  return m;
}
/** A rider: `root` is placed on the track, `body` leans, pitches and whips inside it. */
function mount(model) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.order = 'YXZ';
  body.add(model);
  root.add(body);
  return { root, body, model, shadow: blob() };
}
const playerBikes = RIDERS.map((r) => mount(buildBoarder(r.spec)));
const aiBikes = RIDERS.map((r) => mount(bake(buildBoarder(r.spec))));
let pick = 0;
const racers = [];
const inScene = [];
function clearBikes() {
  while (inScene.length) { const o = inScene.pop(); o.parent && o.parent.remove(o); }
}
function addToWorld(...objs) {
  for (const o of objs) { world.add(o); inScene.push(o); }
}
function makeRacers() {
  clearBikes();
  racers.length = 0;
  const others = [0, 1, 2].filter((k) => k !== pick);
  const grid = [
    { k: pick, bike: playerBikes[pick], total: START - 16, d: -2.6, player: true },
    { k: others[0], bike: aiBikes[others[0]], total: START - 8, d: 2.6, skill: 49.8 },
    { k: others[1], bike: aiBikes[others[1]], total: START - 24, d: 2.6, skill: 47.2 },
  ];
  for (const g of grid) {
    const bike = g.bike;
    bike.root.visible = bike.shadow.visible = true;
    bike.root.position.set(0, 0, 0);
    bike.root.quaternion.identity();
    bike.body.rotation.set(0, 0, 0);
    bike.body.position.set(0, 0, 0);
    addToWorld(bike.root, bike.shadow);
    racers.push({ bike, k: g.k, name: RIDERS[g.k].name, total: g.total, d: g.d, v: 0, lat: 0, player: !!g.player, skill: g.skill || 0, lineD: g.d, finished: false, wob: 0, slide: null, cool: 0, stall: 0, zip: 0, slides: 0, clock: 0, hist: [], hopping: false, kick: 0, hitT: 0, hits: 0, helpT: 0, air: null, y: 0, jumped: -1, squash: 0, stand: 0.4, shift: 0, trick: 0, grab: 0, spin: 0, landed: 0 });
  }
}

/* ---------------- input: drag anywhere, or arrow keys / WASD ---------------- */
const input = { steer: 0, throttle: 0, keys: new Set(), drag: null, auto: false };
const joy = document.getElementById('joy');
const knob = joy.querySelector('i');
const JOY_R = 46;
stage.addEventListener('pointerdown', (e) => {
  if (state !== 'race' && state !== 'countdown') return;
  input.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  stage.setPointerCapture(e.pointerId);
  joy.style.left = e.clientX + 'px';
  joy.style.top = e.clientY + 'px';
  knob.style.transform = 'translate(-50%,-50%)';
  joy.hidden = false;
});
stage.addEventListener('pointermove', (e) => {
  if (!input.drag || e.pointerId !== input.drag.id) return;
  const d = input.drag;
  d.x = clamp(d.x, e.clientX - JOY_R, e.clientX + JOY_R);
  d.y = clamp(d.y, e.clientY - JOY_R, e.clientY + JOY_R);
  joy.style.left = d.x + 'px';
  joy.style.top = d.y + 'px';
  const dx = e.clientX - d.x;
  const dy = e.clientY - d.y;
  input.steer = dx / JOY_R;
  input.throttle = -dy / JOY_R;
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
});
function dropDrag() {
  input.drag = null;
  input.steer = 0;
  input.throttle = 0;
  joy.hidden = true;
}
const endDrag = (e) => { if (input.drag && e.pointerId === input.drag.id) dropDrag(); };
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
const KEYMAP = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'b', s: 'b', S: 'b' };
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.key]) { input.keys.add(KEYMAP[e.key]); e.preventDefault(); }
});
window.addEventListener('keyup', (e) => KEYMAP[e.key] && input.keys.delete(KEYMAP[e.key]));
window.addEventListener('blur', () => input.keys.clear());
function readInput() {
  if (input.drag) return { steer: input.steer, throttle: input.throttle };
  const k = input.keys;
  return { steer: (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), throttle: (k.has('u') ? 1 : 0) - (k.has('b') ? 1 : 0) };
}

/* ---------------- UI ---------------- */
const $ = (id) => document.getElementById(id);
const ui = {
  body: document.body, sum: $('sum'), lap: $('lap'), pos: $('pos'), stars: $('stars'), flash: $('flash'),
  count: $('count'), results: $('results'), resTitle: $('resTitle'), resText: $('resText'),
  picker: [...document.querySelectorAll('[data-rider]')], levels: [...document.querySelectorAll('[data-level]')],
  map: $('map'), choicesBox: $('choices'), choices: [...document.querySelectorAll('#choices b')],
};
const ORD = ['1st', '2nd', '3rd'];
let state = 'title';
let countT = 0, goT = 0, raceT = 0, boost = 0, stars = 0, asked = 0, active = null;
const timing = []; // seconds between a sum appearing and take-off (checked by the tests)

function flash(text, good) {
  ui.flash.textContent = text;
  ui.flash.className = good ? 'good show' : 'bad show';
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (ui.flash.className = ''), 1300);
}
function setState(s) {
  state = s;
  ui.body.dataset.state = s;
}
function showTitleBike() {
  clearBikes();
  const bike = playerBikes[pick];
  bike.root.position.set(0, 0, 0);
  bike.root.quaternion.identity();
  bike.body.rotation.set(0, 0, 0);
  bike.body.position.set(0, 0, 0);
  bike.model.userData.pose();
  bike.shadow.position.set(0, 0.01, 0);
  bike.shadow.quaternion.identity();
  bike.shadow.scale.setScalar(1);
  scene.add(bike.root, bike.shadow);
  inScene.push(bike.root, bike.shadow);
  ui.picker.forEach((b, j) => b.setAttribute('aria-pressed', String(j === pick)));
}
function toTitle() {
  sfx.ride(0, false);
  camera.fov = camera.aspect < 1 ? 70 : 58;
  camera.updateProjectionMatrix();
  setState('title');
  ui.results.hidden = true;
  ui.sum.hidden = true;
  ui.count.hidden = true;
  dropDrag();
  racers.length = 0;
  showTitleBike();
}
function startRace() {
  camera.clearViewOffset();
  makeRacers();
  const lips = gateLips();
  for (const g of gates) { g.on = lips.includes(g.lip); g.done = false; g.q = null; g.group.visible = g.on; setCards(g, null); sizeCards(g, 0); }
  stars = 0; asked = 0; boost = 0; raceT = 0; active = null; timing.length = 0;
  countT = 3.0001;
  goT = 0;
  ui.stars.textContent = '★ 0';
  ui.results.hidden = true;
  ui.sum.hidden = true;
  camInit = false;
  setState('countdown');
  gateLogic(racers.find((r) => r.player));
  if (active) active.shownAt = -3;
}
ui.picker.forEach((b, j) => b.addEventListener('click', () => { pick = j; showTitleBike(); }));
const showLevel = () => ui.levels.forEach((b, j) => b.setAttribute('aria-pressed', String(j === level)));
ui.levels.forEach((b, j) => b.addEventListener('click', () => { level = j; showLevel(); try { localStorage.setItem('snow-level', j); } catch {} }));
try { level = clamp(Number(localStorage.getItem('snow-level')) || 0, 0, 2); } catch {}
showLevel();
$('start').addEventListener('click', startRace);
$('again').addEventListener('click', startRace);
for (const ev of ['pointerdown', 'keydown', 'click']) window.addEventListener(ev, sfx.unlock, { capture: true });
const soundButtons = [...document.querySelectorAll('.snd')];
const showSound = () => soundButtons.forEach((b) => {
  b.dataset.off = sfx.isMuted() ? '1' : '';
  b.setAttribute('aria-label', sfx.isMuted() ? 'Turn sound on' : 'Turn sound off');
  const label = b.querySelector('span');
  if (label) label.textContent = sfx.isMuted() ? 'Sound off' : 'Sound on';
});
soundButtons.forEach((b) => b.addEventListener('click', () => { sfx.setMuted(!sfx.isMuted()); showSound(); b.blur(); }));
showSound();
$('home').addEventListener('click', toTitle);
$('quit').addEventListener('click', toTitle);

/* the map: the run seen from the side, top left to bottom right, with the gantries marked */
const mapCtx = ui.map.getContext('2d');
const MAP = (() => {
  const w = 150, h = 112, pad = 12;
  const y0 = P[0].y, y1 = P[N - 1].y;
  return { w, h, x: (s) => pad + (clamp(s, 0, N - 1) / (N - 1)) * (w - pad * 2), y: (s) => pad + ((y0 - P[wrap(s)].y) / (y0 - y1)) * (h - pad * 2) };
})();
ui.map.width = MAP.w * 2;
ui.map.height = MAP.h * 2;
function drawMap() {
  const c = mapCtx;
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.clearRect(0, 0, MAP.w, MAP.h);
  c.lineJoin = 'round';
  c.beginPath();
  for (let s = 0; s < N; s += 40) c.lineTo(MAP.x(s), MAP.y(s));
  c.lineTo(MAP.x(N - 1), MAP.y(N - 1));
  c.lineTo(MAP.w, MAP.h);
  c.lineTo(0, MAP.h);
  c.lineTo(0, MAP.y(0));
  c.closePath();
  c.fillStyle = '#dfe8ff';
  c.fill();
  c.strokeStyle = '#23304a';
  c.lineWidth = 2.5;
  c.stroke();
  for (const lip of gateLips()) {
    c.fillStyle = gates.find((x) => x.lip === lip).done ? '#9aa7c8' : '#2f6fe0';
    c.fillRect(MAP.x(lip) - 1.5, MAP.y(lip) - 11, 3, 9);
  }
  c.fillStyle = '#be3f2b';
  c.fillRect(MAP.x(FINISH) - 1.5, MAP.y(FINISH) - 14, 3, 12);
  c.fillRect(MAP.x(FINISH) + 1.5, MAP.y(FINISH) - 14, 7, 5);
  for (const r of [...racers].sort((a, b) => a.player - b.player)) {
    c.beginPath();
    c.arc(MAP.x(r.total), MAP.y(r.total) - 2, r.player ? 5.5 : 4, 0, Math.PI * 2);
    c.fillStyle = RIDERS[r.k].spec.main;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#23304a';
    c.stroke();
  }
}

/* ---------------- simulation ---------------- */
const laneOf = (d) => LANES.reduce((best, x, k) => (Math.abs(x - d) < Math.abs(LANES[best] - d) ? k : best), 0);

/** Take-off and landing. Returns true while the rider is in the air. */
function airborne(r, dt) {
  if (!r.air) {
    for (let j = 0; j < JUMPS.length; j++) {
      const since = r.total - JUMPS[j].lip;
      if (since >= 0 && since < 6 && r.jumped < j) {
        r.jumped = j;
        r.air = { from: r.total - since, lane: laneOf(r.d), spin: 0, flip: 0, armed: false, manual: false, turning: 0 };
        r.trick = 0;
        if (r.player) sfx.play('jump');
        break;
      }
    }
  }
  if (!r.air) return false;
  r.v = Math.max(r.v, MIN_AIR_V);
  r.total += r.v * dt;
  // in the air the lane is fixed: glide to its middle and fly clean through the hoop
  r.d += (LANES[r.air.lane] - r.d) * Math.min(1, dt * 6);
  r.lat *= Math.exp(-dt * 8);
  const u = (r.total - r.air.from) / AIR;
  if (u >= 1) {
    const named = r.player && trickName(r.air);
    r.air = null;
    r.squash = 0.28;
    r.trick = 0;
    r.landed = 1;
    if (r.player) sfx.play('land');
    if (r.stumble) { r.v *= 0.5; r.wob = 0.8; r.stall = 0.7; r.stumble = false; }
    else if (named) {
      // a landed trick, unless the answer was wrong: a little extra push
      r.zip = Math.max(r.zip, 0.8);
      flash(`${named}!`, true);
      sfx.play('style');
    }
    return false;
  }
  return true;
}
const TURN = Math.PI * 2;
const SPIN_RATE = TURN / 0.75, FLIP_RATE = TURN / 0.9; // radians a second
/** What the player did in the air, in words, or '' for nothing. */
function trickName(a) {
  if (!a.manual) return '';
  const spins = Math.round(Math.abs(a.spin) / TURN), flips = Math.round(Math.abs(a.flip) / TURN);
  const flip = flips ? `${flips > 1 ? 'Double ' : ''}${a.flip > 0 ? 'Backflip' : 'Front flip'}` : '';
  const spin = spins ? `${360 * spins}` : '';
  return [flip, spin].filter(Boolean).join(' ');
}
/** Tricks in the air: left and right spin, down flips backwards, up flips forwards. Whatever is half done
    finishes itself before touchdown, so every landing is clean. */
function airTricks(r, dt, ctl) {
  const a = r.air;
  const u = (r.total - a.from) / AIR;
  // a key or thumb still held from choosing the lane does nothing until it lets go once
  if (!a.armed && Math.abs(ctl.steer) < 0.3 && Math.abs(ctl.throttle) < 0.3) a.armed = true;
  const late = u > 0.76;
  const spin = a.armed && !late && Math.abs(ctl.steer) > 0.35 ? -Math.sign(ctl.steer) : 0;
  const flip = a.armed && !late && Math.abs(ctl.throttle) > 0.45 ? -Math.sign(ctl.throttle) : 0;
  if ((spin || flip) && !a.manual) { a.manual = true; r.trick = 0; }
  if ((spin || flip) && !a.turning) sfx.play('spin');
  a.turning = spin || flip ? 1 : 0;
  const settle = (now, rate) => {
    // let go: carry on to the nearest whole turn, a bit quicker near the ground
    const goal = Math.round(now / TURN) * TURN;
    const step = rate * (late ? 1.6 : 1) * dt;
    return now + clamp(goal - now, -step, step);
  };
  a.spin = spin ? a.spin + spin * SPIN_RATE * dt : settle(a.spin, SPIN_RATE);
  a.flip = flip ? a.flip + flip * FLIP_RATE * dt : settle(a.flip, FLIP_RATE);
}
/** A quick flick from one side to the other throws the back wheel out. */
function slideCheck(r, dt, steer) {
  r.clock += dt;
  r.hist.push([r.clock, steer]);
  while (r.hist[0][0] < r.clock - 0.17) r.hist.shift();
  r.cool = Math.max(0, r.cool - dt);
  r.zip = Math.max(0, r.zip - dt);
  if (r.slide) {
    r.slide.t += dt;
    if (r.slide.t >= 0.65) r.slide = null;
  }
  if (r.finished || r.cool > 0 || r.v < 22 || Math.abs(steer) < 0.6) return;
  if (!r.hist.some(([, was]) => was * steer < 0 && Math.abs(was) > 0.55)) return;
  // not on the lip of an answer jump: take off straight
  if (toNext(SITES, r.total) < 22) return;
  r.slide = { t: 0, dir: Math.sign(steer) };
  r.cool = 0.8;
  r.zip = 1;
  r.slides++;
  sfx.play('skid');
}
function stepPlayer(r, dt, ctl) {
  if (airborne(r, dt)) { r.slide = null; r.hist.length = 0; if (r.air && !ctl.auto) airTricks(r, dt, ctl); return; }
  const f = frameAt(r.total);
  slideCheck(r, dt, ctl.steer);
  let a;
  if (r.finished) a = -14;
  else if (ctl.throttle < -0.45) a = ((ctl.throttle + 0.45) / 0.55) * 44; // a dead zone: thumbs dip while flicking
  else {
    let target = CRUISE + (MAX_V - CRUISE) * clamp(ctl.throttle, 0, 1) + (r.zip > 0 ? 7 : 0);
    if (boost > 0) target = BOOST_V;
    a = r.v < target ? (boost > 0 || r.zip > 0 ? 32 : 26) : -Math.min(14, (r.v - target) * 2.5);
    if (r.stall > 0 && r.v < target) a = 6;
    r.stall = Math.max(0, r.stall - dt);
  }
  r.v = Math.min(r.v + a * dt, BOOST_V + 2);
  if (r.total > LEN - 60) r.v = Math.min(r.v, Math.max(0, LEN - 20 - r.total));
  const offroad = Math.abs(r.d) > HW + 0.6;
  if (offroad && r.v > 15) r.v -= (r.v - 15) * Math.min(1, dt * 2);
  r.v = Math.max(0, r.v);
  // a bend carries the bike outward until you steer into it; straights hold your line
  const steer = r.finished ? clamp(-r.d * 0.15 + (f.kl * r.v * r.v * DRIFT) / STEER, -1, 1) : ctl.steer;
  const into = clamp(steer * Math.sign(f.kl) * 3, 0, 1);
  const pull = f.kl * r.v * r.v * DRIFT * (r.finished ? 1 : 1 - ASSIST * into);
  const lat = steer * STEER * (r.slide ? 1.15 : 1) * Math.min(1, r.v / 12) - pull;
  r.lat += (lat - r.lat) * Math.min(1, dt * 11);
  r.helpT = Math.abs(ctl.steer) > 0.12 ? 1 : Math.max(0, r.helpT - dt);
  if (r.helpT > 0 && r.lat * r.d > 0) r.lat *= 1 - GUARD * clamp((Math.abs(r.d) - (HW - 3.5)) / 2.5, 0, 1) * Math.min(1, dt * 14);
  r.kick *= Math.exp(-dt * 4);
  r.hitT = Math.max(0, r.hitT - dt);
  r.d += (r.lat + r.kick) * dt;
  // hands off on a straight: settle into the middle of the nearest lane
  if (!r.finished && Math.abs(ctl.steer) < 0.12 && Math.abs(pull) < 2.5 && Math.abs(r.d) < HW) {
    r.d += (LANES[laneOf(r.d)] - r.d) * Math.min(1, dt * 1.4);
  }
  const wall = FENCE_D - 1.3;
  if (Math.abs(r.d) > wall) {
    const side = Math.sign(r.d);
    r.d = side * wall;
    r.lat = 0;
    if (r.hitT === 0 && r.v > 6) {
      r.v *= 0.7;
      r.kick = -side * 11;
      r.wob = 0.5;
      r.hitT = 0.7;
      r.hits++;
      sfx.play('bump');
    }
  }
  r.total += r.v * dt;
}
function stepAI(r, dt, player) {
  if (airborne(r, dt)) return;
  const f = frameAt(r.total);
  const vCorner = Math.sqrt((GRIP * 2.5) / Math.max(1e-4, AHEAD_K[f.i]));
  const gap = player ? player.total - r.total : 0;
  const band = 1 + clamp(gap / 220, -0.07, 0.14);
  // The sums decide the race: opponents push when answers go wrong and ease off when they go right.
  const quiz = asked ? 1 + 0.14 * (0.5 - stars / asked) : 1;
  const target = r.finished ? Math.max(0, Math.min(12, LEN - 40 - r.total)) : Math.min(r.skill * band * quiz, vCorner);
  r.v += clamp(target - r.v, -40 * dt, 24 * dt);
  r.v = Math.max(0, r.v);
  const ahead = KL[wrap(f.i + 25)];
  let want = r.lineD + Math.sign(ahead) * Math.min(3, Math.abs(ahead) * 90);
  if (player) {
    const dz = player.total - r.total;
    if (dz > 0 && dz < 14 && Math.abs(player.d - r.d) < 2.8) want = player.d > 0 ? player.d - 3.4 : player.d + 3.4;
  }
  want = clamp(want, -HW + 1.4, HW - 1.4);
  const lat = clamp((want - r.d) * 2, -6, 6);
  r.lat += (lat - r.lat) * Math.min(1, dt * 6);
  r.d += r.lat * dt;
  r.total += r.v * dt;
}
function collide() {
  for (let a = 0; a < racers.length; a++) for (let b = a + 1; b < racers.length; b++) {
    const A = racers[a], B = racers[b];
    if (A.air || B.air) continue;
    const dz = A.total - B.total, dd = A.d - B.d;
    if (Math.abs(dz) < 3.4 && Math.abs(dd) < 1.8) {
      const push = (1.8 - Math.abs(dd)) * 0.5 * (Math.sign(dd) || 1);
      A.d += push;
      B.d -= push;
      const [front, back] = dz > 0 ? [A, B] : [B, A];
      back.v = Math.min(back.v, front.v * 0.96);
    }
  }
}
function gateLogic(player) {
  if (!active) {
    const g = gates.filter((x) => x.on && !x.done && x.lip + HOOP_AT > player.total).sort((x, y) => x.lip - y.lip)[0];
    if (g && g.lip - player.total < LEVELS[level].see) {
      g.q = newSum();
      g.shownAt = raceT;
      g.picked = -1;
      setCards(g, g.q.choices);
      ui.sum.textContent = `${g.q.text} = ?`;
      ui.choices.forEach((c, k) => (c.textContent = g.q.choices[k]));
      ui.sum.hidden = false;
      active = g;
      sfx.play('sum');
    }
  }
  const g = active;
  if (!g) return;
  const toLip = g.lip - player.total;
  sizeCards(g, Math.max(0, toLip + HOOP_AT));
  ui.choicesBox.classList.toggle('away', toLip < 45);
  if (g.picked < 0) {
    const mine = laneOf(player.d);
    ui.choices.forEach((c, k) => c.classList.toggle('mine', k === mine));
    g.lanes.forEach((l, k) => l.frame.material.color.copy(k === mine && toLip < 90 ? PICKED : INK));
    if (toLip <= 0) {
      g.picked = player.air ? player.air.lane : laneOf(player.d);
      timing.push(raceT - g.shownAt);
      ui.choices.forEach((c, k) => c.classList.toggle('mine', k === g.picked));
      const answer = g.q.choices.indexOf(g.q.answer);
      g.lanes.forEach((l, k) => l.frame.material.color.copy(k === answer ? RIGHT : INK));
      drawCard(g.lanes[answer].canvas.getContext('2d'), String(g.q.answer), true);
      g.lanes[answer].tex.needsUpdate = true;
    }
  }
  if (g.picked >= 0 && toLip + HOOP_AT <= 0) {
    asked++;
    const right = g.q.choices.indexOf(g.q.answer);
    if (g.picked === right) {
      stars++;
      boost = 2.4;
      player.trick = 1;
      flash('Big air! ★', true);
      sfx.play('right');
    } else {
      player.stumble = true;
      flash(`${g.q.text} = ${g.q.answer}`, false);
      sfx.play('wrong');
    }
    ui.stars.textContent = `★ ${stars}`;
    ui.sum.hidden = true;
    const done = g;
    g.q = null;
    g.done = true;
    active = null;
    setTimeout(() => { if (!done.q) setCards(done, null); }, 1800);
  }
}
function finish(player) {
  player.finished = true;
  const place = 1 + racers.filter((r) => !r.player && r.total > player.total).length;
  ui.resTitle.textContent = place === 1 ? 'You won! 🏆' : `You finished ${ORD[place - 1]}`;
  ui.resText.textContent = `${stars} of ${asked} sums right · ${raceT.toFixed(1)} seconds`;
  ui.results.hidden = false;
  ui.sum.hidden = true;
  sfx.play(place === 1 ? 'win' : 'finish');
  dropDrag();
  setState('done');
}

/* ---------------- drawing the riders ---------------- */
const basis = new THREE.Matrix4(), negT = V3(), tmp = V3();
function place(r, dt, t, steer) {
  const f = frameAt(r.total);
  const ground = heightAt(r.total);
  let pitch, whip = 0, roll = 0, stand = 0.4, grab = 0, flip = 0;
  if (r.air) {
    const u = clamp((r.total - r.air.from) / AIR, 0, 1);
    const a = flight(u);
    r.y = a.y;
    pitch = Math.atan(a.slope) * 0.85 * (1 - smooth(u, 0.82, 1)) - Math.atan(0.1) * smooth(u, 0.82, 1);
    stand = u > 0.86 ? 0.25 : 0.8; // stretch out in the air, soak up the landing
    if (r.trick && !r.air.manual) {
      // a right answer and no trick of the player's own: tuck, grab the board and spin a full turn
      const k = clamp((u - 0.5) / 0.42, 0, 1);
      whip = TURN * smooth(k, 0, 1);
      grab = Math.sin(Math.PI * k);
      roll = 0.2 * grab;
    }
    if (r.air.manual) {
      whip = r.air.spin;
      flip = r.air.flip;
      // tuck tight while turning over, grab while spinning
      const over = Math.abs(Math.sin(r.air.flip / 2)), round = Math.abs(Math.sin(r.air.spin / 2));
      grab = Math.max(over, round * 0.8);
      stand = 0.8 - 0.5 * over;
    }
  } else {
    r.y = ground;
    let hop = -1;
    for (const lip of HOPS) {
      const since = r.total - lip;
      if (since >= 0 && since < HOP_LEN) hop = since / HOP_LEN;
    }
    if (hop >= 0) r.y = Math.max(ground, 1.15 * (1 - hop) + 9 * hop * (1 - hop));
    if (r.player && hop >= 0 && !r.hopping) sfx.play('jump');
    if (hop < 0 && r.hopping) { r.squash = 0.2; if (r.player) sfx.play('land'); }
    r.hopping = hop >= 0;
    const slope = (heightAt(r.total + 0.7) - heightAt(r.total - 0.7)) / 1.4;
    // the lip of a kicker drops away sharply: do not tip the board over it
    pitch = slope < -0.4 ? 0.3 : Math.atan(slope);
    if (hop >= 0) {
      pitch = (0.5 - hop) * 0.7;
      stand = 0.85;
      whip = Math.sin(Math.PI * hop) * 0.35 * (r.lat > 0 ? -1 : 1);
    }
    // crouch on the run-in to a kicker, ready to pop off the lip
    const next = toNext(SITES, r.total);
    if (next < 26) stand = 0.02;
    roll = clamp(-r.lat * 0.022 - f.kl * r.v * r.v * 0.0045, -0.42, 0.42);
    // ride up the snow wall when steering wide
    const side = Math.sign(r.d), i = wrap(r.total);
    r.y += wallH(i, side) * smooth(Math.abs(r.d), HW, wallOut(i, side));
  }
  r.squash = Math.max(0, r.squash - dt);
  if (r.squash > 0) stand = 0;
  // how far the back wheel has stepped out: quick to go, slower to come back
  const out = r.slide ? Math.min(1, r.slide.t / 0.1) * (r.slide.t > 0.35 ? (0.65 - r.slide.t) / 0.3 : 1) : 0;
  const side = r.slide ? r.slide.dir : 0;
  whip -= side * out * 0.85;
  roll -= side * out * 0.28;
  const wob = r.wob > 0 ? Math.sin(t * 28) * 0.09 : 0;
  const root = r.bike.root;
  root.position.copy(f.p).addScaledVector(f.r, r.d).addScaledVector(f.u, -r.d * f.bank + r.y);
  negT.copy(f.t).negate();
  basis.makeBasis(f.r, f.u, negT);
  root.quaternion.setFromRotationMatrix(basis);
  const body = r.bike.body;
  const k = Math.min(1, dt * 14);
  const turnTo = (now, goal) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now)) * k;
  body.rotation.x = turnTo(body.rotation.x, pitch + flip);
  // turn the short way round, so a spin unwinds cleanly when it lands
  const yaw = -RIDE_YAW - r.lat * 0.03 + whip + wob;
  body.rotation.y += Math.atan2(Math.sin(yaw - body.rotation.y), Math.cos(yaw - body.rotation.y)) * k;
  body.rotation.z += (roll + (r.air ? 0 : -f.bank) - body.rotation.z) * k;
  body.position.set(0, r.squash > 0 ? -0.12 * Math.sin((r.squash / 0.28) * Math.PI) : 0, 0);
  if (flip) {
    // turn over around the rider's middle, not the board
    const over = body.rotation.x - pitch;
    pivot.set(0, 1 - Math.cos(over), -Math.sin(over)).applyAxisAngle(UP, body.rotation.y);
    body.position.add(pivot);
  }
  // the player's rider moves: up over ramps, down to land, into the turns
  const fork = r.bike.model.userData.fork;
  if (fork) fork.rotation.y = out ? side * out * 0.5 : -(r.player ? steer : 0) * 0.16;
  const pose = r.bike.model.userData.pose;
  if (pose) {
    r.stand += (stand - r.stand) * Math.min(1, dt * 9);
    r.shift += ((r.air ? 0 : steer) - r.shift) * Math.min(1, dt * 7);
    r.grab += (grab - r.grab) * Math.min(1, dt * 12);
    pose(r.stand, r.shift, r.grab);
  }
  r.bike.model.userData.wheels.forEach((w) => (w.rotation.x -= (r.v * dt) / 0.62));
  if (dt > 0 && out > 0.2 && !r.air) {
    // roost: the rear wheel digs in and sprays to the outside
    behind.copy(f.t).negate().multiplyScalar(Math.cos(out * 0.85)).addScaledVector(f.r, -side * Math.sin(out * 0.85));
    wheelAt.copy(root.position).addScaledVector(behind, 1.5);
    behind.addScaledVector(f.r, -side * 1.3);
    kick(wheelAt, behind, Math.ceil(dt * 800 * out), 11);
    puff(wheelAt, Math.ceil(dt * 110 * out));
  }
  if (dt > 0 && !r.air && r.v > 9) {
    // the board's edge throws a fan of snow to the outside of each turn, and a light trail behind
    const carve = clamp(Math.abs(r.lat) / 9, 0, 1);
    const away = -Math.sign(r.lat) || 1;
    behind.copy(f.t).multiplyScalar(-0.6).addScaledVector(f.r, away * (0.3 + 1.6 * carve));
    edge.copy(root.position).addScaledVector(f.t, -0.7).addScaledVector(f.r, away * 0.25);
    const rate = (r.player ? 1 : 0.45) * (r.v / MAX_V);
    kick(edge, behind, Math.floor(dt * rate * (200 + 900 * carve) + Math.random()), 2 + 4 * carve);
    if (Math.random() < dt * (6 + 40 * carve) * rate) puff(edge, 1);
    if (r.landed) {
      behind.copy(f.t).negate();
      kick(root.position, behind, r.player ? 70 : 30, 10);
      puff(root.position, r.player ? 14 : 6);
    }
  }
  r.landed = 0;
  const shadow = r.bike.shadow;
  shadow.position.copy(f.p).addScaledVector(f.r, r.d).addScaledVector(f.u, -r.d * f.bank + ground + 0.09);
  shadow.quaternion.copy(root.quaternion);
  shadow.scale.setScalar(1 / (1 + (r.y - ground) * 0.12));
}

/* ---------------- flying snow ---------------- */
const DUST = 1600;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const grain = canvasTexture(32, 32, (ctx) => {
  // a soft snow crystal
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
});
const dustPos = new Float32Array(DUST * 3), dustCol = new Float32Array(DUST * 4), dustVel = new Float32Array(DUST * 3), dustLife = new Float32Array(DUST);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 4));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.55, map: grain, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
dust.frustumCulled = false;
world.add(dust);
const clods = [new THREE.Color(0xffffff), new THREE.Color(0xe6eeff), new THREE.Color(0xcfdcff), new THREE.Color(0xf4f8ff)];
let nextGrain = 0;
/* the soft cloud that billows behind a slide */
const PUFFS = 240;
const puffPos = new Float32Array(PUFFS * 3), puffCol = new Float32Array(PUFFS * 4), puffLife = new Float32Array(PUFFS);
const puffGeo = new THREE.BufferGeometry();
puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
puffGeo.setAttribute('color', new THREE.BufferAttribute(puffCol, 4));
const soft = canvasTexture(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});
const cloud = new THREE.Points(puffGeo, new THREE.PointsMaterial({ size: 2.3, map: soft, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
cloud.frustumCulled = false;
world.add(cloud);
const tan = new THREE.Color(0xeef4ff);
let nextPuff = 0;
function puff(at, n) {
  if (calm) return;
  for (let k = 0; k < n; k++) {
    const d = (nextPuff = (nextPuff + 1) % PUFFS);
    puffLife[d] = 0.35 + Math.random() * 0.35;
    puffPos.set([at.x + (Math.random() - 0.5) * 1.4, at.y + 0.3 + Math.random() * 0.5, at.z + (Math.random() - 0.5) * 1.4], d * 3);
    puffCol.set([tan.r, tan.g, tan.b, 0.5], d * 4);
  }
}

function kick(at, back, n, spread) {
  if (calm) return;
  for (let k = 0; k < n; k++) {
    const d = (nextGrain = (nextGrain + 1) % DUST);
    const c = clods[d % 4];
    dustLife[d] = 0.35 + Math.random() * 0.3;
    dustPos.set([at.x + (Math.random() - 0.5) * 0.9, at.y + 0.15 + Math.random() * 0.4, at.z + (Math.random() - 0.5) * 0.9], d * 3);
    dustVel.set([back.x * (1 + Math.random() * 4) + (Math.random() - 0.5) * spread, 1.5 + Math.random() * 6, back.z * (1 + Math.random() * 4) + (Math.random() - 0.5) * spread], d * 3);
    dustCol.set([c.r, c.g, c.b, 0.9], d * 4);
  }
}
function updateDust(dt) {
  for (let d = 0; d < PUFFS; d++) {
    puffLife[d] = Math.max(0, puffLife[d] - dt);
    puffPos[d * 3 + 1] += 1.8 * dt;
    puffCol[d * 4 + 3] = clamp(puffLife[d] * 1.1, 0, 0.5);
  }
  puffGeo.attributes.position.needsUpdate = true;
  puffGeo.attributes.color.needsUpdate = true;
  for (let d = 0; d < DUST; d++) {
    if (dustLife[d] <= 0) continue;
    dustLife[d] -= dt;
    dustVel[d * 3 + 1] -= 14 * dt;
    for (let a = 0; a < 3; a++) dustPos[d * 3 + a] += dustVel[d * 3 + a] * dt;
    dustCol[d * 4 + 3] = clamp(dustLife[d] * 2.6, 0, 0.9);
  }
  dustGeo.attributes.position.needsUpdate = true;
  dustGeo.attributes.color.needsUpdate = true;
}
const wheelAt = V3(), behind = V3(), pivot = V3(), edge = V3();

/* ---------------- camera ---------------- */
let camInit = false;
const camPos = V3(), camLook = V3(), want = V3(), look = V3(), road = V3();
function chase(r, dt) {
  const f = frameAt(r.total);
  const portrait = camera.aspect < 1;
  let back = portrait ? 12 : 10.5;
  const up = portrait ? 5.6 : 4.8;
  // look up at the hoops on the run-in to a jump
  const next = toNext(SITES, r.total);
  const eyes = r.air ? 1 : 1 - smooth(next, 10, 90);
  road.copy(f.p).addScaledVector(f.r, r.d * (1 - eyes * (portrait ? 0.55 : 0.3)));
  if (portrait) back += eyes * 5;
  want.copy(road).addScaledVector(f.t, -back).addScaledVector(UP, up + r.y * 0.62);
  if (r.air) back += 2.5;
  look.copy(road).addScaledVector(f.t, 15).addScaledVector(UP, 1.4 + eyes * 3.6 + r.y * 0.55);
  if (!camInit) { camPos.copy(want); camLook.copy(look); camInit = true; }
  camPos.lerp(want, 1 - Math.exp(-dt * 10));
  camLook.lerp(look, 1 - Math.exp(-dt * 11));
  const fov = (portrait ? 70 : 58) + clamp((r.v - 40) * 0.42, 0, 10);
  if (Math.abs(fov - camera.fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

/* ---------------- loop ---------------- */
let last = performance.now();
let t = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  t += dt;
  const title = state === 'title';
  world.visible = !title;
  sky.visible = !title;
  scene.fog = title ? null : FOG;

  if (title) {
    const b = playerBikes[pick];
    b.root.rotation.y += dt * 0.45;
    b.shadow.rotation.y = b.root.rotation.y;
    const portrait = camera.aspect < 1;
    const short = stage.clientHeight < 500;
    camera.position.set(0, portrait ? 4.2 : 3.4, portrait ? 17 : 12.5);
    camera.lookAt(0, portrait ? 1.7 : 1.9, 0);
    const w = stage.clientWidth, h = stage.clientHeight;
    if (short && !portrait) camera.setViewOffset(w, h, w * 0.2, 0, w, h);
    else camera.clearViewOffset();
  } else {
    const player = racers.find((r) => r.player);
    let ctl = readInput();
    if (input.auto) ctl = autoDrive(player);
    if (state === 'countdown') {
      const before = Math.ceil(countT);
      countT -= dt;
      if (countT > 0 && Math.ceil(countT) < before) sfx.play('count');
      ui.count.textContent = String(Math.max(1, Math.ceil(countT)));
      ui.count.hidden = false;
      if (countT <= 0) { setState('race'); sfx.play('go'); goT = 0.9; ui.count.textContent = 'GO!'; }
    }
    if (state === 'race' || state === 'done') {
      if (!held) step(dt, ctl, player);
      goT -= dt;
      ui.count.hidden = goT <= 0;
      const all = gateLips().length;
      ui.lap.textContent = `Gate ${Math.min(all, asked + 1)}/${all}`;
      const placeNow = 1 + racers.filter((r) => !r.player && r.total > player.total).length;
      ui.pos.textContent = ORD[placeNow - 1];
    }
    for (const r of racers) place(r, state === 'countdown' || held ? 0 : dt, t, ctl.steer);
    if (!held) updateDust(state === 'countdown' ? 0 : dt);
    chase(player, dt || 1 / 60);
    for (const g of gates) {
      g.group.visible = g.on && g.lip + HOOP_AT - player.total > -40 && g.lip - player.total < 1100;
      if (!g.group.visible) continue;
      const z = g.group.worldToLocal(road.copy(camera.position)).z; // positive: still in front of the gantry
      const clear = !(z > -2 && z < 6 && Math.abs(road.x) < HW + 3);
      for (const l of g.lanes) l.frame.visible = l.card.visible = clear;
    }
    for (const r of racers) r.bike.root.visible = r.bike.shadow.visible = r.player || r.bike.root.position.distanceTo(camera.position) > 8;
    sfx.ride(player.v / MAX_V, state !== 'done', Math.abs(player.d) > HW + 0.6, !!player.air, clamp(Math.abs(player.lat) / 9, 0, 1));
    sky.position.copy(camera.position);
    drawMap();
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function step(dt, ctl, player) {
  if (state === 'race') raceT += dt;
  boost = Math.max(0, boost - dt);
  for (const r of racers) {
    r.wob = Math.max(0, r.wob - dt);
    if (r.player) stepPlayer(r, dt, ctl);
    else stepAI(r, dt, player);
    if (!r.finished && r.total >= FINISH && !r.player) r.finished = true;
  }
  collide();
  if (state === 'race') {
    gateLogic(player);
    if (player.total >= FINISH) finish(player);
  }
}

/* test drivers */
// a rough stand-in for a young player: sees things 0.4 s late, steers all or nothing, never brakes
const seen = [];
const targetLane = (wrong) => {
  if (!active || !active.q) return 0;
  const right = active.q.choices.indexOf(active.q.answer);
  return LANES[wrong ? (right + 1) % 3 : right];
};
function childDrive(r) {
  seen.push(targetLane(false) - r.d);
  const err = seen.length > 24 ? seen.shift() : 0;
  return { steer: Math.abs(err) > 1.4 ? Math.sign(err) : 0, throttle: 0 };
}
function autoDrive(r) {
  const f = frameAt(r.total);
  const vC = Math.sqrt((GRIP * 2.2) / Math.max(1e-4, AHEAD_K[f.i]));
  const targetD = targetLane(input.autoRight === false);
  return { steer: clamp((targetD - r.d) * 0.5 - r.lat * 0.08 + (f.kl * r.v * r.v * DRIFT) / STEER, -1, 1), throttle: r.v < vC - 2 ? 1 : r.v > vC + 3 ? -0.6 : 0.2, auto: true };
}

function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = w + 'px';
  renderer.domElement.style.height = h + 'px';
  camera.aspect = w / h;
  camera.fov = w < h ? 70 : 58;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();
toTitle();
requestAnimationFrame(frame);

window.__race = {
  start: startRace,
  auto: (on, right = true) => { input.auto = on; input.autoRight = right; },
  info: () => ({ len: Math.round(LEN), jumps: JUMPS.map((j) => ({ lip: Math.round(j.lip), runUp: Math.round(j.runUp), bendInLast110: +Math.max(...Array.from({ length: 110 }, (_, k) => Math.abs(frameAt(j.lip - k).kl))).toFixed(4) })) }),
  towers: () => towers.map((t) => { const v = t.head.clone().project(camera); return { s: t.s, side: t.side, x: +v.x.toFixed(2), y: +v.y.toFixed(2), z: +v.z.toFixed(3), head: t.head.toArray().map(Math.round) }; }),
  layout: () => {
    let folds = 0, closest = 1e9;
    for (let i = 0; i + 1 < N; i++) if (T[i].dot(T[i + 1]) < 0.98) folds++;
    for (let i = 0; i < N; i += 2) for (let j = i + 150; j < N; j += 2) {
      closest = Math.min(closest, Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z));
    }
    return { len: Math.round(LEN), folds, closestOtherPart: Math.round(closest), trackWidth: HW * 2, points: P.filter((_, i) => i % 4 === 0).map((p) => [Math.round(p.x), Math.round(p.z)]) };
  },
  state: () => {
    const p = racers.find((r) => r.player);
    return { state, total: p && Math.round(p.total), v: p && Math.round(p.v), d: p && +p.d.toFixed(2), air: !!(p && p.air), y: p && +p.y.toFixed(1), slides: p && p.slides, stars, asked, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  },
  // race without drawing; returns how it went and the shortest time anyone had to choose a lane
  sim: (mode, secs = 240) => {
    startRace();
    setState('race');
    seen.length = 0;
    const p = racers.find((r) => r.player);
    input.autoRight = mode !== 'wrong';
    let time = 0, off = 0, hoopMiss = 0;
    while (time < secs && state === 'race') {
      const dt = 1 / 60;
      time += dt;
      const ctl = mode === 'nosteer' ? { steer: 0, throttle: 0 } : mode === 'child' || mode === 'flick' ? childDrive(p) : autoDrive(p);
      if (mode === 'flatout') ctl.throttle = 1;
      // wiggle left-right every couple of seconds while there is no jump close
      if (mode === 'flick' && time % 2 < 0.3) ctl.steer = time % 2 < 0.15 ? -1 : 1;
      step(dt, ctl, p);
      if (p.air) {
        const u = (p.total - p.air.from) / AIR;
        if (Math.abs(u - HOOP_AT / AIR) < 0.02 && Math.abs(p.d - LANES[p.air.lane]) > 0.9) hoopMiss++;
      }
      if (Math.abs(p.d) > HW + 0.6) off += dt;
    }
    input.autoRight = true;
    const place = 1 + racers.filter((r) => !r.player && r.total > p.total).length;
    return { slides: p.slides, place, choiceTimes: timing.map((x) => +x.toFixed(1)).join(' '), time: Math.round(time), offTrack: Math.round(off), fenceHits: p.hits, sums: `${stars}/${asked}`, hoopMiss };
  },
  // jump the player to just before a ramp, for screenshots
  warp: (jump, before, speed = 36) => {
    const p = racers.find((r) => r.player);
    p.total = gateLips()[jump] - before;
    p.v = speed;
    camInit = false;
  },
  // drive on without drawing until the player is `before` short of ramp `jump` (negative: past the lip), then hold
  stage: (jump, before, wrong = false) => {
    if (state !== 'race') { startRace(); setState('race'); ui.count.hidden = true; }
    const p = racers.find((r) => r.player);
    input.autoRight = !wrong;
    const goal = gateLips()[jump] - before;
    for (let n = 0; n < 20000 && p.total < goal && state === 'race'; n++) {
      step(1 / 60, autoDrive(p), p);
      for (const r of racers) place(r, 1 / 60, n / 60, 0);
      updateDust(1 / 60);
    }
    input.autoRight = true;
    held = true;
    camInit = false;
  },
  release: () => { held = false; },
  // ride off gantry `jump` holding `ctl` in the air; stop at `upTo` of the way through the flight (1: after landing)
  trick: (jump, ctl, upTo = 1) => {
    window.__race.stage(jump, 30);
    const p = racers.find((r) => r.player);
    const still = { steer: 0, throttle: 0 };
    let n = 0, wasAir = false;
    for (; n < 900; n++) {
      const u = p.air ? (p.total - p.air.from) / AIR : 0;
      if (p.air) wasAir = true;
      if ((p.air && u >= upTo) || (wasAir && !p.air && n > 0 && upTo >= 1 && (n -= 0, true) && p.squash < 0.05)) break;
      step(1 / 60, p.air && u > 0.06 ? ctl : still, p);
      for (const r of racers) place(r, 1 / 60, n / 60, ctl.steer);
      updateDust(1 / 60);
    }
    held = true;
    camInit = false;
    return { air: !!p.air, spin: p.air ? +p.air.spin.toFixed(2) : null, flip: p.air ? +p.air.flip.toFixed(2) : null, flash: ui.flash.textContent, stars, v: Math.round(p.v) };
  },
  // put the bike on a clear stretch and throw a slide, for screenshots
  flick: (at, dir = 1) => {
    if (state !== 'race') { startRace(); setState('race'); ui.count.hidden = true; }
    const p = racers.find((r) => r.player);
    p.total = at;
    p.v = CRUISE;
    p.d = 0;
    p.slide = null;
    p.cool = 0;
    p.hist = [];
    camInit = false;
    for (let n = 0; n < 26; n++) {
      step(1 / 60, { steer: n < 8 ? -dir : n < 20 ? dir : 0, throttle: 0 }, p);
      for (const r of racers) place(r, 1 / 60, n / 60, 0);
      updateDust(1 / 60);
    }
    held = true;
    camInit = false;
    return { sliding: !!p.slide, slides: p.slides, edge: HOPS.map(Math.round) };
  },
  sums: (n = 200) => Array.from({ length: n }, () => newSum()),
  level: () => sfx.level(),
};
