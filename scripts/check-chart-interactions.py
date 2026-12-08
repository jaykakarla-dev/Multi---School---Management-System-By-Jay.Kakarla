"""Exercise chart segments, legends, summaries and school cards with mouse, keyboard and touch."""
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE="http://127.0.0.1:5173"

def sign_in(page):
    page.goto(BASE+"/app/dashboard")
    page.get_by_role("button",name=re.compile("Super Admin.*superadmin@",re.I)).click()
    expect(page.get_by_role("heading",name="Attendance by Class")).to_be_visible()

def inside_viewport(tooltip):
    assert tooltip.evaluate("(el)=>{const r=el.getBoundingClientRect();return r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight}"),"Tooltip extends outside viewport"

def point_at_stroke(segment):
    segment.scroll_into_view_if_needed()
    return segment.evaluate("""s=>{let p=s.getPointAtLength(s.getTotalLength()/2).matrixTransform(s.getScreenCTM());
        return {x:p.x,y:p.y,hit:document.elementFromPoint(p.x,p.y)===s}}""")

def inspect(page,target,touch=False):
    tip=page.get_by_role("tooltip")
    if touch:target.tap()
    else:target.hover()
    expect(tip).to_be_visible()
    expect(tip).to_contain_text(target.get_attribute("data-chart-label"))
    expect(tip).to_contain_text(target.get_attribute("data-chart-detail"))
    inside_viewport(tip)
    page.keyboard.press("Escape")
    expect(tip).to_have_count(0)

def check():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome")
        desktop=browser.new_context(viewport={"width":1440,"height":900},reduced_motion="reduce")
        page=desktop.new_page()
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        sign_in(page)
        inspect(page,page.locator("[data-chart-label='Total Students']"))
        inspect(page,page.locator(".class-chart-row").first)
        fee=page.locator("[data-chart-group='Fee collection']")
        inspect(page,fee.locator("circle[data-chart-label='Fee collection']"))
        summary=fee.locator(".metric-summary")
        summary.focus()
        expect(summary).to_have_css("outline-style","none")
        page.keyboard.press("Escape")
        ring=fee.locator(".metric-ring")
        assert ring.evaluate("""e=>{
            const b=e.getBoundingClientRect(), cx=b.x+b.width/2, cy=b.y+b.height/2, radius=b.width*.34;
            return [...e.querySelectorAll('.metric-center > *')].every(label=>{
                const r=label.getBoundingClientRect();
                return [r.left,r.right].every(x=>[r.top,r.bottom].every(y=>Math.hypot(x-cx,y-cy)<=radius+1));
            });
        }"""), "Fee chart caption or percentage crosses the inner edge"
        page.get_by_role("heading",name="Fee Collection Progress").click()
        output=Path(__file__).resolve().parents[1]/"output"/"qa"/"deep-audit"
        output.mkdir(parents=True,exist_ok=True)
        fee.screenshot(path=output/"fee-collection.png")
        for row in fee.locator(".metric-legend button").all():
            inspect(page,row)
        # A deterministic four-segment response also covers narrow arcs and a genuinely empty day.
        def fixture(route):
            response=route.fetch()
            data=response.json()
            data["classDistribution"] = [{"class_name": "Unmarked class", "count": 1, "marks": 0, "presentPct": None}]
            data["attendanceMix"]=[{"person_type":"student","status":status,"dayCount":value,"weekCount":value+1}
                for status,value in [("present",95),("absent",2),("late",2),("excused",1)]]
            route.fulfill(response=response,json=data)
        page.route("**/api/v1/dashboard/advanced",fixture)
        page.reload()
        donut=page.locator("[data-chart-group='Attendance by status']")
        unmarked = page.locator(".class-chart-row", has_text="Unmarked class")
        expect(unmarked).to_contain_text("No marks")
        expect(unmarked.locator(".h-full")).to_have_count(0)
        inspect(page, unmarked)
        expect(donut.locator(".metric-arc")).to_have_count(4)
        tip=page.get_by_role("tooltip")
        for arc in donut.locator(".metric-arc").all():
            xy=point_at_stroke(arc)
            assert xy["hit"],arc.get_attribute("aria-label")
            page.mouse.move(xy["x"],xy["y"])
            expect(tip).to_contain_text(arc.get_attribute("data-chart-detail"))
            expect(donut.locator(".metric-legend [data-inspected=true]")).to_have_text(re.compile(re.escape(arc.get_attribute("data-chart-label"))))
            inside_viewport(tip)
        page.keyboard.press("Escape")
        expect(tip).to_have_count(0)
        late=donut.locator(".metric-legend [data-chart-label='Late']")
        late.focus()
        expect(tip).to_contain_text("2 of 100")
        page.keyboard.press("Escape")
        page.get_by_role("combobox",name="Attendance Range").fill("last")
        expect(page.get_by_role("option",name="Last 7 days")).to_be_visible()
        page.get_by_role("combobox",name="Attendance Range").press("Enter")
        expect(late).to_have_attribute("data-chart-detail",re.compile("Last 7 days"))
        late.focus()
        expect(tip).to_contain_text("3 of 104")
        expect(tip).to_contain_text("Last 7 days")
        page.get_by_role("button",name="Staff",exact=True).click()
        expect(donut.locator(".metric-arc")).to_have_count(0)
        expect(donut).to_contain_text("No records")
        expect(donut.locator("button,[tabindex]")).to_have_count(0)
        donut.hover()
        expect(tip).to_have_count(0)
        page.goto(BASE+"/app/transport")
        pin=page.locator("svg g[data-chart-label]").first
        pin.focus()
        expect(tip).to_contain_text("km/h")
        page.goto(BASE+"/app/fees")
        inspect(page,page.locator("[data-chart-label='Total billed']"))
        page.get_by_role("button",name="Toggle theme").click()
        billed=page.locator("[data-chart-label='Total billed']")
        billed.focus()
        expect(tip).to_have_attribute("data-dark","true")
        page.keyboard.press("Escape")
        page.goto(BASE+"/sites/little-minds")
        public=page.locator("[data-chart-label]").first
        expect(public).to_be_visible()
        inspect(page,public)
        page.goto(BASE+"/demo-school/about")
        card=page.get_by_role("link",name=re.compile("Qualified Teachers"))
        card.hover()
        expect(card.locator("h3")).to_have_css("text-decoration-line","underline")
        card.click()
        expect(page).to_have_url(BASE+"/demo-school/teachers")
        mobile=browser.new_context(viewport={"width":360,"height":760},has_touch=True,is_mobile=True,reduced_motion="reduce",storage_state=desktop.storage_state())
        phone=mobile.new_page()
        phone.goto(BASE+"/app/dashboard")
        inspect(phone,phone.locator("[data-chart-group='Fee collection'] .metric-legend button").first,touch=True)
        row=phone.locator(".class-chart-row").first
        row.tap()
        expect(phone.get_by_role("tooltip")).to_be_visible()
        phone.get_by_role("heading",name="Attendance by Class").tap()
        expect(phone.get_by_role("tooltip")).to_have_count(0)
        assert not errors,errors
        browser.close()
        print("Passed chart values, actual arc hit targets, period changes, no-data state, public links, keyboard dismissal and phone taps.")

if __name__=="__main__":
    check()
