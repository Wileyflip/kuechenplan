import asyncio, subprocess, time, json, datetime, urllib.request
from playwright.async_api import async_playwright
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
APP_DIR_DEFAULT = _os.environ.get('APP_DIR', _os.path.dirname(HERE))
OUT = _os.environ.get('OUT_DIR', '/tmp')
APP='http://127.0.0.1:8787/index.html'; SB='http://127.0.0.1:8786'; KEY='sb_publishable_testkey123'
def server(): return json.loads(urllib.request.urlopen(SB + '/__state').read())
async def device(b, w, h, name, errs, mobile=False):
    ctx = await b.new_context(viewport={'width':w,'height':h}, has_touch=True, is_mobile=mobile)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
    await pg.route('**/api.open-meteo.com/**', lambda r: r.fulfill(content_type='application/json', body='{"current_weather":{"temperature":2.4,"weathercode":61,"is_day":1}}', headers={'Access-Control-Allow-Origin':'*'}))
    # feste Uhrzeit: der Test darf nicht vom heutigen Datum abhängen (Rezepte der Woche ändern sich)
    await pg.clock.install(time=datetime.datetime(2026, 12, 8, 9, 0))
    await pg.goto(APP); await pg.wait_for_timeout(700)
    return ctx, pg
async def connect(pg, key=KEY):
    await pg.evaluate("document.querySelector('#syncBtn').click()"); await pg.fill('#syUrl', SB + '/rest/v1/'); await pg.fill('#syKey', key); await pg.click('[data-action=sync-save]'); await pg.wait_for_timeout(900)
    st = await pg.inner_text('#syStatus'); await pg.click('#syncModal [data-action=sync-close] >> nth=0'); return st
async def resync(pg): await pg.evaluate("document.querySelector('#reloadBtn').click()"); await pg.wait_for_timeout(1200)
async def add_event(pg, title, time_):
    await pg.click('.tab[data-view=today]'); await pg.click('.today-events [data-action=ev-new]')
    await pg.fill('#evTitle', title); await pg.fill('#evTime', time_); await pg.click('[data-action=ev-save]'); await pg.wait_for_timeout(200)
async def today_events(pg):
    await pg.click('.tab[data-view=today]'); return [t.replace('\n',' ') for t in await pg.locator('.today-events .ev-open').all_inner_texts()]
async def main():
    mock = subprocess.Popen(['python3',_os.path.join(HERE, 'mock_supabase.py'),'8786']); app = subprocess.Popen(['python3','-m','http.server','8787','-d',APP_DIR_DEFAULT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    errs=[]
    try:
      async with async_playwright() as p:
        b = await p.chromium.launch()
        # Gerät C ohne Sync: keine Anfragen an Supabase
        cC, C = await device(b, 1340, 800, 'Tablet-ohne-Sync', errs)
        await add_event(C, 'Nur lokal', '08:00'); await C.wait_for_timeout(1200)
        print('C ohne Sync – Server-Anfragen:', len(server()['log']), '| Zahnrad-Punkt versteckt:', await C.evaluate("document.getElementById('syncDot').hidden"))
        # Gerät A = iPad 11"
        cA, A = await device(b, 1194, 834, 'iPad', errs)
        print('A falscher (geheimer) Key:', end=' '); await A.evaluate("document.querySelector('#syncBtn').click()"); await A.fill('#syUrl', SB); await A.fill('#syKey','sb_secret_abc'); await A.click('[data-action=sync-save]'); print(await A.inner_text('#toast')); await A.click('#syncModal [data-action=sync-close] >> nth=0')
        print('A verbinden:', await connect(A), '| Zeile angelegt:', 'familie' in server()['db'])
        await add_event(A, 'Zahnarzt', '10:00')
        await A.click('.tab[data-view=shop]'); await A.click('[data-action=shop-quick][data-q=mo-mi]')
        await A.click('li:has(.shop-item:has-text("Butter")) [data-action=shop-hide]')
        await A.click('li:has(.shop-item:has-text("Karotten")) [data-action=shop-edit]'); await A.fill('#seQty','1 kg'); await A.click('[data-action=shop-edit-save]')
        await A.click('.tab[data-view=week]'); await A.click('#view-week [data-action=plan-week]'); await A.click('.plan-cell[data-slot="dinner"] >> nth=0'); await A.click('#pickModal [data-action=pick-filter][data-f=all]'); await A.click('#pkList .pk-item:has-text("Quesadillas")')
        await A.click('[data-action=plan-w-next]'); await A.click('.plan-tools [data-action=plan-suggest]')
        await A.evaluate("document.querySelector('#syncBtn').click()"); await A.click('[data-action=io-open]')
        await A.fill('#impText', '{"recipes":[{"id":"kaese-spaetzle","title":"Käsespätzle mit Röstzwiebeln","category":"abend","prepTime":25,"servings":2,"ingredients":["400 g Spätzle","150 g Bergkäse"],"steps":["Spätzle 5 Min. kochen."]}]}'); await A.click('[data-action=import-run]'); await A.click('[data-action=io-close]')
        await A.wait_for_timeout(1500)
        d = server()['db']['familie']; print('Server nach A: Termine', [e['title'] for e in d['events']], '| Tage', d['shop']['dates'], '| Gerät', d.get('device'))
        print('Header: Authorization bei sb_-Key gesendet?', any(l['auth'] for l in server()['log']), '| Prefer bei PATCH:', [l['prefer'] for l in server()['log'] if l['m']=='PATCH'][:1])
        # Gerät B = iPhone
        cB, B = await device(b, 390, 844, 'iPhone', errs, mobile=True)
        await add_event(B, 'Schwimmkurs', '16:30')   # lokal VOR dem ersten Abgleich
        print('B verbinden:', await connect(B))
        print('B Termine:', await today_events(B))
        await B.click('.tab[data-view=shop]')
        sh = await B.inner_text('#view-shop')
        print('B Einkauf: Mo–Mi aktiv:', await B.locator('.sd-day.on').count()==3, '| 1 kg Karotten:', '1 kg Karotten' in sh, '| Butter ausgeblendet:', 'Butter' not in ' '.join(await B.locator('.shop-item').all_inner_texts()))
        await B.click('.tab[data-view=week]'); await B.click('#view-week [data-action=plan-week]'); meal = await B.inner_text('#view-edit .plan-cell[data-slot="dinner"] .wd-title >> nth=0')
        assert 'Quesadillas' in meal, meal
        print('B Plan-Änderung Mo Abend:', meal)
        await B.click('[data-action=plan-w-next]')
        count = await B.inner_text('#view-edit .ph-title p')
        assert '14 von 14' in count, count
        print('B sieht nächste Woche von A:', count)
        await B.click('.tab[data-view=book]'); print('B sieht importiertes Rezept:', await B.locator('.rc:has-text("Käsespätzle")').count()==1)
        await B.screenshot(path=_os.path.join(OUT, 'sync_iphone_edit.png'), full_page=True)
        # gleichzeitige Änderungen
        await add_event(A, 'Kita-Fest', '14:00'); await add_event(B, 'Elternabend', '19:30')
        await A.click('.tab[data-view=shop]'); await A.click('.shop-item:has-text("Kochsahne")')
        await B.click('.tab[data-view=shop]'); await B.click('.shop-item:has-text("Risottoreis")')
        await A.wait_for_timeout(1500); await resync(A); await resync(B)
        print('nach gleichzeitigen Änderungen – A:', await today_events(A)); print('                                  B:', await today_events(B))
        d = server()['db']['familie']['shop']['checked']; print('Häkchen auf Server:', sorted(d.keys()))
        # Löschen auf A
        await A.click('.today-events .ev-open:has-text("Zahnarzt")'); await A.click('#evDeleteBtn'); await A.click('#evDeleteBtn'); await A.wait_for_timeout(1500)
        await resync(B); print('B nach Löschen auf A:', await today_events(B))
        # Offline auf B
        await B.route('**/rest/v1/**', lambda r: r.abort())
        await B.click('.tab[data-view=shop]'); await B.click('.shop-item:has-text("2 Ei")'); await B.wait_for_timeout(1500)
        await B.evaluate("document.querySelector('#syncBtn').click()"); print('B offline Status:', await B.inner_text('#syStatus')); await B.click('#syncModal [data-action=sync-close] >> nth=0')
        print('B Häkchen lokal gespeichert:', await B.locator('.shop-item.done:has-text("2 Ei")').count()==1)
        await B.unroute('**/rest/v1/**'); await resync(B); await resync(A)
        await A.click('.tab[data-view=shop]'); print('A sieht Eier-Häkchen nach B wieder online:', await A.locator('.shop-item.done:has-text("2 Ei")').count()==1)
        await B.click('.tab[data-view=today]'); await B.screenshot(path=_os.path.join(OUT, 'sync_iphone_today.png'))
        await B.click('.tab[data-view=shop]'); await B.screenshot(path=_os.path.join(OUT, 'sync_iphone_shop.png'))
        print('step settings'); await B.evaluate("document.querySelector('#syncBtn').click()"); await B.wait_for_timeout(200); await B.screenshot(path=_os.path.join(OUT, 'sync_iphone_settings.png')); print('step close'); await B.click('#syncModal .modal-head [data-action=sync-close]'); print('closed')
        print('step A today'); await A.click('.tab[data-view=today]'); await A.screenshot(path=_os.path.join(OUT, 'sync_ipad_today.png'))
        await C.click('.tab[data-view=cal]'); await C.screenshot(path=_os.path.join(OUT, 'sync_1340_cal.png'))
        # Sync entfernen
        await A.evaluate("document.querySelector('#syncBtn').click()"); await A.click('#syOffBtn'); await A.click('#syOffBtn'); st = await A.inner_text('#syStatus'); await A.click('#syncModal .modal-head [data-action=sync-close]'); print('A Sync entfernt:', st, '| Termine bleiben:', len(await today_events(A)), '| Zahnrad-Punkt weg:', await A.evaluate("document.getElementById('syncDot').hidden"))
        await b.close()
    finally:
        mock.terminate(); app.terminate()
    print('FEHLER:', errs if errs else 'keine')
asyncio.run(main())
