import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* Dirt bike and jointed rider, built in code against the turnaround sheets.
   Axes: front is -z, y is up, ground is y = 0.
   Bike measurements are pixels of the side view (art/views/bolt-side.png); S turns them into world units.
   Colours are baked into vertex colours, so each moving group is only one or two draw calls. */

const S = 0.004;
const Z = (px) => (px - 515) * S;
const Y = (py) => (795 - py) * S;
const P = (px, py, x = 0) => new THREE.Vector3(x, Y(py), Z(px));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const RUBBER = '#22232a';
const BLACK = '#101116';
const WHITE = '#f6f7fb';
const SILVER = '#c3c8d1';
const ENGINE = '#8e949f';
const TITANIUM = '#a8968a';
const GOLD = '#c8921c';
const DARKMETAL = '#3a3d45';

/* ---------------- geometry helpers ---------------- */
function rod(a, b, r, r2 = r, sides = 7, open = false) {
  if (sides >= 14) sides = 12;
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r2, r, d.length(), sides, 1, open);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
function tube(points, r, segs = 20, sides = 7) {
  segs = Math.round(segs * 0.6);
  sides = Math.min(sides, 5);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segs, r, sides, false);
}
function ball(rx, ry, rz, x, y, z, w = 8, h = 5) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
}
function box(w, h, d, x, y, z, rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}
/* flat panel traced from the side view: [px, py] points, thickness across x */
function plate(points, x, thick, bevel = 0.018) {
  const shape = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2(-Z(px), Y(py))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 2 });
  g.rotateY(Math.PI / 2);
  g.translate(x - thick / 2, 0, 0);
  return g;
}
/* smooth body lofted through [position, centreX, halfWidth, low, high] stations along z */
function loft(stations, power = 3, rings = 14, segs = 16) {
  rings = Math.max(1, Math.round(rings * 0.55));
  segs = Math.min(segs, 10);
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
/* curved, double-faced sheet for mudguards and the helmet peak: [z, y, halfWidth] along the middle */
function guard(path, droop, thick = 0.022, across = 4) {
  const layer = (dy, flip) => {
    const pos = [];
    const idx = [];
    path.forEach(([z, y, hw]) => {
      for (let k = 0; k <= across; k++) {
        const v = (k / across) * 2 - 1;
        pos.push(v * hw, y - droop * v * v + dy, z);
      }
    });
    for (let r = 0; r < path.length - 1; r++) {
      for (let k = 0; k < across; k++) {
        const a = r * (across + 1) + k;
        const b = a + across + 1;
        if (flip) idx.push(a, a + 1, b, a + 1, b + 1, b);
        else idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  return [layer(thick / 2, false), layer(-thick / 2, true)];
}

/* ---------------- materials and merging ---------------- */
function paintMaterial(rough, metal, lift) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
  // a little self-light so colours still read when the sun is behind the rider
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `lift${lift}`;
  return m;
}
const materials = () => ({
  paint: paintMaterial(0.46, 0.05, 0.14),
  metal: paintMaterial(0.34, 0.55, 0.08),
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
        const mesh = new THREE.Mesh(mergeGeometries(parts[kind]), mats[kind]);
        mesh.castShadow = true;
        group.add(mesh);
      }
      return group;
    },
  };
}

/* race number, drawn once and shared by every plate and the jersey */
function numberMaterial(num, ink, roundel) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (roundel) {
    g.fillStyle = WHITE;
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = roundel ? ink : WHITE;
  g.font = `800 ${roundel ? 92 : 124}px Fredoka, "Arial Black", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num), 64, roundel ? 70 : 70);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -2 });
}
function decal(material, w, h, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  return m;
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
/* an emblem lying on a side face: centre (x, y, z), facing outwards along x */
function emblemGeo(name, size, x, y, z, thick = 0.012) {
  const mirror = x < 0 ? 1 : -1; // read correctly from either side
  const shape = new THREE.Shape(EMBLEMS[name].map(([u, v]) => new THREE.Vector2(u * size * mirror, v * size)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(x - thick / 2, y, z);
  return g;
}

/* ---------------- wheels ---------------- */
function wheel(mats, { R, width, height, rows }) {
  const group = new THREE.Group();
  const b = bag(mats);
  const across = (g) => g.rotateZ(Math.PI / 2);
  const hw = width / 2;
  const inner = R - height;
  const core = R - 0.035; // knobs stand proud of this
  const prof = [[inner, -hw * 0.7], [inner + height * 0.35, -hw], [core - 0.015, -hw * 0.82], [core, -hw * 0.4], [core, hw * 0.4], [core - 0.015, hw * 0.82], [inner + height * 0.35, hw], [inner, hw * 0.7]];
  b.paint(RUBBER, across(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 18)));
  const count = 18;
  for (let k = 0; k < count; k++) {
    for (let row = 0; row < rows.length; row++) {
      const [offset, w, stagger] = rows[row];
      const g = new THREE.BoxGeometry(w * width, 0.055, (Math.PI * 2 * R) / count * 0.52);
      // no underside: it is buried in the tyre
      const keep = Array.from(g.index.array);
      keep.splice(18, 6);
      g.setIndex(keep);
      g.translate(offset * width, core + 0.012 - Math.abs(offset) * 0.05, 0);
      g.rotateX(((k + stagger) / count) * Math.PI * 2);
      b.paint(BLACK, g);
    }
  }
  const rimR = inner - 0.012;
  for (const side of [-1, 1]) {
    const rim = new THREE.TorusGeometry(rimR, 0.018, 3, 18);
    rim.rotateY(Math.PI / 2);
    rim.translate(side * hw * 0.5, 0, 0);
    b.metal(DARKMETAL, rim);
  }
  b.metal(DARKMETAL, across(new THREE.CylinderGeometry(rimR + 0.008, rimR + 0.008, hw, 18, 1, true)));
  const spokes = 16;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    const side = k % 2 ? 1 : -1;
    const lean = k % 4 < 2 ? 0.55 : -0.55;
    b.metal(SILVER, rod(V(side * 0.1, Math.cos(a + lean) * 0.085, Math.sin(a + lean) * 0.085), V(side * 0.03, Math.cos(a) * rimR, Math.sin(a) * rimR), 0.009, 0.009, 3, true));
  }
  b.metal(SILVER, across(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 10)));
  b.metal(DARKMETAL, across(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 8)));
  const disc = new THREE.RingGeometry(0.13, 0.22, 16);
  for (const flip of [0, Math.PI]) b.metal(SILVER, disc.clone().rotateY(Math.PI / 2 + flip).translate(-0.125, 0, 0));
  b.into(group);
  return group;
}

/* a group that turns about `pivot` (optionally tilted by `rake`) while its parts stay in bike coordinates */
function joint(pivot, rake = 0) {
  const outer = new THREE.Group();
  outer.position.copy(pivot);
  outer.rotation.x = rake;
  const turn = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.x = -rake;
  inner.position.copy(pivot).negate().applyAxisAngle(V(1, 0, 0), -rake);
  outer.add(turn);
  turn.add(inner);
  return { outer, turn, inner };
}

/* ---------------- the bike ---------------- */
function buildBike(spec, mats) {
  const bike = new THREE.Group();
  const { main, accent, num, emblem } = spec;
  const ink = numberMaterial(num, accent, true);
  const body = bag(mats);

  /* frame */
  for (const s of [-1, 1]) {
    body.metal(SILVER, tube([P(370, 335, s * 0.07), P(455, 420, s * 0.17), P(545, 448, s * 0.18), P(600, 505, s * 0.17), P(612, 590, s * 0.15)], 0.05, 20, 7));
    body.metal(DARKMETAL, tube([P(372, 370, s * 0.05), P(418, 500, s * 0.1), P(438, 615, s * 0.11), P(540, 650, s * 0.11), P(608, 600, s * 0.13)], 0.032, 18, 6));
    body.metal(SILVER, rod(P(560, 430, s * 0.14), P(800, 395, s * 0.1), 0.03));
    body.metal(SILVER, rod(P(608, 520, s * 0.15), P(770, 410, s * 0.11), 0.028));
    body.metal(DARKMETAL, rod(P(590, 612, s * 0.14), P(590, 612, s * 0.38), 0.03));
    body.metal(SILVER, box(0.13, 0.04, 0.12, s * 0.36, Y(608), Z(590)));
  }
  body.metal(DARKMETAL, rod(P(366, 318), P(392, 372), 0.065));

  /* engine */
  body.metal(ENGINE, box(0.27, 0.34, 0.29, 0, Y(500), Z(493), -0.22));
  for (let k = 0; k < 6; k++) body.metal(SILVER, box(0.33, 0.018, 0.33, 0, Y(468 + k * 13), Z(490 + k * 1.5), -0.22));
  body.metal(DARKMETAL, box(0.24, 0.1, 0.24, 0, Y(452), Z(488), -0.22));
  body.metal(ENGINE, rod(P(520, 575, -0.17), P(520, 575, 0.17), 0.23, 0.23, 20));
  body.metal(ENGINE, box(0.3, 0.3, 0.4, 0, Y(575), Z(545)));
  for (const s of [-1, 1]) {
    body.metal(SILVER, rod(P(512, 578, s * 0.17), P(512, 578, s * 0.215), 0.15, 0.13, 20));
    body.metal(DARKMETAL, rod(P(576, 570, s * 0.15), P(576, 570, s * 0.2), 0.075, 0.06, 12));
  }
  body.paint(BLACK, loft([[Z(430), 0, 0.11, Y(630), Y(605)], [Z(470), 0, 0.15, Y(660), Y(625)], [Z(580), 0, 0.14, Y(655), Y(620)]], 3, 5, 10));
  body.paint(BLACK, box(0.22, 0.3, 0.14, 0, Y(480), Z(570), 0.4)); // airbox and shock top
  body.metal(GOLD, rod(P(580, 480), P(612, 560), 0.06));
  // radiators
  for (const s of [-1, 1]) body.paint(BLACK, box(0.09, 0.4, 0.14, s * 0.18, Y(440), Z(420), -0.4));

  /* exhaust, on the bike's right */
  body.metal(TITANIUM, tube([P(470, 492, 0.1), P(436, 510, 0.17), P(424, 552, 0.21), P(436, 590, 0.22), P(478, 590, 0.23), P(545, 540, 0.23), P(630, 500, 0.21), P(700, 478, 0.22), P(762, 455, 0.23)], 0.045, 36, 8));
  body.metal(SILVER, rod(P(756, 458, 0.23), P(864, 400, 0.24), 0.088, 0.095, 14));
  body.metal(DARKMETAL, rod(P(862, 401, 0.24), P(876, 393.5, 0.24), 0.075, 0.07, 14));
  body.metal(DARKMETAL, rod(P(875, 394, 0.24), P(878, 392.4, 0.24), 0.042, 0.042, 10));

  /* tank, seat, tail */
  body.paint(main, loft([[Z(392), 0, 0.12, Y(395), Y(350)], [Z(430), 0, 0.2, Y(430), Y(335)], [Z(500), 0, 0.21, Y(440), Y(350)], [Z(575), 0, 0.15, Y(430), Y(385)]], 2.6, 10, 14));
  body.paint(accent, loft([[Z(425), 0, 0.07, Y(340), Y(318)], [Z(468), 0, 0.12, Y(362), Y(316)], [Z(535), 0, 0.14, Y(392), Y(348)], [Z(620), 0, 0.14, Y(402), Y(359)], [Z(710), 0, 0.13, Y(390), Y(355)], [Z(805), 0, 0.075, Y(372), Y(350)]], 3, 16, 14));
  body.metal(DARKMETAL, rod(P(434, 318), P(430, 298), 0.035)); // filler cap
  body.paint(main, guard([[Z(640), Y(392), 0.19], [Z(730), Y(375), 0.2], [Z(810), Y(362), 0.18], [Z(890), Y(350), 0.14], [Z(960), Y(348), 0.07]], 0.085));
  body.paint('#e8402c', box(0.09, 0.04, 0.05, 0, Y(374), Z(905)));

  /* side panels: radiator shrouds with the emblem, rear number plates */
  for (const s of [-1, 1]) {
    body.paint(main, plate([[318, 392], [352, 378], [430, 360], [482, 368], [545, 396], [580, 418], [522, 432], [472, 470], [446, 496], [404, 494], [384, 452], [352, 418]], s * 0.255, 0.07));
    body.paint(accent, plate([[366, 396], [430, 372], [478, 368], [536, 400], [484, 422], [444, 488], [411, 486], [394, 438]], s * 0.298, 0.016, 0.006));
    body.paint(WHITE, emblemGeo(emblem, 0.38, s * 0.315, Y(425), Z(443)));
    body.paint(main, plate([[556, 424], [602, 400], [722, 384], [846, 372], [870, 384], [838, 410], [800, 444], [764, 494], [690, 498], [648, 486], [664, 432]], s * 0.185, 0.045));
    body.paint(accent, plate([[668, 430], [742, 398], [832, 388], [796, 438], [758, 487], [688, 489], [652, 480]], s * 0.215, 0.012, 0.005));
    bike.add(decal(ink, 0.33, 0.33, s * 0.229, Y(441), Z(738), (s * Math.PI) / 2));
  }
  body.into(bike);

  /* chain and countershaft, left side */
  const chain = bag(mats);

  /* front end: everything that steers */
  const rake = Math.atan2(195, 375);
  const fork = joint(P(380, 345), rake);
  const front = bag(mats);
  const forkZ = (py) => 205 + (195 * (637 - py)) / 375;
  for (const s of [-1, 1]) {
    front.metal(GOLD, rod(P(forkZ(262), 262, s * 0.2), P(forkZ(465), 465, s * 0.2), 0.057, 0.057, 10));
    front.paint(accent, rod(P(forkZ(450), 450, s * 0.2), P(forkZ(622), 622, s * 0.2), 0.082, 0.07, 10));
    front.metal(SILVER, rod(P(forkZ(610), 610, s * 0.2), P(forkZ(652), 652, s * 0.2), 0.055, 0.055, 10));
    // handlebar, grips, levers, hand guards
    front.metal(DARKMETAL, tube([P(412, 270, s * 0.02), P(420, 256, s * 0.22), P(452, 244, s * 0.42), P(465, 243, s * 0.55)], 0.032, 10, 7));
    front.paint(BLACK, rod(P(465, 243, s * 0.55), P(465, 243, s * 0.79), 0.052, 0.052, 10));
    front.metal(SILVER, tube([P(450, 245, s * 0.46), P(430, 247, s * 0.55), P(432, 250, s * 0.76)], 0.014, 8, 5));
    front.paint(BLACK, box(0.08, 0.07, 0.1, s * 0.47, Y(245), Z(456)));
  }
  front.paint(accent, rod(P(416, 262, -0.19), P(416, 262, 0.19), 0.052, 0.052, 10)); // bar pad
  front.metal(SILVER, box(0.52, 0.065, 0.14, 0, Y(272), Z(forkZ(272))));
  front.metal(SILVER, box(0.52, 0.075, 0.14, 0, Y(343), Z(forkZ(343))));
  front.metal(DARKMETAL, rod(P(205, 637, -0.24), P(205, 637, 0.24), 0.028));
  front.paint(main, guard([[Z(118), Y(424), 0.07], [Z(150), Y(392), 0.14], [Z(202), Y(364), 0.18], [Z(262), Y(357), 0.2], [Z(312), Y(364), 0.2], [Z(355), Y(388), 0.15]], 0.085));

  /* number plate */
  const plateShape = (w, h) => new THREE.Shape([[-w * 0.6, -h], [w * 0.6, -h], [w, -h * 0.35], [w, h * 0.7], [w * 0.72, h], [-w * 0.72, h], [-w, h * 0.7], [-w, -h * 0.35]].map(([x, y]) => new THREE.Vector2(x, y)));
  const slabAt = (w, h, depth, forward) => {
    const g = new THREE.ExtrudeGeometry(plateShape(w, h), { depth, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 1 });
    g.translate(0, 0, -forward);
    g.rotateX(rake);
    g.translate(0, Y(312), Z(344));
    return g;
  };
  front.paint(main, slabAt(0.25, 0.215, 0.05, 0.05));
  const face = decal(ink, 0.36, 0.36, 0, 0, 0, Math.PI);
  face.position.set(0, 0, -0.082).applyAxisAngle(V(1, 0, 0), rake).add(P(344, 312));
  face.rotation.set(rake, Math.PI, 0, 'XYZ');
  fork.inner.add(face);
  front.into(fork.inner);

  const frontWheel = wheel(mats, { R: Y(637), width: 0.25, height: 0.155, rows: [[-0.4, 0.2, 0], [0, 0.26, 0.5], [0.4, 0.2, 0]] });
  frontWheel.position.copy(P(205, 637));
  fork.inner.add(frontWheel);
  bike.add(fork.outer);

  /* swingarm and rear wheel */
  const arm = joint(P(605, 575));
  for (const s of [-1, 1]) {
    chain.metal(SILVER, rod(P(605, 575, s * 0.2), P(835, 649, s * 0.2), 0.065, 0.042, 6));
  }
  chain.metal(SILVER, box(0.38, 0.07, 0.08, 0, Y(586), Z(640)));
  chain.metal(DARKMETAL, rod(P(830, 649, -0.26), P(830, 649, 0.26), 0.028));
  chain.metal(DARKMETAL, tube([P(598, 552, -0.25), P(700, 585, -0.25), P(828, 609, -0.25), P(868, 650, -0.25), P(828, 690, -0.25), P(700, 640, -0.25), P(598, 602, -0.25), P(578, 577, -0.25), P(598, 552, -0.25)], 0.017, 40, 5));
  const sprocket = new THREE.TorusGeometry(0.14, 0.022, 4, 14);
  chain.metal(GOLD, sprocket.rotateY(Math.PI / 2).translate(-0.23, Y(649), Z(830)));
  chain.into(arm.inner);

  const rearWheel = wheel(mats, { R: Y(649), width: 0.34, height: 0.175, rows: [[-0.36, 0.27, 0], [0, 0.3, 0.5], [0.36, 0.27, 0]] });
  rearWheel.position.copy(P(830, 649));
  arm.inner.add(rearWheel);
  bike.add(arm.outer);

  bike.userData = { wheels: [frontWheel, rearWheel], fork: fork.turn, swingarm: arm.turn };
  return bike;
}

/* ---------------- the rider ---------------- */
const LEN = { upperArm: 0.47, foreArm: 0.45, thigh: 0.68, shin: 0.68 };

function limb(a, b, r1, r2) {
  return rod(a, b, r1, r2, 9, true);
}

function buildRider(spec, mats) {
  const rider = new THREE.Group();
  const { main, accent, num, emblem } = spec;
  const part = (fill) => {
    const g = new THREE.Group();
    const b = bag(mats);
    fill(b);
    b.into(g);
    rider.add(g);
    return g;
  };
  // loft along height: y of each station is depth, positive towards the front
  const upright = (stations, power = 2.8, rings = 12, segs = 16, wide = 1.1, deep = 1.14) => loft(stations.map(([h, x, w, a, b]) => [h, x * wide, w * wide, a * deep, b * deep]), power, rings, segs).rotateX(-Math.PI / 2);

  const hips = part((b) => {
    b.paint(main, upright([[-0.12, 0, 0.13, -0.11, 0.1], [0, 0, 0.215, -0.17, 0.14], [0.16, 0, 0.19, -0.13, 0.13]], 2.6, 6));
    b.paint(accent, ball(0.14, 0.1, 0.06, 0, -0.02, 0.135));
  });

  const torso = part((b) => {
    b.paint(main, upright([[0, 0, 0.19, -0.13, 0.13], [0.2, 0, 0.19, -0.13, 0.13], [0.43, 0, 0.255, -0.17, 0.16], [0.62, 0, 0.29, -0.17, 0.15], [0.73, 0, 0.22, -0.12, 0.11], [0.8, 0, 0.09, -0.08, 0.08]]));
    b.paint(accent, upright([[0.2, 0, 0.17, 0, 0.17], [0.4, 0, 0.245, 0, 0.215], [0.58, 0, 0.255, 0, 0.215], [0.7, 0, 0.17, 0, 0.15]], 3.4, 10)); // chest protector
    b.paint(accent, upright([[0.02, 0, 0.196, -0.135, 0.135], [0.09, 0, 0.196, -0.135, 0.135]], 2.8, 1)); // belt
    for (const s of [-1, 1]) {
      b.paint(accent, ball(0.14, 0.11, 0.155, s * 0.29, 0.65, 0));
      b.paint(accent, upright([[0.12, s * 0.17, 0.035, -0.1, 0.1], [0.4, s * 0.225, 0.04, -0.12, 0.12], [0.6, s * 0.26, 0.038, -0.1, 0.1]], 2.4, 6, 8));
    }
    b.paint(BLACK, rod(V(0, 0.74, 0), V(0, 0.9, -0.01), 0.085));
  });
  const back = decal(numberMaterial(num, accent, false), 0.34, 0.34, 0, 0.45, 0.21, 0, -0.04);
  torso.add(back);

  const head = part((b) => {
    // built at unit size, scaled up below for a friendly, chunky read
    b.paint('#a8714f', ball(0.19, 0.2, 0.2, 0, -0.02, -0.03));
    b.paint(main, ball(0.275, 0.265, 0.3, 0, 0.02, 0.02, 16, 10));
    b.paint(accent, new THREE.SphereGeometry(1, 16, 3, 0, Math.PI * 2, 0, 0.62).scale(0.278, 0.268, 0.303).translate(0, 0.02, 0.02));
    b.paint(main, new THREE.SphereGeometry(1, 4, 5, Math.PI * 1.5 - 0.22, 0.44, 0, 1.0).scale(0.282, 0.272, 0.307).translate(0, 0.02, 0.02));
    // chin guard
    b.paint(main, loft([[-0.285, 0, 0.14, -0.19, -0.075], [-0.245, 0, 0.215, -0.225, -0.06], [-0.14, 0, 0.255, -0.235, -0.045], [0, 0, 0.26, -0.21, -0.045]], 3.4, 8, 14));
    b.paint(accent, box(0.2, 0.07, 0.02, 0, -0.135, -0.288));
    for (const y of [-0.122, -0.15]) b.paint(BLACK, box(0.13, 0.012, 0.012, 0, y, -0.3));
    // rounded patches laid on the shell: goggle frame, mirrored lens, side flashes
    const patch = (grow, around, down, halfW, halfH, round = 3, segs = 14) => {
      const pos = [];
      const idx = [];
      const rings = 2;
      for (let r = 0; r <= rings; r++) {
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const u = around + (r / rings) * halfW * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / round);
          const t = down + (r / rings) * halfH * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / round);
          pos.push(0.275 * grow * Math.sin(t) * Math.sin(u), 0.02 + 0.265 * grow * Math.cos(t), 0.02 - 0.3 * grow * Math.sin(t) * Math.cos(u));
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
    };
    b.paint(accent, patch(1.035, 0, 1.6, 1.22, 0.45, 3.5));
    b.paint(WHITE, patch(1.07, 0, 1.55, 1.04, 0.33, 3));
    b.metal('#1479e8', patch(1.095, 0, 1.555, 0.94, 0.27, 3));
    b.metal('#6fd6ff', patch(1.104, -0.18, 1.47, 0.55, 0.09, 2));
    for (const s of [-1, 1]) b.paint(accent, patch(1.025, s * 2.0, 1.35, 0.62, 0.62, 2.5, 12));
    b.paint(accent, new THREE.TorusGeometry(1, 0.1, 3, 20).rotateX(Math.PI / 2).scale(0.272, 0.35, 0.297).translate(0, -0.01, 0.02));
    const [peakTop, peakUnder] = guard([[-0.5, 0.3, 0.13], [-0.4, 0.31, 0.22], [-0.24, 0.305, 0.22], [-0.03, 0.275, 0.17]], 0.055, 0.03);
    b.paint(main, peakTop);
    b.paint(accent, peakUnder);
    b.paint(accent, guard([[-0.505, 0.314, 0.04], [-0.36, 0.33, 0.06], [-0.08, 0.298, 0.06]], 0.008, 0.012));
    for (const s of [-1, 1]) b.paint(WHITE, emblemGeo(emblem, 0.2, s * 0.279, 0.07, 0.06));
  });

  head.children.forEach((m) => m.geometry.scale(1.14, 1.14, 1.14));

  const arms = [-1, 1].map((s) => ({
    s,
    upper: part((b) => {
      b.paint(main, limb(V(0, 0, 0), V(0, -LEN.upperArm, 0), 0.128, 0.102));
      b.paint(main, ball(0.128, 0.128, 0.128, 0, 0, 0, 8, 5));
      b.paint(accent, ball(0.134, 0.17, 0.134, 0, -0.04, 0, 8, 5));
      b.paint(WHITE, emblemGeo(emblem, 0.17, s * 0.14, -0.08, 0));
    }),
    fore: part((b) => {
      b.paint(accent, ball(0.106, 0.106, 0.11, 0, 0, 0, 8, 5));
      b.paint(main, limb(V(0, 0, 0), V(0, -LEN.foreArm + 0.07, 0), 0.102, 0.08));
      b.paint(accent, rod(V(0, -LEN.foreArm + 0.12, 0), V(0, -LEN.foreArm + 0.04, 0), 0.09, 0.09, 9));
    }),
    glove: part((b) => {
      b.paint(accent, ball(0.1, 0.1, 0.115, 0, 0, 0, 8, 5));
      b.paint(main, box(0.15, 0.04, 0.06, 0, 0.087, -0.055));
      b.paint(accent, ball(0.032, 0.036, 0.06, -s * 0.06, -0.03, -0.045, 8, 6));
    }),
  }));

  const legs = [-1, 1].map((s) => ({
    s,
    thigh: part((b) => {
      b.paint(main, limb(V(0, 0, 0), V(0, -LEN.thigh, 0), 0.165, 0.125));
      b.paint(main, ball(0.165, 0.15, 0.165, 0, 0, 0, 8, 5));
      b.paint(accent, rod(V(s * 0.07, -0.14, 0.035), V(s * 0.055, -0.54, 0.025), 0.103, 0.08, 7));
    }),
    shin: part((b) => {
      b.paint(accent, ball(0.132, 0.155, 0.14, 0, 0, -0.012, 8, 5)); // knee pad
      b.paint(main, limb(V(0, 0, 0), V(0, -0.26, 0), 0.12, 0.11));
      b.paint(accent, rod(V(0, -0.22, 0), V(0, -LEN.shin - 0.02, 0), 0.14, 0.128, 9));
      for (const y of [-0.28, -0.42, -0.56]) b.metal(SILVER, box(0.05, 0.04, 0.16, s * 0.132, y, 0));
    }),
    boot: part((b) => {
      b.paint(accent, loft([[-0.27, 0, 0.065, -0.14, -0.08], [-0.2, 0, 0.1, -0.15, -0.02], [-0.02, 0, 0.11, -0.15, 0.07], [0.12, 0, 0.095, -0.14, 0.04]], 3, 6, 12));
      b.paint(BLACK, box(0.2, 0.045, 0.36, 0, -0.15, -0.07));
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

  /* stand: 0 sits on the seat, 1 stands on the pegs for jumps. shift: -1 to 1 leans the body into a turn. */
  const pose = (stand = 0.15, shift = 0) => {
    const lean = -(0.5 + 0.16 * stand);
    const hip = V(shift * 0.14, 1.9 + 0.3 * stand, 0.47 - 0.1 * stand);
    const twist = new THREE.Euler(lean, 0, -shift * 0.12);
    const onTorso = (x, y, z) => V(x, y, z).applyEuler(twist).add(hip);
    hips.position.copy(hip);
    hips.rotation.set(lean * 0.45, 0, -shift * 0.08);
    torso.position.copy(hip);
    torso.rotation.copy(twist);
    head.position.copy(onTorso(0, 1.02, -0.03));
    head.rotation.set(-0.12 - 0.06 * stand, -shift * 0.15, -shift * 0.05);
    for (const { s, upper, fore, glove } of arms) {
      const shoulder = onTorso(s * 0.34, 0.63, 0);
      const grip = V(s * 0.66, Y(243) + 0.03, Z(465) + 0.01);
      const { mid, end } = solve(shoulder, grip, LEN.upperArm, LEN.foreArm, V(s * 0.55, -0.15, 0.6));
      aim(upper, shoulder, mid);
      aim(fore, mid, end);
      glove.position.copy(end);
      glove.rotation.set(-0.3, s * 0.15, 0);
    }
    for (const { s, thigh, shin, boot } of legs) {
      const root = V(hip.x + s * 0.185, hip.y - 0.02, hip.z);
      const ankle = V(s * 0.38, Y(600) + 0.17, Z(590) - 0.02);
      const { mid, end } = solve(root, ankle, LEN.thigh, LEN.shin, V(s * 0.16, 0.1, -1));
      aim(thigh, root, mid);
      aim(shin, mid, end);
      boot.position.copy(end);
      boot.rotation.set(0.05, -s * 0.08, 0);
    }
  };
  pose();
  rider.userData.pose = pose;
  return rider;
}

export const HEROES = {
  bolt: { main: '#f7a600', accent: '#24407e', num: 7, emblem: 'bolt' },
  sparks: { main: '#14a3a0', accent: '#24407e', num: 3, emblem: 'star' },
  blaze: { main: '#d9482f', accent: '#2b2b3a', num: 9, emblem: 'flame' },
};

export function buildMoto(spec = HEROES.bolt, { rider = true, stand = 0.15 } = {}) {
  const mats = materials();
  const model = buildBike(spec, mats);
  if (rider) {
    const r = buildRider(spec, mats);
    r.userData.pose(stand);
    model.add(r);
    model.userData.rider = r;
    model.userData.pose = r.userData.pose;
  }
  return model;
}
