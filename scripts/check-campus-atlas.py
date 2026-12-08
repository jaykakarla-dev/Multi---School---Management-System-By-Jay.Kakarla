"""Check the local installer, portal sign-in, combobox, gallery and fleet map."""
import argparse
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:5173"

def check(output=None):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        def capture(filename):
            if output:
                page.screenshot(path=output / filename)
        for width, height in [(320,680),(375,812),(844,390),(768,1024),(1024,768),(1440,900)]:
            page.set_viewport_size({"width":width,"height":height})
            for step in ["","/database","/school","/license","/developer-key","/complete"]:
                page.goto(BASE+"/install"+step)
                expect(page.locator(".setup-panel h1")).to_be_visible()
                expect(page.locator("[aria-current=step]")).to_have_count(1)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,step)
                if not step:
                    expect(page.get_by_text("6 of 6 checks passed")).to_be_visible()
                    if width in (375,1440):
                        capture("campus-atlas-installer-"+str(width)+".png")
                if step=="/complete":
                    expect(page.get_by_role("button",name="Activate & Seal Production Installation")).to_be_disabled()
            print("Six installer steps",width,height,flush=True)
        page.goto(BASE+"/install/database")
        page.get_by_role("button",name="Test MariaDB Connection").click()
        expect(page.get_by_role("status")).to_contain_text("tables")
        page.goto(BASE+"/install/school")
        dropdown=page.get_by_role("combobox")
        dropdown.fill("montessori")
        page.keyboard.press("Enter")
        expect(dropdown).to_have_value("Discovery House Montessori")
        page.goto(BASE+"/downloads")
        page.get_by_role("combobox").fill("discovery")
        page.get_by_role("option").first.click()
        expect(page).to_have_url(BASE+"/sites/discovery-house/downloads")
        sites=page.request.get(BASE+"/api/v1/public/websites").json()["websites"]
        for route in ["/login","/demo-school/login","/demo-school/login/"]+["/sites/"+s["slug"]+"/login" for s in sites]:
            page.goto(BASE+route)
            expect(page.get_by_role("navigation",name="Breadcrumb",exact=True)).to_have_count(1)
            if route.startswith("/demo-school/"):
                expect(page.locator(".login-form")).to_contain_text("Use your Horizon")
            expect(page.get_by_label("Email Address",exact=True)).to_have_value("")
            expect(page.get_by_label("Password",exact=True)).to_have_value("")
            page.get_by_role("button",name="Show password").click()
            expect(page.locator("#login-password")).to_have_attribute("type","text")
            if route=="/login":
                capture("campus-atlas-login.png")
            if route.startswith("/sites/"):
                expect(page.locator("meta[name=robots]")).to_have_attribute("content","noindex")
            print("Sign-in",route,flush=True)
        page.goto(BASE+"/demo-school/gallery")
        page.get_by_role("button",name=re.compile("Main Academic Block")).first.click()
        dialog=page.get_by_role("dialog")
        expect(dialog).to_be_visible()
        page.keyboard.press("ArrowRight")
        expect(dialog).to_contain_text("Cushioned Adventure")
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        page.goto(BASE+"/install")
        page.evaluate("localStorage.setItem('ms_erp_theme','dark')")
        page.reload()
        expect(page.locator(".erp-entry")).to_have_attribute("data-theme","dark")
        expect(page.get_by_text("6 of 6 checks passed")).to_be_visible()
        capture("campus-atlas-install-dark.png")
        page.goto(BASE+"/app/transport")
        page.get_by_role("button",name=re.compile("Super Admin.*superadmin@",re.I)).click()
        expect(page.get_by_role("heading",name=re.compile("Transport")) .first).to_be_visible()
        # Inspect the configured map target without transmitting school coordinates during QA.
        page.route("https://www.openstreetmap.org/**",lambda r:r.fulfill(status=200,body="Map provider test response"))
        page.get_by_role("button",name="View street map").first.click()
        expect(page.locator("iframe[title^='Street map']")).to_have_attribute("src",re.compile(r"export/embed.*marker="))
        page.get_by_role("button",name="Close map").click()
        expect(page.locator("iframe[title^='Street map']")).to_have_count(0)
        assert not errors,errors
        browser.close()

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--screenshots",type=Path)
    check(parser.parse_args().screenshots)
