"""Plays a built web game in real Chromium at several screen sizes, saves screenshots and fails on console errors.
Needs: pip install playwright, then: python -m playwright install chromium
Usage:  python browser-test.py <built folder> [<folder for screenshots>]
The game's test build should set window.__game = { ready: true, ... } once it is playable, and may expose
helpers (state snapshot, answer right/wrong, button positions) that the checks below can call."""
import functools, http.server, pathlib, sys, threading
from playwright.sync_api import sync_playwright

SIZES = [(390, 844, 3, True), (844, 390, 3, True), (768, 1024, 2, True), (1920, 1080, 1, False), (320, 568, 2, True)]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def main():
    folder = pathlib.Path(sys.argv[1]).resolve()
    shots = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'screenshots').resolve()
    shots.mkdir(exist_ok=True)
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 4322), functools.partial(Quiet, directory=str(folder)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w, h, dpr, touch in SIZES:
            ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=touch, is_mobile=touch)
            page = ctx.new_page()
            errors, external = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None)
            page.on('request', lambda r: external.append(r.url) if not r.url.startswith(('http://127.0.0.1', 'data:', 'blob:')) else None)
            page.goto('http://127.0.0.1:4322/')
            try:
                page.wait_for_function('() => window.__game && window.__game.ready', timeout=20000)
            except Exception:
                failures.append(f'{w}x{h}: never became ready')
            page.wait_for_timeout(500)
            page.screenshot(path=str(shots / f'{w}x{h}.png'))
            # --- game-specific checks go here: play a round, pause mid-action, resize mid-action ---
            if errors:
                failures.append(f'{w}x{h}: console {errors}')
            if external:
                failures.append(f'{w}x{h}: requests outside the site {sorted(set(external))}')
            ctx.close()
        browser.close()
    httpd.shutdown()
    print('\n'.join(failures) or f'BROWSER TEST PASSED (screenshots in {shots})')
    sys.exit(1 if failures else 0)

main()
