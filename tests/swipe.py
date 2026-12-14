# Echte Touch-Eingaben im Chromium, auch während einer noch laufenden Animation.
import asyncio
import datetime
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright

APP = Path(os.environ.get('APP_DIR', Path(__file__).resolve().parents[1]))


async def local(route):
    url = urlparse(route.request.url)
    if url.hostname == 'localhost':
        return await route.fulfill(path=APP / url.path.lstrip('/'))
    await route.abort()


async def check(browser, width, height):
    phone = width < 701
    page = await browser.new_page(viewport=dict(width=width, height=height), has_touch=True,
                                  is_mobile=True, service_workers='block')
    errors = []
    def report(error):
        errors.append(str(error))
        print(error)
    page.on('pageerror', report)
    page.set_default_timeout(4000)
    await page.route('**/*', local)
    await page.clock.install(time=datetime.datetime(2026, 12, 9, 10))
    await page.goto('http://localhost/index.html')
    await page.locator('#bookGrid [data-long]').first.wait_for(state='attached')
    await page.locator('[data-action=sync-hint-later]').tap()
    cdp = await page.context.new_cdp_session(page)

    async def touch(kind, *points):
        await cdp.send('Input.dispatchTouchEvent', {
            'type': 'touch' + kind,
            'touchPoints': [dict(x=x, y=y, id=i) for i, (x, y) in enumerate(points)],
        })

    async def view(name):
        await page.wait_for_function("""name => {
          const visible = [...document.querySelectorAll('.view:not([hidden])')];
          return visible.length === 1 && visible[0].dataset.view === name &&
            document.querySelector('.tab.active').dataset.view === name &&
            ![...document.querySelectorAll('.view')].some(v => v.inert || v.style.transform || v.style.position);
        }""", arg=name)
        assert not await page.locator('.holding,.modal:visible,#cook:visible').count(), name
        assert not errors, errors

    x, y = width // 2, height // 2
    dist = int(width * .36)

    async def drag(delta):
        await touch('Start', (x, y))
        await touch('Move', (x + delta // 2, y + 3))
        await touch('Move', (x + delta, y + 6))

    # Vorschau folgt der Hand direkt; Abbruch, zweiter Finger und Richtungswechsel.
    await drag(-dist)
    await page.wait_for_timeout(45)
    preview = await page.locator('.view[inert]').bounding_box()
    assert preview and width / 2 < preview['x'] < width, preview
    await touch('Cancel')
    await view('today')
    await drag(-dist)
    await touch('Start', (x - dist, y), (x + 25, y))
    await touch('End')
    await view('today')
    # Der Bildschirmrand gehört dem Betriebssystem. Ein kurzer Zug,
    # der erst nach einer Pause losgelassen wird, ist kein schneller Wisch.
    await touch('Start', (5, y))
    await touch('Move', (x, y))
    await touch('End')
    await view('today')
    await drag(-60)
    await page.wait_for_timeout(160)
    await touch('End')
    await view('today')
    if phone:
        await touch('Start', (x, y))
        await touch('Move', (x, y + 50))
        await touch('Move', (x, y + 160))
        await touch('End')
        await page.locator('#syncModal').wait_for()
        await page.keyboard.press('Escape')
        await view('today')
    await drag(-dist)
    await touch('Move', (x - 55, y))
    await touch('End')
    await view('today')

    # Zwei schnelle Wechsel. Die Reihenfolge am Handy weicht vom Tablet ab.
    await drag(-dist)
    await touch('End')
    await drag(-dist)
    await touch('End')
    await view('cal' if phone else 'book')
    await drag(dist)
    await touch('End')
    await view('shop' if phone else 'week')

    # Ein bewusster Tipp während der Animation darf nicht verloren gehen.
    await drag(dist)
    await touch('End')
    await page.locator('.tab[data-view=book]').tap()
    await page.wait_for_timeout(300)
    await view('book')

    # Vertikal blättern und beim Abbrechen nicht nach oben springen.
    await touch('Start', (x, y))
    await touch('Move', (x + 7, y - 100))
    await touch('Move', (x + 5, y - 180))
    await page.wait_for_timeout(160)
    await touch('End')
    await page.wait_for_function('window.scrollY > 0')
    await page.wait_for_timeout(300)
    pos = await page.evaluate('window.scrollY')
    await drag(dist)
    await touch('Cancel')
    await view('book')
    assert await page.evaluate('window.scrollY') == pos

    # Langes Halten öffnet den Dialog, weiteres Wischen darin bleibt ohne Tabwechsel.
    await page.evaluate('window.scrollTo(0, 0)')
    await page.wait_for_timeout(300)
    recipe = await page.locator('#bookGrid [data-long]').first.bounding_box()
    await touch('Start', (recipe['x'] + 55, recipe['y'] + 50))
    await page.locator('#schedModal').wait_for()
    await touch('End')
    await drag(-dist)
    await touch('End')
    await page.keyboard.press('Escape')
    await view('book')
    # Auch beim Bearbeiten bleibt der Wochenplan der Nachbar des Rezeptbuchs.
    await page.emulate_media(reduced_motion='reduce')
    await drag(dist)
    await touch('End')
    await view('week')
    await page.locator('#view-week [data-action=plan-week]').tap()
    await page.locator('#view-edit').wait_for()
    await drag(-dist)
    await touch('End')
    await view('book')
    await page.close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        for size in [(393, 852), (1194, 834)]:
            await check(browser, *size)
        await browser.close()
    print('FEHLER: keine')


asyncio.run(main())
