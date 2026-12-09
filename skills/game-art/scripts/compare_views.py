"""Render a Three.js model from four angles beside the reference views.
usage: python compare_views.py model_entry.js views_folder name out.png
model_entry.js must `export default` a function that returns the model (nose to -z, ground y=0).
Run where `three` and `esbuild` are installed."""
import shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

entry, refs, name, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]), sys.argv[3], sys.argv[4]
VIEWS = {'34': (-38, 17), 'side': (-90, 3), 'front': (0, 6), 'rear': (180, 8)}  # azimuth, elevation
JS = """
import * as THREE from 'three';
import build from './%s';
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
  const a = az * Math.PI / 180, e = el * Math.PI / 180, d = ball.radius / Math.sin(10 * Math.PI / 180) * 1.05;
  cam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(ball.center);
  cam.lookAt(ball.center); r.render(scene, cam);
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
        browser = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = browser.new_page(viewport={'width': 1024, 'height': 1024})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(page.as_uri())
        pg.wait_for_function('window.ready', timeout=60000)
        for view, (az, el) in VIEWS.items():
            pg.evaluate(f'show({az},{el})')
            shot = entry.parent / f'_view-{view}.png'
            pg.screenshot(path=str(shot))
            shots[view] = Image.open(shot).convert('RGB').copy()
            shot.unlink()
        browser.close()
finally:
    for f in (view_js, bundle, page):
        f.unlink(missing_ok=True)

def fit(im, w=620, h=360):
    box = ImageChops.difference(im, Image.new('RGB', im.size, 'white')).convert('L').point(lambda v: 255 if v > 10 else 0).getbbox()
    im = im.crop(box)
    k = min(w / im.width, h / im.height)
    im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    cell = Image.new('RGB', (w, h), 'white')
    cell.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return cell

sheet = Image.new('RGB', (1250, 1470), (180, 0, 180))  # reference left, model right
for row, view in enumerate(VIEWS):
    sheet.paste(fit(Image.open(refs / f'{name}-{view}.png').convert('RGB')), (0, row * 370))
    sheet.paste(fit(shots[view]), (630, row * 370))
sheet.save(out)
print('wrote', out, 'errors:', errors)
