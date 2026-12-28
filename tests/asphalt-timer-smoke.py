"""Run timer edge-case checks through the real SII Games iframe.
Use SII_URL, CHROMIUM_PATH; defaults to localhost:8820.
"""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

URL=os.getenv("SII_URL","http://127.0.0.1:8820").rstrip("/")
OPTS={"executable_path":os.getenv("CHROMIUM_PATH"),"args":["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}
if URL.startswith("https:"):
    u=urlsplit(os.getenv("https_proxy") or os.getenv("HTTPS_PROXY") or "")
    if u.netloc: OPTS["proxy"]={"server":u.scheme+"://"+u.netloc}

with sync_playwright() as w:
    browser=w.chromium.launch(**OPTS)
    for width,height,touch in [(1440,960,False),(390,844,True),(320,640,True),(844,390,True)]:
        ctx=browser.new_context(viewport={"width":width,"height":height},has_touch=touch,is_mobile=touch,reduced_motion="reduce",ignore_https_errors=True)
        # Preserve the existing publisher's ad policy; tests never interact with ad content.
        ctx.route("**/*",lambda r:r.abort() if any(d in r.request.url for d in ("googlesyndication.com","doubleclick.net","google-analytics.com")) else r.continue_())
        ctx.add_init_script("""try{ localStorage.setItem('sii_asphalt_trials_best_v1','31.23'); localStorage.setItem('sii_asphalt_trials_best_v1_quarry','32.1'); localStorage.setItem('sii_asphalt_trials_best_v1_coast','37.25'); localStorage.setItem('sii_asphalt_trials_best_v1_quarry_laps_5','79.12'); }catch{}""")
        p=ctx.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
        p.goto(URL+"/",wait_until="domcontentloaded")
        card=p.locator("#card-asphalt-trials"); (card.tap if touch else card.click)()
        f=p.frame_locator("#game-frame")
        elapsed=f.locator("#elapsed")
        def act(sel):
            l=f.locator(sel);(l.tap if touch else l.click)()
        def hold(action,key,ms):
            if touch:
                r=f.locator(f"[data-action={action}]").bounding_box()
                assert r and r["width"]>=44 and r["height"]>=44,(action,r)
                c=ctx.new_cdp_session(p)
                c.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":r["x"]+r["width"]/2,"y":r["y"]+r["height"]/2,"id":1}]})
                if ms:p.wait_for_timeout(ms)
                c.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
                c.detach()
            else:
                p.keyboard.down(key)
                if ms:p.wait_for_timeout(ms)
                p.keyboard.up(key)
        def armed():
            p.wait_for_timeout(550)
            expect(elapsed).to_have_text("00:00.00")
            expect(f.locator("#speed")).to_have_text("0")
        def running():
            expect(elapsed).not_to_have_text("00:00.00",timeout=4000)
            v=elapsed.inner_text()
            p.wait_for_timeout(450)
            assert elapsed.inner_text()!=v,(width,v)
        expect(f.locator("#map-select")).to_be_visible()
        expect(f.locator("#map-select option")).to_have_count(3)
        expect(f.locator("#lap-select")).to_have_value("2")
        expect(f.locator("#lap-select option")).to_have_count(10)
        expect(f.locator("#lap")).to_have_text("1 / 2")
        f.locator("#map-select").select_option("forest")
        act("#primary");expect(f.locator("#overlay")).to_be_hidden();armed()
        expect(f.locator("#best")).to_have_text("00:31.23")
        hold("left","ArrowLeft",300);armed()
        hold("handbrake","Space",300);armed()
        act("#pause");expect(f.locator("#primary")).to_contain_text("Resume")
        act("#primary");armed()
        # A momentary brake press must arm the timer without a long hold.
        hold("brake","ArrowDown",0);running()
        act("#pause")
        v=elapsed.inner_text();p.wait_for_timeout(500);expect(elapsed).to_have_text(v)
        act("#primary");running()
        act("#pause");act("#restart");armed()
        hold("throttle","ArrowUp",0);running()
        act("#pause");act("#restart");armed()
        hold("throttle","ArrowUp",700);running();assert int(f.locator("#speed").inner_text())>0
        # Switch maps from pause and verify each starts fresh; legacy and per-map records stay independent.
        for map_id,best in [("quarry","00:32.10"),("coast","00:37.25"),("forest","00:31.23")]:
            act("#pause");act("#choose-map")
            f.locator("#map-select").select_option(map_id)
            act("#primary");expect(f.locator("#overlay")).to_be_hidden();armed()
            expect(f.locator("#best")).to_have_text(best)
            hold("throttle","ArrowUp",400);running()
        act("#pause");act("#choose-map")
        f.locator("#map-select").select_option("quarry")
        f.locator("#lap-select").select_option("5")
        expect(f.locator("#lap")).to_have_text("1 / 5")
        expect(f.locator("#best")).to_have_text("01:19.12")
        expect(f.locator("#menu-copy")).to_contain_text("5 laps")
        expect(f.locator("#medals span").first).to_have_text("≤ 98 s")
        act("#primary");armed()
        expect(f.locator("#lap-select")).to_be_hidden()
        hold("throttle","ArrowUp",300);running()
        act("#pause");act("#restart");armed()
        expect(f.locator("#lap")).to_have_text("1 / 5")
        act("#pause");act("#choose-map")
        expect(f.locator("#lap-select")).to_have_value("5")
        f.locator("#map-select").select_option("coast")
        expect(f.locator("#lap-select")).to_have_value("5")
        expect(f.locator("#best")).to_have_text("—")
        f.locator("#lap-select").select_option("1")
        expect(f.locator("#lap")).to_have_text("1 / 1")
        expect(f.locator("#menu-copy")).to_contain_text("1 lap.")
        f.locator("#lap-select").select_option("10")
        expect(f.locator("#lap")).to_have_text("1 / 10")
        f.locator("#lap-select").select_option("2")
        expect(f.locator("#best")).to_have_text("00:37.25")
        expect(f.locator("#lap")).to_have_text("1 / 2")
        assert f.locator("html").evaluate("(e)=>e.scrollWidth<=innerWidth")
        back=p.locator("#back");(back.tap if touch else back.click)();expect(card).to_be_visible()
        assert not errors,errors
        print("PASS",width,"idle/steering/handbrake do not count; brake/gas tap, pause, resume, restart and navigation",flush=True)
        ctx.close()
    browser.close()
