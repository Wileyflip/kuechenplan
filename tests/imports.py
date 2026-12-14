"""Neuer Wochenplan, manuelle Änderungen und zweiter Import mit Familienabgleich."""
import asyncio
import datetime
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.async_api import async_playwright


async def check(page):
    await page.route('**/api.open-meteo.com/**', lambda route: route.abort())
    await page.clock.install(time=datetime.datetime(2026, 12, 14, 10))
    await page.goto(url + '/index.html')
    await page.wait_for_function("async () => !!(await import('./js/state.js')).state.plan")
    await page.evaluate("""async () => {
        const s = await import('./js/state.js'), p = await import('./js/planner.js');
        const u = await import('./js/util.js'), sync = await import('./js/sync.js');
        const key = '2026-W51', get = () => s.effectiveWeek(key);
        const load = data => p.importData(JSON.stringify(data));
        const check = (v, msg) => { if (!v) throw Error(msg); };
        const recipes = ['a', 'b', 'c'].map(id => ({
          id, title: 'Rezept ' + id, ingredients: ['1 Apfel'], steps: ['Servieren']
        }));
        // Früher gespeicherte Werte sind nicht eindeutig als Import oder Bearbeitung erkennbar.
        s.setSlot(key, 'friday', 'lunch', 'b');
        check(load({recipes, weekPlan: {Montag: {mittag:'a', abend:'b'}, friday:{lunch:'a'}}}), 'Import');
        check(get()[4].lunch === 'b' && get()[4].changed.lunch, 'Bestehende Planung schützen');
        check(get()[0].lunch === 'a' && get()[0].dinner === 'b', 'Deutsche Bezeichnungen');
        s.setSlot(key, 'monday', 'lunch', 'b');
        s.setSlot(key, 'monday', 'dinner', null);
        load({weeks:{[key]:{monday:{lunch:'b', dinner:'a'}}}});
        check(get()[0].changed.lunch, 'Eigene Wahl auch bei identischem Import schützen');
        load({weeks:{[key]:{monday:{lunch:'c'}, sunday:{dinner:'c'}}}});
        check(get()[0].lunch === 'b' && get()[0].dinner === null, 'Tausch und bewusst geleerte Mahlzeit');
        check(s.fileSlot(key, 'monday', 'dinner') === 'a', 'Teilimport überschreibt keine fehlenden Felder');
        check(!load({weeks:{[key]:{sunday:{dinner:'unbekannt'}}}}), 'Fehlendes Rezept ablehnen');
        check(get()[6].dinner === 'c', 'Bestehendes Gericht bei fehlender ID behalten');
        check(!load({weeks:{'2027-W53':{sunday:{dinner:'a'}}}}), 'Ungültige Kalenderwoche');
        check(JSON.parse(p.exportText()).weeks[key].monday.lunch === 'b', 'Export des aktiven Plans');
        const saved = sync.flattenSync(sync.syncCollect());
        u.store.remove(u.LS.plans);
        sync.applySync(saved);
        check(get()[0].dinner === null && get()[0].changed.dinner, 'Leerwert nach Sync');
        s.setSlot(key, 'monday', 'lunch', s.fileSlot(key, 'monday', 'lunch'));
        check(get()[0].lunch === 'c' && get()[0].dinner === null, 'Einzelnes Gericht zurücksetzen');
        s.revertWeek(key);
        check(get()[4].lunch === 'a' && get()[0].dinner === 'a' && !s.weekCount(key).changed, 'Woche zurücksetzen');
        load({weeks:{[key]:{sunday:{dinner:null}}}});
        check(get()[6].dinner === null, 'Explizites null im Import');
        // Grundplan aus plan.json, aktualisiert von außen.
        const file = lunch => s.applyPlan({weeks:{'2026-W52':{monday:{lunch}}}}, 'network', Date.now());
        file('a');
        s.setSlot('2026-W52', 'monday', 'lunch', null);
        file('b');
        check(s.effectiveWeek('2026-W52')[0].lunch === null, 'Dateiaktualisierung und leere Mahlzeit');
        s.revertWeek('2026-W52');
        check(s.effectiveWeek('2026-W52')[0].lunch === 'b', 'Neue Datei als Original');
        // Änderungsstand auf einem zweiten Gerät vor dem nächsten Import.
        const remote = sync.syncCollect();
        u.store.set(u.LS.syncBase, sync.flattenSync(remote));
        remote.myRecipes.a.title = 'Familienfassung';
        remote.myRecipes.a.edited = '2026-12-14';
        remote.plans[key].monday.lunch = 'a';
        window.remote = remote;
        load({recipes:[{...recipes[0], title:'Neue Fassung'}], weeks:{[key]:{monday:{lunch:'b'}}}});
    }""")
    remote = await page.evaluate('window.remote')
    await page.route('**/rpc/kueche_get', lambda r: r.fulfill(json={'data': remote}))
    await page.route('**/rpc/kueche_put', lambda r: r.fulfill(json=True))
    await page.route('**/rpc/kueche_arch*', lambda r: r.fulfill(json=[]))
    await page.evaluate("""async () => {
        const u = await import('./js/util.js'), sync = await import('./js/sync.js');
        u.store.set(u.LS.sync, {url:location.origin, key:'test'});
        sync.syncNow();
    }""")
    await page.wait_for_function("async () => (await import('./js/sync.js')).sync.status === 'ok'", timeout=5000)
    await page.evaluate("""async () => {
        const s = await import('./js/state.js'), p = await import('./js/planner.js');
        const key = '2026-W51';
        if (s.effectiveWeek(key)[0].lunch !== 'a' || s.fileSlot(key, 'monday', 'lunch') !== 'b') {
            throw Error('Manuelle Planung und gleichzeitiger Import');
        }
        p.importData(JSON.stringify({recipes:[{id:'a', title:'Erneuter Import'}]}));
        if (s.state.recipes.a.title !== 'Familienfassung') throw Error('Manuelle Rezeptbearbeitung');
    }""")


async def main():
    errors = []
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        page = await browser.new_page(service_workers='block')
        page.on('pageerror', lambda e: errors.append(str(e)))
        await check(page)
        await browser.close()
    assert not errors, errors
    print('FEHLER: keine')


if __name__ == '__main__':
    root = os.environ.get('APP_DIR', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root)) as server:
        url = f'http://127.0.0.1:{server.server_port}'
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            asyncio.run(main())
        finally:
            server.shutdown()
