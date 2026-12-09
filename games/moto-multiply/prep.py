import json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

# horizon: fade the top of the painting into the sky dome behind it
h = np.array(Image.open('art/horizon.png').convert('RGB')).astype(float)
print('sky top', h[:6].mean((0,1)).round(), 'at horizon row 655', h[645:665].mean((0,1)).round())
a = np.clip(np.arange(h.shape[0]) / 220.0, 0, 1)[:, None] * 255
Image.fromarray(np.dstack([h, np.repeat(a, h.shape[1], 1)]).astype(np.uint8), 'RGBA').save('art/horizon.webp', quality=86, alpha_quality=95)

# plants: cut off the flat grey background
p = np.array(Image.open('art/plants.png').convert('RGB')).astype(float)
bg = np.median(np.concatenate([p[:20].reshape(-1,3), p[:, :20].reshape(-1,3)]), 0)
dist = np.sqrt(((p - bg) ** 2).sum(2))
alpha = np.clip((dist - 14) / 36, 0, 1)
alpha[dist < 14] = 0
# un-mix the grey from soft edges, then bleed colour outwards so mipmaps do not halo
col = np.where(alpha[..., None] > 0.02, (p - (1 - alpha[..., None]) * bg) / np.maximum(alpha[..., None], 0.02), p)
col = np.clip(col, 0, 255)
solid = alpha > 0.6
idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
col = np.where(solid[..., None], col, col[idx[0], idx[1]])
Image.fromarray(np.dstack([col, alpha * 255]).astype(np.uint8), 'RGBA').save('art/plants.webp', quality=86, alpha_quality=90)

# boxes of the seven sprites
rects = {}
names = [['pineTall', 'pineBroad', 'pineYoung'], ['bush', 'fern', 'tuft', 'rock']]
mask = alpha > 0.5
for row, (y0, y1) in enumerate([(0, 720), (720, 1024)]):
    cols = mask[y0:y1].sum(0) > 1
    lab, n = ndimage.label(cols)
    spans = sorted([(np.where(lab == i)[0][0], np.where(lab == i)[0][-1]) for i in range(1, n + 1)], key=lambda s: s[0] - s[1])
    spans = sorted(spans[:len(names[row])])
    for name, (x0, x1) in zip(names[row], spans):
        ys = np.where(mask[y0:y1, x0:x1 + 1].any(1))[0]
        rects[name] = [int(x0) - 2, int(y0 + ys[0]) - 2, int(x1) + 3, int(y0 + ys[-1]) + 1]
print(rects)
json.dump(rects, open('art/plants.json', 'w'))

def seamless(a, axis, band=140):
    n = a.shape[axis]
    y = np.arange(n)
    w = np.clip(1 - np.minimum(y, n - 1 - y) / band, 0, 1)
    w = w * w * (3 - 2 * w)
    shape = [1, 1, 1]; shape[axis] = n
    w = w.reshape(shape)
    return a * (1 - w) + np.roll(a, n // 2, axis) * w

g = np.array(Image.open('art/ground.png').convert('RGB')).astype(float)
dirt = seamless(g[:, 2:506], 0)
dirt = dirt * np.array([0.95, 0.93, 0.95])
im = Image.fromarray(dirt.astype(np.uint8)).resize((512, 1024)).convert('RGBA')
dash = Image.new('RGBA', im.size)
d = ImageDraw.Draw(dash)
for x in (512 / 3, 1024 / 3):
    for y in (60, 572):
        d.rounded_rectangle([x - 4, y, x + 4, y + 250], 4, fill=(255, 240, 206, 165))
Image.alpha_composite(im, dash).convert('RGB').save('art/dirt.webp', quality=80)
grass = seamless(seamless(g[:, 520:1022], 0), 1, 90)
Image.fromarray((grass * np.array([0.93, 0.92, 0.95])).astype(np.uint8)).resize((512, 1024)).save('art/grass.webp', quality=74)
