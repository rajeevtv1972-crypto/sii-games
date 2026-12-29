"""Camera regression with real controls and a deterministic narrow-gap fixture."""
import functools, http.server, os, threading, math
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
URL=os.getenv('CRAGHOP_URL','http://127.0.0.1:8844/craghop/')
CHROME=os.getenv('CHROMIUM_PATH',r'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe')
server=None
if not os.getenv('CRAGHOP_URL'):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*args): pass
    server=http.server.ThreadingHTTPServer(('127.0.0.1',8844),functools.partial(Quiet,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
def run(browser,w,h,mobile,fixture):
    ctx=browser.new_context(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,device_scale_factor=1)
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    if fixture:
        def inject(route):
            response=route.fetch()
            source=response.text()
            key='    platforms,\n'
            # Two tall walls close to the spawn, with enough clearance to run sideways.
            assert key in source
            source=source.replace(key,'''    platforms: [...platforms,
                plat('qa_back_wall',0,5,8.2,5,0.5,5,'stone'),
                plat('qa_front_wall',0,5,4.7,5,0.5,5,'stone')],
''',1)
            route.fulfill(response=response,body=source)
        page.route('**/src/level.js',inject)
    try:
        page.goto(URL,wait_until='domcontentloaded')
        page.wait_for_function("window.craghopDebug && renderer?.info.render.calls>0",timeout=30000)
        page.locator('#btn-play-spire').click()
        page.wait_for_function("craghopDebug().onGround",timeout=20000)
        state=lambda:page.evaluate('craghopDebug()')
        start=state()
        if fixture:
            page.wait_for_function("craghopDebug().camera.arm<8 && craghopDebug().camera.faded>0",timeout=15000)
            print('Narrow-gap blocker shortened and faded:',w,state()['camera'],flush=True)
            if os.getenv('CRAGHOP_SCREENSHOT'):
                page.screenshot(path=os.getenv('CRAGHOP_SCREENSHOT'))
        if mobile:
            cdp=ctx.new_cdp_session(page)
            b=page.locator('#touch-stick').bounding_box()
            x,y=b['x']+b['width']/2,b['y']+b['height']/2
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x+32,'y':y,'id':0}]})
        else: page.keyboard.down('d')
        page.wait_for_function("(x)=>craghopDebug().pos.x>x+3.3 && Math.abs(craghopDebug().camera.yaw)>0.4",arg=start['pos']['x'],timeout=25000)
        end=state()
        if mobile: cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else: page.keyboard.up('d')
        assert abs(end['pos']['z']-start['pos']['z'])<0.35,(start,end)
        page.wait_for_function("Math.abs(craghopDebug().camera.yaw+Math.PI/2)<0.35",timeout=20000)
        if fixture:
            page.wait_for_function("craghopDebug().camera.faded===0 && craghopDebug().camera.arm>9",timeout=20000)
        page.locator('#btn-pause').click()
        page.locator('#btn-pause-settings').click()
        option=page.locator('#opt-auto-camera')
        assert option.is_checked()
        option.uncheck()
        assert page.evaluate("JSON.parse(localStorage.getItem('craghop.save.v1')).accessibility.autoFollowCamera") is False
        page.locator('#btn-settings-close').click()
        page.locator('#btn-resume').click()
        assert not errors,errors
        print(f'{w}x{h} fixture={fixture} stable strafe, auto camera turns, setting persists PASS',flush=True)
    finally:ctx.close()
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=CHROME,headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
        for w,h,mobile in [(1440,900,False),(390,844,True),(320,640,True),(844,390,True)]:
            if os.getenv('CRAGHOP_QA_WIDTH') and w!=int(os.getenv('CRAGHOP_QA_WIDTH')): continue
            run(browser,w,h,mobile,False)
            if not os.getenv('CRAGHOP_URL'): run(browser,w,h,mobile,True)
        browser.close()
finally:
    if server:server.shutdown();server.server_close()
