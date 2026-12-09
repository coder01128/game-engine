"""Turn three painted pictures into game textures.

usage: python prep_scenery.py horizon.png plants.png ground.png out_folder --names a,b,c,... [--lanes 3]

horizon: top is faded to transparent so it blends into a plain sky colour behind it.
plants:  the flat background is cut away; each plant's box goes into plants.json.
         --names lists them top row first, left to right.
ground:  left half = track surface, right half = verge; both are made to tile.
Needs numpy, scipy and pillow."""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ap = argparse.ArgumentParser()
for a in ('horizon', 'plants', 'ground', 'out'):
    ap.add_argument(a)
ap.add_argument('--names', required=True)
ap.add_argument('--lanes', type=int, default=0, help='paint faint dashes between this many lanes')
args = ap.parse_args()
out = Path(args.out)
out.mkdir(parents=True, exist_ok=True)

def rgb(path):
    return np.array(Image.open(path).convert('RGB')).astype(float)

def spans(flags, smallest):
    lab, n = ndimage.label(flags)
    found = [np.where(lab == i)[0] for i in range(1, n + 1)]
    return [(int(f[0]), int(f[-1]) + 1) for f in found if len(f) >= smallest]

# horizon
h = rgb(args.horizon)
fade = np.clip(np.arange(h.shape[0]) / (h.shape[0] * 0.25), 0, 1)[:, None] * 255
Image.fromarray(np.dstack([h, np.repeat(fade, h.shape[1], 1)]).astype(np.uint8), 'RGBA').save(out / 'horizon.webp', quality=86, alpha_quality=95)
top = h[:6].mean((0, 1)).round().astype(int)
print(f'horizon {h.shape[1]}x{h.shape[0]}; sky colour behind it: #{top[0]:02x}{top[1]:02x}{top[2]:02x}')
print('look at the picture and note HORIZON_ROW, the row where the far land should meet the real ground')

# plants: the model may ignore the background colour you asked for, so read it from the border
p = rgb(args.plants)
H, W = p.shape[:2]
bg = np.median(np.concatenate([p[:20].reshape(-1, 3), p[:, :20].reshape(-1, 3)]), 0)
dist = np.sqrt(((p - bg) ** 2).sum(2))
alpha = np.clip((dist - 14) / 36, 0, 1)
col = np.where(alpha[..., None] > 0.02, (p - (1 - alpha[..., None]) * bg) / np.maximum(alpha[..., None], 0.02), p)
col = np.clip(col, 0, 255)
solid = alpha > 0.6
near = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
col = np.where(solid[..., None], col, col[near[0], near[1]])  # bleed colour out: no pale halo when shrunk
Image.fromarray(np.dstack([col, alpha * 255]).astype(np.uint8), 'RGBA').save(out / 'plants.webp', quality=86, alpha_quality=90)
mask = alpha > 0.5
boxes = []
for y0, y1 in spans(mask.sum(1) > 1, H // 25):
    for x0, x1 in spans(mask[y0:y1].sum(0) > 1, W // 40):
        ys = np.where(mask[y0:y1, x0:x1].any(1))[0]
        boxes.append([max(0, x0 - 2), max(0, y0 + int(ys[0]) - 2), min(W, x1 + 2), min(H, y0 + int(ys[-1]) + 1)])
names = args.names.split(',')
if len(boxes) != len(names):
    raise SystemExit(f'found {len(boxes)} plants but got {len(names)} names; boxes: {boxes}')
json.dump({'size': [W, H], 'rects': dict(zip(names, boxes))}, open(out / 'plants.json', 'w'))
print('plants:', dict(zip(names, boxes)))

def seamless(a, axis, band=140):
    """Cross-fade the two ends with the middle so the texture repeats without a line."""
    n = a.shape[axis]
    y = np.arange(n)
    w = np.clip(1 - np.minimum(y, n - 1 - y) / band, 0, 1)
    w = (w * w * (3 - 2 * w)).reshape([n if i == axis else 1 for i in range(3)])
    return a * (1 - w) + np.roll(a, n // 2, axis) * w

g = rgb(args.ground)
half = g.shape[1] // 2
track = Image.fromarray(seamless(g[:, 2:half - 4], 0).astype(np.uint8)).resize((512, 1024)).convert('RGBA')
if args.lanes > 1:
    dash = Image.new('RGBA', track.size)
    d = ImageDraw.Draw(dash)
    for k in range(1, args.lanes):
        x = 512 * k / args.lanes
        for y in (60, 572):
            d.rounded_rectangle([x - 4, y, x + 4, y + 250], 4, fill=(255, 240, 206, 165))
    track = Image.alpha_composite(track, dash)
track.convert('RGB').save(out / 'track.webp', quality=80)
verge = seamless(seamless(g[:, half + 8:-2], 0), 1, 90)
Image.fromarray(verge.astype(np.uint8)).resize((512, 1024)).save(out / 'verge.webp', quality=74)
for f in sorted(out.glob('*.webp')):
    kb = f.stat().st_size // 1024
    print(f'{f.name}: {kb} KB' + ('  OVER 200 KB' if kb > 200 else ''))
