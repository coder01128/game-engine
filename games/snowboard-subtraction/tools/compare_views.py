"""Render the snowboarder from the sheet's four angles beside the reference views,
plus a fifth row: the approved concept beside the game's chase-camera view.
usage: .venv\\Scripts\\python tools\\compare_views.py tools\\bolt-entry.js art\\views bolt screenshots\\bolt-compare.png [art\\bolt-concept.png]

Copy of the game-art skill's scripts/compare_views.py. The skill's angles are a car's (front = nose).
The sheet here is of the rider, who stands side-on: in the game frame (nose to -z) the rider faces -x,
so 'front' (the face) is seen from -x, 'side' from the nose end (-z), 'rear' (the back) from +x,
and the three-quarter view from behind the back, towards the nose."""
import shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

entry, refs, name, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]), sys.argv[3], sys.argv[4]
concept = Path(sys.argv[5]) if len(sys.argv) > 5 else None
VIEWS = {'front': (-90, 6), 'side': (0, 16), 'rear': (90, 8), '34': (52, 26)}  # azimuth, elevation
JS = """
import * as THREE from 'three';
import build, * as extra from './%s';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(1024, 1024); r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.style.margin = 0; document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffffff);
scene.add(new THREE.HemisphereLight(0xffffff, 0x55575f, 2.0));
const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(-4, 8, -5); scene.add(key);
const model = build(); scene.add(model);
const ball = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 1000);
window.show = (az, el) => {
  r.setSize(1024, 1024); cam.aspect = 1; cam.fov = 20; cam.updateProjectionMatrix();
  const a = az * Math.PI / 180, e = el * Math.PI / 180, d = ball.radius / Math.sin(10 * Math.PI / 180) * 1.05;
  cam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(ball.center);
  cam.lookAt(ball.center); r.render(scene, cam);
};
// the race's chase camera: 10.5 behind, 4.8 up, looking 15 ahead (landscape phone, 58 degrees)
window.chase = () => {
  r.setSize(1024, 576); cam.aspect = 16 / 9; cam.fov = 58; cam.updateProjectionMatrix();
  cam.position.set(0, 4.8, 10.5); cam.lookAt(0, 1.4, -15);
  model.rotation.y = -(extra.chaseYaw || 0); r.render(scene, cam); model.rotation.y = 0;
};
window.ready = true;
""" % entry.name

view_js, bundle, page = entry.parent / '_view.js', entry.parent / '_view.out.js', entry.parent / '_view.html'
view_js.write_text(JS, encoding='utf-8')
page.write_text('<!doctype html><meta charset="utf-8"><body><script src="_view.out.js"></script>', encoding='utf-8')
npx = shutil.which('npx') or sys.exit('npx not found: install Node.js')
shots, errors = {}, []
try:
    subprocess.run([npx, 'esbuild', str(view_js), '--bundle', '--format=iife', f'--outfile={bundle}', '--log-level=warning'], check=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = browser.new_page(viewport={'width': 1024, 'height': 1024})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.goto(page.as_uri())
        pg.wait_for_function('window.ready', timeout=60000)
        for view, (az, el) in list(VIEWS.items()) + [('chase', (0, None))]:
            pg.evaluate('chase()' if el is None else f'show({az},{el})')
            shot = entry.parent / f'_view-{view}.png'
            pg.screenshot(path=str(shot), clip={'x': 0, 'y': 0, 'width': 1024, 'height': 576 if el is None else 1024})
            shots[view] = Image.open(shot).convert('RGB').copy()
            shot.unlink()
        browser.close()
finally:
    for f in (view_js, bundle, page):
        f.unlink(missing_ok=True)

def fit(im, w=620, h=360, bg=None):
    bg = bg or im.getpixel((2, 2))
    box = ImageChops.difference(im, Image.new('RGB', im.size, bg)).convert('L').point(lambda v: 255 if v > 18 else 0).getbbox()
    im = im.crop(box)
    k = min(w / im.width, h / im.height)
    im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    cell = Image.new('RGB', (w, h), 'white')
    cell.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return cell

rows = list(VIEWS) + (['chase'] if concept else [])
sheet = Image.new('RGB', (1250, 370 * len(rows) - 10), (180, 0, 180))  # reference left, model right
for row, view in enumerate(rows):
    ref = Image.open(concept if view == 'chase' else refs / f'{name}-{view}.png').convert('RGB')
    sheet.paste(fit(ref), (0, row * 370))
    sheet.paste(fit(shots[view]), (630, row * 370))
Path(out).parent.mkdir(parents=True, exist_ok=True)
sheet.save(out)
print('wrote', out, 'errors:', errors)
