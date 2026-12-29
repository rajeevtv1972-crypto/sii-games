"""Craghop actual Chromium WebGL smoke: desktop, portrait and landscape touch.
Requires Python Playwright and a Chrome/Chromium executable (CHROMIUM_PATH).
Use CRAGHOP_URL to repeat against the deployed canonical game route.
"""
import functools
import http.server
import os
from pathlib import Path
import threading
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
CHROMIUM = os.environ.get("CHROMIUM_PATH", r"C:\Program Files\Google\Chrome\Application\chrome.exe")
URL = os.environ.get("CRAGHOP_URL")
SERVER = None

if not URL:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    SERVER = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 8843), functools.partial(Quiet, directory=str(ROOT))
    )
    threading.Thread(target=SERVER.serve_forever, daemon=True).start()
    URL = "http://127.0.0.1:8843/craghop/"


def wait_screen(page, screen):
    page.wait_for_function("(name) => window.craghopDebug?.().screen === name", arg=screen, timeout=20000)


def state(page):
    return page.evaluate("craghopDebug()")


def assert_within(page, selector):
    b = page.locator(selector).bounding_box()
    w, h = page.viewport_size["width"], page.viewport_size["height"]
    assert b and b["x"] >= -1 and b["y"] >= -1 and b["x"] + b["width"] <= w + 1 and b["y"] + b["height"] <= h + 1, (selector, b, w, h)


def touch_down(session, x, y):
    session.send("Input.dispatchTouchEvent", {"type":"touchStart", "touchPoints":[{"x":x, "y":y, "id":0}]})


def touch_move(session, x, y):
    session.send("Input.dispatchTouchEvent", {"type":"touchMove", "touchPoints":[{"x":x, "y":y, "id":0}]})


def touch_up(session):
    session.send("Input.dispatchTouchEvent", {"type":"touchEnd", "touchPoints":[]})


def center(page, selector):
    box = page.locator(selector).bounding_box()
    return box["x"] + box["width"]/2, box["y"] + box["height"]/2


def smoke(browser, w, h, mobile):
    ctx = browser.new_context(viewport={"width":w,"height":h}, is_mobile=mobile,
                              has_touch=mobile, device_scale_factor=1)
    page = ctx.new_page()
    errors, bad_responses, console_errors = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda r: bad_responses.append((r.status,r.url)) if r.status >= 400 and urlparse(r.url).netloc == urlparse(URL).netloc else None)
    try:
        page.goto(URL, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_function("window.craghopDebug && window.renderer?.info.render.calls > 0", timeout=30000)
        wait_screen(page, "title")
        assert page.locator("#screen-error").is_hidden()
        assert page.locator('link[rel="canonical"]').get_attribute("href") == "https://sii-games.pages.dev/craghop/"
        page.locator("#btn-play-spire").click()
        wait_screen(page, "playing")
        page.wait_for_function("craghopDebug().onGround === true", timeout=12000)
        start = state(page)
        for selector in ("#hud", "#btn-mute", "#btn-pause"):
            assert_within(page, selector)
        if mobile:
            for selector in ("#touch-stick", "#touch-jump", "#touch-grapple", "#touch-croak"):
                assert_within(page, selector)
            cdp = ctx.new_cdp_session(page)
            x, y = center(page, "#touch-jump")
            touch_down(cdp, x, y)
        else:
            page.keyboard.down("Space")
        page.wait_for_function("(y) => craghopDebug().altitude > y + 0.5 && !craghopDebug().onGround", arg=start["altitude"], timeout=12000)
        jump = state(page)
        if mobile:
            touch_up(cdp)
        else:
            page.keyboard.up("Space")
        page.wait_for_function("craghopDebug().onGround === true", timeout=12000)

        # Approach the first real authored anchor using controls, without altering simulation state.
        if mobile:
            x, y = center(page, "#touch-stick")
            touch_down(cdp, x, y - 35)
        else:
            page.keyboard.down("w")
        page.wait_for_function("!!craghopDebug().bestAnchorId", timeout=20000)
        approach = state(page)
        assert approach["pos"]["z"] < start["pos"]["z"] - 1
        if mobile:
            touch_up(cdp)
        else:
            page.keyboard.up("w")

        if mobile:
            x, y = center(page, "#touch-grapple")
            touch_down(cdp, x, y)
        else:
            page.keyboard.down("f")
        page.wait_for_function("craghopDebug().grappleActive && craghopDebug().grapplePhase === 'pulling'", timeout=12000)
        latched = state(page)
        page.wait_for_function("(p)=>craghopDebug().altitude > p + 0.5", arg=latched["altitude"], timeout=12000)
        pulled = state(page)
        if mobile:
            touch_up(cdp)
        else:
            page.keyboard.up("f")

        page.locator("#btn-pause").click()
        wait_screen(page, "pause")
        time = state(page)["runTime"]
        page.wait_for_timeout(350)
        assert state(page)["runTime"] == time
        for selector in ("#screen-pause .panel", "#btn-resume", "#btn-quit"):
            assert_within(page, selector)
        page.locator("#btn-pause-settings").click()
        wait_screen(page, "settings")
        panel = page.locator("#screen-settings .panel")
        dims = panel.evaluate("(e)=>({client:e.clientHeight,scroll:e.scrollHeight,w:e.clientWidth,sw:e.scrollWidth})")
        assert dims["sw"] <= dims["w"] + 1, dims
        if mobile and dims["scroll"] > dims["client"] + 40:
            b = panel.bounding_box()
            x, y = b["x"] + 10, b["y"] + b["height"] * .8
            touch_down(cdp, x, y)
            for k in range(1,9):
                touch_move(cdp, x, y - k * b["height"] * .065)
            touch_up(cdp)
            page.wait_for_function("document.querySelector('#screen-settings .panel').scrollTop > 5", timeout=10000)
        page.locator("#btn-settings-close").click()
        wait_screen(page, "pause")
        page.locator("#btn-resume").click()
        wait_screen(page, "playing")
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        wait_screen(page, "pause")
        time = state(page)["runTime"]
        page.wait_for_timeout(350)
        assert state(page)["runTime"] == time
        page.locator("#btn-quit").click()
        wait_screen(page, "title")
        # Daily seed initializes a second world through normal UI.
        page.locator("#btn-play-daily").click()
        wait_screen(page, "playing")
        assert state(page)["mode"] == "daily"
        page.locator("#btn-pause").click()
        page.locator("#btn-quit").click()
        wait_screen(page, "title")
        assert not errors, errors
        assert not bad_responses, bad_responses
        assert not console_errors, console_errors
        print(f"{w}x{h} WebGL/touch={mobile}: render, hop {jump['altitude']}, approach {approach['bestAnchorId']}, grapple altitude {pulled['altitude']}, pause/scroll/resume/blur/quit/daily PASS", flush=True)
    finally:
        ctx.close()


def fallback(browser):
    ctx = browser.new_context(viewport={"width":320,"height":640}, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    try:
        page.add_init_script("""const orig=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(type,...args){
            if(type==='webgl2'||type==='webgl'||type==='experimental-webgl')return null;
            return orig.call(this,type,...args);
          };""")
        page.goto(URL, wait_until="domcontentloaded", timeout=30000)
        page.locator("#screen-error").wait_for(state="visible", timeout=20000)
        assert page.locator("#screen-error").inner_text().find("WebGL 2") >= 0
        assert page.locator("#screen-title").is_hidden()
        assert_within(page, "#btn-error-arcade")
        assert page.locator("#btn-error-arcade").get_attribute("href") == "/"
        assert page.locator("#btn-error-arcade").get_attribute("target") == "_top"
        # Intercept the destination only to avoid running unrelated arcade assets.
        home = urlparse(URL)._replace(path="/", query="", fragment="").geturl()
        page.route(home, lambda route: route.fulfill(status=200,content_type="text/plain",body="Arcade route reached"))
        page.locator("#btn-error-arcade").click()
        page.wait_for_url(home)
        assert page.locator("body").inner_text().strip() == "Arcade route reached"
        print("320x640 no WebGL: honest fallback and functional Return to Arcade PASS",flush=True)
    finally:
        ctx.close()


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True,
            args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--no-sandbox"])
        try:
            for w,h,mobile in [(1440,900,False),(390,844,True),(320,640,True),(844,390,True)]:
                smoke(browser,w,h,mobile)
            fallback(browser)
        finally:
            browser.close()
finally:
    if SERVER:
        SERVER.shutdown()
        SERVER.server_close()
