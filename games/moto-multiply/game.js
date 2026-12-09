import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildMoto, HEROES } from './moto.js';
import * as sfx from './sound.js';
import horizonUrl from './art/horizon.webp';
import plantsUrl from './art/plants.webp';
import dirtUrl from './art/dirt.webp';
import grassUrl from './art/grass.webp';
import PLANTS from './art/plants.json';

/* Moto Multiply: motocross times-table race. Same driving model as Sum Racer (distance round the lap, and
   sideways offset d), plus ramps. At each big jump your lane at take-off picks the answer hoop you fly through. */

const LAPS = 2;
const HW = 6.5; // half track width
const LANES = [-4.33, 0, 4.33]; // one lane per answer
const GRIP = 26; // how fast the computer riders take a bend
const STEER = 14; // sideways speed at full lock
const DRIFT = 0.18; // how hard a bend carries the player outward
const ASSIST = 0.68; // share of that pull removed while steering into the bend
const GUARD = 0.82; // share of the run towards the edge removed while the player is driving
const CRUISE = 47; // the bike holds this by itself
const MAX_V = 55; // holding up
const BOOST_V = 64; // after a right answer
const SEE = 375; // the sum and its answers appear this far before the ramp's lip
const AIR = 110; // length of a big jump: about two seconds in the air, time for a trick
const PEAK = 10; // how much higher than a straight line from lip to landing the rider flies
const HOP_LEN = 19; // a small hop in the twisty parts: you can still steer
const HOOP_AT = 40; // how far past the lip the answer hoops hang
const STRETCH = 70; // the four long straights are this much longer than the original lap, so a big jump fits on each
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
const LEVELS = [
  { name: 'Easy', tables: [2, 5, 10], upTo: 10 },
  { name: 'Medium', tables: [2, 3, 4, 5, 6], upTo: 10 },
  { name: 'All', tables: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], upTo: 12 },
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
const FOG = new THREE.Fog(0x86b57c, 150, 640);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);

/* the sky and far hills are a painting that travels with the camera */
const sky = new THREE.Group();
{
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.235, 0.62, 0.894, 1.0); }',
    }),
  );
  dome.renderOrder = -3;
  sky.add(dome);
  const R0 = 800;
  const perPx = (Math.PI * 2 * R0) / 4 / 1536; // four copies, every other one mirrored
  const HORIZON_ROW = 655;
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
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.3, 'rgba(255,246,200,1)');
  g.addColorStop(0.34, 'rgba(255,232,150,.55)');
  g.addColorStop(1, 'rgba(255,220,120,0)');
  gx.fillStyle = g;
  gx.fillRect(0, 0, 128, 128);
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), flatMat({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false, fog: false }));
  sun.position.set(300, 190, -700);
  sun.lookAt(0, 0, 0);
  sun.renderOrder = -1;
  sky.add(hills, sun);
}
scene.add(sky);
scene.add(new THREE.HemisphereLight(0xfff6e3, 0x6b4a3a, 1.8));
const sunLight = new THREE.DirectionalLight(0xffe7bd, 2.0);
sunLight.position.set(30, 42, -24);
scene.add(sunLight);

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

/* ---------------- the lap: straights joined by round corners ---------------- */
// [x, z] corners, in riding order. The four long edges carry the answer jumps; the zig-zags are the twists.
// Corners 4 to 11 sit STRETCH further out in z and corners 8 to 13 in x, which lengthens the four long edges (0, 4, 8, 12)
// and leaves the zig-zags as they were.
const CORNERS = [
  [250, 0], [295, -50], [255, -100], [300, -150], [300, -395], [240, -445], [190, -395],
  [140, -445], [-110, -445], [-160, -395], [-115, -345], [-160, -295], [-160, -50], [-110, 0],
].map(([x, z], i) => [x - (i >= 8 ? STRETCH : 0), z - (i >= 4 && i <= 11 ? STRETCH : 0)]);
const RADIUS = 34;
const START_X = -65; // the start line, part-way along the last edge: far enough back for a run-up to the first jump
const path = [V3(START_X, 0, 0)];
const edges = []; // straight part of each edge: where it starts and ends along the path
{
  const pts = CORNERS.map(([x, z]) => V3(x, 0, z));
  const n = pts.length;
  const info = pts.map((v, i) => {
    const a = v.clone().sub(pts[(i + n - 1) % n]).normalize();
    const b = pts[(i + 1) % n].clone().sub(v).normalize();
    const turn = Math.acos(clamp(a.dot(b), -1, 1));
    const cut = RADIUS * Math.tan(turn / 2);
    return { v, a, b, turn, cut, from: v.clone().addScaledVector(a, -cut), to: v.clone().addScaledVector(b, cut), side: Math.sign(a.x * b.z - a.z * b.x) };
  });
  let run = 0;
  const lineTo = (p) => {
    const from = path[path.length - 1];
    const len = from.distanceTo(p);
    const steps = Math.max(1, Math.ceil(len));
    for (let k = 1; k <= steps; k++) path.push(from.clone().lerp(p, k / steps));
    run += len;
  };
  const corner = (c) => {
    const normal = V3(-c.a.z, 0, c.a.x).multiplyScalar(c.side);
    const centre = c.from.clone().addScaledVector(normal, RADIUS);
    const start = c.from.clone().sub(centre);
    const steps = Math.max(2, Math.ceil(c.turn * RADIUS));
    for (let k = 1; k <= steps; k++) path.push(start.clone().applyAxisAngle(UP, -c.side * c.turn * (k / steps)).add(centre));
    run += c.turn * RADIUS;
  };
  // begin at the start line, part-way along the last edge (corner 13 to corner 0)
  for (let i = 0; i < n; i++) {
    const c = info[i];
    const before = run;
    lineTo(c.from);
    edges.push({ start: i === 0 ? before - (START_X - info[n - 1].to.x) : before, end: run });
    corner(c);
  }
  lineTo(V3(START_X, 0, 0));
}
path.pop();
const curve = new THREE.CatmullRomCurve3(path, true, 'centripetal');
curve.arcLengthDivisions = 6000;
const LEN = curve.getLength();
const N = Math.round(LEN);
const DS = LEN / N;
const P = [], T = [], R = [], U = [];
const KL = new Float32Array(N), BANK = new Float32Array(N), H = new Float32Array(N);
const wrap = (i) => ((i % N) + N) % N;
for (let i = 0; i < N; i++) {
  const p = curve.getPointAt(i / N);
  p.y = 2.2 * (1 - Math.cos((i / N) * Math.PI * 6));
  P.push(p);
}
for (let i = 0; i < N; i++) {
  const t = P[wrap(i + 1)].clone().sub(P[wrap(i - 1)]).normalize();
  T.push(t);
  const r = V3().crossVectors(t, UP).normalize();
  R.push(r);
  U.push(V3().crossVectors(r, t).normalize());
}
{
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) raw[i] = T[wrap(i + 1)].clone().sub(T[wrap(i - 1)]).dot(R[i]) / (2 * DS);
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let k = -8; k <= 8; k++) s += raw[wrap(i + k)];
    KL[i] = s / 17;
    BANK[i] = clamp(KL[i] * 5, -0.18, 0.18); // berms
  }
}
const AHEAD_K = new Float32Array(N);
for (let i = 0; i < N; i++) {
  let m = 0;
  for (let k = 0; k < 50; k++) m = Math.max(m, Math.abs(KL[wrap(i + k)]));
  AHEAD_K[i] = m;
}

/* ---------------- ramps and bumps ---------------- */
// the four long edges: 0 (start straight), 4, 8 and 12. Each lip sits 70 before the straight ends.
// Each lip sits AIR + 25 before the straight ends: the flight and its landing run out on straight track.
const CALM_OUT = AIR + 25;
const JUMPS = [0, 4, 8, 12].map((e) => ({ lip: edges[e].end - CALM_OUT, runUp: edges[e].end - CALM_OUT - edges[e].start }));
const raise = (s, h) => { const i = wrap(Math.round(s / DS)); H[i] = Math.max(H[i], h); };
for (const j of JUMPS) {
  for (let x = -16; x <= 0; x += 0.5) raise(j.lip + x, 2.6 * ((x + 16) / 16) ** 1.7); // kicker
  for (let x = AIR - 16; x <= AIR - 10; x += 0.5) raise(j.lip + x, 2.2 * ((x - AIR + 16) / 6)); // face of the landing
  for (let x = AIR - 10; x <= AIR + 12; x += 0.5) raise(j.lip + x, 2.2 * ((AIR + 12 - x) / 22)); // downslope
}
const HOPS = [1, 3, 5, 7, 9, 11, 13].map((e) => (edges[e].start + edges[e].end) / 2 - 5);
for (const lip of HOPS) for (let x = -8; x <= 0; x += 0.5) raise(lip + x, 1.15 * ((x + 8) / 8) ** 1.5);
for (const e of [2, 6, 10]) {
  const mid = (edges[e].start + edges[e].end) / 2;
  for (let x = -12; x <= 12; x += 0.5) raise(mid + x, 0.55 * Math.sin(((x + 12) / 24) * Math.PI * 3) ** 2);
}
function heightAt(s) {
  const x = ((((s % LEN) + LEN) % LEN) / DS);
  const i = Math.floor(x) % N;
  return H[i] + (H[(i + 1) % N] - H[i]) * (x - Math.floor(x));
}
/** Height and slope of a rider `u` (0 to 1) of the way through a big jump. */
const flight = (u) => ({ y: 2.6 + (1.0 - 2.6) * u + 4 * PEAK * u * (1 - u), slope: (1.0 - 2.6 + 4 * PEAK * (1 - 2 * u)) / AIR });

function surf(i, d, lift = 0, out = V3()) {
  return out.copy(P[i]).addScaledVector(R[i], d).addScaledVector(U[i], -d * BANK[i] + lift);
}
const fr = { p: V3(), t: V3(), r: V3(), u: V3(), kl: 0, bank: 0, i: 0 };
function frameAt(s) {
  s = ((s % LEN) + LEN) % LEN;
  const x = s / DS;
  const i0 = Math.floor(x) % N;
  const i1 = (i0 + 1) % N;
  const f = x - Math.floor(x);
  fr.i = i0;
  fr.p.copy(P[i0]).lerp(P[i1], f);
  fr.t.copy(T[i0]).lerp(T[i1], f).normalize();
  fr.r.copy(R[i0]).lerp(R[i1], f).normalize();
  fr.u.copy(U[i0]).lerp(U[i1], f).normalize();
  fr.kl = KL[i0] + (KL[i1] - KL[i0]) * f;
  fr.bank = BANK[i0] + (BANK[i1] - BANK[i0]) * f;
  return fr;
}
function strip(rowFn, vScale, material, uSpan = 1, shade = null) {
  const pos = [], uv = [], idx = [], col = [];
  const a = V3(), b = V3();
  const reps = Math.max(1, Math.round(LEN / vScale));
  for (let i = 0; i <= N; i++) {
    rowFn(i % N, a, b);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const v = (i / N) * reps;
    uv.push(0, v, uSpan, v);
    if (shade) { const k = shade(i % N); col.push(k, k, k, k, k, k); }
    if (i < N) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (shade) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

const world = new THREE.Group();
scene.add(world);

/* cream blocks along the lip of each small hop, so you see it coming */
{
  const pos = [], idx = [], a = V3();
  for (const lip of HOPS) {
    const i = Math.round(lip / DS), back = Math.max(1, Math.round(0.9 / DS));
    for (let k = 0; k < 8; k += 2) {
      const left = -HW + 0.8 + (k * (2 * HW - 1.6)) / 7, right = left + (2 * HW - 1.6) / 7, n = pos.length / 3;
      for (const [row, d] of [[i - back, left], [i - back, right], [i, left], [i, right]]) {
        surf(wrap(row), d, H[wrap(row)] + 0.07, a);
        pos.push(a.x, a.y, a.z);
      }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  world.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff1d6, side: THREE.DoubleSide, toneMapped: false })));
}

/* painted red clay; ramp faces are shaded so you can read them coming */
const dirtTex = painted(dirtUrl, THREE.ClampToEdgeWrapping, THREE.RepeatWrapping);
const slopeShade = (i) => clamp(1 - ((H[wrap(i + 1)] - H[wrap(i - 1)]) / (2 * DS)) * 0.55, 0.68, 1.2);
world.add(strip((i, a, b) => { surf(i, -HW, H[i] + 0.02, a); surf(i, HW, H[i] + 0.02, b); }, 26, flatMat({ map: dirtTex, vertexColors: true }), 1, slopeShade));
const bankIn = flatMat({ map: dirtTex, color: 0xd9b6a8, side: THREE.DoubleSide });
const bankOut = flatMat({ map: dirtTex, color: 0x9a6a5c, side: THREE.DoubleSide });
for (const side of [-1, 1]) {
  // the raised edge of the track, and the sides of the ramps
  world.add(strip((i, a, b) => { surf(i, side * HW, H[i] + 0.02, side < 0 ? b : a); surf(i, side * (HW + 1.3), H[i] + 0.55, side < 0 ? a : b); }, 8, bankIn, 0.12));
  world.add(strip((i, a, b) => { surf(i, side * (HW + 1.3), H[i] + 0.55, a); surf(i, side * (HW + 1.7), -0.35, b); }, 8, bankOut, 0.2));
}

/* water under each big jump */
{
  const ripples = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#3b93b4';
    ctx.fillRect(0, 0, 256, 256);
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) {
      const x = 30 + rnd() * 196, y = 12 + rnd() * 232, w = 10 + rnd() * 34;
      ctx.fillStyle = i % 3 ? `rgba(196,232,236,${0.2 + rnd() * 0.3})` : 'rgba(24,86,122,.4)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, 1.5 + rnd() * 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  const water = flatMat({ map: ripples, side: THREE.DoubleSide });
  const geos = JUMPS.map((j) => {
    const pos = [], idx = [], uvs = [];
    for (let k = 0; k <= 12; k++) {
      const i = wrap(Math.round((j.lip + 5 + (k * (AIR - 23)) / 12) / DS));
      const a = surf(i, -HW + 0.4, 0.08), b = surf(i, HW - 0.4, 0.08);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      uvs.push(0, k * 0.09, 1, k * 0.09);
      if (k < 12) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    return g;
  });
  world.add(new THREE.Mesh(mergeGeometries(geos), water));
}

/* ---------------- ground, fence, bunting, forest ---------------- */
const box3 = new THREE.Box3().setFromPoints(P);
const CENTRE = box3.getCenter(V3());
const noise = (x, z) => Math.sin(x * 0.021) * 1.6 + Math.cos(z * 0.027) * 1.6 + Math.sin((x + z) * 0.047) * 0.8;
const bigHills = (x, z) => (Math.sin(x * 0.009 + 1.3) + Math.cos(z * 0.011 + 0.4) + 1.2) * 3.5;
function groundAt(i, dl, x, z) {
  const road = P[i].y - clamp(dl, -HW - 1.5, HW + 1.5) * BANK[i] - 0.3;
  const off = Math.abs(dl);
  const t = smooth(off, HW + 2, HW + 30);
  const far = P[i].y + noise(x, z) + smooth(off, 60, 260) * bigHills(x, z);
  return road + (far - road) * t;
}
function nearest(x, z) {
  let best = 0, bd = Infinity;
  const test = (i) => {
    const dx = P[i].x - x, dz = P[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  };
  for (let i = 0; i < N; i += 6) test(i);
  const c = best;
  for (let k = -6; k <= 6; k++) test(wrap(c + k));
  return { i: best, dl: (x - P[best].x) * R[best].x + (z - P[best].z) * R[best].z, dist: Math.sqrt(bd) };
}
{
  const SIZE = 1500, SEG = 140;
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  g.translate(CENTRE.x, 0, CENTRE.z);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const plain = new THREE.Color(1, 1, 1), shady = new THREE.Color(0.66, 0.76, 0.82), sunny = new THREE.Color(1.5, 1.25, 0.8), c = new THREE.Color();
  const uv = g.attributes.uv;
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), z = pos.getZ(v);
    const n = nearest(x, z);
    const dl = Math.abs(n.dl) > n.dist + 1 ? Math.sign(n.dl) * n.dist : n.dl;
    // keep the coarse ground mesh from poking through the track
    pos.setY(v, groundAt(n.i, dl, x, z) - (n.dist < HW + 8 ? 0.5 : 0));
    const k = (Math.sin(x * 0.05) * Math.cos(z * 0.043) + 1) / 2;
    c.copy(plain).lerp(k > 0.5 ? shady : sunny, Math.abs(k - 0.5) * 1.5);
    col.set([c.r, c.g, c.b], v * 3);
    uv.setXY(v, x / 15, z / 30);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  world.add(new THREE.Mesh(g, flatMat({ map: painted(grassUrl, THREE.RepeatWrapping, THREE.RepeatWrapping), vertexColors: true })));
}

const FENCE_D = HW + 4.6;
const fenceY = (i, d) => { const p = surf(i, d); return groundAt(i, d, p.x, p.z); };
{
  const STEP = 5;
  const count = Math.floor(N / STEP) * 2;
  const wood = (geo) => {
    // light the faces by hand so the timber matches the painted scene
    const nrm = geo.attributes.normal, cols = [];
    for (let v = 0; v < nrm.count; v++) {
      const k = 0.62 + Math.max(0, nrm.getY(v)) * 0.6 + Math.max(0, nrm.getX(v)) * 0.45 + Math.abs(nrm.getZ(v)) * 0.22;
      cols.push(k, k, k);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return geo;
  };
  const timber = flatMat({ color: 0xa8672f, vertexColors: true });
  const posts = new THREE.InstancedMesh(wood(new THREE.BoxGeometry(0.34, 2.1, 0.34)), timber, count);
  const rails = new THREE.InstancedMesh(wood(new THREE.BoxGeometry(0.12, 0.2, 1)), timber, count);
  const from = V3(), to = V3(), mid = V3(), len = V3(), Z = V3(0, 0, 1);
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.55, 0, 0, 0.55, 0, -0.9, 0], 3));
  flag.computeVertexNormals();
  const flags = new THREE.InstancedMesh(flag, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count * 3);
  const cols = [0xf6b93b, 0xd9482f, 0x14a3a0, 0xfff6e3, 0x2b6fff].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V3(1, 1, 1);
  let n = 0, f = 0;
  for (let i = 0; i + STEP <= N && n + 2 <= count; i += STEP) {
    for (const side of [-1, 1]) {
      const d = side * FENCE_D;
      const p = surf(i, d);
      const y = fenceY(i, d);
      m.makeTranslation(p.x, y + 0.35, p.z);
      posts.setMatrixAt(n, m);
      from.set(p.x, y + 0.75, p.z);
      const next = wrap(i + STEP);
      surf(next, d, 0, to);
      to.y = fenceY(next, d) + 0.75;
      mid.copy(from).add(to).multiplyScalar(0.5);
      len.copy(to).sub(from);
      const run = len.length();
      rails.setMatrixAt(n++, m.compose(mid, q.setFromUnitVectors(Z, len.normalize()), V3(1, 1, run)));
      q.setFromUnitVectors(V3(0, 0, 1), T[i]);
      for (let k = 0; k < 3; k++) {
        const j = wrap(i + Math.round(k * 1.7 + 0.8));
        const pj = surf(j, d);
        pj.y = fenceY(j, d) + 1.3 - Math.sin(((k + 0.5) / 3) * Math.PI) * 0.22;
        flags.setMatrixAt(f, m.compose(pj, q, one));
        flags.setColorAt(f, cols[(f * 7) % cols.length]);
        f++;
      }
    }
  }
  posts.count = rails.count = n;
  flags.count = f;
  world.add(posts, rails, flags);
}
{
  // stacks of tyres on the outside of every bend
  const spots = [];
  for (let i = 0; i < N; i += 5) if (Math.abs(KL[i]) > 0.015) spots.push(i);
  const stacks = new THREE.InstancedMesh(new THREE.TorusGeometry(0.7, 0.3, 4, 8).rotateX(Math.PI / 2), mat(0x2b3350, { roughness: 0.55 }), spots.length * 3);
  const m = new THREE.Matrix4();
  let n = 0;
  for (const i of spots) {
    const d = -Math.sign(KL[i]) * (FENCE_D - 0.9);
    const p = surf(i, d);
    const y = fenceY(i, d);
    for (let k = 0; k < 3; k++) stacks.setMatrixAt(n++, m.makeTranslation(p.x, y + 0.3 + k * 0.55, p.z));
  }
  world.add(stacks);
}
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
  /** Stand one plant at x,z if it is clear of the track. */
  const sow = (kind, x, z, h, clear) => {
    const near = nearest(x, z);
    if (near.dist < clear) return false;
    const y = groundAt(near.i, Math.sign(near.dl) * near.dist, x, z) - (near.dist < HW + 9 ? 0.45 : 0.1);
    lists[kind].push({ x, y, z, h, far: near.dist });
    return true;
  };
  const pine = (x, z, clear) => {
    const k = rnd();
    const kind = k < 0.4 ? 'pineTall' : k < 0.8 ? 'pineBroad' : 'pineYoung';
    sow(kind, x, z, kind === 'pineYoung' ? 6 + rnd() * 4 : 11 + rnd() * 8, clear);
  };
  const beside = (i, side, d) => [P[i].x + R[i].x * side * d, P[i].z + R[i].z * side * d];
  // forest lining the track
  for (let n = 0; n < 750; n++) pine(...beside(Math.floor(rnd() * N), rnd() < 0.5 ? -1 : 1, FENCE_D + 6 + rnd() * 34), FENCE_D + 6);
  // clumps further off
  for (let n = 0; n < 190; n++) {
    const cx = CENTRE.x + (rnd() - 0.5) * 960;
    const cz = CENTRE.z + (rnd() - 0.5) * 900;
    for (let k = 0; k < 5; k++) pine(cx + (rnd() - 0.5) * 26, cz + (rnd() - 0.5) * 26, 48);
  }
  // bushes, ferns, grass and rocks behind the fence, tufts along the bank
  for (let i = 0; i < N; i += 3) {
    for (const side of [-1, 1]) {
      const k = rnd();
      const kind = k < 0.34 ? 'bush' : k < 0.58 ? 'fern' : k < 0.9 ? 'tuft' : 'rock';
      sow(kind, ...beside(i, side, FENCE_D + 0.9 + rnd() * 5), 1.2 + rnd() * 1.7, FENCE_D + 0.6);
      if (rnd() < 0.55) sow('tuft', ...beside(wrap(i + 1), side, HW + 2.2 + rnd() * 1.6), 0.6 + rnd() * 0.6, HW + 2);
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
      const away = smooth(p.far, 30, 220); // bluer in the distance, as in the painting
      mesh.setColorAt(n, tint.setRGB(1 - away * 0.3, 1 - away * 0.08, 1 + away * 0.1));
    });
    mesh.frustumCulled = false;
    world.add(mesh);
  }
}
/** Stand a group on the track at distance s, facing back towards the riders. */
function onTrack(group, s) {
  const f = frameAt(s);
  group.position.copy(f.p);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.r, f.u, f.t.clone().negate()));
  world.add(group);
  return group;
}
{
  // start line and banner
  const checker = canvasTexture(128, 32, (ctx) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#23304a' : '#fff6e3';
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  });
  const banner = canvasTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#fff6e3';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#be3f2b';
    ctx.font = '700 38px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('START  ·  FINISH', w / 2, h / 2 + 2);
  });
  const g = new THREE.Group();
  const line = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, 2.4), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.8 }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.06;
  const posts = new THREE.Mesh(mergeGeometries([-1, 1].map((s) => boxAt(0.5, 8, 0.5, s * (HW + 2), 4, 0))), mat(0x23304a));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 + 4.5, 1.6), new THREE.MeshBasicMaterial({ map: banner, side: THREE.DoubleSide, toneMapped: false }));
  top.position.y = 7.4;
  g.add(line, posts, top);
  onTrack(g, 0);
}
{
  // a small grandstand beside the start straight
  const stand = new THREE.Group();
  const steps = [], seats = [[], [], []];
  for (let row = 0; row < 4; row++) {
    steps.push(boxAt(22, 0.7, 1.6, 0, 0.35 + row * 0.7, -row * 1.6));
    for (let k = 0; k < 14; k++) seats[(k + row) % 3].push(boxAt(1.1, 0.7, 0.7, -10 + k * 1.55, 1.05 + row * 0.7, -row * 1.6 - 0.2));
  }
  stand.add(new THREE.Mesh(mergeGeometries(steps), mat(0xd8cfbf)));
  [0xd9482f, 0xf6b93b, 0x14a3a0].forEach((c, k) => stand.add(new THREE.Mesh(mergeGeometries(seats[k]), mat(c))));
  const f = frameAt(45);
  const d = -(FENCE_D + 9);
  stand.position.copy(surf(f.i, d));
  stand.position.y = fenceY(f.i, d);
  stand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.t, UP, f.r));
  world.add(stand);
}

/* ---------------- answer hoops, hung high over each jump ---------------- */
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
  ctx.font = '700 128px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 8);
}
const gates = JUMPS.map((jump) => {
  const g = new THREE.Group();
  const posts = [-1, 1].map((s) => boxAt(0.6, BEAM_Y + 1, 0.6, s * (HW + 2.4), (BEAM_Y - 1) / 2, 0));
  posts.push(boxAt(HW * 2 + 5.4, 0.5, 0.5, 0, BEAM_Y, 0));
  for (const x of LANES) for (const o of [-1.4, 1.4]) posts.push(boxAt(0.07, BEAM_Y - OPEN_HI, 0.07, x + o, (BEAM_Y + OPEN_HI) / 2, 0));
  g.add(new THREE.Mesh(mergeGeometries(posts), mat(0x6e4426)));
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
  return { lip: jump.lip, group: g, lanes, next: jump.lip, q: null };
});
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
function newSum() {
  const L = LEVELS[level];
  let a, b, key, tries = 0;
  do {
    a = L.tables[Math.floor(Math.random() * L.tables.length)];
    b = 2 + Math.floor(Math.random() * (L.upTo - 1));
    key = [a, b].sort((x, y) => x - y).join('x');
  } while (recent.includes(key) && ++tries < 30);
  recent.push(key);
  if (recent.length > 6) recent.shift();
  if (Math.random() < 0.5) [a, b] = [b, a];
  const answer = a * b;
  // wrong answers a child could really arrive at: one step along either table, or a near miss
  const pool = [...new Set([answer + a, answer - a, answer + b, answer - b, answer + 10, answer - 10, answer + 2, answer - 2])].filter((v) => v > 0 && v !== answer);
  const wrong = pool.sort(() => Math.random() - 0.5).slice(0, 2);
  return { text: `${a} × ${b}`, answer, choices: [answer, ...wrong].sort(() => Math.random() - 0.5) };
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
  g.addColorStop(0, 'rgba(40,12,6,.75)');
  g.addColorStop(1, 'rgba(40,12,6,0)');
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
const playerBikes = RIDERS.map((r) => mount(buildMoto(r.spec)));
const aiBikes = RIDERS.map((r) => mount(bake(buildMoto(r.spec, { stand: 0.35 }))));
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
    { k: pick, bike: playerBikes[pick], total: -16, d: -2.6, player: true },
    { k: others[0], bike: aiBikes[others[0]], total: -8, d: 2.6, skill: 49.8 },
    { k: others[1], bike: aiBikes[others[1]], total: -24, d: 2.6, skill: 47.2 },
  ];
  for (const g of grid) {
    const bike = g.bike;
    bike.root.visible = bike.shadow.visible = true;
    bike.root.position.set(0, 0, 0);
    bike.root.quaternion.identity();
    bike.body.rotation.set(0, 0, 0);
    bike.body.position.set(0, 0, 0);
    addToWorld(bike.root, bike.shadow);
    racers.push({ bike, k: g.k, name: RIDERS[g.k].name, total: g.total, d: g.d, v: 0, lat: 0, player: !!g.player, skill: g.skill || 0, lineD: g.d, finished: false, wob: 0, slide: null, cool: 0, stall: 0, zip: 0, slides: 0, clock: 0, hist: [], hopping: false, kick: 0, hitT: 0, hits: 0, helpT: 0, air: null, y: 0, jumped: -1, squash: 0, stand: 0.15, shift: 0, trick: 0 });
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
  bike.model.userData.pose(0.15);
  bike.shadow.position.set(0, 0.01, 0);
  bike.shadow.quaternion.identity();
  bike.shadow.scale.setScalar(1);
  scene.add(bike.root, bike.shadow);
  inScene.push(bike.root, bike.shadow);
  ui.picker.forEach((b, j) => b.setAttribute('aria-pressed', String(j === pick)));
}
function toTitle() {
  sfx.engine(0, false);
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
  for (const g of gates) { g.next = g.lip; g.q = null; setCards(g, null); sizeCards(g, 0); }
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
ui.levels.forEach((b, j) => b.addEventListener('click', () => { level = j; showLevel(); try { localStorage.setItem('moto-level', j); } catch {} }));
try { level = clamp(Number(localStorage.getItem('moto-level')) || 0, 0, 2); } catch {}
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

/* minimap, with the four jumps marked */
const mapCtx = ui.map.getContext('2d');
const MAP = (() => {
  const w = 150, h = 112, pad = 10;
  const k = Math.min((w - pad * 2) / (box3.max.x - box3.min.x), (h - pad * 2) / (box3.max.z - box3.min.z));
  const ox = (w - (box3.max.x - box3.min.x) * k) / 2, oz = (h - (box3.max.z - box3.min.z) * k) / 2;
  return { w, h, x: (x) => ox + (x - box3.min.x) * k, z: (z) => oz + (z - box3.min.z) * k };
})();
ui.map.width = MAP.w * 2;
ui.map.height = MAP.h * 2;
function drawMap() {
  const c = mapCtx;
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.clearRect(0, 0, MAP.w, MAP.h);
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= N; i += 6) {
    const p = P[i % N];
    if (i) c.lineTo(MAP.x(p.x), MAP.z(p.z));
    else c.moveTo(MAP.x(p.x), MAP.z(p.z));
  }
  c.closePath();
  c.strokeStyle = '#23304a';
  c.lineWidth = 7;
  c.stroke();
  c.strokeStyle = '#fff6e3';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#be3f2b';
  for (const j of JUMPS) {
    const p = P[wrap(Math.round(j.lip / DS))];
    c.fillRect(MAP.x(p.x) - 3.5, MAP.z(p.z) - 3.5, 7, 7);
  }
  for (const r of [...racers].sort((a, b) => a.player - b.player)) {
    const p = r.bike.root.position;
    c.beginPath();
    c.arc(MAP.x(p.x), MAP.z(p.z), r.player ? 5.5 : 4, 0, Math.PI * 2);
    c.fillStyle = r.bike.model ? RIDERS[r.k].spec.main : '#fff';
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
      const since = (((r.total - JUMPS[j].lip) % LEN) + LEN) % LEN;
      const id = Math.floor((r.total - JUMPS[j].lip) / LEN) * JUMPS.length + j;
      if (r.total >= 0 && since < 6 && r.jumped !== id) {
        r.jumped = id;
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
  if (JUMPS.some((j) => (((j.lip - r.total) % LEN) + LEN) % LEN < 22)) return;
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
  const quiz = asked ? 1 + 0.08 * (0.5 - stars / asked) : 1;
  const target = r.finished ? 12 : Math.min(r.skill * band * quiz, vCorner);
  r.v += clamp(target - r.v, -40 * dt, 24 * dt);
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
    for (const g of gates) while (g.next + HOOP_AT <= player.total) g.next += LEN;
    const g = gates.filter((x) => x.next < LAPS * LEN).sort((x, y) => x.next - y.next)[0];
    if (g && g.next - player.total < SEE) {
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
  const toLip = g.next - player.total;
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
    g.next += LEN;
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
  let pitch, whip = 0, roll = 0, stand = 0.15, flip = 0;
  if (r.air) {
    const u = clamp((r.total - r.air.from) / AIR, 0, 1);
    const a = flight(u);
    r.y = a.y;
    pitch = Math.atan(a.slope) * 0.85 * (1 - smooth(u, 0.82, 1)) - Math.atan(0.1) * smooth(u, 0.82, 1);
    stand = u > 0.88 ? 0.5 : 1;
    if (r.trick && !r.air.manual) {
      // a right answer and no trick of the player's own: whip the bike round a full turn
      const k = clamp((u - 0.5) / 0.42, 0, 1);
      whip = TURN * smooth(k, 0, 1);
      roll = 0.35 * Math.sin(Math.PI * k);
    }
    if (r.air.manual) {
      whip = r.air.spin;
      flip = r.air.flip;
      // sit down on the seat while turning over, so the rider tucks in behind the bars
      stand = 1 - 0.8 * Math.abs(Math.sin(r.air.flip / 2));
    }
  } else {
    r.y = ground;
    let hop = -1;
    for (const lip of HOPS) {
      const since = (((r.total - lip) % LEN) + LEN) % LEN;
      if (since < HOP_LEN && r.total > 0) hop = since / HOP_LEN;
    }
    if (hop >= 0) r.y = Math.max(ground, 1.15 * (1 - hop) + 9 * hop * (1 - hop));
    if (r.player && hop >= 0 && !r.hopping) sfx.play('jump');
    if (hop < 0 && r.hopping) { r.squash = 0.2; if (r.player) sfx.play('land'); }
    r.hopping = hop >= 0;
    const slope = (heightAt(r.total + 0.7) - heightAt(r.total - 0.7)) / 1.4;
    // the lip of a ramp drops away sharply: do not tip the bike over it
    pitch = slope < -0.4 ? 0.3 : Math.atan(slope);
    if (hop >= 0) {
      pitch = (0.5 - hop) * 0.7;
      stand = 1;
      whip = Math.sin(Math.PI * hop) * 0.35 * (r.lat > 0 ? -1 : 1);
    }
    const next = JUMPS.reduce((m, j) => Math.min(m, (((j.lip - r.total) % LEN) + LEN) % LEN), LEN);
    if (next < 20 || ground > 0.12) stand = 0.8;
    roll = clamp(-r.lat * 0.022 - f.kl * r.v * r.v * 0.0045, -0.42, 0.42);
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
  body.rotation.y = turnTo(body.rotation.y, -r.lat * 0.03 + whip + wob);
  body.rotation.z += (roll + (r.air ? 0 : -f.bank) - body.rotation.z) * k;
  body.position.set(0, r.squash > 0 ? -0.12 * Math.sin((r.squash / 0.28) * Math.PI) : 0, 0);
  if (flip) {
    // turn over around the middle of bike and rider, not the ground between the wheels
    const over = body.rotation.x - pitch;
    pivot.set(0, FLIP_Y * (1 - Math.cos(over)) + FLIP_Z * Math.sin(over), -FLIP_Y * Math.sin(over) + FLIP_Z * (1 - Math.cos(over))).applyAxisAngle(UP, body.rotation.y);
    body.position.add(pivot);
  }
  // the player's rider moves: up over ramps, down to land, into the turns
  const fork = r.bike.model.userData.fork;
  if (fork) fork.rotation.y = out ? side * out * 0.5 : -(r.player ? steer : 0) * 0.16;
  const pose = r.bike.model.userData.pose;
  if (pose) {
    r.stand += (stand - r.stand) * Math.min(1, dt * 9);
    r.shift += ((r.air ? 0 : steer) - r.shift) * Math.min(1, dt * 7);
    pose(r.stand, r.shift);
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
  if (dt > 0 && !r.air && r.y - ground < 0.3 && r.v > 9) {
    behind.copy(f.t).negate();
    wheelAt.copy(root.position).addScaledVector(behind, 1.5);
    if (r.squash > 0.27 - dt) kick(wheelAt, behind, 22, 9);
    else if (Math.random() < dt * (r.player ? 46 : 20)) kick(wheelAt, behind, 1, 2.5);
  }
  const shadow = r.bike.shadow;
  shadow.position.copy(f.p).addScaledVector(f.r, r.d).addScaledVector(f.u, -r.d * f.bank + ground + 0.09);
  shadow.quaternion.copy(root.quaternion);
  shadow.scale.setScalar(1 / (1 + (r.y - ground) * 0.12));
}

/* ---------------- flying dirt ---------------- */
const DUST = 800;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const grain = canvasTexture(32, 32, (ctx) => {
  // a lumpy clod, not a soft puff
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  [[10, 6], [21, 4], [27, 13], [26, 22], [17, 29], [7, 25], [4, 15]].forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
});
const dustPos = new Float32Array(DUST * 3), dustCol = new Float32Array(DUST * 4), dustVel = new Float32Array(DUST * 3), dustLife = new Float32Array(DUST);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 4));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.34, map: grain, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
dust.frustumCulled = false;
world.add(dust);
const clods = [new THREE.Color(0x6e2810), new THREE.Color(0xa94018), new THREE.Color(0x4a1a09), new THREE.Color(0xf09a58)];
let nextGrain = 0;
/* the soft cloud that billows behind a slide */
const PUFFS = 140;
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
const tan = new THREE.Color(0xf3b27c);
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
const wheelAt = V3(), behind = V3(), pivot = V3();
const FLIP_Y = 1.5, FLIP_Z = 0.15; // the middle of bike and rider, which a flip turns round

/* ---------------- camera ---------------- */
let camInit = false;
const camPos = V3(), camLook = V3(), want = V3(), look = V3(), road = V3();
function chase(r, dt) {
  const f = frameAt(r.total);
  const portrait = camera.aspect < 1;
  let back = portrait ? 12 : 10.5;
  const up = portrait ? 5.6 : 4.8;
  // look up at the hoops on the run-in to a jump
  let next = LEN;
  for (const j of JUMPS) next = Math.min(next, (((j.lip - r.total) % LEN) + LEN) % LEN);
  const eyes = r.air ? 1 : 1 - smooth(next, 10, 90);
  road.copy(f.p).addScaledVector(f.r, r.d * (1 - eyes * (portrait ? 0.55 : 0.3)));
  if (portrait) back += eyes * 5;
  want.copy(road).addScaledVector(f.t, -back).addScaledVector(UP, up + r.y * 0.62);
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
      const lap = Math.min(LAPS, Math.max(1, Math.floor(player.total / LEN) + 1));
      ui.lap.textContent = `Lap ${lap}/${LAPS}`;
      const placeNow = 1 + racers.filter((r) => !r.player && r.total > player.total).length;
      ui.pos.textContent = ORD[placeNow - 1];
    }
    for (const r of racers) place(r, state === 'countdown' || held ? 0 : dt, t, ctl.steer);
    if (!held) updateDust(state === 'countdown' ? 0 : dt);
    chase(player, dt || 1 / 60);
    for (const g of gates) {
      const z = g.group.worldToLocal(road.copy(camera.position)).z; // positive: still in front of the gantry
      const clear = !(z > -2 && z < 6 && Math.abs(road.x) < HW + 3);
      for (const l of g.lanes) l.frame.visible = l.card.visible = clear;
    }
    for (const r of racers) r.bike.root.visible = r.bike.shadow.visible = r.player || r.bike.root.position.distanceTo(camera.position) > 8;
    sfx.engine(player.v / MAX_V, state !== 'done', Math.abs(player.d) > HW + 0.6, !!player.air);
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
    if (!r.finished && r.total >= LAPS * LEN && !r.player) r.finished = true;
  }
  collide();
  if (state === 'race') {
    gateLogic(player);
    if (player.total >= LAPS * LEN) finish(player);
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
  layout: () => {
    let folds = 0, closest = 1e9;
    for (let i = 0; i < N; i++) if (T[i].dot(T[wrap(i + 1)]) < 0.98) folds++;
    for (let i = 0; i < N; i += 2) for (let j = i + 100; j < N; j += 2) {
      if (N - (j - i) < 100) continue;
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
        if (Math.abs(u - 0.5) < 0.02 && Math.abs(p.d - LANES[p.air.lane]) > 0.9) hoopMiss++;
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
    p.total = JUMPS[jump].lip - before;
    p.v = speed;
    camInit = false;
  },
  // drive on without drawing until the player is `before` short of ramp `jump` (negative: past the lip), then hold
  stage: (jump, before, wrong = false) => {
    if (state !== 'race') { startRace(); setState('race'); ui.count.hidden = true; }
    const p = racers.find((r) => r.player);
    input.autoRight = !wrong;
    const goal = JUMPS[jump].lip - before;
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
  // ride off ramp `jump` holding `ctl` in the air; stop at `upTo` of the way through the flight (1: after landing)
  trick: (jump, ctl, upTo = 1) => {
    window.__race.stage(jump, 30);
    const p = racers.find((r) => r.player);
    const still = { steer: 0, throttle: 0 };
    let wasAir = false;
    for (let n = 0; n < 900; n++) {
      const u = p.air ? (p.total - p.air.from) / AIR : 0;
      if (p.air) wasAir = true;
      if ((p.air && u >= upTo) || (wasAir && !p.air && upTo >= 1 && p.squash < 0.05)) break;
      step(1 / 60, p.air && u > 0.06 ? ctl : still, p);
      for (const r of racers) place(r, 1 / 60, n / 60, ctl.steer);
      updateDust(1 / 60);
    }
    held = true;
    camInit = false;
    return { air: !!p.air, spin: p.air ? +p.air.spin.toFixed(2) : null, flip: p.air ? +p.air.flip.toFixed(2) : null, flash: ui.flash.textContent, stars, v: Math.round(p.v), y: +p.y.toFixed(1) };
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
