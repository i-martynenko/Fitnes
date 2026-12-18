# Міграція бази v1 → поточна, профіль, калорії, профіль у бекапі.
# Запуск: див. tests/README.md (потрібен запущений локальний сервер і Playwright).
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("FITNES_URL", "http://localhost:8000").rstrip("/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
LAUNCH = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}
OLD="""async()=>{await new Promise((res,rej)=>{const r=indexedDB.open('fitnes',1);r.onupgradeneeded=()=>{const d=r.result;['workouts','body','templates','plan','exercises_custom','active','meta'].forEach(s=>d.createObjectStore(s,{keyPath:'id'}))};r.onsuccess=()=>{const d=r.result;const tx=d.transaction(['workouts','meta'],'readwrite');tx.objectStore('workouts').put({id:'old-1',start:Date.now()-86400000*2,end:Date.now()-86400000*2+3600000,dur:60,name:{uk:'Старе тренування',en:'Old'},items:[{ex:'bench_press',name:{uk:'Жим',en:'Bench'},tracking:'weight_reps',sets:[{w:60,r:10,done:true}]}],created_at:1,updated_at:1,deleted:false});tx.objectStore('meta').put({id:'device',value:'dev-old'});tx.oncomplete=()=>{d.close();res()}}})}"""
INFO="""async()=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const o={version:d.version,stores:[...d.objectStoreNames]};const w=await new Promise(r=>{const q=d.transaction('workouts').objectStore('workouts').getAll();q.onsuccess=()=>r(q.result.length)});o.workouts=w;if(o.stores.includes('profile')){o.profile=await new Promise(r=>{const q=d.transaction('profile').objectStore('profile').getAll();q.onsuccess=()=>r(q.result)})}d.close();return o}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(**LAUNCH)
    ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,accept_downloads=True)
    pg=await ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type=="error" and '404' not in m.text else None)
    await pg.goto(BASE+"/README.md"); await pg.evaluate(OLD)
    await pg.goto(BASE+"/"); await pg.wait_for_timeout(1200)
    print("1 migration:",await pg.evaluate(INFO))
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=demo]"); await pg.click("[data-act=demoYes]"); await pg.wait_for_timeout(500)
    await pg.click("[data-act=tab][data-t=body]"); await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(OUT,"d1.png"))
    await pg.click("[data-act=profile]"); await pg.click("[data-act=pfSex][data-v=m]"); await pg.fill("#pfh","180"); await pg.fill("#pfb","1995"); await pg.click("[data-act=pfSave]"); await pg.wait_for_timeout(300)
    await pg.screenshot(path=os.path.join(OUT,"d2.png"),full_page=False)
    await pg.click("[data-act=bm][data-k=fat_est]"); await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(OUT,"d3.png"))
    print("2 profile:",(await pg.evaluate(INFO)).get('profile'))
    # workout + calories
    await pg.click("[data-act=tab][data-t=home]")
    await pg.click(".hero [data-act=start]"); await pg.click("[data-act=newW] >> nth=0"); await pg.click("[data-act=go]")
    for i in range(3):
      await pg.click("[data-act=go1]"); await pg.wait_for_timeout(300); await pg.click("[data-act=fin]"); await pg.wait_for_timeout(100)
      if await pg.locator("[data-act=skip]").count(): await pg.click("[data-act=skip]")
    await pg.click(".ah [data-act=end]"); await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(OUT,"d4.png"))
    print("3 summary kcal tile:", await pg.locator(".stats.s4 .st b").all_text_contents())
    await pg.click("[data-act=save]"); await pg.wait_for_timeout(300)
    # export, reset, import -> profile
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=exp]"); await pg.wait_for_timeout(300)
    async with pg.expect_download() as di: await pg.click("[data-act=share]")
    dl=await di.value; await dl.save_as(os.path.join(OUT,"b2.json")); bk=json.load(open(os.path.join(OUT,"b2.json"))); print("4 backup has profile:", bk['data'].get('profile'))
    await pg.click("#scr [data-act=reset]"); await pg.click("[data-act=chkAll][data-v='1']"); await pg.click("[data-act=resetYes]"); await pg.wait_for_timeout(400)
    await pg.click("[data-act=tab][data-t=more]"); await pg.set_input_files("#imf",os.path.join(OUT,"b2.json")); await pg.wait_for_timeout(400); await pg.click("[data-act=impMerge]"); await pg.wait_for_timeout(400)
    print("5 after import:", await pg.evaluate(INFO))
    print("ERRS",errs)
    if errs: sys.exit(1); await b.close()
asyncio.run(main())
