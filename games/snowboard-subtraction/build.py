# Builds the game into one HTML file in dist\, named after the <title> in shell.html.
import base64, re, shutil, subprocess
from pathlib import Path

here = Path(__file__).resolve().parent
npx = shutil.which('npx') or 'npx'
subprocess.run([npx, 'esbuild', 'game.js', '--bundle', '--minify', '--format=iife', '--outfile=game.out.js', '--loader:.webp=dataurl', '--log-level=warning'], check=True, cwd=here)
js = (here / 'game.out.js').read_text(encoding='utf-8').replace('</script', '<\\/script')
bg = base64.b64encode((here / 'art' / 'title-bg.webp').read_bytes()).decode()
shell = (here / 'shell.html').read_text(encoding='utf-8')
title = re.search(r'<title>(.*?)</title>', shell).group(1)
shell = shell.replace('url(title-bg.webp)', f'url(data:image/webp;base64,{bg})')
tail = "\n}\n(function(){var go=false;function s(){if(go)return;go=true;__start()}if(document.fonts&&document.fonts.load){document.fonts.load('700 40px Fredoka').then(s,s)}setTimeout(s,2500)})();</script>\n</body>\n</html>\n"
out = here / 'dist' / f'{title} demo.html'
out.parent.mkdir(exist_ok=True)
out.write_text(shell + '<script>function __start(){' + js + tail, encoding='utf-8')
(here / 'game.out.js').unlink()
print('Built', out)
