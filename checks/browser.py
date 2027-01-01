from playwright.sync_api import sync_playwright
import os
from urllib.parse import urlsplit
base = os.getenv("GAME_URL", "http://localhost:3000").rstrip("/")
if base != "http://localhost:3000":
 if os.getenv("ALLOW_LIVE_WRITES") != "1" or urlsplit(base).scheme != "https":
  raise SystemExit("Set ALLOW_LIVE_WRITES=1 for a trusted HTTPS deployment")
live = base.startswith("https://")
with sync_playwright() as pw:
 b=pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"),headless=True,args=["--enable-unsafe-swiftshader"])
 ctx=b.new_context(viewport={"width":1280,"height":800})
 p=ctx.new_page()
 def check(response):
  if response.url.startswith(base+"/api/"):
   print(response.request.method,response.url.split("/")[-1],response.status,flush=True)
   assert response.status==200
 p.on('response',check)
 p.on('pageerror',lambda e:print(str(e)[:120],flush=True))
 api=ctx.request
 r=api.get(base+"/api/health",timeout=60000)
 print("health",r.status,flush=True)
 assert r.status==200 and r.json()['database']=='connected'
 assert p.goto(base,timeout=90000,wait_until="domcontentloaded").status==200
 options=p.get_by_role("radio")
 options.first.wait_for(timeout=60000)
 print("radios",options.count(),flush=True)
 assert options.first.get_attribute("aria-checked")=="true"
 cookie=next(v for v in ctx.cookies() if v['name']==('__Host-buggy' if live else 'dev-buggy'))
 assert cookie["httpOnly"] and cookie["secure"]==live and cookie["sameSite"]=="Strict"
 try:
  with p.expect_response(lambda r:r.request.method=="PUT" and r.url.endswith('/api/progress')) as event:
   options.nth(1).click()
  assert event.value.status==200
  p.reload(wait_until="domcontentloaded",timeout=60000)
  options.first.wait_for(timeout=60000)
  assert options.nth(1).get_attribute("aria-checked")=="true"
  assert p.evaluate("localStorage.length===0 && sessionStorage.length===0")
  saved=api.get(base+"/api/progress").json()
  assert saved["revision"]==1 and saved["selectedBuggy"]!="sandripper"
  isolated=pw.request.new_context()
  assert isolated.get(base+"/api/progress").json()["revision"]==0
  assert api.put(base+"/api/progress",data={**saved,"revision":0},headers={"Origin":base}).status==409
  assert api.put(base+"/api/progress",data=saved,headers={"Origin":"https://example.org"}).status==403
  print("Reload, isolated profile, stale write and foreign origin rejection verified",flush=True)
 finally:
  assert api.delete(base+"/api/progress",headers={"Origin":base}).status==200
  assert api.get(base+"/api/progress").json()["revision"]==0
  print("Verification save removed",flush=True)
  b.close()
