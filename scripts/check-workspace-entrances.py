"""Verify direct sign-in, assigned workspace entrances and saved ERP links in local Chrome."""
import re
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:5173"


def sign_in(page, path, email):
    page.goto(BASE + path)
    page.get_by_role("button", name=re.compile(re.escape(email), re.I)).click()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    sign_in(page, "/login", "superadmin@")
    expect(page).to_have_url(BASE + "/app/saas")
    expect(page.get_by_role("heading", name="School portfolio")).to_be_visible()
    page.goto(BASE + "/app/")
    expect(page).to_have_url(BASE + "/app/saas")
    rail = page.locator("aside")
    picker = rail.get_by_role("button", name="Switch workspace")
    picker.click()
    rail.get_by_role("button", name=re.compile("Finance & Online Fees")).click()
    expect(page).to_have_url(BASE + "/app/fees")
    page.goto(BASE + "/app")
    expect(page).to_have_url(BASE + "/app/fees")
    overview = rail.get_by_role("link", name="Overview", exact=True)
    expect(overview).to_be_visible()
    expect(rail.get_by_role("button", name="Overview", exact=True)).to_have_count(0)
    people = rail.get_by_role("button", name="People", exact=True)
    finance = rail.get_by_role("button", name="Finance & analytics", exact=True)
    flyout = rail.get_by_role("navigation", name="Related workspace modules")
    for compact in (False, True):
        if compact:
            rail.get_by_role("button", name="Collapse sidebar").click()
        people.hover()
        expect(flyout.get_by_role("link", name="Students & Admissions")).to_be_visible()
        expect(flyout.get_by_role("button")).to_have_count(0)
        finance.hover()
        expect(people).to_have_attribute("aria-expanded", "false")
        current = flyout.get_by_role("link", name="Fees & Online Payments")
        current.hover()
        expect(current).to_have_attribute("aria-current", "page")
        expect(page).to_have_url(BASE + "/app/fees")
        page.mouse.move(900, 500)
        expect(flyout).to_have_count(0)
    finance.focus()
    finance.press("Enter")
    expect(flyout.get_by_role("link").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(flyout).to_have_count(0)
    expect(finance).to_be_focused()
    page.close()

    school = browser.new_page()
    sign_in(school, "/login", "principal@")
    expect(school).to_have_url(BASE + "/panel/dashboard")
    expect(school.get_by_role("navigation", name="Breadcrumb")).to_contain_text("School Admin Panel")
    expect(school.locator("header.no-print").get_by_role("link", name="School website")).to_have_attribute("href", re.compile(r"^/sites/.+"))
    school.goto(BASE + "/app/students?from=school#roster")
    expect(school).to_have_url(BASE + "/panel/students?from=school#roster")
    expect(school.locator('main a[href^="/panel/students/"]').first).to_be_visible()
    school.goto(BASE + "/app/saas")
    expect(school.get_by_text("This module is unavailable in your workspace")).to_be_visible()
    expect(school).to_have_url(BASE + "/panel/saas")
    expect(school.get_by_role("heading", name="School portfolio")).to_have_count(0)
    school.close()

    family = browser.new_page()
    sign_in(family, "/panel/dashboard", "parent@")
    expect(family).to_have_url(BASE + "/panel/dashboard")
    expect(family.get_by_role("heading", name="Parent Panel", exact=True)).to_be_visible()
    expect(family.get_by_role("link", name="SaaS Admin", exact=True)).to_have_count(0)
    family.close()

    linked = browser.new_page()
    sign_in(linked, "/app/licenses?from=menu#windows-device-key", "superadmin@")
    expect(linked).to_have_url(BASE + "/app/licenses?from=menu#windows-device-key")
    expect(linked.get_by_role("heading", name="Windows biometric agent key")).to_be_visible()
    browser.close()
    print("Passed direct sign-in, platform and school entrances, selected workspace, and saved deep link.")
