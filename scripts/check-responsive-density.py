"""Measure public page width and panel density in Chrome at the default zoom."""
import json
import re
from time import sleep
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:5173"
OUT = Path(__file__).resolve().parents[1] / "output" / "qa" / "deep-audit"
SIZES = [(320, 680), (375, 812), (844, 390), (768, 1024), (1024, 768),
         (1440, 900), (1536, 750), (1920, 940), (2560, 1080)]

def check():
    OUT.mkdir(parents=True, exist_ok=True)
    sites = json.loads(urlopen(BASE + "/api/v1/public/websites").read())["websites"]
    routes = ["/", "/websites", "/downloads", "/demo-school", "/demo-school/teachers",
              "/demo-school/contact"] + ["/sites/" + site["slug"] for site in sites]
    measurements, errors = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(reduced_motion="reduce")
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        for width, height in SIZES:
            page.set_viewport_size({"width": width, "height": height})
            for route in routes:
                # Pace whole-site navigation against the normal shared API request budget.
                sleep(0.65)
                page.goto(BASE + route, wait_until="domcontentloaded")
                expect(page.locator("h1:visible").first, f"{route} at {width}px").to_be_visible()
                page.evaluate("document.fonts.ready")
                sizes = page.evaluate("""() => ({
                    document:document.documentElement.scrollWidth, viewport:document.documentElement.clientWidth,
                    content:Math.round(Math.max(0,...Array.from(document.querySelectorAll('.school-site-width')).map(x=>x.getBoundingClientRect().width)))})""")
                assert sizes["document"] <= sizes["viewport"] + 1, (width, route, sizes)
                if width >= 1920:
                    assert sizes["content"] >= 1690, (width, route, sizes)
                measurements.append(dict(route=route, width=width, **sizes))
                if width == 1920 and route == "/demo-school":
                    page.screenshot(path=OUT / "desktop-website.png")
        page.close()
        for email, role in [("principal@", "school"), ("superadmin@", "saas")]:
            page = browser.new_page(viewport={"width":1536,"height":750}, reduced_motion="reduce")
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.goto(BASE + "/app/dashboard")
            page.get_by_role("button", name=re.compile(re.escape(email), re.I)).click()
            expect(page.locator(".overview-stat")).to_have_count(6)
            for width, height in SIZES:
                page.set_viewport_size({"width":width,"height":height})
                sizes = page.locator(".overview-stat").evaluate_all("""els=>({
                    rows:new Set(els.map(e=>Math.round(e.getBoundingClientRect().top))).size,
                    cardHeight:Math.round(Math.max(...els.map(e=>e.getBoundingClientRect().height))),
                    chartTop:Math.round(document.querySelector('.overview-charts').getBoundingClientRect().top),
                    overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth})""")
                assert sizes["overflow"] <= 1, (width, role, sizes)
                if width >= 1440:
                    assert sizes["rows"] == 1 and sizes["cardHeight"] <= 120 and sizes["chartTop"] < 380, (width, role, sizes)
                measurements.append(dict(route=role, width=width, **sizes))
                if width == 1536 or (width == 375 and role == "school"):
                    page.screenshot(path=OUT / (role+"-overview-"+str(width)+".png"))
            page.close()
        browser.close()
    assert not errors, errors
    (OUT / "responsive-measurements.json").write_text(json.dumps(measurements, indent=2))
    print(f"Passed {len(measurements)} page and viewport combinations.")
    print([m for m in measurements if m["width"] == 1536 and "cardHeight" in m])

if __name__ == "__main__":
    check()
