"""Actual WebGL material, lighting, render-pass, comfort and settings verification."""
import functools, http.server, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[2]
url=os.getenv('CRAGHOP_URL','http://127.0.0.1:8856/craghop/')
server=None
if not os.getenv('CRAGHOP_URL'):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
    server=http.server.ThreadingHTTPServer(('127.0.0.1',8856),functools.partial(Quiet,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as w:
        b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
        for width,height in [(1280,800),(390,844),(320,640),(844,390)]:
            p=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1,is_mobile=width<700 or height<500,has_touch=width<700 or height<500)
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
            p.goto(url,wait_until='domcontentloaded')
            p.wait_for_function('renderer?.info.render.calls>0',timeout=60000)
            p.locator('#btn-play-spire').click()
            p.wait_for_function('craghopDebug().onGround',timeout=30000)
            test=p.evaluate('''()=>{const maps=new Set();let cast=0,receive=0,points=0,bad=0;scene.traverse(o=>{if(o.isPointLight)points++;if(o.castShadow&&o.isMesh)cast++;if(o.receiveShadow&&o.isMesh)receive++;if(o.material?.normalMap&&o.material.roughnessMap){maps.add(o.material.normalMap.uuid);if(o.material.normalMap.colorSpace||o.material.roughnessMap.colorSpace)bad++}});return {materials:maps.size,cast,receive,points,bad,shadows:renderer.shadowMap.enabled,graphics:craghopDebug().graphics}}''')
            assert test['materials']>=6 and test['cast']>5 and test['receive']>5 and test['points'] and not test['bad'] and test['shadows'] and test['graphics']['postPass'],test
            if os.getenv('CRAGHOP_SCREENSHOT_DIR'):
                p.screenshot(path=str(Path(os.environ['CRAGHOP_SCREENSHOT_DIR'])/f'craghop-final-{width}.png'))
            if width>1000:
                p.keyboard.down('d');p.wait_for_function('craghopDebug().graphics.fov>58.4',timeout=15000);p.keyboard.up('d')
            p.locator('#btn-pause').click();p.locator('#btn-pause-settings').click();p.locator('#opt-cinematic').uncheck()
            assert not p.evaluate('craghopDebug().graphics.postPass')
            assert p.evaluate("JSON.parse(localStorage.getItem('craghop.save.v1')).accessibility.cinematicGraphics") is False
            p.locator('#opt-cinematic').check();assert p.evaluate('craghopDebug().graphics.postPass')
            p.locator('#btn-settings-close').click();p.locator('#btn-resume').click()
            assert not errors,errors
            print(width,height,test,'PASS',flush=True)
            p.close()
        b.close()
finally:
    if server:server.shutdown();server.server_close()
