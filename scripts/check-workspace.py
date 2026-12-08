"""Exercise the workspace shell against the local ERP demo using Playwright and Chrome."""
import csv
import json
import shutil
import subprocess
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def check_workspace(base):
    if urlparse(base).hostname not in {"127.0.0.1", "localhost", "::1"}:
        raise ValueError("Select a local ERP session for this check")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/app/licenses?from=menu")
        page.get_by_role("button", name=re.compile("Super Admin.*superadmin@", re.I)).click()
        expect(page).to_have_url(base + "/app/licenses?from=menu")

        rail = page.locator("aside")
        toolbar = page.locator(".erp-shell header.no-print").first
        main = page.get_by_role("main", name="Workspace content")
        picker = rail.get_by_role("button", name="Switch workspace")
        picker.click()
        expect(picker).to_have_attribute("aria-expanded", "true")
        rail.get_by_role("button", name="Collapse sidebar").click()
        expect(picker).to_have_attribute("aria-expanded", "false")
        expect(rail.locator("[data-workspace-options]")).to_have_count(0)
        picker.click()
        expect(rail.get_by_role("button", name="Collapse sidebar")).to_be_visible()
        expect(rail.locator("[data-workspace-options]")).to_be_visible()
        page.keyboard.press("Escape")

        def verify_frame(dialog):
            expect(dialog).to_be_visible()
            box, header, sidebar = dialog.bounding_box(), toolbar.bounding_box(), rail.bounding_box()
            assert box["y"] >= header["y"] + header["height"] - 1, "Overlay covered the toolbar"
            assert box["x"] >= sidebar["x"] + sidebar["width"] - 1, "Overlay covered the sidebar"

        page.get_by_role("button", name="Generate 16-Digit User Key").click()
        verify_frame(page.get_by_role("dialog", name=re.compile("Generate Encrypted")))
        page.get_by_role("button", name="Close detail view").click()
        expect(page.get_by_role("dialog", name=re.compile("Generate Encrypted"))).to_have_count(0)
        page.get_by_role("button", name="Print Preview", exact=True).click()
        verify_frame(page.get_by_role("dialog", name=re.compile("Print Preview")))
        expect(page.locator(".print-sheet-paper header").get_by_text("Campus Atlas • Multi-School ERP", exact=True)).to_be_visible()
        page.get_by_role("button", name="Close print preview").click()

        page.goto(base + "/app/students")
        main.get_by_role("button", name="Download Preview", exact=True).click()
        preview = page.get_by_role("dialog", name="Download Preview", exact=True)
        with page.expect_download() as pdf:
            preview.get_by_role("button", name="Download PDF", exact=True).click()
        assert pdf.value.path().read_bytes().startswith(b"%PDF-"), "Invalid roster PDF"
        if pdfinfo := shutil.which("pdfinfo"):
            info = subprocess.run([pdfinfo, str(pdf.value.path())], capture_output=True, text=True, check=True).stdout
            assert re.search(r"^Pages:\s+[1-9]\d*", info, re.M)
            assert re.search(r"^Title:\s+student roster", info, re.I | re.M)
        with page.expect_download() as csv_file:
            preview.get_by_role("button", name="Save CSV", exact=True).click()
        assert csv_file.value.suggested_filename.endswith(".csv")
        with csv_file.value.path().open(encoding="utf-8-sig", newline="") as file:
            rows = list(csv.reader(file))
        assert rows[0][0] == "Student" and len(rows) > 1
        assert all(len(row) == len(rows[0]) for row in rows)
        main.locator('a[href^="/app/students/"]').first.click()
        trail = page.get_by_role("navigation", name="Breadcrumb", exact=True)
        expect(trail.locator("[aria-current=page]")).to_have_text(re.compile(r"^Student #\d+$"))
        trail.get_by_role("link", name="Students & Admissions").click()
        expect(page).to_have_url(base + "/app/students")
        page.goto(base + "/app/install/database")
        expect(trail).to_have_count(1)
        expect(trail.locator("[aria-current=page]")).to_have_text("Database")
        trail.get_by_role("link", name="Installation", exact=True).click()
        expect(page).to_have_url(base + "/app/install")
        rail.get_by_role("link", name="Overview", exact=True).click()
        expect(main.get_by_role("heading", name="Attendance by Class")).to_be_visible()
        page.wait_for_function("document.querySelector('main.erp-page-scroll').scrollHeight > document.querySelector('main.erp-page-scroll').clientHeight + 50")
        before = rail.bounding_box(), toolbar.bounding_box()
        main.hover(position={"x": 50, "y": 150})
        page.mouse.wheel(0, 1200)
        page.wait_for_function("document.querySelector('main.erp-page-scroll').scrollTop > 50")
        expect(toolbar).to_have_attribute("data-hidden","true")
        assert before[0] == rail.bounding_box(), "Page scrolling moved the sidebar"
        page.mouse.wheel(0,-1200)
        expect(toolbar).to_have_attribute("data-hidden","false")
        assert page.evaluate("window.scrollY") == 0

        rail.get_by_role("button",name="Platform administration",exact=True).hover()
        rail.get_by_role("link", name="Settings", exact=True).click()
        expect(main.get_by_role("heading", name="Settings")).to_be_visible()
        shell = page.locator(".erp-shell")
        expect(shell).to_have_attribute("data-theme", "light")
        expect(main.get_by_label("light accent color")).to_have_value("#08785b")
        main.get_by_role("button", name="Dark", exact=True).click()
        expect(shell).to_have_attribute("data-theme", "dark")
        expect(main.get_by_label("dark accent color")).to_have_value("#b94353")
        main.get_by_label("dark accent color").fill("#825300")
        page.reload()
        expect(main.get_by_label("dark accent color")).to_have_value("#825300")
        expect(shell).to_have_attribute("data-theme", "dark")
        main.get_by_role("button", name="Restore default colors").click()
        expect(main.get_by_label("dark accent color")).to_have_value("#b94353")
        main.get_by_role("button", name="Use device setting").click()
        page.emulate_media(color_scheme="dark")
        expect(shell).to_have_attribute("data-theme","dark")
        page.emulate_media(color_scheme="light")
        expect(shell).to_have_attribute("data-theme","light")
        main.get_by_role("button", name="Light", exact=True).click()

        page.set_viewport_size({"width": 375, "height": 812})
        page.get_by_role("button", name="Open menu", exact=True).click()
        mobile = page.get_by_role("dialog", name="Workspace navigation")
        expect(mobile).to_be_visible()
        mobile.get_by_role("link", name=re.compile("Developer Keys")).click()
        expect(mobile).to_have_count(0)
        page.get_by_role("button", name="Generate 16-Digit User Key").click()
        dialog = page.get_by_role("dialog", name=re.compile("Generate Encrypted"))
        expect(dialog).to_be_visible()
        assert dialog.bounding_box()["y"] >= toolbar.bounding_box()["height"] - 1
        page.get_by_role("button", name="Close detail view").click()
        page.keyboard.press("Control+k")
        search = page.get_by_role("dialog", name="Quick Module Search")
        search.get_by_role("textbox").fill("settings")
        search.get_by_role("button", name=re.compile("Settings")).click()
        expect(main.get_by_role("heading", name="Settings")).to_be_visible()

        page.get_by_role("button", name="Open menu", exact=True).click()
        mobile.get_by_role("button", name=re.compile("sign out", re.I)).click()
        expect(page).to_have_url(base + "/login")
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    state = json.loads((ROOT / ".runtime-ports.json").read_text(encoding="utf-8-sig"))
    check_workspace(state["liveUrl"])
    print("Passed desktop and mobile workspace checks")
