"""Split a 2x2 turnaround sheet into front, side, rear and three-quarter views.
usage: python split_sheet.py sheet.png out_folder name"""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

sheet, out, name = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
out.mkdir(parents=True, exist_ok=True)
src = Image.open(sheet).convert('RGB')
W, H = src.size
ink = ImageChops.difference(src, Image.new('RGB', src.size, (255, 255, 255))).convert('L').point(lambda v: 255 if v > 14 else 0)

def gap(mask, axis):
    """Middle of the widest, emptiest run in the central part of the mask."""
    # count ink pixels per column (axis 0) or row (axis 1); soft shadows mean "emptiest", not "empty"
    w, h = mask.size
    data = mask.tobytes()
    if axis == 0:
        values = [data[x::w].count(255) for x in range(w)]
    else:
        values = [data[y * w:(y + 1) * w].count(255) for y in range(h)]
    size = len(values)
    middle = range(size // 4, 3 * size // 4)
    floor = min(values[i] for i in middle)
    best, start = (0, size // 2), None
    for i in middle:
        if values[i] <= floor:
            start = i if start is None else start
            best = max(best, (i - start + 1, (start + i) // 2))
        else:
            start = None
    if floor > 2:
        print('warning: the views may touch; check them')
    return best[1]

mid_y = gap(ink, 1)
cells = []
for top, bottom in ((0, mid_y), (mid_y, H)):
    x = gap(ink.crop((0, top, W, bottom)), 0)
    cells += [(0, top, x, bottom), (x, top, W, bottom)]
def clean(box):
    """Crop one cell, wiping slivers of a neighbouring view that crossed the cut."""
    cell, mask = src.crop(box), ink.crop(box)
    w, h = mask.size
    total = mask.tobytes().count(255)
    edges = [(x, y) for x in (0, w - 1) for y in range(h)] + [(x, y) for y in (0, h - 1) for x in range(w)]
    for point in edges:
        if mask.getpixel(point) != 255:
            continue
        trial = mask.copy()
        ImageDraw.floodfill(trial, point, 128)
        blob = trial.point(lambda v: 255 if v == 128 else 0)
        if blob.tobytes().count(255) < total * 0.08:
            cell.paste((255, 255, 255), mask=blob.filter(ImageFilter.MaxFilter(5)))
            mask.paste(0, mask=blob)
        else:
            mask.paste(200, mask=blob)  # part of this view: leave it
    return cell.crop(mask.getbbox())

for view, box in zip(('front', 'side', 'rear', '34'), cells):
    car = clean(box)
    side = int(max(car.size) * 1.1)
    canvas = Image.new('RGB', (side, side), 'white')
    canvas.paste(car, ((side - car.width) // 2, (side - car.height) // 2))
    path = out / f'{name}-{view}.png'
    canvas.resize((1024, 1024), Image.LANCZOS).save(path)
    print(path, car.size)
