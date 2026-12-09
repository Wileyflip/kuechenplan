# Safe-Start + Offline mit mehreren App-Dateien
import asyncio, subprocess, time, shutil, sys
from playwright.async_api import async_playwright
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
APP_DIR_DEFAULT = _os.environ.get('APP_DIR', _os.path.dirname(HERE))
OUT = _os.environ.get('OUT_DIR', '/tmp')
SRC = sys.argv[1] if len(sys.argv) > 1 else APP_DIR_DEFAULT
D=_os.path.join(OUT, 'srv', 'kueche'); APP='http://127.0.0.1:8773/kueche/index.html'
def start(): return subprocess.Popen(['python3','-m','http.server','8773','-d',_os.path.join(OUT, 'srv')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
async def state(pg):
    return await pg.evaluate("({tabs: document.querySelectorAll('.tab').length, hero: document.querySelectorAll('.meal-hero').length, bg: getComputedStyle(document.body).backgroundColor, label: document.querySelector('.tab[data-view=week]').innerText})")
async def main():
    shutil.rmtree(D, ignore_errors=True); shutil.copytree(SRC, D, ignore=shutil.ignore_patterns('.git','ios'))
    srv = start(); time.sleep(1); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width':1194,'height':834}); pg = await ctx.new_page()
        await pg.route('**/api.open-meteo.com/**', lambda r: r.abort())
        await pg.goto(APP); await pg.evaluate("navigator.serviceWorker.ready"); await pg.reload(); await pg.wait_for_timeout(5500)
        good = await pg.evaluate("caches.open('kueche-good').then(c=>c.keys()).then(k=>k.map(r=>r.url.split('/kueche/').pop()).sort())")
        print('gute Fassung (kompletter Satz):', good)
        # Offline
        srv.terminate(); srv.wait(); time.sleep(.5)
        pg3 = await ctx.new_page(); await pg3.route('**/api.open-meteo.com/**', lambda r: r.abort())
        await pg3.goto(APP); await pg3.wait_for_timeout(1500)
        print('offline:', await state(pg3)); await pg3.close()
        srv = start(); time.sleep(1)
        # kaputte Fassung veröffentlichen: JS wirft, HTML-Label geändert
        js = open(f'{D}/js/app.js').read().replace("try { init(); bootOk();", "try { null.kaputt(); init(); bootOk();")
        open(f'{D}/js/app.js','w').write(js)
        h = open(f'{D}/index.html').read().replace('<span class="lbl-long">Wochenplan</span>', '<span class="lbl-long">KAPUTT</span>'); open(f'{D}/index.html','w').write(h)
        pg2 = await ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e))); await pg2.route('**/api.open-meteo.com/**', lambda r: r.abort())
        await pg2.goto(APP); await pg2.wait_for_timeout(3000)
        st = await state(pg2)
        print('nach kaputtem Update → URL:', pg2.url.split('/')[-1], '|', st)
        print('Safe-Start OK:', 'safe=1' in pg2.url and st['hero'] > 0 and 'KAPUTT' not in st['label'])
        await b.close()
    srv.terminate()
asyncio.run(main())
