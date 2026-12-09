import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Snowboarder and board, built in code against the turnaround sheet (art/views/bolt-*.png).
   Game axes: the board's nose is -z, y is up, the base of the board is y = 0.
   Inside, everything is built in a "rig" frame where the rider faces -z and the nose is +x
   (right foot forward), then the rig is turned a quarter so the nose points down the run.
   Sizes come from the front view: 920 px of board is 3.22 units (S = 0.0035).
   Colours are baked into vertex colours, so each jointed part is one or two draw calls. */

const BLACK = '#15161b';
const SOLE = '#2c2e36';
const WHITE = '#f6f7fb';
const SILVER = '#c3c8d1';
const SKIN = '#efb894';
const LENS = '#1fae9c';
const LENS_TOP = '#2f7fe6';
const SHINE = '#9cf0ff';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------------- geometry helpers ---------------- */
function rod(a, b, r, r2 = r, sides = 9, open = false) {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r2, r, d.length(), sides, 1, open);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
function tube(points, r, segs = 12, sides = 6) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segs, r, sides, false);
}
function ball(rx, ry, rz, x, y, z, w = 10, h = 7) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
}
function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateZ(rz);
  g.rotateX(rx);
  g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}
/* smooth body lofted through [position, centreX, halfWidth, low, high] stations along z */
function loft(stations, power = 3, rings = 8, segs = 14) {
  const n = stations.length - 1;
  const sample = (u) => {
    const i = Math.min(n - 1, Math.floor(u * n));
    const f = u * n - i;
    const at = (k) => stations[Math.max(0, Math.min(n, k))];
    return stations[0].map((_, c) => {
      const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]];
      return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f);
    });
  };
  const ring = ([z, cx, hw, y0, y1]) => Array.from({ length: segs }, (_, k) => {
    const a = (k / segs) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [
      cx + Math.max(0.004, hw) * Math.sign(c) * Math.abs(c) ** (2 / power),
      (y0 + y1) / 2 + Math.max(0.004, (y1 - y0) / 2) * Math.sign(s) * Math.abs(s) ** (2 / power),
      z,
    ];
  });
  const pos = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) ring(sample(r / rings)).forEach((v) => pos.push(...v));
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < segs; k++) {
      const a = r * segs + k;
      const b = r * segs + ((k + 1) % segs);
      idx.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  for (const [st, flip] of [[stations[0], true], [stations[n], false]]) {
    const base = pos.length / 3;
    ring(st).forEach((v) => pos.push(...v));
    pos.push(st[1], (st[3] + st[4]) / 2, st[0]);
    for (let k = 0; k < segs; k++) {
      const a = base + k;
      const b = base + ((k + 1) % segs);
      if (flip) idx.push(b, a, base + segs);
      else idx.push(a, b, base + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/* a loft standing up: stations are [height, centreX, halfWidth, back (negative), front (positive)]; front ends up at -z */
const upright = (stations, power = 2.6, rings = 8, segs = 14) => loft(stations, power, rings, segs).rotateX(-Math.PI / 2);

/* a puffer-jacket ring: fat in the middle, pinched at both seams */
function puff(h0, h1, hw, back, front, pinch = 0.9, cz = 0) {
  const m = (h0 + h1) / 2;
  return upright([
    [h0, 0, hw * pinch, (back + cz) * pinch, (front + cz) * pinch],
    [m, 0, hw, back + cz, front + cz],
    [h1, 0, hw * pinch, (back + cz) * pinch, (front + cz) * pinch],
  ], 2.4, 6, 16);
}

/* a rounded patch laid on an ellipsoid: goggles, lens, helmet trim. (u, t) are around and down, in radians */
function shellPatch([rx, ry, rz], [cx, cy, cz], grow, around, down, halfU, halfT, round = 3, segs = 18) {
  const pos = [];
  const idx = [];
  const rings = 3;
  for (let r = 0; r <= rings; r++) {
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const u = around + (r / rings) * halfU * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / round);
      const t = down + (r / rings) * halfT * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / round);
      pos.push(cx + rx * grow * Math.sin(t) * Math.sin(u), cy + ry * grow * Math.cos(t), cz - rz * grow * Math.sin(t) * Math.cos(u));
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < segs; k++) {
      const a = r * segs + k;
      const b = r * segs + ((k + 1) % segs);
      idx.push(a, a + segs, b, b, a + segs, b + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------------- materials and merging ---------------- */
function paintMaterial(rough, metal, lift) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
  // a little self-light so colours still read at night and with the light behind the rider
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `lift${lift}`;
  return m;
}
const materials = () => ({
  paint: paintMaterial(0.62, 0.02, 0.16),
  metal: paintMaterial(0.22, 0.5, 0.12),
});

function bag(mats) {
  const parts = { paint: [], metal: [] };
  const add = (kind, colour, geo) => {
    for (const g0 of Array.isArray(geo) ? geo : [geo]) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      const c = new THREE.Color(colour);
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.deleteAttribute('uv');
      g.clearGroups();
      parts[kind].push(g);
    }
  };
  return {
    paint: (colour, geo) => add('paint', colour, geo),
    metal: (colour, geo) => add('metal', colour, geo),
    into(group) {
      for (const kind of ['paint', 'metal']) {
        if (!parts[kind].length) continue;
        group.add(new THREE.Mesh(mergeGeometries(parts[kind]), mats[kind]));
      }
      return group;
    },
  };
}

/* race number in a white roundel */
function numberMaterial(num, ink) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = WHITE;
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = ink;
  g.font = '800 96px Fredoka, "Arial Black", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num), 64, 70);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2 });
}

/* a round decal shrink-wrapped onto `target` (a mesh at identity), seen from +z: the number on the back */
function wrapDecal(target, material, cx, cy, size) {
  const probe = new THREE.Mesh(target.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  probe.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const rings = 6;
  const segs = 28;
  const pos = [0, 0, 0];
  const uv = [0.5, 0.5];
  for (let r = 1; r <= rings; r++) {
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      pos.push((Math.cos(a) * r) / rings, (Math.sin(a) * r) / rings, 0);
      uv.push(0.5 + (Math.cos(a) * r) / rings / 2, 0.5 + (Math.sin(a) * r) / rings / 2);
    }
  }
  for (let i = 0; i < pos.length; i += 3) {
    const x = cx + pos[i] * size / 2;
    const y = cy + pos[i + 1] * size / 2;
    ray.set(V(x, y, 3), V(0, 0, -1));
    const hit = ray.intersectObject(probe)[0];
    pos[i] = x;
    pos[i + 1] = y;
    pos[i + 2] = hit ? hit.point.z + 0.012 : 0;
  }
  const idx = [];
  for (let k = 0; k < segs; k++) idx.push(0, 1 + k, 1 + ((k + 1) % segs));
  for (let r = 0; r < rings - 1; r++) {
    for (let k = 0; k < segs; k++) {
      const a = 1 + r * segs + k;
      const b = 1 + r * segs + ((k + 1) % segs);
      idx.push(a, a + segs, b, b, a + segs, b + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

/* emblems, drawn in a unit box and used as raised white panels */
const EMBLEMS = {
  bolt: [[0.28, 0.5], [-0.34, -0.06], [-0.02, -0.06], [-0.26, -0.5], [0.36, 0.1], [0.04, 0.1]],
  star: Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.2 : 0.5;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }),
  flame: [[0.04, 0.5], [0.3, 0.1], [0.34, -0.18], [0.18, -0.44], [-0.1, -0.5], [-0.32, -0.32], [-0.34, -0.06], [-0.2, 0.14], [-0.14, -0.06], [-0.02, 0.2]],
};
/* an emblem standing on a side face: centre (x, y, z), facing outwards along x */
function emblemGeo(name, size, x, y, z, thick = 0.014) {
  const mirror = x < 0 ? 1 : -1; // read correctly from either side
  const shape = new THREE.Shape(EMBLEMS[name].map(([u, v]) => new THREE.Vector2(u * size * mirror, v * size)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(x - thick / 2, y, z);
  return g;
}

/* ---------------- the board, bindings and boots (rig frame: nose +x, toes -z) ---------------- */
const BOARD = { half: 1.54, width: 0.4, waist: 0.355, thick: 0.04, kickFrom: 1.1, kick: 0.17 };
const STANCE = 0.61; // each binding's distance from the middle
const DECK = BOARD.thick;

function boardShape(x) {
  const u = Math.abs(x);
  const { half, width, waist, kickFrom, kick } = BOARD;
  const tipFrom = 1.2;
  const hw = u <= tipFrom ? waist + (width - waist) * (u / tipFrom) ** 2 : width * Math.sqrt(Math.max(0, 1 - ((u - tipFrom) / (half - tipFrom)) ** 2));
  const lift = u > kickFrom ? kick * ((u - kickFrom) / (half - kickFrom)) ** 1.7 : 0;
  return { hw: Math.max(0.05, hw), lift };
}

/* the board as a grid, so the nose and tail can turn up smoothly: top, base and edges */
function boardGeos() {
  const N = 64;
  const M = 6;
  const xs = Array.from({ length: N + 1 }, (_, i) => {
    const t = (i / N) * 2 - 1;
    return BOARD.half * Math.sign(t) * Math.abs(t) ** 0.85;
  });
  const sheet = (dy, up) => {
    const pos = [];
    const idx = [];
    for (const x of xs) {
      const { hw, lift } = boardShape(x);
      for (let j = 0; j <= M; j++) pos.push(x, lift + dy, hw * ((j / M) * 2 - 1));
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const a = i * (M + 1) + j;
        const b = a + 1;
        const c = a + M + 1;
        const d = c + 1;
        if (up) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const edge = [];
  for (const side of [-1, 1]) {
    const pos = [];
    const idx = [];
    for (const x of xs) {
      const { hw, lift } = boardShape(x);
      pos.push(x, lift, side * hw, x, lift + BOARD.thick, side * hw);
    }
    for (let i = 0; i < N; i++) {
      const a = i * 2;
      if (side > 0) idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
      else idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    edge.push(g);
  }
  // nose and tail caps
  for (const x of [xs[0], xs[N]]) {
    const { hw, lift } = boardShape(x);
    edge.push(box(0.02, BOARD.thick, hw * 2, x, lift + BOARD.thick / 2, 0));
  }
  return { top: sheet(BOARD.thick, true), base: sheet(0, false), edge };
}

/* the lightning bolt along the deck, pointing to the nose */
function deckBolt(len, wide, x0) {
  const pts = [[-1, 0.12], [0.16, -0.24], [0.04, -0.03], [1, -0.13], [-0.16, 0.24], [-0.04, 0.03]];
  const shape = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(x0 + u * len, v * wide)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, DECK + 0.004, 0);
}

function boot(b, x, angle) {
  const parts = [
    loft([[-0.34, 0, 0.09, 0.0, 0.13], [-0.27, 0, 0.13, 0.0, 0.19], [-0.1, 0, 0.15, 0.0, 0.27], [0.08, 0, 0.15, 0.0, 0.36], [0.22, 0, 0.14, 0.0, 0.38], [0.29, 0, 0.11, 0.02, 0.34]], 2.6, 8, 14),
  ];
  const sole = [box(0.31, 0.045, 0.64, 0, 0.022, -0.02)];
  const place = (g) => g.rotateY(angle).translate(x, DECK + 0.035, 0);
  parts.forEach((g) => b.paint(BLACK, place(g)));
  sole.forEach((g) => b.paint(SOLE, place(g)));
}

function binding(b, x, angle, main, accent) {
  const place = (g) => g.rotateY(angle).translate(x, DECK, 0);
  b.paint(accent, place(box(0.34, 0.035, 0.66, 0, 0.018, -0.02)));
  // heel cup and highback behind the calf
  b.paint(accent, place(tube([V(-0.18, 0.06, -0.04), V(-0.18, 0.1, 0.18), V(0, 0.12, 0.3), V(0.18, 0.1, 0.18), V(0.18, 0.06, -0.04)], 0.035, 14, 5)));
  const back = new THREE.CylinderGeometry(0.19, 0.17, 0.34, 10, 1, true, -Math.PI / 2, Math.PI).translate(0, 0.23, 0.12).rotateX(-0.14);
  b.paint(accent, place(back.clone().scale(-1, 1, 1))); // the inside face
  b.paint(accent, place(back));
  b.paint(accent, place(box(0.05, 0.2, 0.12, -0.17, 0.12, 0.2, -0.1)));
  b.paint(accent, place(box(0.05, 0.2, 0.12, 0.17, 0.12, 0.2, -0.1)));
  // ankle strap and toe strap, with yellow ratchets on the outside
  b.paint(accent, place(tube([V(-0.18, 0.1, 0.02), V(-0.16, 0.3, -0.02), V(0, 0.4, -0.05), V(0.16, 0.3, -0.02), V(0.18, 0.1, 0.02)], 0.05, 14, 6)));
  b.paint(accent, place(tube([V(-0.17, 0.08, -0.24), V(-0.14, 0.2, -0.27), V(0, 0.24, -0.28), V(0.14, 0.2, -0.27), V(0.17, 0.08, -0.24)], 0.04, 12, 6)));
  for (const s of [-1, 1]) {
    b.paint(main, place(box(0.05, 0.1, 0.1, s * 0.19, 0.24, -0.01, 0, 0, s * 0.5)));
    b.paint(main, place(box(0.045, 0.06, 0.08, s * 0.17, 0.15, -0.25)));
  }
}

function buildBoard(spec, mats) {
  const group = new THREE.Group();
  const b = bag(mats);
  const { top, base, edge } = boardGeos();
  b.paint(spec.board || new THREE.Color(spec.accent).multiplyScalar(0.9).getStyle(), top);
  b.paint('#18244a', base);
  b.metal(SILVER, edge);
  b.paint(spec.main, deckBolt(0.98, 0.95, 0.18));
  for (const [s, angle] of [[1, -0.2], [-1, -0.08]]) {
    binding(b, s * STANCE, angle, spec.main, spec.accent);
    boot(b, s * STANCE, angle);
  }
  b.into(group);
  return group;
}

/* ---------------- the rider (rig frame: faces -z, right foot forward at +x) ---------------- */
const LEN = { upperArm: 0.54, foreArm: 0.5, thigh: 0.62, shin: 0.6 };
const ANKLE_Y = DECK + 0.36;

function buildRider(spec, mats) {
  const rider = new THREE.Group();
  const { main, accent, num, emblem } = spec;
  const deep = new THREE.Color(accent).multiplyScalar(0.78).getStyle();
  const shade = new THREE.Color(main).multiplyScalar(0.86).getStyle();
  const part = (fill) => {
    const g = new THREE.Group();
    const b = bag(mats);
    fill(b);
    b.into(g);
    rider.add(g);
    return g;
  };

  /* seat of the snow trousers */
  const hips = part((b) => {
    b.paint(accent, upright([[-0.22, 0, 0.27, -0.22, 0.16], [-0.04, 0, 0.36, -0.3, 0.2], [0.14, 0, 0.37, -0.29, 0.2]], 2.6, 6));
  });

  /* puffer jacket in four quilted rings, hood, collar */
  let jacket;
  const torso = part((b) => {
    b.paint(main, puff(-0.26, 0.2, 0.44, -0.41, 0.28, 0.78)); // long enough to cover the seat
    b.paint(main, puff(0.2, 0.44, 0.45, -0.39, 0.29, 0.9));
    b.paint(main, puff(0.4, 0.62, 0.46, -0.38, 0.27, 0.9));
    b.paint(main, puff(0.57, 0.78, 0.4, -0.32, 0.22, 0.88));
    // shoulder yokes in the dark colour
    for (const s of [-1, 1]) b.paint(accent, ball(0.18, 0.15, 0.19, s * 0.34, 0.68, 0.0));
    // zip down the front
    b.paint(deep, box(0.035, 0.66, 0.03, 0, 0.42, -0.3, 0.06));
    // collar and hood bunched behind the neck
    b.paint(main, upright([[0.7, 0, 0.3, -0.25, 0.2], [0.86, 0, 0.29, -0.23, 0.18], [1.0, 0, 0.23, -0.17, 0.13]], 2.4, 4));
    b.paint(main, ball(0.31, 0.22, 0.24, 0, 0.76, 0.27));
    b.paint(shade, ball(0.22, 0.13, 0.1, 0, 0.84, 0.17));
  });
  jacket = torso.children[0];
  torso.add(wrapDecal(jacket, numberMaterial(num, accent), -0.08, 0.44, 0.5));

  /* helmet, goggles, face and neck warmer: origin at the top of the neck */
  const HC = [0, 0.32, -0.08]; // middle of the helmet
  const HR = [0.37, 0.34, 0.39];
  const head = part((b) => {
    b.paint(accent, ball(0.23, 0.2, 0.23, 0, 0.05, -0.06)); // neck warmer
    b.paint(SKIN, ball(0.25, 0.24, 0.27, 0, 0.18, -0.13));
    const shell = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(...HR).translate(...HC);
    b.paint(main, shell);
    // rim and goggle strap round the helmet
    b.paint(accent, new THREE.TorusGeometry(1, 0.085, 4, 28).rotateX(Math.PI / 2).scale(HR[0] * 1.0, 0.62, HR[2] * 1.0).translate(HC[0], HC[1] - 0.06, HC[2]));
    // vents
    for (const [u, t] of [[-0.45, 0.42], [0.45, 0.42], [-0.3, 0.8], [0.3, 0.8], [-0.95, 0.72], [0.95, 0.72], [Math.PI, 0.5], [Math.PI - 0.6, 0.6], [Math.PI + 0.6, 0.6]]) {
      b.paint(BLACK, shellPatch(HR, HC, 1.006, u, t, 0.13, 0.07, 3, 10));
    }
    // goggles: frame, lens, a shine across the top
    const GC = [0, HC[1] - 0.15, HC[2] + 0.02];
    const GR = [0.36, 0.3, 0.4];
    b.paint(accent, shellPatch(GR, GC, 1.04, 0, Math.PI / 2 + 0.08, 1.18, 0.56, 3.2));
    b.metal(LENS, shellPatch(GR, GC, 1.075, 0, Math.PI / 2 + 0.1, 1.02, 0.46, 3));
    b.metal(LENS_TOP, shellPatch(GR, GC, 1.08, 0, Math.PI / 2 - 0.06, 0.98, 0.18, 2.6));
    b.metal(SHINE, shellPatch(GR, GC, 1.085, -0.36, Math.PI / 2 - 0.12, 0.32, 0.04, 2));
  });
  head.children.forEach((m) => m.geometry.scale(1.1, 1.1, 1.1)); // a big, friendly helmet, as in the sheet

  const arms = [-1, 1].map((s) => ({
    s,
    upper: part((b) => {
      b.paint(accent, rod(V(0, 0, 0), V(0, -LEN.upperArm, 0), 0.155, 0.14, 10, true));
      b.paint(accent, ball(0.165, 0.165, 0.165, 0, 0, 0));
      b.paint(WHITE, emblemGeo(emblem, 0.21, s * 0.158, -0.2, 0).rotateY(s * Math.PI / 4));
    }),
    fore: part((b) => {
      b.paint(main, ball(0.16, 0.16, 0.16, 0, 0, 0));
      b.paint(main, ball(0.17, 0.13, 0.17, 0, -0.2, 0));
      b.paint(main, rod(V(0, -0.02, 0), V(0, -LEN.foreArm + 0.12, 0), 0.16, 0.14, 10, true));
      b.paint(accent, rod(V(0, -LEN.foreArm + 0.16, 0), V(0, -LEN.foreArm + 0.02, 0), 0.115, 0.11, 10));
    }),
    glove: part((b) => {
      b.paint(accent, ball(0.14, 0.16, 0.125, 0, -0.09, -0.01));
      b.paint(accent, ball(0.125, 0.09, 0.11, 0, -0.23, -0.03)); // fingers curled
      b.paint(accent, ball(0.06, 0.09, 0.06, -s * 0.07, -0.09, -0.12)); // thumb
    }),
  }));

  const legs = [-1, 1].map((s) => ({
    s,
    thigh: part((b) => {
      b.paint(accent, rod(V(0, 0, 0), V(0, -LEN.thigh, 0), 0.25, 0.22, 10, true));
      b.paint(accent, ball(0.25, 0.25, 0.25, 0, 0, 0));
      // cargo pocket on the outside
      b.paint(deep, box(0.05, 0.24, 0.22, s * 0.235, -0.32, 0.0));
      b.paint(accent, box(0.06, 0.07, 0.23, s * 0.24, -0.2, 0.0));
    }),
    shin: part((b) => {
      b.paint(accent, ball(0.225, 0.225, 0.235, 0, 0, 0));
      b.paint(accent, rod(V(0, 0, 0), V(0, -LEN.shin + 0.12, 0), 0.22, 0.22, 10, true));
      b.paint(accent, rod(V(0, -LEN.shin + 0.14, 0), V(0, -LEN.shin + 0.02, 0), 0.225, 0.235, 10));
    }),
  }));

  /* two-bone reach: where the elbow or knee goes when the end is held at `to` */
  const solve = (from, to, l1, l2, pole) => {
    const dir = to.clone().sub(from);
    const d = Math.min(l1 + l2 - 0.001, Math.max(Math.abs(l1 - l2) + 0.001, dir.length()));
    dir.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    return {
      mid: from.clone().addScaledVector(dir, a).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - a * a))),
      end: from.clone().addScaledVector(dir, d),
    };
  };
  const basis = new THREE.Matrix4();
  const aim = (group, a, b) => {
    const y = a.clone().sub(b).normalize();
    const z = V(0, 0, 1).addScaledVector(y, -y.z).normalize();
    const x = y.clone().cross(z);
    group.position.copy(a);
    group.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  };

  /* stand: 0 crouches low (landing, ready to pop), 0.4 rides, 1 stretches tall in the air.
     shift: -1 to 1 leans into a turn (positive pushes onto the heels).
     grab: 0 to 1 tucks and grabs the toe edge with the back hand. */
  const UPY = new THREE.Vector3(0, 1, 0);
  const pose = (stand = 0.4, shift = 0, grab = 0) => {
    const k = Math.max(-1, Math.min(1, shift));
    const hip = V(k * 0.05, 0.98 + 0.5 * stand - 0.06 * Math.abs(k) - 0.24 * grab, 0.4 + 0.15 * k - 0.12 * stand);
    const lean = -(0.42 + 0.12 * k - 0.12 * (stand - 0.4) + 0.25 * grab);
    const yaw = -0.95; // shoulders open towards the nose: the rider faces down the hill and the number shows from behind
    const twist = new THREE.Euler(lean, yaw, -k * 0.08, 'YXZ');
    const onTorso = (x, y, z) => V(x, y, z).applyEuler(twist).add(hip);
    hips.position.copy(hip);
    hips.rotation.set(lean * 0.4, yaw * 0.5, -k * 0.05, 'YXZ');
    torso.position.copy(hip);
    torso.rotation.copy(twist);
    head.position.copy(onTorso(0, 0.8, -0.16));
    head.rotation.set(-lean * 0.85 - 0.08, yaw - 0.4, 0, 'YXZ');
    for (const { s, upper, fore, glove } of arms) {
      const shoulder = onTorso(s * 0.42, 0.64, 0.02);
      // arms out for balance, swung round with the shoulders
      let hand = V(s * 0.95, 0.05 + 0.1 * stand, -0.72 - 0.1 * k).applyAxisAngle(UPY, yaw * 0.7).add(V(k * 0.05, hip.y, hip.z));
      if (s < 0 && grab > 0) hand.lerp(V(-0.15, DECK + 0.16, -0.46), grab);
      if (s > 0 && grab > 0) hand.lerp(V(1.25, hip.y + 0.75, -0.1), grab);
      const { mid, end } = solve(shoulder, hand, LEN.upperArm, LEN.foreArm, V(s * 0.6, -0.5, 0.7).applyAxisAngle(UPY, yaw * 0.7));
      aim(upper, shoulder, mid);
      aim(fore, mid, end);
      glove.position.copy(end);
      glove.quaternion.copy(fore.quaternion);
    }
    for (const { s, thigh, shin } of legs) {
      const root = onTorso(s * 0.2, -0.04, 0).lerp(V(hip.x + s * 0.2, hip.y - 0.04, hip.z), 0.6);
      const ankle = V(s * STANCE, ANKLE_Y, 0.03);
      const { mid, end } = solve(root, ankle, LEN.thigh, LEN.shin, V(s * 0.3, 0, -1));
      aim(thigh, root, mid);
      aim(shin, mid, end);
    }
  };
  pose();
  rider.userData.pose = pose;
  return rider;
}

/* in the race the board points straight down the run; the open shoulders let the chase camera see the back */
export const RIDE_YAW = 0;

export const HEROES = {
  bolt: { main: '#f7a600', accent: '#203470', num: 7, emblem: 'bolt' },
  sparks: { main: '#14a3a0', accent: '#203470', num: 3, emblem: 'star' },
  blaze: { main: '#d9482f', accent: '#2b2b3a', num: 9, emblem: 'flame' },
};

/* The whole snowboarder. `userData.pose(stand, shift, grab)` moves the rider; `wheels` is empty (nothing spins). */
export function buildBoarder(spec = HEROES.bolt, { stand = 0.4 } = {}) {
  const mats = materials();
  const model = new THREE.Group();
  const rig = new THREE.Group();
  rig.rotation.y = Math.PI / 2; // rig +x (the nose) becomes -z
  model.add(rig);
  rig.add(buildBoard(spec, mats));
  const rider = buildRider(spec, mats);
  rider.userData.pose(stand);
  rig.add(rider);
  model.userData = { wheels: [], rider, pose: rider.userData.pose };
  return model;
}
