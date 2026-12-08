"""Read-only browser checks for workspace navigation, record actions and panel identities."""
import argparse
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:5173"


def login(page, email, path):
    page.goto(BASE + path)
    page.get_by_role("button", name=re.compile(re.escape(email), re.I)).click()


def check(screenshots):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        errors, failed = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: failed.append((r.status, r.url.split("?")[0]))
                if "/api/v1/" in r.url and r.status >= 400 else None)
        login(page, "superadmin@", "/app/dashboard")
        main = page.get_by_role("main", name="Workspace content")
        rail = page.locator("aside")
        expect(main.get_by_role("heading", name="Attendance by Class")).to_be_visible()
        nav = rail.get_by_role("navigation", name="Workspace modules", exact=True)
        urls = set(nav.locator("a").evaluate_all("(a)=>a.map(el=>el.pathname)"))
        for group in nav.get_by_role("button").all():
            group.hover()
            menus = nav.get_by_role("navigation", name="Related workspace modules")
            expect(menus).to_be_visible()
            urls.update(menus.locator("a").evaluate_all("(a)=>a.map(el=>el.pathname)"))
        assert len(urls) >= 22, urls
        if screenshots:
            screenshots.mkdir(parents=True, exist_ok=True)
            nav.get_by_role("button", name="People", exact=True).hover()
            page.screenshot(path=screenshots / "desktop-navigation.png")

        details = set()
        for url in sorted(urls):
            page.goto(BASE + url)
            expect(main.locator("h1,h2").first).to_be_visible()
            expect(main.get_by_text("This module is unavailable in your workspace")).to_have_count(0)
            # Detail links may arrive after the page heading while records load.
            if url.rsplit("/", 1)[-1] in {"students","roles","reports","schools","users","websites","exams","transport","fees"}:
                page.wait_for_load_state("networkidle")
                for href in main.locator("a").evaluate_all("(links)=>links.map(a=>a.pathname)"):
                    if re.fullmatch(r"/app/[a-z-]+/\d+", href):
                        if not any(p.rsplit("/",1)[0] == href.rsplit("/",1)[0] for p in details):
                            details.add(href)
            assert main.locator(".atlas-icon-action").evaluate_all(
                "(els)=>els.every(el=>el.getAttribute('aria-label')?.trim() && el.querySelector('svg') && !el.textContent.trim())"
            ), url
        assert any("/students/" in url for url in details), details
        for url in sorted(details):
            page.goto(BASE + url)
            expect(main.locator("h1,h2").first).to_be_visible()
            expect(main.locator(".atlas-icon-action").first).to_be_visible()
        page.goto(BASE + "/app/students")
        roster = main.get_by_role("button", name="Enroll Student", exact=True)
        roster.focus()
        expect(page.locator(".atlas-action-hint")).to_have_text("Enroll Student")
        page.keyboard.press("Escape")
        expect(page.locator(".atlas-action-hint")).to_have_count(0)
        if screenshots:
            page.screenshot(path=screenshots / "roster-actions.png")
        for width in (360, 768, 1024):
            page.set_viewport_size({"width": width, "height": 820})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
            if width < 1024:
                page.get_by_role("button", name="Open menu").click()
                drawer = page.get_by_role("dialog", name="Workspace navigation")
                people = drawer.get_by_role("button", name="People", exact=True)
                expect(people).to_have_attribute("aria-expanded","true")
                drawer.get_by_role("button", name="Academics", exact=True).click()
                expect(people).to_have_attribute("aria-expanded","false")
                expect(drawer.get_by_role("link", name="Exams & Certificates")).to_be_visible()
                if screenshots and width == 360:
                    page.screenshot(path=screenshots / "phone-navigation.png")
                page.keyboard.press("Escape")
        assert not errors, errors
        assert not failed, failed
        for email, heading in [("driver@","Driver Panel"),("rohan.teacher@","Teacher Panel"),("finance@","Staff Panel")]:
            panel = browser.new_page()
            login(panel, email, "/app/dashboard")
            expect(panel).to_have_url(BASE + "/panel/dashboard")
            expect(panel.get_by_role("heading", name=heading, exact=True)).to_be_visible()
            assert not panel.locator('main a[href^="/app/"]').count()
            panel.close()
        browser.close()
        print(f"Passed {len(urls)} index pages, {len(details)} detail pages, icon controls, responsive navigation and three role panels.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    check(parser.parse_args().screenshots)
