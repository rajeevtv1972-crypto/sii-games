"""Silent Blade six stage launch, materials, input and responsive HUD checks."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("SII_URL", "http://127.0.0.1:8857").rstrip("/")
opts = {"executable_path": os.getenv("CHROMIUM_PATH"), "args": ["--no-sandbox", "--disable-dev-shm-usage"]}
proxy = urlsplit(os.getenv("https_proxy") or os.getenv("HTTPS_PROXY") or "")
if BASE.startswith("https:") and proxy.netloc:
    opts["proxy"] = {"server": proxy.scheme + "://" + proxy.netloc}
sizes = [(1440, 900, False), (390, 844, True), (320, 640, True), (844, 390, True)]

with sync_playwright() as w:
    browser = w.chromium.launch(**opts)
    for width, height, touch in sizes:
        with browser.new_context(viewport={"width": width, "height": height}, has_touch=touch,
                                 is_mobile=touch, ignore_https_errors=True,
                                 reduced_motion="reduce" if width == 320 else "no-preference") as ctx:
            ctx.route("**/*", lambda req: req.abort() if any(x in req.request.url for x in (
                "googlesyndication.com", "doubleclick.net", "google-analytics.com")) else req.continue_())
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.goto(BASE + "/#silent-blade", wait_until="domcontentloaded")
            frame = page.frame_locator("#game-frame")
            def act(loc):
                (loc.tap if touch else loc.click)()
            stage_images = set()
            for stage in range(6):
                expect(frame.locator("#btn-start")).to_be_visible()
                act(frame.locator(f".level-pill[data-level='{stage}']"))
                act(frame.locator("#btn-start"))
                expect(frame.locator("#hud-level")).to_have_text(f"{stage+1}/6")
                page.wait_for_timeout(200)
                image = frame.locator("#game-canvas").evaluate("c=>c.toDataURL()")
                assert len(image) > 4000
                stage_images.add(image)
                assert frame.locator("body").evaluate("() => document.documentElement.scrollWidth <= innerWidth")
                toast = frame.locator("#toast-banner").bounding_box()
                assert toast["x"] >= -1 and toast["x"] + toast["width"] <= width+1, toast
                if stage == 0:
                    stones = int(frame.locator("#hud-stones").inner_text())
                    if touch:
                        act(frame.locator("#btn-sneak"))
                        expect(frame.locator("#btn-sneak")).to_have_class("touch-btn active")
                        act(frame.locator("#btn-stone"))
                        expect(frame.locator("#hud-stones")).to_have_text(str(stones-1))
                        act(frame.locator("#btn-sneak"))
                        box = frame.locator("#joystick-zone").bounding_box()
                        cdp = ctx.new_cdp_session(page)
                        x, y = box["x"]+box["width"]/2, box["y"]+box["height"]/2
                        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
                        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x+35, "y": y}]})
                        expect(frame.locator("#joystick-knob")).not_to_have_attribute("style", "transform: translate(0px, 0px);")
                        page.wait_for_timeout(150)
                        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                    else:
                        page.keyboard.press("KeyE")
                        expect(frame.locator("#hud-stones")).to_have_text(str(stones-1))
                        page.keyboard.down("KeyD")
                        expect(frame.locator("#cover-badge")).to_contain_text("RUNNING")
                        page.keyboard.up("KeyD")
                    # The texture atlas and static lights must not allocate new
                    # canvases every animation frame.
                    frame.locator("body").evaluate("""() => {
                        window.canvasCreations = 0; const create = document.createElement.bind(document);
                        document.createElement = (name,...a) => { if(name==='canvas')window.canvasCreations++; return create(name,...a); };
                    }""")
                    page.wait_for_timeout(500)
                    assert frame.locator("body").evaluate("() => window.canvasCreations") == 0
                act(frame.locator("#btn-pause"))
                expect(frame.locator("#btn-resume")).to_be_visible()
                act(frame.locator("#btn-resume"))
                expect(frame.locator("#btn-pause")).to_be_visible()
                act(frame.locator("#btn-pause"))
                act(frame.locator("#btn-pause-menu"))
                expect(frame.locator("#btn-start")).to_be_visible()
                assert not errors, errors
                print("PASS",width,height,"stage",stage+1,flush=True)
            assert len(stage_images) == 6
            act(page.locator("#back"))
            expect(page.locator("#card-silent-blade")).to_be_visible()
            assert not errors,errors
    browser.close()
