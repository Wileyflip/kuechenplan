# Jede Datei, die index.html / js-Module laden, muss in sw.js APP_FILES stehen (sonst offline/Safe-Start unvollständig)
import re, os, sys
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
APP_DIR_DEFAULT = _os.environ.get('APP_DIR', _os.path.dirname(HERE))
OUT = _os.environ.get('OUT_DIR', '/tmp')
d = sys.argv[1] if len(sys.argv) > 1 else APP_DIR_DEFAULT
html = open(f'{d}/index.html').read(); sw = open(f'{d}/sw.js').read()
listed = set(re.findall(r"'\./([^']+)'", re.search(r'APP_FILES = \[([\s\S]*?)\]', sw).group(1)))
need = {'index.html'} | set(re.findall(r'<link rel="stylesheet" href="([^"]+)"', html)) | set(re.findall(r'<script[^>]*src="([^"]+)"', html))
for f in os.listdir(f'{d}/js') if os.path.isdir(f'{d}/js') else []:
    if f.endswith('.js'):
        need.add('js/' + f)
        for imp in re.findall(r"""from\s+['"]\./([^'"]+)['"]|import\(['"]\./([^'"]+)['"]\)""", open(f'{d}/js/{f}').read()):
            need.add('js/' + (imp[0] or imp[1]))
missing = sorted(need - listed); extra = sorted(listed - need)
print('Dateiliste:', 'vollständig ✓' if not missing and not extra else f'FEHLT in sw.js: {missing} | überflüssig: {extra}')
sys.exit(1 if missing or extra else 0)
