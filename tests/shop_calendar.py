"""Kompakte Tagesauswahl, wochenübergreifender Einkauf und Terminkalender."""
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
            "recipes": [{"id": "a", "title": "Salat", "ingredients": ["2 Äpfel", "1 Gurke"]}],
            "weeks": {"2026-W51": {"monday": {"lunch": "a"}}},
        })
    return await route.fulfill(path=APP / url.path.lstrip("/"))


async def check(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    await page.route("**/*", local)
    await page.clock.install(time=datetime.datetime(2026, 12, 14, 10))
    await page.goto("http://localhost/index.html")
    await page.click("[data-action=sync-hint-later]")
    await page.click(".tab[data-view=shop]")
    summary = page.locator(".shop-days summary")
    assert "KW 51 · 14.–20. Dezember" in await summary.inner_text()
    assert not await page.is_visible(".sd-day")
    assert (await summary.bounding_box())["height"] <= 54
    await summary.click()
    assert await page.locator(".sd-day:visible").count() == 7
    await page.click("[data-action=shop-quick][data-q=mo-mi]")
    await page.click("[data-action=shop-week-next]")
    assert "Mo 14.12.–Mi 16.12." in await summary.inner_text()
    await page.click(".sd-day[data-date='2026-12-21']")
    assert "4 Tage in 2 Wochen" in await summary.inner_text()
    assert "Mo 21.12." in await page.inner_text(".sd-selection")
    await page.locator(".shop-item").first.click()
    assert await page.is_visible(".sd-day")
    await summary.click()
    await page.click("[data-action=shop-pane][data-p=extra]")
    await page.click("[data-action=shop-pane][data-p=meals]")
    assert not await page.is_visible(".sd-day")
    assert await page.locator(".shop-item.done").count() == 1
    await summary.click()
    await page.click("[data-action=shop-week-now]")
    await page.click("[data-action=shop-week-prev]")
    await page.click("[data-action=shop-quick][data-q=all]")
    assert "4 Tage in 2 Wochen" in await summary.inner_text()
    assert await page.locator(".shop-item.done").count() == 1
    await page.click("[data-action=shop-week-now]")
    await page.click("[data-action=shop-week-next]")
    await summary.click()
    await page.set_viewport_size({"width": 1194, "height": 834})
    await page.wait_for_selector(".sd-day.on")
    assert not await summary.is_visible()
    await page.click("[data-action=shop-week-next]")
    await page.click("[data-action=shop-quick][data-q=all]")
    await page.set_viewport_size({"width": 320, "height": 650})
    assert "KW 53" in await summary.inner_text() and "2027" in await summary.inner_text()
    await summary.click()
    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    await page.click(".tab[data-view=cal]")
    for width in (320, 393, 834, 1194):
        await page.set_viewport_size({"width": width, "height": 834})
        assert await page.locator(".cd-add:visible").count() == 7
        assert (await page.locator(".cal-week").bounding_box())["height"] < (180 if width > 980 else 490)
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    await page.set_viewport_size({"width": 393, "height": 834})
    await page.click(".cd-add[data-date='2026-12-15']")
    assert await page.input_value("#evDate") == "2026-12-15"
    title = "Weihnachtsgeschenkeeinkauf mit anschließendem Abendessen"
    await page.fill("#evTitle", title)
    await page.fill("#evTime", "13:45")
    await page.fill("#evEnd", "15:45")
    await page.click("[data-action=ev-save]")
    for width in (320, 393, 834, 1194):
        await page.set_viewport_size({"width": width, "height": 834})
        chip = page.locator(".chip-ev")
        assert title in await chip.inner_text()
        assert await chip.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        await page.click("[data-action=cal-mode][data-mode=month]")
        day = page.locator(".cm-cell[data-date='2026-12-15']")
        assert "1 Termin" in await day.get_attribute("aria-label")
        assert await day.locator(".dot").is_visible()
        await page.click(".cm-cell[data-date='2026-12-16']")
        assert "Keine Termine" in await page.inner_text(".agenda")
        await day.click()
        assert await day.get_attribute("aria-pressed") == "true"
        assert title in await page.inner_text(".agenda")
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await page.click("[data-action=cal-mode][data-mode=week]")
    assert not errors, errors


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 393, "height": 852}, service_workers="block")
        await check(page)
        await browser.close()
    print("FEHLER: keine")


if __name__ == "__main__":
    asyncio.run(main())
