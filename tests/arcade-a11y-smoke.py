"""Automated WCAG A/AA setup-screen smoke check, not a manual accessibility certification.
Set AXE_SCRIPT to the installed axe-core.min.js (tested with axe-core 4.13.0).
"""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
base=os.getenv('SII_URL','http://127.0.0.1:8820').rstrip('/')
opts={"executable_path":os.getenv('CHROMIUM_PATH'),"args":["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"]}
u=urlsplit(os.getenv("https_proxy") or os.getenv("HTTPS_PROXY") or "")
if base.startswith("https:") and u.netloc:opts["proxy"]={"server":u.scheme+"://"+u.netloc}
with sync_playwright() as w:
 b=w.chromium.launch(**opts)
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce',ignore_https_errors=True)
 p.route('**/*',lambda r:r.abort() if any(d in r.request.url for d in ('googlesyndication.com','doubleclick.net','google-analytics.com')) else r.continue_())
 failures=[]
 for url in ['','rack-room/','asphalt-trials/','lunar-descent/','prism-sling/play.html','solar-drift/','Star%20Dodger/','Silent%20Blade/','void-relay/']:
  p.goto(base+'/'+url,wait_until='domcontentloaded')
  p.add_script_tag(path=os.environ['AXE_SCRIPT'])
  result=p.evaluate("async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})")
  findings=[(v['id'],v['impact'],[n['target'] for n in v['nodes']]) for v in result['violations']]
  if findings:failures.append((url,findings))
  print(url or 'home',findings,flush=True)
 assert not failures,failures
 b.close()
