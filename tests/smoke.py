# Rauchtest: jede Ansicht auf jedem Gerät öffnen, dazu Kochmodus, Fenster, Ruhemodus, dunkles Design.
# Schlägt fehl bei JavaScript-Fehlern oder wenn eine Ansicht leer bleibt.
import asyncio, subprocess, time, datetime, os, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.environ.get('APP_DIR', os.path.dirname(HERE))
SIZES = [(1194, 834), (834, 1194), (1340, 800), (1024, 600), (393, 852), (720, 900)]
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', '8811', '-d', APP], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    errs, probs = [], []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for (w, h) in SIZES:
                for hour in (10, 22):
                    tag = f'{w}x{h}@{hour}h'
                    pg = await b.new_page(viewport={'width': w, 'height': h})
                    pg.on('pageerror', lambda e, t=tag: errs.append(f'{t}: {e}'))
                    await pg.route('**/api.open-meteo.com/**', lambda r: r.fulfill(content_type='application/json', body='{"current_weather":{"temperature":3,"weathercode":3,"is_day":1}}', headers={'Access-Control-Allow-Origin': '*'}))
                    await pg.clock.install(time=datetime.datetime(2026, 12, 9, hour, 0))
                    await pg.goto('http://127.0.0.1:8811/index.html'); await pg.wait_for_timeout(800)
                    for v in ['today', 'week', 'book', 'shop', 'cal', 'edit']:
                        if v == 'edit':   # Planen ist kein Tab mehr – Weg über den Wochenplan
                            await pg.evaluate("document.querySelector('.tab[data-view=week]').click()"); await pg.wait_for_timeout(80)
                            await pg.evaluate("document.querySelector('#view-week [data-action=plan-week]').click()"); await pg.wait_for_timeout(120)
                        else:
                            await pg.evaluate(f"document.querySelector('.tab[data-view={v}]').click()"); await pg.wait_for_timeout(120)
                        n = await pg.evaluate(f"document.getElementById('view-{v}').innerText.trim().length")
                        if n < 20: probs.append(f'{tag}: Ansicht {v} leer')
                    await pg.evaluate("document.querySelector('.tab[data-view=today]').click()")
                    await pg.evaluate("document.querySelector('.meal-hero').click()"); await pg.wait_for_timeout(200)
                    if await pg.evaluate("document.getElementById('cook').hidden"): probs.append(f'{tag}: Kochmodus öffnet nicht')
                    await pg.evaluate("document.querySelector('[data-action=cook-close]').click()"); await pg.wait_for_timeout(150)
                    for opener, modal in [("#syncBtn", 'syncModal'), (".today-events [data-action=ev-new]", 'evModal'), ("#weather", 'wxModal')]:
                        await pg.evaluate(f"document.querySelector('{opener}').click()"); await pg.wait_for_timeout(200)
                        if await pg.evaluate(f"document.getElementById('{modal}').hidden"): probs.append(f'{tag}: {modal} öffnet nicht')
                        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
                        if not await pg.evaluate(f"document.getElementById('{modal}').hidden"): probs.append(f'{tag}: {modal} schließt nicht')
                    dark = await pg.evaluate("document.documentElement.classList.contains('theme-dark')")
                    if dark != (hour >= 21): probs.append(f'{tag}: dunkles Design falsch ({dark})')
                    await pg.clock.fast_forward(125000); await pg.wait_for_timeout(1200)
                    if await pg.evaluate("document.getElementById('ambient').hidden"): probs.append(f'{tag}: Ruhemodus startet nicht')
                    await pg.close()
            await b.close()
    finally:
        srv.terminate()
    for x in probs: print('PROBLEM', x)
    print('FEHLER:', errs or 'keine'); sys.exit(1 if errs or probs else 0)
asyncio.run(main())
