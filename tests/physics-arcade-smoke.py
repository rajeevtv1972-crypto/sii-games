"""SII Games: current seven-game catalogue, controls and player navigation."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

URL=os.getenv("SII_URL","http://127.0.0.1:8820").rstrip("/")
opts={"executable_path":os.getenv("CHROMIUM_PATH"),"args":["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}
if URL.startswith("https:"):
    proxy=urlsplit(os.getenv("https_proxy") or os.getenv("HTTPS_PROXY") or "")
    if proxy.netloc: opts["proxy"]={"server":proxy.scheme+"://"+proxy.netloc}
OLD=[("prism-sling","#btn-play","#btn-pause","#btn-resume"),("solar-drift","#playBtn","#pauseBtn","#resumeBtn"),("star-dodger","#startBtn","#pauseBtn","#resumeBtn"),("silent-blade","#btn-start","#btn-pause","#btn-resume")]

def main():
    with sync_playwright() as w:
        browser=w.chromium.launch(**opts)
        for width,height,touch in [(1440,960,False),(390,844,True),(320,640,True),(844,390,True)]:
            context=browser.new_context(viewport={"width":width,"height":height},is_mobile=touch,has_touch=touch,reduced_motion="reduce",ignore_https_errors=True)
            # Ads are not needed in UI tests. Never click or stimulate live ads.
            context.route("**/*",lambda r:r.abort() if any(d in r.request.url for d in ("googlesyndication.com","doubleclick.net","google-analytics.com")) else r.continue_())
            page=context.new_page(); errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(URL+"/",wait_until="domcontentloaded")
            expect(page.locator(".count")).to_have_text("7 games")
            expect(page.locator(".game-card")).to_have_count(7)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            for img in page.locator(".sii-sim-cover img").all():
                img.scroll_into_view_if_needed()
                img.evaluate("img=>img.decode()")
                assert img.evaluate("img=>img.naturalWidth===800&&img.naturalHeight===500")
            frame=page.frame_locator("#game-frame")
            def act(locator):
                (locator.tap if touch else locator.click)()
            def press(selector):
                act(frame.locator(selector))
            def launch(id):
                act(page.locator("#card-"+id))
                expect(page.locator("#player")).to_be_visible()
            def back(id):
                act(page.locator("#back"))
                expect(page.locator("#card-"+id)).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            def hold(selectors,key,ms):
                if not touch:
                    page.keyboard.down(key);page.wait_for_timeout(ms);page.keyboard.up(key);return
                points=[]
                for i,s in enumerate(selectors):
                    r=frame.locator(s).bounding_box()
                    assert r and r["width"]>=44 and r["height"]>=44
                    points.append({"x":r["x"]+r["width"]/2,"y":r["y"]+r["height"]/2,"id":i+1})
                session=context.new_cdp_session(page)
                session.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":points})
                page.wait_for_timeout(ms)
                session.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
                session.detach()
            for id,start,pause,resume in (OLD if width!=844 else []):
                launch(id);press(start);press(pause);press(resume);back(id)
                print("PASS",width,id,flush=True)
            launch("rack-room");press("#menu-primary");expect(frame.locator("#shots")).to_have_text("24")
            press("#strike");expect(frame.locator("#shots")).to_have_text("23")
            press("#pause");expect(frame.locator("#menu-primary")).to_have_text("Resume game")
            press("#menu-primary");press("#pause");press("#restart")
            expect(frame.locator("#shots")).to_have_text("24")
            assert frame.locator("html").evaluate("(e)=>e.scrollWidth<=innerWidth")
            back("rack-room");print("PASS",width,"rack-room",flush=True)
            launch("asphalt-trials");press("#primary");expect(frame.locator("#overlay")).not_to_be_visible();hold(["[data-action=left]","[data-action=throttle]"],"ArrowUp",800)
            assert int(frame.locator("#speed").inner_text())>0
            press("#pause");expect(frame.locator("#primary")).to_contain_text("Resume")
            elapsed=frame.locator("#elapsed").inner_text();page.wait_for_timeout(300);assert frame.locator("#elapsed").inner_text()==elapsed
            press("#primary");press("#pause");press("#restart")
            expect(frame.locator("#lap")).to_have_text("1 / 2")
            assert frame.locator("html").evaluate("(e)=>e.scrollWidth<=innerWidth")
            back("asphalt-trials");print("PASS",width,"asphalt-trials",flush=True)
            launch("lunar-descent");press("#primary");expect(frame.locator("#overlay")).not_to_be_visible()
            initial=int(frame.locator("#fuel").inner_text().split()[0])
            hold(["#thrust"],"ArrowUp",1100)
            assert int(frame.locator("#fuel").inner_text().split()[0])<initial
            press("#pause");expect(frame.locator("#primary")).to_contain_text("Resume")
            alt=frame.locator("#alt").inner_text();page.wait_for_timeout(300);assert frame.locator("#alt").inner_text()==alt
            press("#primary");press("#restart")
            if frame.locator("#overlay").is_visible():press("#primary")
            assert frame.locator("html").evaluate("(e)=>e.scrollWidth<=innerWidth")
            back("lunar-descent");print("PASS",width,"lunar-descent",flush=True)
            assert not errors, errors
            context.close()
        browser.close()
if __name__=="__main__":main()
