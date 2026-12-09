import * as THREE from 'three';
import { buildMoto, HEROES } from './moto.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xfff6e3, 0x6b3a2a, 2.1));
const sun = new THREE.DirectionalLight(0xffe7bd, 2.0); sun.position.set(5, 7, -4); scene.add(sun);
const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);

const turn = new THREE.Group(); scene.add(turn);
const air = new THREE.Group(); turn.add(air);
const model = buildMoto(HEROES.bolt); air.add(model);

const blob = document.createElement('canvas'); blob.width = blob.height = 128;
const g = blob.getContext('2d');
const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
grad.addColorStop(0, 'rgba(35,12,12,.85)'); grad.addColorStop(1, 'rgba(35,20,20,0)');
g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blob), transparent: true, depthWrite: false, toneMapped: false }));
shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005; turn.add(shadow);

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let angle = -0.75, spin = !calm, dragging = false, lastX = 0;
let want = 0.15, stand = 0.15, jumpAt = -1;

function size() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const short = h < 500;
  const d = Math.max((short ? 3.0 : 2.5) / t, 2.35 / (t * camera.aspect));
  camera.position.set(0, 1.5 + d * 0.17, d);
  camera.lookAt(0, 1.6, 0);
  // push the bike down onto the painted track
  camera.setViewOffset(w, h, 0, -h * (short ? 0.0 : camera.aspect < 1 ? 0.17 : 0.1), w, h);
}
addEventListener('resize', size); size();

canvas.addEventListener('pointerdown', (e) => { dragging = true; spin = false; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); mark(); });
canvas.addEventListener('pointermove', (e) => { if (dragging) { angle += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { dragging = false; });

const buttons = Object.fromEntries(['sit', 'stand', 'jump', 'spin'].map((id) => [id, document.getElementById(id)]));
function mark() {
  buttons.sit.setAttribute('aria-pressed', want < 0.5);
  buttons.stand.setAttribute('aria-pressed', want >= 0.5);
  buttons.spin.setAttribute('aria-pressed', spin);
}
buttons.sit.onclick = () => { want = 0.15; mark(); };
buttons.stand.onclick = () => { want = 1; mark(); };
buttons.spin.onclick = () => { spin = !spin; mark(); };
buttons.jump.onclick = () => { if (jumpAt < 0) jumpAt = performance.now(); };
mark();

let before = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - before) / 1000); before = now;
  if (spin) angle += dt * 0.5;
  turn.rotation.y = angle;
  let target = want, lift = 0, pitch = 0;
  if (jumpAt >= 0) {
    const u = (now - jumpAt) / 1500;
    if (u >= 1) jumpAt = -1;
    else { lift = Math.sin(Math.PI * u) * 0.9; pitch = Math.cos(Math.PI * u) * 0.3 * Math.sin(Math.PI * u) * 1.6; target = u < 0.82 ? 1 : 0; }
  }
  stand += (target - stand) * Math.min(1, dt * 8);
  model.userData.pose(stand);
  air.position.y = lift;
  air.rotation.x = pitch;
  shadow.material.opacity = 1 - lift * 0.6;
  if (spin || jumpAt >= 0) model.userData.wheels.forEach((w) => { w.rotation.x -= dt * 6; });
  renderer.render(scene, camera);
});
window.__view = { model, set: (a, s) => { spin = false; angle = a; want = s; mark(); }, jump: () => buttons.jump.onclick() };
