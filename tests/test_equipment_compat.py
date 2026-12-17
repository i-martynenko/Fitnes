# Каталог обладнання: старі ID у своїх вправах, пошук uk/en/варіанти, сумісні аксесуари, мова.
# Запуск: див. tests/README.md (потрібен запущений локальний сервер і Playwright).
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("FITNES_URL", "http://localhost:8000").rstrip("/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
LAUNCH = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}
SEED="""async()=>{await new Promise((res)=>{const r=indexedDB.open('fitnes',2);r.onupgradeneeded=()=>{const d=r.result;['workouts','body','templates','plan','exercises_custom','active','meta','profile'].forEach(s=>d.createObjectStore(s,{keyPath:'id'}))};r.onsuccess=()=>{const d=r.result;const tx=d.transaction(['exercises_custom','workouts','meta'],'readwrite');
const c=tx.objectStore('exercises_custom');
c.put({id:'c1',name:{uk:'Мій тренажер',en:'My machine'},group:'legs',primary:['quads'],secondary:[],equipment:['machine'],mechanics:'compound',tracking:'weight_reps',met:5,created_at:1,updated_at:1,deleted:false});
c.put({id:'c2',name:{uk:'Жим на лаві з резинкою',en:'Band bench'},group:'chest',primary:['chest'],secondary:[],equipment:['bench','bands'],mechanics:'compound',tracking:'weight_reps',met:5,created_at:1,updated_at:1,deleted:false});
c.put({id:'c3',name:{uk:'Блок щось',en:'Cable thing'},group:'arms',primary:['biceps'],secondary:[],equipment:['cable'],mechanics:'isolation',tracking:'weight_reps',met:3.5,created_at:1,updated_at:1,deleted:false});
tx.objectStore('workouts').put({id:'w1',start:Date.now()-86400000,end:Date.now()-86400000+3600000,dur:60,name:{uk:'Старе',en:'Old'},items:[{ex:'c2',name:{uk:'Жим на лаві з резинкою',en:'Band bench'},tracking:'weight_reps',sets:[{w:40,r:10,done:true}]},{ex:'calf_raise',name:{uk:'Литки',en:'Calves'},tracking:'weight_reps',sets:[{w:60,r:15,done:true}]}],created_at:1,updated_at:1,deleted:false});
tx.objectStore('meta').put({id:'seeded',value:1});tx.objectStore('meta').put({id:'device',value:'d'});
tx.oncomplete=()=>{d.close();res()}}})}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(**LAUNCH)
    ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2); pg=await ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type in("error","warning") and '404' not in m.text else None)
    await pg.goto(BASE+"/README.md"); await pg.evaluate(SEED)
    await pg.goto(BASE+"/"); await pg.wait_for_timeout(1200)
    print("toast:", await pg.text_content("#toast"))
    # history shows old workout
    await pg.click(".wk .dy >> nth=%d" % 0) 
    await pg.click("[data-act=tab][data-t=ex]"); await pg.fill("#q","резинк"); await pg.wait_for_timeout(100)
    print("custom row:", await pg.locator("#exl .item small").first.text_content())
    await pg.click("#exl [data-act=exd]"); await pg.wait_for_timeout(200)
    print("custom gear chips:", await pg.locator(".gear .gchip").all_text_contents())
    await pg.click("[data-act=tab][data-t=ex]"); await pg.fill("#q",""); 
    await pg.click("[data-act=exMode][data-v=eq]"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=os.path.join(OUT,"g1.png"))
    print("cat chips:", await pg.locator("[data-act=eqCat]").all_text_contents())
    await pg.fill("#eqq","rope"); await pg.wait_for_timeout(100); print("search 'rope':", await pg.locator("#eql .item b").all_text_contents())
    await pg.fill("#eqq","канат"); await pg.wait_for_timeout(100); print("search 'канат':", await pg.locator("#eql .item b").all_text_contents())
    await pg.fill("#eqq","бамперн"); await pg.wait_for_timeout(100); print("search variant 'бамперн':", await pg.locator("#eql .item b").all_text_contents())
    await pg.fill("#eqq",""); await pg.click("[data-act=eqCat][data-c=cable_machines]"); await pg.wait_for_timeout(100)
    await pg.click("#eql [data-act=eqd][data-id=cable]"); await pg.wait_for_timeout(200)
    print("cable acc:", await pg.locator(".sec >> nth=0").locator(".item b").all_text_contents())
    await pg.screenshot(path=os.path.join(OUT,"g2.png"), full_page=True)
    await pg.click("[data-act=eqd][data-id=rope]"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=os.path.join(OUT,"g3.png"), full_page=True)
    print("rope ex:", await pg.locator(".sec >> nth=1").locator(".item b").all_text_contents())
    await pg.click("[data-act=exd][data-id=triceps_pushdown]"); await pg.wait_for_timeout(200)
    print("pushdown gear:", await pg.locator(".gear .gchip").all_text_contents()); await pg.screenshot(path=os.path.join(OUT,"g4.png"))
    # English
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("[data-act=lang][data-v=en]"); await pg.wait_for_timeout(300)
    await pg.click("[data-act=tab][data-t=ex]"); await pg.click("[data-act=eqCat][data-c=all]"); await pg.wait_for_timeout(200)
    print("EN first rows:", (await pg.locator("#eql .item b").all_text_contents())[:4], (await pg.locator("#eql .item small").all_text_contents())[:2])
    await pg.screenshot(path=os.path.join(OUT,"g5.png"))
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("[data-act=lang][data-v=uk]"); await pg.wait_for_timeout(300)
    # new exercise with accessory
    await pg.click("[data-act=tab][data-t=ex]"); await pg.click("[data-act=exMode][data-v=ex]"); await pg.click("[data-act=exnew]"); await pg.wait_for_timeout(200)
    await pg.fill("#nn","Згинання на блоці"); await pg.select_option("#ne","low_pulley"); await pg.click("[data-act=nacc][data-id=straight_bar]"); await pg.click("[data-act=nxm][data-k=p][data-m=biceps]"); await pg.click("[data-act=nxsave]"); await pg.wait_for_timeout(300)
    await pg.fill("#q","Згинання на блоці"); await pg.click("#exl [data-act=exd]"); await pg.wait_for_timeout(200)
    print("new ex gear:", await pg.locator(".gear .gchip").all_text_contents())
    # history sheet still fine
    await pg.click("[data-act=tab][data-t=home]"); await pg.click("[data-act=hist] >> nth=0"); await pg.wait_for_timeout(200)
    print("history:", await pg.locator("#panel .hs").all_text_contents())
    print("ERRS",errs)
    if errs: sys.exit(1); await b.close()
asyncio.run(main())
