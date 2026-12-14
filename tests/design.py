"""Tagesansicht, Touchziele, Fotowahl und Fotos bei Importen und eigenen Fassungen."""
import asyncio
import datetime
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright

APP = Path(os.environ.get("APP_DIR", Path(__file__).resolve().parents[1]))
LUNCH = "kartoffel-karotten-cremesuppe"
DINNER = "kartoffel-karotten-gratin"
SIZES = [(320, 568), (375, 667), (360, 740), (414, 736), (393, 852), (640, 760), (701, 915),
         (834, 1194), (901, 800), (1024, 768), (1194, 834)]


async def local(route):
    url = urlparse(route.request.url)
    if url.hostname != "localhost":
        return await route.abort()
    if url.path == "/plan.json":
        return await route.fulfill(json={
            "updated": "2026-12-14",
            "recipes": [
                {"id": LUNCH, "category": "mittag", "prepTime": 30, "servings": 3,
                 "title": "Milde Kartoffel-Karotten-Cremesuppe mit Weißbrotwürfeln"},
                {"id": DINNER, "category": "abend", "prepTime": 50, "servings": 3,
                 "title": "Butterweiches Kartoffel-Karotten-Gratin"},
                {"id": "milchreis-zimt-apfelmark", "title": "Milchreis"},
                {"id": "neu", "title": "Ein neues Gericht ohne eigenes Bild"},
            ],
            "weekPlan": {"thursday": {"lunch": LUNCH, "dinner": DINNER}},
        })
    return await route.fulfill(path=APP / url.path.lstrip("/"))


async def photo_tiles(page, selector):
    return await page.locator(selector).evaluate_all("""els => Object.fromEntries(els.map(el => {
        const style = getComputedStyle(el, '::before');
        return [el.closest('[data-id]').dataset.id, [style.backgroundImage, style.backgroundPosition]];
    }))""")


async def check(browser, hour):
    page = await browser.new_page(viewport={"width": 393, "height": 852}, has_touch=True, service_workers="block")
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    await page.route("**/*", local)
    await page.clock.install(time=datetime.datetime(2026, 12, 17, hour))
    await page.goto("http://localhost/index.html")
    await page.locator("[data-action=sync-hint-later]").click()
    await page.locator(".tab[data-view=today]").click()
    await page.locator(".meal-hero.lunch[data-action=cook]").wait_for()
    assert await page.locator("html.theme-dark").count() == int(hour == 22)
    assert await page.locator(".dp-day").evaluate("el => getComputedStyle(el).color") == "rgb(255, 255, 255)"
    await page.locator(".dp-settings").click()
    await page.locator("#syncModal").wait_for()
    await page.keyboard.press("Escape")
    await page.locator("#syncModal").wait_for(state="hidden")
    await page.locator(".dp-timer").click()
    await page.locator("#timerPanel").wait_for()
    await page.keyboard.press("Escape")
    await page.locator("#timerPanel").wait_for(state="hidden")
    today_photos = await photo_tiles(page, ".meal-hero .meal-photo")
    assert set(today_photos) == {LUNCH, DINNER}
    assert today_photos[LUNCH] != today_photos[DINNER]
    await page.locator(".dp-arrow[data-action=day-next]").click()
    assert await page.locator(".meal-hero.empty").count() == 2
    assert not await page.locator(".meal-hero .meal-photo").count()
    await page.locator(".dp-today").click()
    assert await page.locator(".dp-day").inner_text() == "Donnerstag"
    assert await photo_tiles(page, ".meal-hero .meal-photo") == today_photos

    for width, height in SIZES:
        await page.set_viewport_size({"width": width, "height": height})
        issues = await page.evaluate("""() => {
            const issues = [];
            const rect = s => document.querySelector(s).getBoundingClientRect();
            const bottom = innerWidth <= 700 ? rect('.tab-home .bi').top : innerHeight;
            for (const e of document.querySelectorAll('.meal-title,.day-panel,.dp-info,.meal-hero')) {
                const s = getComputedStyle(e);
                if (e.matches('.meal-title')) {
                    const range = document.createRange();
                    range.selectNodeContents(e);
                    const next = e.closest('.meal-hero').querySelector('.meta-row').getBoundingClientRect();
                    if (range.getBoundingClientRect().bottom > next.top) issues.push('Titel überdeckt Details');
                }
                if (e.scrollWidth > e.clientWidth+1 || (s.overflowY !== 'visible' && e.scrollHeight > e.clientHeight+1) ||
                    (e.matches('.meal-title') && s.webkitLineClamp !== 'none')) issues.push(e.className);
            }
            for (const card of document.querySelectorAll('.meal-hero')) {
                const photo = card.querySelector('.meal-photo');
                const r = photo.getBoundingClientRect(), box = card.getBoundingClientRect();
                if (!r.width || !r.height || getComputedStyle(photo, '::before').backgroundImage === 'none')
                    issues.push('Foto fehlt');
                if (r.left < box.left-1 || r.right > box.right+1 || r.top < box.top-1 || r.bottom > box.bottom+1)
                    issues.push('Foto außerhalb der Karte');
                for (const el of card.querySelectorAll('.meal-title,.meal-label,.meta-row,button:not(.meal-photo)')) {
                    const b = el.getBoundingClientRect();
                    if (Math.min(b.right, r.right) - Math.max(b.left, r.left) > 1 &&
                        Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 1)
                        issues.push('Foto überdeckt ' + el.className);
                }
            }
            if (rect('.dinner .btn').bottom > bottom) issues.push('Abendessen verdeckt');
            for (const b of document.querySelectorAll('.day-panel button,.meal-hero button')) {
                const r = b.getBoundingClientRect();
                if (r.width && (r.width < 44 || r.height < 44)) issues.push(b.className);
            }
            return issues;
        }""")
        assert not issues, (width, height, issues)
    await page.locator(".lunch .btn").click()
    await page.locator("#cook [data-action=cook-close]").click()
    await page.set_viewport_size({"width": 393, "height": 852})
    await page.locator(".dinner button.meal-photo").tap()
    assert await page.locator("#cook .cook-title h2").inner_text() == "Butterweiches Kartoffel-Karotten-Gratin"
    await page.locator("#cook [data-action=cook-close]").click()
    await page.locator(".tab[data-view=book]").click()
    assert not await page.locator(".rc-photo").count()
    await page.locator("[data-v=photos]").click()
    assert await page.locator(".rc-photo").count() == 4
    book_photos = await photo_tiles(page, ".rc .rc-photo")
    assert all(book_photos[key] == tile for key, tile in today_photos.items())
    assert await page.locator(".rc[data-id=neu] .rc-sample").count() == 1
    assert await page.locator(".rc-sample").count() == 1
    await page.set_viewport_size({"width": 393, "height": 852})
    await page.evaluate("""async () => {
        const {importData} = await import('./js/planner.js');
        const {state} = await import('./js/state.js');
        const recipes = [...state.plan.recipes,
            {id: 'neu-importiert', title: 'Goldene Bananen Hafer Pancakes', ingredients: ['Banane']}];
        if (!importData(JSON.stringify({recipes}))) throw Error('Import fehlgeschlagen');
    }""")
    await page.locator('.rc[data-id=neu-importiert]').wait_for()
    assert await page.locator('.rc-photo').count() == 5
    assert await page.locator('.rc-sample').count() == 1
    assert await page.locator('.rc[data-id=neu-importiert] .sheet-1').count() == 1
    assert await page.locator('.rc-photo').evaluate_all(
        'els => els.every(el => el.getBoundingClientRect().height > 100)'
    )
    assert await page.evaluate("""async () => {
        const urls = [...document.querySelectorAll('.rc-photo')].map(e =>
            getComputedStyle(e, '::before').backgroundImage.slice(5, -2));
        for (const url of new Set(urls)) {
            const image = new Image();
            image.src = url;
            await image.decode();
            if (image.naturalWidth < 900) return false;
        }
        return new Set(urls).size === 3;
    }""")
    for width, height in SIZES:
        await page.set_viewport_size({"width": width, "height": height})
        await page.wait_for_function("""() =>
            document.querySelector('.book-toolbar').getBoundingClientRect().top + 1 >=
            document.querySelector('.topbar').getBoundingClientRect().bottom""")
        assert await page.locator(".book-count").evaluate(
            "el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth"
        ), width
    await page.reload()
    await page.locator(".tab[data-view=book]").click()
    await page.locator('[data-v=photos][aria-pressed=true]').wait_for()
    await page.locator(".rc-photo").first.wait_for()
    assert await page.locator(".rc-photo").count() == 5
    assert await page.locator(".rc-sample").count() == 1
    await page.locator("[data-v=list]").click()
    assert await page.locator(".rl-row").count() == 5
    await page.locator("[data-v=grid]").click()
    assert not await page.locator(".rc-photo").count()

    # Ein kurzer Mittagstitel neben einem langen Abendtitel darf die Fotos nicht versetzen.
    await page.evaluate("""async () => {
        const {importData} = await import('./js/planner.js');
        const recipes = [
            {id: 'milchreis-zimt-apfelmark', title: 'Milchreis mit Zimt-Apfelmark'},
            {id: 'blumenkohl-kartoffel-suppe', title: 'Cremige Blumenkohl-Kartoffel-Suppe mit Backerbsen (doppelte Menge)'}
        ];
        const thursday = {lunch: recipes[0].id, dinner: recipes[1].id};
        if (!importData(JSON.stringify({recipes, weeks: {'2026-W51': {thursday}}}))) throw Error('Import fehlgeschlagen');
    }""")
    await page.locator(".tab[data-view=today]").click()
    await page.locator(".dinner[data-id=blumenkohl-kartoffel-suppe] .meal-photo").wait_for()
    for width, height in [*SIZES, (2008, 1140)]:
        if width < 621:
            continue
        await page.set_viewport_size({"width": width, "height": height})
        edges = await page.locator(".meal-hero .meal-photo").evaluate_all("""els => els.map(el => {
            const {top, bottom} = el.getBoundingClientRect();
            return [top, bottom];
        })""")
        assert len(edges) == 2 and all(abs(a - b) <= 1 for a, b in zip(*edges)), (width, height, edges)
    assert not errors, errors
    await page.close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        for hour in (10, 22):
            await check(browser, hour)
        await browser.close()
    print("FEHLER: keine")


if __name__ == "__main__":
    asyncio.run(main())
