"""Exercise race finish and independent record storage through the real game UI.
The fixture accelerates the original fixed-step physics with a deterministic
steering driver (only in this browser context). No game code is replaced on disk.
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
    ctx=browser.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True,reduced_motion="reduce",ignore_https_errors=True)
    ctx.route("**/*",lambda r:r.abort() if any(d in r.request.url for d in ("googlesyndication.com","doubleclick.net","google-analytics.com")) else r.continue_())
    ctx.add_init_script("""Object.defineProperty(globalThis,'AsphaltPhysics',{
      configurable:true,set(A){
        const create=A.circuit;
        A.circuit=(...args)=>{
          const c=create(...args),update=c.update;
          c.update=(car,input,dt)=>{
            for(let i=0;i<120&&!car.done;i++){
              const n=c.nearest(car.x,car.y),ahead=c.at(n.s+70),delta=c.angle(Math.atan2(ahead.y-car.y,ahead.x-car.x)-car.a);
              update(car,{throttle:Math.abs(delta)<.6?1:.4,steer:c.clamp(delta*2.8,-1,1)},dt);
            }
          };return c;
        };
        Object.defineProperty(globalThis,'AsphaltPhysics',{value:A,configurable:true});
      }
    });""")
    p=ctx.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(URL+"/asphalt-trials/",wait_until="domcontentloaded")
    expect(p.locator("#lap-select")).to_have_value("2")
    p.evaluate("localStorage.setItem('sii_asphalt_trials_best_v1','55')")
    p.reload(wait_until="domcontentloaded")
    expect(p.locator("#best")).to_have_text("00:55.00")
    for n in [1,3]:
        p.locator("#lap-select").select_option(str(n))
        expect(p.locator("#best")).to_have_text("—")
        p.locator("#primary").tap()
        expect(p.locator("#elapsed")).to_have_text("00:00.00")
        p.locator("[data-action=throttle]").tap()
        expect(p.locator("#eyebrow")).to_have_text("OFFICIAL RESULT · "+str(n)+(" LAP" if n==1 else " LAPS"),timeout=20000)
        assert p.locator("#menu-copy").inner_text().count("Lap ")==n
        expect(p.locator("#lap")).to_have_text(f"{n} / {n}")
        record=p.evaluate(f"Number(localStorage.getItem('sii_asphalt_trials_best_v1_laps_{n}'))")
        assert record>0
        assert p.evaluate("localStorage.getItem('sii_asphalt_trials_best_v1')")=="55"
        p.locator("#primary").tap()
        expect(p.locator("#lap")).to_have_text(f"1 / {n}")
        expect(p.locator("#elapsed")).to_have_text("00:00.00")
        p.locator("#pause").tap();p.locator("#choose-map").tap()
        expect(p.locator("#lap-select")).to_have_value(str(n))
        print("PASS",n,"lap(s), finish, record, race again",record,flush=True)
    p.reload(wait_until="domcontentloaded")
    expect(p.locator("#lap-select")).to_have_value("2")
    expect(p.locator("#best")).to_have_text("00:55.00")
    p.locator("#lap-select").select_option("3")
    expect(p.locator("#best")).not_to_have_text("—")
    assert not errors,errors
    browser.close()
