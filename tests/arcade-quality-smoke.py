"""Player library, idle rendering and interrupted-input regressions."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
BASE=os.getenv("SII_URL","http://127.0.0.1:8820").rstrip("/")
opt={"executable_path":os.getenv("CHROMIUM_PATH"),"args":["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}
u=urlsplit(os.getenv("https_proxy") or os.getenv("HTTPS_PROXY") or "")
if BASE.startswith("https:") and u.netloc:opt["proxy"]={"server":u.scheme+"://"+u.netloc}
CASES=[("prism-sling","#btn-play","#btn-resume"),("solar-drift","#playBtn","#resumeBtn"),("star-dodger","#startBtn","#resumeBtn"),("silent-blade","#btn-start","#btn-resume"),("rack-room","#menu-primary","#menu-primary"),("asphalt-trials","#primary","#primary"),("void-relay","#start","#resume"),("lunar-descent","#primary","#primary")]
baseline=os.getenv("SII_BASELINE")=="1"
with sync_playwright() as w:
 b=w.chromium.launch(**opt)
 for width,height,touch in [(1440,960,False),(390,844,True),(320,640,True)]:
  ctx=b.new_context(viewport={"width":width,"height":height},has_touch=touch,is_mobile=touch,ignore_https_errors=True,reduced_motion="reduce")
  ctx.route("**/*",lambda r:r.abort() if any(d in r.request.url for d in ("googlesyndication.com","doubleclick.net","google-analytics.com")) else r.continue_())
  ctx.add_init_script("""window.trackDraws=0;const originalDraw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...args){if(this.canvas.id==='track')window.trackDraws++;return originalDraw.apply(this,args)};""")
  p=ctx.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto(BASE,wait_until="domcontentloaded")
  def act(l): (l.tap if touch else l.click)()
  if not baseline:
   expect(p.locator("#library-search")).to_be_visible()
   p.locator("#library-search").fill("rally")
   expect(p.locator(".game-card:visible")).to_have_count(1)
   expect(p.locator("#card-asphalt-trials")).to_be_visible()
   expect(p.locator(".count")).to_have_text("1 of 11 games")
   p.locator("#library-search").fill("no-this-game")
   expect(p.locator("#empty-library")).to_be_visible()
   act(p.locator("#clear-library"));expect(p.locator(".game-card:visible")).to_have_count(11)
   act(p.locator('[data-filter="simulation"]'));expect(p.locator(".game-card:visible")).to_have_count(4)
   act(p.locator('[data-filter="arcade"]'));expect(p.locator(".game-card:visible")).to_have_count(7)
   act(p.locator('[data-filter="all"]'));expect(p.locator(".game-card:visible")).to_have_count(11)
  frame=p.frame_locator("#game-frame")
  for game,start,resume in CASES:
   act(p.locator("#card-"+game));expect(p.locator("#player")).to_be_visible()
   # A visible button can precede its script on a cold production load.
   p.locator("#game-frame").element_handle().content_frame().wait_for_load_state("load")
   expect(frame.locator(start)).to_be_enabled()
   if game=="asphalt-trials":
    g=frame.locator("body")
    g.evaluate("()=>{window.trackDraws=0}")
    p.wait_for_timeout(650)
    draws=g.evaluate("()=>window.trackDraws")
    print("idle draws",width,draws,flush=True)
    if not baseline: assert draws<=2,draws
    frame.locator("#map-select").select_option("coast")
    p.wait_for_timeout(200)
    updated=g.evaluate("()=>window.trackDraws")
    if not baseline:assert updated>draws,"map selection did not repaint"
   act(frame.locator(start));p.wait_for_timeout(100)
   frame.locator("body").evaluate("()=>window.dispatchEvent(new Event('blur'))")
   p.wait_for_timeout(100)
   paused=frame.locator(resume).is_visible()
   print("blur",width,game,paused,flush=True)
   if not baseline:
    assert paused,(width,game)
    act(frame.locator(resume))
   act(p.locator("#back"));expect(p.locator("#card-"+game)).to_be_visible()
  if not baseline:
   expect(p.locator("#last-played")).to_contain_text("Lunar Descent")
   p.reload(wait_until="domcontentloaded");expect(p.locator("#last-played")).to_contain_text("Lunar Descent")
   act(p.locator("#last-played"));expect(p.locator("#game-name")).to_have_text("Lunar Descent")
   act(p.locator("#back"))
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
  assert not errors,errors
  ctx.close()
 # Optional storage must never prevent starting a game.
 ctx=b.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True,ignore_https_errors=True)
 ctx.route("**/*",lambda r:r.abort() if any(d in r.request.url for d in ("googlesyndication.com","doubleclick.net","google-analytics.com")) else r.continue_())
 ctx.add_init_script("Storage.prototype.getItem=function(){throw new DOMException('blocked','SecurityError')};Storage.prototype.setItem=function(){throw new DOMException('blocked','SecurityError')}")
 p=ctx.new_page();err=[];p.on("pageerror",lambda e:err.append(str(e)))
 p.goto(BASE+"/solar-drift/",wait_until="domcontentloaded");p.locator("#playBtn").tap();p.locator("#pauseBtn").tap()
 expect(p.locator("#resumeBtn")).to_be_visible()
 assert not err,err
 print("PASS Solar Drift optional storage",flush=True)
 ctx.close();b.close()
