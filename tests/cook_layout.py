"""Rezeptkopf und Kochaktionen auch bei Umbruch und laufendem Timer prüfen."""
import asyncio
import datetime
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright

APP = Path(os.environ.get("APP_DIR", Path(__file__).resolve().parents[1]))
TITLE = "Milde Kartoffelkarottencremesuppe mit gerösteten Weißbrotwürfeln"


async def local(route):
    url = urlparse(route.request.url)
    if url.hostname != "localhost":
        return await route.abort()
    if url.path == "/plan.json":
        return await route.fulfill(json={
            "updated": "2026-12-14",
            "recipes": [{
                "id": "suppe", "title": TITLE, "category": "mittag", "servings": 3, "prepTime": 30,
                "ingredients": [{"name": "Kartoffeln", "amount": 100, "unit": "g"}],
                "steps": ["Kochen und 5 Min. ziehen lassen."],
            }],
            "weekPlan": {"monday": {"lunch": "suppe"}},
        })
    return await route.fulfill(path=APP / url.path.lstrip("/"))


async def check_layout(page, width, height):
    await page.set_viewport_size({"width": width, "height": height})
    # Die Navigation wechselt ggf. die Zeilenanzahl. ResizeObserver abwarten.
    await page.wait_for_function("""() =>
        document.querySelector('.cook-head').getBoundingClientRect().top >=
        document.querySelector('.topbar').getBoundingClientRect().bottom - 1
    """)
    issues = await page.evaluate("""() => {
        const issues = [];
        const head = document.querySelector('.cook-head');
        for (const selector of ['.cook-head', '.cook-title h2', '.cook-body', '.cook-col']) {
            for (const el of document.querySelectorAll(selector)) {
                if (el.scrollWidth > el.clientWidth + 1) issues.push(selector + ' zu breit');
            }
        }
        const buttons = head.querySelectorAll('button');
        if (buttons.length !== 5) issues.push('Aktion fehlt');
        for (const b of buttons) {
            const r = b.getBoundingClientRect();
            if (!b.innerText.trim() && !b.getAttribute('aria-label')) issues.push(b.dataset.action + ' ohne Namen');
            if (r.height < 44 || r.width < 44 ||
                !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) {
                issues.push(b.dataset.action + ' verdeckt oder zu klein');
            }
        }
        return issues;
    }""")
    assert not issues, (width, height, issues)


async def check(browser, hour):
    page = await browser.new_page(viewport={"width": 834, "height": 1194}, service_workers="block",
                                  reduced_motion="reduce")
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    await page.route("**/*", local)
    await page.clock.set_fixed_time(datetime.datetime(2026, 12, 14, hour))
    await page.goto("http://localhost/index.html")
    await page.locator("[data-action=sync-hint-later]").click()
    await page.locator(".meal-hero.lunch[data-action=cook]").click()
    assert await page.locator("html.theme-dark").count() == (hour == 22)
    assert await page.locator(".cook-title h2").inner_text() == TITLE
    for dims in [(834, 1194), (701, 900), (1023, 760), (1024, 600), (1194, 834), (1366, 768),
                 (844, 390), (667, 375), (320, 568), (393, 852)]:
        await check_layout(page, *dims)

    await page.locator("#cook [data-f='2']").click()
    assert await page.locator("#cook [data-f='2']").get_attribute("aria-pressed") == "true"
    assert "200 g" in await page.locator("#ingList").inner_text()
    await page.locator("#cook .ing").click()
    await page.locator("[data-action=cook-reset]").click()
    assert await page.locator("#cook .ing").get_attribute("aria-pressed") == "false"
    await page.locator(".time-link").click()
    await page.locator("#timerBtn.running").wait_for()
    assert await page.locator("#stepList .step").get_attribute("aria-pressed") == "false"
    await check_layout(page, 393, 852)
    await page.locator("#stepList .step .num").click()
    await page.locator("#stepFinish .btn").wait_for()
    await check_layout(page, 320, 568)
    await page.locator("#cookDoneBtn").click()
    assert await page.locator("#cookDoneBtn").get_attribute("aria-pressed") == "true"
    await check_layout(page, 701, 768)
    await page.locator("[data-action=cook-close]").click()
    await page.locator("#cook").wait_for(state="hidden")
    assert await page.locator("#timerBtn.running").is_visible()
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
