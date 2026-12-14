"""Rezeptbilder nach Import und getrennt nutzbare Varianten im Rezeptbuch."""
import asyncio
import datetime
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright

APP = Path(os.environ.get("APP_DIR", Path(__file__).resolve().parents[1]))
RISOTTO = "karotten-fenchel-ofenrisotto"
GRATIN = "kartoffel-karotten-gratin"
SOUP = "kartoffel-karotten-cremesuppe"
SOUP_NEXT = "kartoffel-karotten-suppe-vortag"
SALMON = "ofen-lachs-suesskartoffel-stampf"
ROESTI = "suesskartoffel-roesti-taler"
TITLES = {
    RISOTTO: "Karotten-Fenchel-Ofen-Risotto mit Parmesan",
    RISOTTO + "-mealprep": "Karotten-Fenchel-Ofen-Risotto (Meal-Prep)",
    GRATIN: "Butterweiches Kartoffel-Karotten-Gratin",
    GRATIN + "-mealprep": "Kartoffel-Karotten-Gratin (Meal-Prep)",
    SOUP: "Milde Kartoffel-Karotten-Cremesuppe mit Weißbrotwürfeln",
    SOUP_NEXT: "Aufgewärmte Kartoffel-Karotten-Suppe vom Mittwoch",
    SALMON: "Ofen-Lachs mit Zitronen-Kräuter-Kruste & Süßkartoffel-Stampf",
    ROESTI: "Süßkartoffel-Rösti-Taler mit geriebenem Apfel",
}
# Der Import darf andere IDs als die Bildzuordnung verwenden.
IMPORTED = {
    "pfanne-gruen": "Gnocchi-Pfanne mit mildem Frischkäse, Babyspinat & Cocktailtomaten",
    "suppe-gross": "Cremige Blumenkohl-Kartoffel-Suppe mit Backerbsen (doppelte Menge)",
    "suppe-klein": "Aufgewärmte Blumenkohl-Kartoffel-Suppe vom Montag",
    "fisch-gemuese": "Ofen-Lachsfilet mit Couscous & weich gedünsteten Karottenscheiben",
    "reisnudeln": "Cremige Erbsen-Kritharaki mit Frischkäse",
    "puffer-gross": "Süße Mais-Zucchini-Taler mit mildem Joghurt-Dip (doppelte Menge)",
    "puffer-klein": "Mais-Zucchini-Taler vom Mittwoch mit Joghurt-Dip",
    "reis-suess": "Milchreis mit warmem Beerenkompott",
    "reisebox": "Unterwegs-Box: Blätterteig-Pizzaschnecken mit Gurkensticks & Obst",
}
REHEAT = {SOUP: SOUP_NEXT, "suppe-gross": "suppe-klein", "puffer-gross": "puffer-klein"}
PAIRS = {**REHEAT, RISOTTO: RISOTTO + "-mealprep", GRATIN: GRATIN + "-mealprep"}
SINGLE = (set(TITLES) | set(IMPORTED)) - set(PAIRS) - set(PAIRS.values())


async def local(route):
    url = urlparse(route.request.url)
    if url.hostname != "localhost":
        return await route.abort()
    if url.path == "/plan.json":
        return await route.fulfill(json={
            "updated": "2026-12-14",
            "recipes": [
                {"id": key, "title": title, "category": "mittag" if key in (SOUP, SOUP_NEXT, ROESTI) else "abend",
                 "ingredients": ["1 Karotte"], **({"leftoverFrom": SALMON} if key == ROESTI else {}),
                 "servings": 4 if key.endswith("-mealprep") else 3, "steps": ["Garen."]}
                for key, title in TITLES.items()
            ],
            "weekPlan": {"monday": {"dinner": RISOTTO}, "tuesday": {"dinner": GRATIN}},
        })
    return await route.fulfill(path=APP / url.path.lstrip("/"))


async def check_groups(page, selector):
    ids = await page.locator(selector).evaluate_all("els => els.map(el => el.dataset.id)")
    # Aus dem Stampf wird ein anderes Gericht. Ein Resteverweis alleine ist kein Duplikat.
    assert SINGLE <= set(ids), ids
    assert len(ids) == len(SINGLE) + len(PAIRS), ids
    assert await page.locator("#bookCount").inner_text() == "12 Gerichte · 5 weitere Varianten"
    for base, other in PAIRS.items():
        pair = {base, other}
        assert len(pair.intersection(ids)) == 1, ids
        variant = page.locator(f'{selector} select.recipe-variant').filter(
            has=page.locator(f'option[value="{base}"]'))
        assert await variant.count() == 1, base
        options = await variant.locator("option").evaluate_all("els => els.map(e => e.value)")
        assert set(options) == pair, options
        if base in REHEAT:
            assert "Frisch kochen" in await variant.locator(f'option[value="{base}"]').inner_text()
            assert "Aufwärmen" in await variant.locator(f'option[value="{other}"]').inner_text()


async def check_choice(page, selector, current, target):
    variant = page.locator(f'{selector}[data-id="{current}"] select.recipe-variant')
    await variant.select_option(value=target)
    card = page.locator(f'{selector}[data-id="{target}"]')
    assert await card.locator("select.recipe-variant").input_value() == target
    assert await card.locator(".rc-plan").get_attribute("data-id") == target
    assert await card.locator(".fav").get_attribute("data-id") == target
    assert not await page.locator("#cook").is_visible()
    title = card.locator(".recipe-title")
    await title.evaluate("el => el.scrollIntoView({block: 'center'})")
    await title.click()
    assert await page.locator("#cook .cook-title h2").inner_text() == (TITLES | IMPORTED)[target]
    servings = 4 if target.endswith("-mealprep") else 3
    if target.endswith("-gross"):
        servings = 6
    assert f"{servings} Portionen" in await page.locator("#cook .eyebrow").inner_text()
    await page.locator("#cook [data-action=cook-close]").click()
    await page.locator("#cook").wait_for(state="hidden")


async def photo_tiles(page, ids):
    return await page.evaluate("""async ids => {
        const tiles = new Set(), urls = new Set();
        for (const id of ids) {
            const el = document.querySelector('.rc[data-id="' + id + '"] .rc-photo');
            if (!el || el.getBoundingClientRect().height < 100) throw Error('Foto fehlt bei ' + id);
            const s = getComputedStyle(el, '::before');
            tiles.add(s.backgroundImage + s.backgroundPosition);
            urls.add(s.backgroundImage.slice(5, -2));
        }
        for (const url of urls) {
            const image = new Image();
            image.src = url;
            await image.decode();
        }
        return [...tiles];
    }""", sorted(ids))


async def check(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    await page.route("**/*", local)
    await page.clock.install(time=datetime.datetime(2026, 12, 14, 10))
    await page.goto("http://localhost/index.html")
    await page.locator("[data-action=sync-hint-later]").click()
    await page.locator(".tab[data-view=book]").click()
    await page.locator(".rc").first.wait_for()
    await page.evaluate("""async titles => {
        const {importData} = await import('./js/planner.js');
        const recipes = Object.entries(titles).map(([id, title]) => ({
            id, title, ingredients: ['Salz'], steps: ['Servieren.'],
            category: id.endsWith('-klein') ? 'mittag' : 'abend',
            servings: id.endsWith('-gross') ? 6 : 3
        }));
        if (!importData(JSON.stringify({recipes}))) throw Error('Import fehlgeschlagen');
    }""", IMPORTED)
    await check_groups(page, ".rc")
    await page.locator("[data-v=photos]").click()
    await check_groups(page, ".rc")
    assert not await page.locator(".rc-sample").count()
    warm = set(IMPORTED) & set(REHEAT.values())
    images = await photo_tiles(page, set(IMPORTED) - warm)
    for base, other in REHEAT.items():
        await check_choice(page, ".rc", base, other)
    images.extend(await photo_tiles(page, warm))
    assert len(set(images)) == len(IMPORTED), images
    await check_choice(page, ".rc", RISOTTO, RISOTTO + "-mealprep")
    await page.locator("[data-v=list]").click()
    await check_groups(page, ".rl-row")
    await check_choice(page, ".rl-row", "suppe-klein", "suppe-gross")
    await check_choice(page, ".rl-row", GRATIN, GRATIN + "-mealprep")
    await check_choice(page, ".rl-row", GRATIN + "-mealprep", GRATIN)
    await page.locator("#search").fill("Meal-Prep")
    matches = await page.locator(".rl-row").evaluate_all("els => els.map(el => el.dataset.id)")
    assert sorted(matches) == sorted([RISOTTO + "-mealprep", GRATIN + "-mealprep"]), matches
    await page.locator("#search").fill("Blumenkohl")
    for mode, expected in (("quick", "suppe-klein"), ("dinner", "suppe-gross"), ("all", "suppe-gross")):
        await page.locator(f'[data-filter="{mode}"]').click()
        assert await page.locator(".rl-row").count() == 1
        assert await page.locator(".rl-row").get_attribute("data-id") == expected
    await page.locator("#search").fill("vom Montag")
    assert await page.locator(".rl-row").get_attribute("data-id") == "suppe-klein"
    await page.locator(".rl-row .fav").click()
    await page.locator("#search").fill("")
    await page.locator('[data-filter="fav"]').click()
    assert await page.locator(".rl-row").get_attribute("data-id") == "suppe-klein"
    assert not errors, errors


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 393, "height": 852},
                                      is_mobile=True, has_touch=True, service_workers="block")
        await check(page)
        await browser.close()
    print("FEHLER: keine")


if __name__ == "__main__":
    asyncio.run(main())
