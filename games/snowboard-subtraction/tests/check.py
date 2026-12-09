# Plays the built game in a hidden browser and checks it still behaves.
# Run from the template (or skin) folder, after build.py:  python tests\check.py
# Ends with PASS or a list of what failed. Screenshots land in screenshots\ : look at every one.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent.parent
built = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else next((here / 'dist').glob('*.html'))
shots = here / 'screenshots'
shots.mkdir(exist_ok=True)
ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
errors, fails = [], []


def check(ok, what):
    if not ok:
        fails.append(what)


def open_page(browser, size, touch=False):
    for old in browser.contexts:  # one game at a time: several running at once stall the test
        old.close()
    page = browser.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=touch, is_mobile=touch).new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.goto(built.as_uri())
    page.wait_for_function('window.__race', timeout=90000)
    page.wait_for_timeout(2000)
    return page


def racing(page):
    # a hidden browser can run slowly, so wait for real speed (no slide under 22), not for a time
    page.wait_for_function("__race.state().state=='race' && __race.state().v >= 30", timeout=90000)


with sync_playwright() as p:
    browser = p.chromium.launch(args=ARGS)

    print('Track')
    page = open_page(browser, (1280, 720))
    layout = page.evaluate('__race.layout()')
    layout.pop('points')
    print(' ', layout)
    check(layout['folds'] == 0, 'track folds back on itself')
    check(layout['closestOtherPart'] > layout['trackWidth'], 'two parts of the track overlap')

    print('Simulated races')
    for mode in ['auto', 'flatout', 'child', 'child', 'child', 'flick', 'wrong', 'nosteer']:
        r = page.evaluate(f"__race.sim('{mode}')")
        shortest = min(float(t) for t in r['choiceTimes'].split())
        print(f"  {mode:8} place {r['place']}  sums {r['sums']}  {r['time']} s  shortest choice {shortest} s")
        check(r['hoopMiss'] == 0, f'{mode}: lane and answer hoop disagree')
        check(shortest >= 6, f'{mode}: only {shortest} s to choose a lane')
        if mode == 'auto':
            check(r['place'] == 1, 'all sums right does not win')
        if mode == 'nosteer':
            check(r['place'] == 3, 'not steering at all does not come last')

    print('Screens')
    for name, size in [('desktop', (1280, 720)), ('phone', (390, 844)), ('phone-sideways', (844, 390))]:
        page = open_page(browser, size)
        calls = []

        def snap(tag):
            page.wait_for_timeout(1800)
            page.screenshot(path=str(shots / f'{name}-{tag}.png'))
            calls.append(page.evaluate('__race.state()')['calls'])

        snap('1-title')
        page.click('#start', timeout=90000)
        snap('2-countdown')
        page.evaluate('__race.stage(0,60)')
        snap('3-approach')
        page.evaluate('__race.release(); __race.stage(0,-16)')
        snap('4-in-the-air')
        page.evaluate('__race.release(); __race.stage(1,-25,true)')
        snap('5-wrong-answer')
        page.evaluate('__race.release(); __race.flick(200,1)')
        snap('6-slide')
        print(f'  {name}: most draw calls {max(calls)}')
        check(max(calls) < 100, f'{name}: {max(calls)} draw calls (limit 100)')

    print('Controls')
    page = open_page(browser, (800, 450))
    page.click('#start')
    racing(page)
    for key in ['ArrowLeft', 'ArrowRight']:
        page.keyboard.down(key)
        page.wait_for_timeout(350)
        page.keyboard.up(key)
    page.wait_for_timeout(300)
    check(page.evaluate('__race.state()')['slides'] >= 1, 'keyboard flick does not slide')
    page = open_page(browser, (390, 844), touch=True)
    page.tap('#start')
    racing(page)
    cdp = page.context.new_cdp_session(page)

    def touch(kind, x=0, y=0):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})

    touch('touchStart', 200, 600)
    touch('touchMove', 150, 600)
    page.wait_for_timeout(300)
    touch('touchMove', 250, 600)
    page.wait_for_timeout(300)
    touch('touchEnd')
    check(page.evaluate('__race.state()')['slides'] >= 1, 'touch flick does not slide')
    print('  keyboard and touch flick tried')
    browser.close()

check(not errors, f'console errors: {errors}')
print('PASS' if not fails else 'FAILED:\n  ' + '\n  '.join(fails))
sys.exit(1 if fails else 0)
