"""Void Relay browser tests. Run with SII_URL, CHROMIUM_PATH and Playwright installed."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=os.getenv('SII_URL','http://127.0.0.1:8820').rstrip('/')
opts={'executable_path':os.getenv('CHROMIUM_PATH'),'args':['--disable-gpu','--disable-dev-shm-usage','--no-sandbox']}
qa_dir=os.getenv('VOID_RELAY_QA_DIR')
INIT="""(()=>{const old=CanvasRenderingContext2D.prototype.translate;CanvasRenderingContext2D.prototype.translate=function(x,y){if(this.canvas.id==='canvas')window.lastDrawTranslation=[x,y];return old.call(this,x,y)};const oldRandom=Crypto.prototype.getRandomValues;Crypto.prototype.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=7;return a}return oldRandom.call(this,a)}})()"""
with sync_playwright() as w:
 b=w.chromium.launch(**opts)
 for width,height,touch in [(1440,960,False),(390,844,True),(320,640,True),(844,390,True)]:
  c=b.new_context(viewport={'width':width,'height':height},is_mobile=touch,has_touch=touch,reduced_motion='reduce',ignore_https_errors=True)
  c.route('**/*',lambda r:r.abort() if any(d in r.request.url for d in ('googlesyndication.com','doubleclick.net','google-analytics.com')) else r.continue_())
  c.add_init_script(INIT);p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(base+'/void-relay/',wait_until='domcontentloaded')
  root=p.locator('#game-root');expect(root).to_have_attribute('data-state','menu')
  def act(sel):
   loc=p.locator(sel);(loc.tap if touch else loc.click)()
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),('menu overflow',width)
  expect(p.locator('#motion')).to_have_attribute('aria-pressed','true')
  act('#sound');expect(p.locator('#sound-label')).to_have_text('Off')
  if qa_dir:p.screenshot(path=str(Path(qa_dir)/f'void-menu-{width}.png'),full_page=True)
  act('#start');expect(root).to_have_attribute('data-state','running');p.wait_for_timeout(150)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),('running overflow',width)
  pos=p.evaluate('window.lastDrawTranslation');assert pos and 420<pos[0]<540,pos
  if touch:
   joy=p.locator('#joystick');joy.scroll_into_view_if_needed();box=joy.bounding_box();x=box['x']+box['width']*.78;y=box['y']+box['height']*.5
   cdp=c.new_cdp_session(p);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]});p.wait_for_timeout(350);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  else:
   p.keyboard.down('ArrowRight');p.wait_for_timeout(350);p.keyboard.up('ArrowRight')
  p.wait_for_timeout(120);moved=p.evaluate('window.lastDrawTranslation');assert moved[0]>pos[0]+20,('input failed',width,pos,moved)
  act('#dash');p.wait_for_timeout(100);assert p.locator('#dash-state').inner_text()!='READY',('dash failed',width)
  if qa_dir:p.screenshot(path=str(Path(qa_dir)/f'void-running-{width}.png'),full_page=True)
  p.evaluate("window.dispatchEvent(new Event('blur'))");expect(root).to_have_attribute('data-state','paused');paused=p.locator('#timer').inner_text();p.wait_for_timeout(1100);assert p.locator('#timer').inner_text()==paused,('pause timer advanced',width)
  act('#resume');expect(root).to_have_attribute('data-state','running');act('#pause');expect(root).to_have_attribute('data-state','paused');act('#restart-paused');expect(root).to_have_attribute('data-state','running');expect(p.locator('#timer')).to_have_text('01:30')
  p.reload(wait_until='domcontentloaded');expect(root).to_have_attribute('data-state','menu');expect(p.locator('#sound-label')).to_have_text('Off')
  assert not errors,errors;print('PASS controls, pause, reset, motion, storage',width,height,flush=True);c.close()
 c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce',ignore_https_errors=True);c.add_init_script(INIT);p=c.new_page();err=[];p.on('pageerror',lambda e:err.append(str(e)))
 p.clock.install();p.goto(base+'/void-relay/');p.locator('#sound').tap();p.locator('#start').tap();expect(p.locator('#game-root')).to_have_attribute('data-state','running')
 for _ in range(10):
  p.clock.run_for(6000)
  if p.locator('#game-root').get_attribute('data-state') in ('won','lost'):break
 expect(p.locator('#game-root')).to_have_attribute('data-state','lost');score=int(p.locator('#result-score').inner_text().replace(',',''));assert score>0,score
 saved=p.evaluate("JSON.parse(localStorage.getItem('sii_void_relay_v1')).best");assert saved==score,(saved,score);p.locator('#restart').tap();expect(p.locator('#game-root')).to_have_attribute('data-state','running');expect(p.locator('#timer')).to_have_text('01:30');assert not err,err
 print('PASS full deterministic browser loss, best score saved, replay',score,flush=True);c.close()
 c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True);c.add_init_script("Storage.prototype.getItem=function(){throw new DOMException('blocked','SecurityError')};Storage.prototype.setItem=function(){throw new DOMException('blocked','SecurityError')}");p=c.new_page();p.goto(base+'/void-relay/');p.locator('#start').tap();expect(p.locator('#game-root')).to_have_attribute('data-state','running');p.locator('#pause').tap();expect(p.locator('#resume')).to_be_visible();print('PASS storage-disabled session',flush=True);c.close();b.close()
