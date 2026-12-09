import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Bolt, rebuilt in code against the turnaround sheet.
   Method follows img2threejs: list the parts, block out, shape, paint, compare each render.
   Axes: nose is -z, y is up. S converts pixels of the measured side view into world units. */

const S = 0.0029;
const Z = (px) => (px - 960) * S;
const Y = (py) => (515 - py) * S;
const YR = (py) => Y(py) * 0.94 + 0.01; // rear wing sits a touch lower
const YELLOW = '#f7a600';
const NAVY = '#112a60';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* side-projected livery, drawn in the same pixel space the side view was measured in */
function livery() {
  return canvasTex(1024, 288, (g, w, h) => {
    g.scale(w / 1860, h / 522);
    g.fillStyle = YELLOW;
    g.fillRect(0, 0, 1860, 522);
    g.fillStyle = NAVY;
    const shape = (draw) => { g.beginPath(); draw(); g.closePath(); g.fill(); };
    // sidepod panel
    shape(() => {
      g.moveTo(772, 292);
      g.bezierCurveTo(790, 246, 850, 240, 930, 243);
      g.bezierCurveTo(1080, 255, 1180, 335, 1345, 372);
      g.bezierCurveTo(1400, 386, 1440, 400, 1480, 420);
      g.lineTo(1480, 522);
      g.lineTo(880, 522);
      g.bezierCurveTo(850, 430, 780, 380, 772, 292);
    });
    // engine cover swoosh
    shape(() => {
      g.moveTo(1185, 40);
      g.lineTo(1620, 40);
      g.lineTo(1620, 250);
      g.lineTo(1520, 244);
      g.bezierCurveTo(1390, 205, 1290, 110, 1185, 66);
    });
    // lower chassis and nose underside
    shape(() => { g.moveTo(470, 318); g.bezierCurveTo(600, 330, 700, 390, 800, 450); g.lineTo(470, 450); });
    shape(() => { g.moveTo(0, 420); g.lineTo(240, 335); g.lineTo(330, 335); g.lineTo(330, 450); g.lineTo(0, 450); });
    g.fillRect(0, 446, 1860, 76);
    // lightning bolt
    g.fillStyle = '#ffffff';
    shape(() => [[1004, 262], [910, 352], [955, 352], [898, 424], [1000, 327], [954, 327]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))));
  });
}

/* soft studio-at-sunset reflections so the paint reads as glossy */
function envTexture() {
  const t = canvasTex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#8d93c4');
    gr.addColorStop(0.42, '#ffe3c4');
    gr.addColorStop(0.52, '#b9906f');
    gr.addColorStop(1, '#2d2a33');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.fillRect(20, 22, 60, 18);
    g.fillRect(150, 14, 44, 24);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

/* ---------------- lofted bodywork ---------------- */
// station: [z, centreX, halfWidth, yBottom, yTop]
function sample(stations, u) {
  const n = stations.length - 1;
  const i = Math.min(n - 1, Math.floor(u * n));
  const f = u * n - i;
  const p = (k) => stations[Math.max(0, Math.min(n, k))];
  return stations[0].map((_, c) => {
    const [a, b, d, e] = [p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c]];
    const v = 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f);
    return v;
  });
}
function loft(stations, power = 3, rings = 36, segs = 32) {
  const pos = [];
  const idx = [];
  const ring = (st) => {
    const [z, cx, hw, y0, y1] = st;
    const out = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      out.push([
        cx + Math.max(0.004, hw) * Math.sign(c) * Math.abs(c) ** (2 / power),
        (y0 + y1) / 2 + Math.max(0.004, (y1 - y0) / 2) * Math.sign(s) * Math.abs(s) ** (2 / power),
        z,
      ]);
    }
    return out;
  };
  for (let r = 0; r <= rings; r++) ring(sample(stations, r / rings)).forEach((v) => pos.push(...v));
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < segs; k++) {
      const a = r * segs + k;
      const b = r * segs + ((k + 1) % segs);
      idx.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  // flat end caps with their own vertices, so the edge stays crisp
  for (const [st, flip] of [[stations[0], true], [stations[stations.length - 1], false]]) {
    const base = pos.length / 3;
    const pts = ring(st);
    pts.forEach((v) => pos.push(...v));
    pos.push(st[1], (st[3] + st[4]) / 2, st[0]);
    for (let k = 0; k < segs; k++) {
      const a = base + k;
      const b = base + ((k + 1) % segs);
      if (flip) idx.push(b, a, base + segs);
      else idx.push(a, b, base + segs);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i + 2] / S + 960) / 1860, 1 - (515 - pos[i + 1] / S) / 522);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/* a wing element: a thin blade swept across the car */
function blade({ span, z, chord, y, thick, sweep = 0, lift = 0, pitch = 0, dip = 0, from = -span, to = span }) {
  const g = new THREE.BoxGeometry(to - from, thick, chord, 24, 1, 4);
  g.translate((from + to) / 2, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const t = Math.abs(x) / span;
    const c = p.getZ(i) / chord + 0.5; // 0 at leading edge, 1 at trailing edge
    p.setXYZ(
      i,
      x,
      y + p.getY(i) * (1 - c * 0.55) + lift * t * t + Math.sin(pitch) * (c - 0.5) * chord - dip * Math.max(0, 1 - t * 2.5),
      z + sweep * t * t + p.getZ(i) * (1 - 0.18 * t),
    );
  }
  g.computeVertexNormals();
  return g;
}

/* a flat part drawn as a side profile [z, y] and given a thickness across x */
function plate(points, thick, x) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(x - thick / 2, 0, 0);
  return g;
}

function rod(a, b, r) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const d = vb.clone().sub(va);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(...va.add(vb).multiplyScalar(0.5).toArray());
  return g;
}

function tube(points, r, segs = 48) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segs, r, 10, false);
}

function ball(rx, ry, rz, x, y, z) {
  const g = new THREE.SphereGeometry(1, 20, 14);
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
}

const pill = (hw, hh, d, x, y, z) => loft([[z - d / 2, x, hw, y - hh, y + hh], [z + d / 2, x, hw, y - hh, y + hh]], 4.5, 2, 28);

function slab(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

/* collect parts per material, then merge: a handful of draw calls instead of a hundred */
function bag() {
  const parts = new Map();
  return {
    add(material, geo) {
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(geo.index ? geo.toNonIndexed() : geo);
      return geo;
    },
    into(group) {
      for (const [material, list] of parts) {
        const mesh = new THREE.Mesh(mergeGeometries(list), material);
        mesh.castShadow = true;
        group.add(mesh);
      }
    },
  };
}

function buildBolt(spec) {
  const car = new THREE.Group();
  const env = envTexture();
  const paintMat = (extra) => new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.12, envMap: env, envMapIntensity: 0.45, ...extra });
  const paint = livery();
  // a little self-light so the paint still reads when the sunset is behind the car
  const liv = paintMat({ map: paint, emissive: 0xffffff, emissiveMap: paint, emissiveIntensity: 0.16 });
  const yellow = paintMat({ color: YELLOW, emissive: YELLOW, emissiveIntensity: 0.16 });
  const navy = paintMat({ color: NAVY });
  const carbon = paintMat({ color: 0x14161d, roughness: 0.62, envMapIntensity: 0.25 });
  const white = paintMat({ color: 0xf4f6fb });
  const dark = new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 1 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2010, emissiveIntensity: 1.6 });
  const nut2 = paintMat({ color: 0x6d727d, metalness: 0.8 });
  const body = bag();

  /* nose and monocoque */
  const NOSE = [
    [Z(40), 0, 0.09, Y(432), Y(392)],
    [Z(150), 0, 0.15, Y(425), Y(350)],
    [Z(370), 0, 0.23, Y(405), Y(270)],
    [Z(500), 0, 0.31, Y(440), Y(222)],
    [Z(640), 0, 0.37, Y(455), Y(205)],
    [Z(780), 0, 0.4, Y(465), Y(215)],
    [Z(940), 0, 0.4, Y(465), Y(228)],
    [Z(1100), 0, 0.36, Y(465), Y(230)],
  ];
  body.add(liv, loft(NOSE, 3.2));
  /* airbox and engine cover */
  body.add(liv, loft([
    [Z(1005), 0, 0.13, Y(190), Y(55)],
    [Z(1100), 0, 0.19, Y(330), Y(52)],
    [Z(1230), 0, 0.25, Y(420), Y(88)],
    [Z(1390), 0, 0.23, Y(430), Y(160)],
    [Z(1530), 0, 0.17, Y(425), Y(238)],
    [Z(1700), 0, 0.09, Y(400), Y(290)],
  ], 2.5));
  body.add(dark, ball(0.1, 0.12, 0.03, 0, Y(105), Z(1004)));
  /* sidepods */
  for (const side of [-1, 1]) {
    body.add(liv, loft([
      [Z(785), side * 0.56, 0.2, Y(375), Y(252)],
      [Z(850), side * 0.58, 0.26, Y(440), Y(236)],
      [Z(1010), side * 0.57, 0.27, Y(455), Y(240)],
      [Z(1180), side * 0.5, 0.24, Y(455), Y(278)],
      [Z(1340), side * 0.4, 0.17, Y(450), Y(338)],
      [Z(1500), side * 0.27, 0.09, Y(435), Y(372)],
    ], 3.4));
    body.add(dark, pill(0.14, 0.065, 0.02, side * 0.57, Y(278), Z(783)));
  }

  /* floor, barge boards, diffuser */
  const half = [[-1.2, 0.34], [-0.85, 0.8], [1.15, 0.84], [1.4, 0.6], [2.2, 0.56]];
  const floor = new THREE.Shape([...half.map(([z, x]) => new THREE.Vector2(x, z)), ...[...half].reverse().map(([z, x]) => new THREE.Vector2(-x, z))]);
  const floorGeo = new THREE.ExtrudeGeometry(floor, { depth: 0.07, bevelEnabled: false });
  floorGeo.rotateX(Math.PI / 2);
  floorGeo.translate(0, 0.19, 0);
  body.add(carbon, floorGeo);
  for (const side of [-1, 1]) {
    body.add(navy, plate([[Z(545), 0.13], [Z(580), Y(352)], [Z(700), Y(370)], [Z(800), 0.13]], 0.04, side * 0.72));
    body.add(navy, slab(0.05, 0.09, 1.9, side * 0.82, 0.17, 0.2));
  }
  for (let k = -3; k <= 3; k++) body.add(carbon, plate([[1.85, 0.1], [2.38, 0.08], [2.38, 0.32], [2.05, 0.3]], 0.025, k * 0.14));
  body.add(carbon, slab(0.36, 0.24, 0.5, 0, 0.42, 1.95));

  /* front wing: pylons, three elements, endplates with a yellow edge */
  body.add(navy, blade({ span: 1.2, z: -2.58, chord: 0.34, y: 0.12, thick: 0.045, sweep: 0.16, dip: 0.02 }));
  body.add(yellow, blade({ span: 1.2, z: -2.755, chord: 0.045, y: 0.115, thick: 0.05, sweep: 0.2, dip: 0.02 }));
  for (const [from, to] of [[-1.18, -0.2], [0.2, 1.18]]) {
    for (const [z, y, chord, lift] of [[-2.47, 0.22, 0.17, 0.05], [-2.31, 0.31, 0.15, 0.07], [-2.17, 0.39, 0.13, 0.08]]) {
      const e = { span: 1.18, sweep: 0.17, pitch: 0.5, lift, from, to };
      body.add(navy, blade({ ...e, z, y, chord, thick: 0.028 }));
      body.add(yellow, blade({ ...e, z: z - chord / 2, y: y - Math.sin(0.5) * chord / 2, chord: 0.022, thick: 0.02 }));
    }
  }
  for (const side of [-1, 1]) {
    body.add(navy, plate([[Z(35), 0.09], [Z(45), Y(405)], [Z(175), Y(378)], [Z(215), Y(385)], [Z(232), 0.09]], 0.05, side * 1.21));
    body.add(yellow, plate([[Z(178), 0.1], [Z(175), Y(378)], [Z(213), Y(385)], [Z(230), 0.1]], 0.062, side * 1.215));
    body.add(yellow, slab(0.07, 0.035, 0.57, side * 1.215, 0.09, Z(133)));
    body.add(carbon, plate([[-2.55, 0.14], [-2.3, 0.14], [-2.2, 0.36], [-2.4, 0.36]], 0.04, side * 0.11));
  }

  /* rear wing */
  for (const side of [-1, 1]) {
    body.add(navy, plate([[Z(1605), YR(215)], [Z(1640), YR(62)], [Z(1800), YR(45)], [Z(1808), YR(85)], [Z(1858), YR(90)], [Z(1815), YR(240)], [Z(1760), YR(330)], [Z(1700), YR(325)], [Z(1690), YR(225)]], 0.055, side * 0.8));
    body.add(yellow, plate([[Z(1728), YR(92)], [Z(1796), YR(50)], [Z(1806), YR(88)], [Z(1854), YR(93)], [Z(1828), YR(205)], [Z(1748), YR(252)]], 0.07, side * 0.802));
    body.add(carbon, plate([[1.85, 0.55], [2.05, 0.55], [2.32, YR(140)], [2.16, YR(140)]], 0.045, side * 0.2));
  }
  body.add(navy, blade({ span: 0.79, z: 2.14, chord: 0.46, y: YR(138), thick: 0.065, pitch: 0.42, dip: 0.03 }));
  body.add(navy, blade({ span: 0.79, z: 2.4, chord: 0.22, y: YR(80), thick: 0.04, pitch: 0.85 }));
  for (const side of [-1, 1]) body.add(yellow, plate([[2.52, YR(95)], [2.62, YR(92)], [2.5, YR(240)], [2.42, YR(240)]], 0.075, side * 0.8));
  body.add(yellow, blade({ span: 0.62, z: 2.2, chord: 0.2, y: YR(300), thick: 0.045, pitch: 0.2 }));
  // yellow trailing edges: this is the face the chase camera sees most
  for (const [z, y, chord, pitch] of [[2.14, YR(138), 0.46, 0.42], [2.4, YR(80), 0.22, 0.85]]) {
    body.add(yellow, blade({ span: 0.775, z: z + (Math.cos(pitch) * chord) / 2, chord: 0.07, y: y + (Math.sin(pitch) * chord) / 2, thick: 0.05, pitch }));
  }

  /* exhaust and rain light */
  const pipe = new THREE.CylinderGeometry(0.11, 0.11, 0.3, 20, 1, true);
  pipe.rotateX(Math.PI / 2);
  pipe.translate(0, 0.68, 2.12);
  body.add(carbon, pipe);
  const lip = new THREE.TorusGeometry(0.11, 0.015, 8, 24);
  lip.translate(0, 0.68, 2.27);
  body.add(nut2, lip);
  body.add(dark, ball(0.095, 0.095, 0.02, 0, 0.68, 2.2));
  body.add(carbon, slab(0.2, 0.2, 0.08, 0, 0.43, 2.22));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) body.add(lamp, slab(0.035, 0.035, 0.02, (c - 1) * 0.055, 0.43 + (r - 1) * 0.055, 2.27));

  /* cockpit, driver, halo */
  body.add(dark, ball(0.27, 0.07, 0.5, 0, Y(214), Z(870)));
  body.add(white, ball(0.17, 0.18, 0.2, 0, Y(180), Z(925)));
  body.add(navy, ball(0.176, 0.05, 0.206, 0, Y(160), Z(925)));
  body.add(dark, ball(0.15, 0.055, 0.1, 0, Y(184), Z(883)));
  body.add(navy, tube([[-0.31, Y(205), Z(1020)], [-0.35, Y(135), Z(900)], [-0.28, Y(112), Z(730)], [0, Y(108), Z(660)], [0.28, Y(112), Z(730)], [0.35, Y(135), Z(900)], [0.31, Y(205), Z(1020)]], 0.052));
  body.add(navy, tube([[0, Y(108), Z(660)], [0, Y(150), Z(615)], [0, Y(215), Z(585)]], 0.045, 12));

  /* mirrors, camera bar, nose antenna */
  for (const side of [-1, 1]) {
    body.add(yellow, pill(0.11, 0.038, 0.08, side * 0.62, Y(188), Z(730)));
    body.add(dark, pill(0.09, 0.025, 0.01, side * 0.62, Y(188), Z(745)));
    body.add(carbon, rod([side * 0.36, Y(225), Z(745)], [side * 0.58, Y(195), Z(730)], 0.018));
  }
  body.add(carbon, slab(0.07, 0.12, 0.1, 0, Y(32), Z(1040)));
  body.add(carbon, slab(0.34, 0.045, 0.09, 0, Y(12), Z(1050)));

  /* suspension */
  for (const side of [-1, 1]) {
    for (const [z, x0, inner] of [[Z(370), 0.2, 0.34], [Z(1632), 0.16, 0.3]]) {
      for (const y of [0.34, 0.6]) {
        body.add(carbon, rod([side * x0, y, z - inner], [side * 0.82, y - 0.02, z], 0.022));
        body.add(carbon, rod([side * x0, y, z + inner], [side * 0.82, y - 0.02, z], 0.022));
      }
      body.add(carbon, rod([side * x0, 0.66, z], [side * 0.8, 0.34, z], 0.026));
    }
  }
  body.into(car);

  /* race number on the nose, wrapped onto the surface */
  {
    const w = 0.19;
    const g = new THREE.PlaneGeometry(1, 1, 12, 12);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      const x = w - u * 2 * w;
      const z = -1.86 + v * 0.46;
      // find the nose cross-section at this z
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (sample(NOSE, m)[0] < z) lo = m; else hi = m; }
      const [, , hw, y0, y1] = sample(NOSE, lo);
      const top = (y0 + y1) / 2 + ((y1 - y0) / 2) * Math.max(0, 1 - Math.min(1, Math.abs(x) / hw) ** 3.2) ** (1 / 3.2);
      p.setXYZ(i, x, top + 0.012, z);
    }
    g.computeVertexNormals();
    const map = canvasTex(256, 310, (c, cw, ch) => {
      c.fillStyle = '#fbfbff';
      c.beginPath();
      c.ellipse(cw / 2, ch / 2, cw * 0.46, ch * 0.46, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = NAVY;
      c.font = `700 ${ch * 0.64}px Fredoka, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(spec.num), cw / 2, ch / 2 + ch * 0.03);
    });
    car.add(new THREE.Mesh(g, paintMat({ map, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })));
  }

  /* wheels */
  const rubber = new THREE.MeshStandardMaterial({ color: 0x25262d, roughness: 0.72 });
  const rim = paintMat({ color: 0x15171c, roughness: 0.28, metalness: 0.7 });
  const mark = new THREE.MeshStandardMaterial({ color: 0xcfd3dc, roughness: 0.7 });
  const nut = paintMat({ color: 0xd9dce4, metalness: 0.8 });
  const wheels = [];
  for (const [x, z, r, w] of [[-1.03, Z(370), 0.45, 0.4], [1.03, Z(370), 0.45, 0.4], [-0.99, Z(1632), 0.46, 0.52], [0.99, Z(1632), 0.46, 0.52]]) {
    const wheel = new THREE.Group();
    const parts = bag();
    const hw = w / 2;
    const across = (g) => { g.rotateZ(Math.PI / 2); return g; };
    const prof = [[0.64, -0.94], [0.7, -1], [0.88, -1], [0.97, -0.9], [1, -0.7], [1, 0.7], [0.97, 0.9], [0.88, 1], [0.7, 1], [0.64, 0.94]];
    parts.add(rubber, across(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a * r, b * hw)), 36)));
    parts.add(dark, across(new THREE.CylinderGeometry(r * 0.64, r * 0.64, w * 0.7, 28)));
    for (const f of [-1, 1]) {
      const fx = f * hw * 0.9;
      const ring = (radius, thick, material, at) => {
        const g = new THREE.TorusGeometry(radius, thick, 6, 36);
        g.rotateY(Math.PI / 2);
        g.translate(at, 0, 0);
        parts.add(material, g);
      };
      ring(r * 0.63, r * 0.04, rim, fx);
      for (let k = 0; k < 10; k++) {
        const g = new THREE.BoxGeometry(0.035, r * 0.5, r * 0.075);
        g.translate(0, r * 0.37, 0);
        g.rotateX((k / 10) * Math.PI * 2);
        g.translate(f * hw * 0.84, 0, 0);
        parts.add(rim, g);
      }
      parts.add(rim, across(new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.07, 18)).translate(fx, 0, 0));
      parts.add(nut, across(new THREE.CylinderGeometry(r * 0.07, r * 0.07, 0.1, 6)).translate(fx, 0, 0));
      // sidewall lettering, as two pale arcs
      for (const start of [0.35, Math.PI + 0.35]) {
        const arc = new THREE.RingGeometry(r * 0.79, r * 0.84, 18, 1, start, 1.5);
        arc.rotateY((f * Math.PI) / 2);
        arc.translate(f * (hw + 0.004), 0, 0);
        parts.add(mark, arc);
      }
    }
    parts.into(wheel);
    wheel.position.set(x, r, z);
    car.add(wheel);
    wheels.push(wheel);
  }
  car.userData.wheels = wheels;
  return car;
}

export { buildBolt };
