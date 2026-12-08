"""Verify the public school profiles, app catalog and search results on a local ERP."""
import json
from urllib.request import urlopen
from xml.etree import ElementTree
from playwright.sync_api import expect, sync_playwright


def check(base="http://localhost:5173"):
    def get(path):
        return urlopen(base + path, timeout=12).read()

    sites = json.loads(get("/api/v1/public/websites"))["websites"]
    sitemap = ElementTree.fromstring(get("/sitemap.xml"))
    indexed = {node.text for node in sitemap.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
    assert b"/sitemap.xml" in get("/robots.txt")
    with sync_playwright() as api:
        browser = api.chromium.launch(channel="chrome")
        page = browser.new_page(reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        for width in [375, 1440]:
            page.set_viewport_size({"width":width, "height":850})
            page.goto(base + "/demo-school/teachers")
            cards = page.locator("a.depth-card")
            expect(cards).to_have_count(6)
            for index in range(6):
                name = cards.nth(index).locator("h2").inner_text()
                cards.nth(index).click()
                expect(page.get_by_role("heading",name=name,exact=True)).to_be_visible()
                expect(page.locator("header")).to_be_visible()
                expect(page.get_by_role("img",name="Illustrated portrait of "+name)).to_be_visible()
                if index == 0:
                    page.get_by_role("link",name="Request a consultation").click()
                    expect(page.locator('input[value^="Consultation"]')).to_have_value("Consultation with "+name)
                    page.go_back()
                page.go_back()
            for site in sites:
                path = "/sites/" + site["slug"] + "/downloads"
                assert base+path in indexed
                page.goto(base+"/downloads")
                page.get_by_role("combobox",name="School website",exact=True).fill(site["name"])
                page.get_by_role("option",name=site["school_name"]+" · "+site["name"],exact=True).click()
                expect(page).to_have_url(base+path)
                expect(page.get_by_role("heading",name="School app downloads")).to_be_visible()
                expect(page.locator("header")).to_be_visible()
                expect(page.locator("a[download]")).to_have_count(4)
                expect(page.locator('a[href^="multischool-"]')).to_have_count(3)
                assert all(site["slug"] in a for a in page.locator('a[href^="multischool-"]').evaluate_all("a=>a.map(x=>decodeURIComponent(x.href))"))
                expect(page.locator('link[rel="canonical"]')).to_have_attribute("href",base+path)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                raw = get(path).decode()
                assert 'property="og:title"' in raw and site["school_name"] in raw
            missing = page.goto(base+"/sites/"+sites[0]["slug"]+"/unlisted-page-qa")
            assert missing.status == 404
            expect(page.get_by_role("heading",name="Page unavailable")).to_be_visible()
        assert not errors, errors
        browser.close()
    print(f"Passed 6 faculty profiles and {len(sites)} branded school download pages at phone and desktop widths, plus server metadata and sitemap checks.")


if __name__ == "__main__":
    check()
