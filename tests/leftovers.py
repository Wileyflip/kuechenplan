"""Restegerichte, Wochengrenze und direkte Einkaufsauswahl im Browser."""
import asyncio
import datetime
import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright


async def main():
    app = os.environ.get('APP_DIR', Path(__file__).resolve().parents[1])
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8818', '--bind', '127.0.0.1', '-d', app],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1)
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pg = await b.new_page(service_workers='block')
            errors = []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            await pg.clock.install(time=datetime.datetime(2026, 12, 14, 10))
            await pg.route('**/api.open-meteo.com/**', lambda r: r.abort())
            await pg.route('**/plan.json*', lambda r: r.fulfill(json={
                'recipes': [
                    {'id': 'suppe', 'title': 'Milde Kartoffel-Karotten-Cremesuppe', 'ingredients': ['500 g Kartoffeln']},
                    {'id': 'rest', 'title': 'Aufgewärmte Suppe', 'ingredients': [
                        {'name': 'Kartoffel-Karotten-Suppe', 'note': 'aufgehobene Hälfte vom Mittwoch'}, '1 Scheibe Weißbrot'
                    ]},
                    {'id': 'reis', 'title': 'Reis', 'ingredients': ['100 g Reis']},
                    {'id': 'pfanne', 'title': 'Gemüsepfanne', 'leftoverFrom': 'reis', 'ingredients': ['Gemüse']}
                ],
                'weeks': {
                    '2026-W51': {'sunday': {'dinner': 'reis'}},
                    '2026-W52': {'monday': {'lunch': 'pfanne'}, 'wednesday': {'lunch': 'suppe'},
                                 'thursday': {'lunch': 'rest'}}
                }
            }))
            await pg.goto('http://127.0.0.1:8818/index.html')
            await pg.wait_for_function("async () => !!(await import('./js/state.js')).state.plan")
            await pg.evaluate("""async () => {
                const {setSlot} = await import('./js/state.js');
                const {getShop, saveShop, renderShop, shopDay, shopForWeek, leftoverWarnings} = await import('./js/shopping.js');
                const check = (ok, message) => { if (!ok) throw Error(message); };
                const key = '2026-W52';
                const warnings = () => leftoverWarnings(key);
                check(!warnings().length, 'Vorhandene Reste fälschlich beanstandet');
                const s = getShop();
                s.custom.push({id:'extra', name:'Seife', group:'drogerie'});
                saveShop(s);
                check(shopForWeek(key), 'Einkauf konnte nicht geöffnet werden');
                renderShop();
                const dates = getShop().dates;
                check(dates.length === 7 && dates[0] === '2026-12-21' && dates[6] === '2026-12-27', 'Falsche Woche');
                check(getShop().custom[0].name === 'Seife', 'Zusatzkauf verloren');
                check(!shopForWeek('2026-W50') && getShop().dates[0] === dates[0], 'Vergangene Woche überschreibt Einkauf');
                const list = () => document.querySelector('#view-shop .shop-groups').textContent;
                check(list().includes('Kartoffeln') && !list().includes('Suppe'), 'Reste doppelt berechnet');
                setSlot(key, 'wednesday', 'lunch', 'reis');
                renderShop();
                check(warnings().length === 1 && warnings()[0].iso === '2026-12-24' && warnings()[0].slot === 'lunch',
                      'Fehlende Suppe am Donnerstag nicht erkannt');
                check(!list().includes('Kartoffeln') && list().includes('Reis'), 'Zutaten nicht aktualisiert');
                const warning = () => document.querySelector('#view-shop .leftover-warning');
                check(warning().textContent.includes('Mittwoch'), 'Einkauf ohne Warnung');
                shopDay('2026-12-24');
                check(!warning(), 'Warnung für abgewählten Tag');
                setSlot(key, 'wednesday', 'dinner', 'suppe');
                check(!warnings().length, 'Suppe am Vorabend nicht erkannt');
                setSlot('2026-W51', 'sunday', 'dinner', null);
                check(warnings().length === 1 && warnings()[0].iso === dates[0], 'Vorwoche nicht geprüft');
            }""")
            await b.close()
            assert not errors, errors
    finally:
        srv.terminate()
        srv.wait()
    print('FEHLER: keine')


if __name__ == '__main__':
    asyncio.run(main())
