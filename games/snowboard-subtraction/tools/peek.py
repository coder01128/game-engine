r"""Quick look at the built game: title, mid-race and in the air, at desktop and phone sizes.
usage: .venv\Scripts\python tools\peek.py <out folder>"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent.parent
built = next((here / 'dist').glob('*.html'))
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for name, size in [('desktop', (1280, 720)), ('phone', (390, 844)), ('wide', (844, 390))]:
        pg = b.new_context(viewport={'width': size[0], 'height': size[1]}).new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        pg.goto(built.as_uri())
        pg.wait_for_function('window.__race', timeout=90000)
        pg.wait_for_timeout(2500)
        pg.screenshot(path=str(out / f'{name}-title.png'))
        pg.click('#start', timeout=90000)
        pg.evaluate('__race.stage(0,60)')
        pg.wait_for_timeout(2000)
        pg.screenshot(path=str(out / f'{name}-race.png'))
        print(name, 'race', pg.evaluate('__race.state()'))
        pg.evaluate('__race.release(); __race.stage(0,-16)')
        pg.wait_for_timeout(2000)
        pg.screenshot(path=str(out / f'{name}-air.png'))
        if name == 'desktop':
            print('layout', {k: v for k, v in pg.evaluate('__race.layout()').items() if k != 'points'})
            pg.evaluate('__race.stage(3,260)')
            pg.wait_for_timeout(2000)
            pg.screenshot(path=str(out / f'{name}-bend.png'))
            print(name, 'bend', pg.evaluate('__race.state()'))
        pg.context.close()
    b.close()
print('errors:', errors)
