"""Durchgängige Bedienung des Wochenplans über die sichtbaren Schaltflächen."""
import asyncio
import datetime
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

APP = Path(os.environ.get("APP_DIR", Path(__file__).resolve().parents[1]))


async def local(route):
    url = urlparse(route.request.url)
    if url.hostname != "localhost":
        return await route.abort()
    if url.path == "/plan.json":
        return await route.fulfill(json={
            "updated": "2026-12-14",
            "recipes": [
                {"id": "a", "title": "Bananen-Pancakes", "category": "mittag"},
                {"id": "b", "title": "Ofen-Lachs mit Zitronen-Kräuter-Kruste & Süßkartoffel-Stampf", "category": "abend"},
                {"id": "c", "title": "Rösti", "category": "mittag",
                 "ingredients": [{"name": "Reste vom Süßkartoffel-Stampf", "note": "vom Montag"}]},
            ],
            "weekPlan": {"monday": {"lunch": "a", "dinner": "b"}, "tuesday": {"lunch": "c"}},
        })
    return await route.fulfill(path=APP / url.path.lstrip("/"))


async def check(b):
    page = await b.new_page(viewport={"width": 1194, "height": 834}, service_workers="block")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    await page.route("**/*", local)
    await page.clock.install(time=datetime.datetime(2026, 12, 14, 10))
    await page.goto("http://localhost/index.html")

    async def act(name):
        await page.locator(f'[data-action="{name}"]:visible').click()

    def slot(day, meal="lunch"):
        return page.locator(f'.view:visible .wd-meal[data-date="2026-12-{day}"][data-slot="{meal}"]')

    await act("sync-hint-later")
    await page.locator(".tab[data-view=week]").click()
    await slot(14).wait_for()
    assert await page.locator(".leftover-warning:visible").count() == 0
    await act("plan-week")
    await act("plan-clear")
    await page.locator(".ph-back").click()
    await act("week-next")
    await act("plan-copy-direct")
    await act("plan-week")
    assert await page.locator(".confirm-week:visible").count() == 0
    await act("plan-clear")
    await act("plan-w-prev")
    assert await page.locator(".confirm-week:visible").count() == 0
    await act("plan-w-next")
    await page.locator(".ph-back").click()
    assert await slot(21).get_attribute("data-id") == "a"
    await act("shop-for-week")
    assert "ganze KW 52" in await page.inner_text("#view-shop")
    await page.locator(".tab[data-view=week]").click()
    await act("week-now")
    await act("plan-week")
    await slot(14).click()
    await act("pick-move")
    await page.locator('[data-action=pick-target][data-day="0"][data-slot=dinner]').click()
    assert await slot(14).get_attribute("data-id") == "b"
    assert await slot(14, "dinner").get_attribute("data-id") == "a"
    await act("plan-undo")
    assert await slot(14).get_attribute("data-id") == "a"
    await slot(14, "dinner").click()
    await act("pick-move")
    await page.locator('[data-action=pick-target][data-day="2"][data-slot=dinner]').click()
    assert await slot(14, "dinner").get_attribute("data-id") == ""
    assert await slot(16, "dinner").get_attribute("data-id") == "b"
    assert "Stampf" in await page.inner_text("#view-edit .leftover-warning")
    await act("plan-revert")
    await act("plan-cancel")
    assert await slot(16, "dinner").get_attribute("data-id") == "b"
    await act("plan-revert")
    await act("plan-confirm")
    assert await slot(14, "dinner").get_attribute("data-id") == "b"
    assert await page.locator(".leftover-warning:visible").count() == 0
    await act("plan-clear")
    await act("plan-confirm")
    assert await page.locator("#view-edit .wd-meal.none").count() == 14
    await act("plan-undo")
    assert await page.locator("#view-edit .wd-meal.none").count() == 11

    # Eine zwischenzeitliche Änderung vom zweiten Gerät darf nicht verschwinden.
    await act("plan-clear")
    await page.evaluate("""async () => {
        (await import('./js/state.js')).setSlot('2026-W51','friday','dinner','a');
    }""")
    await act("plan-confirm")
    assert await slot(18, "dinner").get_attribute("data-id") == "a"
    await slot(18, "dinner").click()
    await act("pick-revert")
    await page.locator(".ph-back").click()
    assert await slot(18, "dinner").get_attribute("data-id") == ""
    for width, height in [(1194, 834), (1024, 600), (834, 1194), (720, 900), (393, 852), (320, 640)]:
        await page.set_viewport_size(dict(width=width, height=height))
        await page.wait_for_timeout(200)
        assert not await page.evaluate("""() => [...document.querySelectorAll('#wkPage, #wkPage *')]
            .some(e => e.clientWidth && e.scrollWidth > e.clientWidth + 2)"""), width
        if width in (1194, 1024, 834):
            assert await page.evaluate("document.querySelector('#wkPage .wd:last-child').getBoundingClientRect().bottom <= innerHeight"), width
    assert not errors, errors


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        await check(browser)
        await browser.close()
    print("FEHLER: keine")


if __name__ == "__main__":
    asyncio.run(main())
