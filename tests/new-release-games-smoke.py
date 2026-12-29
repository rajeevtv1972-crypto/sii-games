"""Browser launch regressions for the three new SII Games cards.
Uses the same SII_URL/CHROMIUM_PATH/Playwright setup as the other smoke tests.
Software WebGL allows exercising the 3D title on a headless desktop, not certifying physical devices.
"""
import os
from playwright.sync_api import sync_playwright,expect
BASE=os.getenv('SII_URL','http://127.0.0.1:8820').rstrip('/')
opts={'executable_path':os.getenv('CHROMIUM_PATH'),'args':['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']}
CASES=[('cell-break','Cell Break: Case Files','#btnPlay'),('precision-collapse','Precision Collapse','#helpBtn'),('craghop','Craghop','#btn-play-spire')]
with sync_playwright() as w:
 b=w.chromium.launch(**opts)
 for width,height,touch in [(1440,960,False),(390,844,True),(320,640,True),(844,390,True)]:
  ctx=b.new_context(viewport={'width':width,'height':height},is_mobile=touch,has_touch=touch,reduced_motion='reduce',ignore_https_errors=True)
  ctx.route('**/*',lambda r:r.abort() if any(d in r.request.url for d in ('googlesyndication.com','doubleclick.net','google-analytics.com')) else r.continue_())
  p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(BASE,wait_until='domcontentloaded');expect(p.locator('.game-card:visible')).to_have_count(11)
  def act(l): (l.tap if touch else l.click)()
  for slug,title,ready in CASES:
   search=p.locator('#library-search');search.fill(title)
   card=p.locator('#card-'+slug);expect(card).to_be_visible();expect(p.locator('.game-card:visible')).to_have_count(1)
   cover=card.locator('img');cover.scroll_into_view_if_needed();expect(cover).to_be_visible();p.wait_for_function('(id)=>{const i=document.querySelector("#card-"+id+" img");return i.complete&&i.naturalWidth>0}',arg=slug)
   act(card);expect(p.locator('#game-name')).to_have_text(title);fr=p.frame_locator('#game-frame');expect(fr.locator(ready)).to_be_enabled(timeout=20000)
   iframe=p.locator('#game-frame').element_handle().content_frame();iframe.wait_for_load_state('load');act(fr.locator(ready))
   if slug=='cell-break':expect(fr.locator('#titleOverlay')).not_to_be_visible(timeout=12000)
   elif slug=='precision-collapse':expect(fr.locator('#helpPanel')).to_be_visible()
   elif slug=='craghop':
    expect(fr.locator('#hud')).to_be_visible(timeout=20000);iframe.evaluate("window.dispatchEvent(new Event('blur'))");expect(fr.locator('#btn-resume')).to_be_visible();act(fr.locator('#btn-resume'))
   act(p.locator('#back'));expect(card).to_be_visible();expect(p.locator('#last-played')).to_contain_text(title);search.fill('')
   print('PASS game catalog, cover, launch, interaction and back',width,height,title,flush=True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  assert not errors,errors
  ctx.close()
 b.close()
