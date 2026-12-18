# Ядро: порожній старт, демо, відновлення тренування після перезавантаження, кг/lb, експорт → скидання → імпорт, повторний імпорт без дублікатів.
# Запуск: див. tests/README.md (потрібен запущений локальний сервер і Playwright).
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("FITNES_URL", "http://localhost:8000").rstrip("/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
LAUNCH = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}
CNT="""async()=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const c={};for(const n of ['workouts','body','templates','plan','active']){c[n]=await new Promise(r=>{const q=d.transaction(n).objectStore(n).getAll();q.onsuccess=()=>r(q.result.filter(x=>!x.deleted).length)})}d.close();return c}"""
ACT="""async()=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const v=await new Promise(r=>{const q=d.transaction('active').objectStore('active').get('current');q.onsuccess=()=>r(q.result)});d.close();return v&&{ph:v.w.ph,w0:v.w.items[0].sets[0].w,w1:v.w.items[0].sets[1].w}}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(**LAUNCH)
    ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,accept_downloads=True)
    pg=await ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type=="error" and 'favicon' not in m.text and '404' not in m.text else None)
    await pg.goto(BASE+"/"); await pg.wait_for_timeout(1000)
    await pg.screenshot(path=os.path.join(OUT,"c1.png")); print("1 clean:",await pg.evaluate(CNT), "empty shown:", await pg.locator(".empty").count())
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=demo]"); await pg.click("[data-act=demoYes]"); await pg.wait_for_timeout(500)
    print("2 demo:",await pg.evaluate(CNT))
    await pg.click("[data-act=tab][data-t=home]"); await pg.click("[data-act=goToday]") if await pg.locator("[data-act=goToday]").count() else None
    await pg.click(".hero [data-act=start]"); await pg.click("[data-act=newW] >> nth=0"); await pg.click("[data-act=go][data-skip]")
    await pg.click("[data-act=go1]"); await pg.wait_for_timeout(1100); await pg.click("[data-act=fin]"); await pg.wait_for_timeout(500)
    print("3 before reload:",await pg.evaluate(ACT))
    await pg.reload(); await pg.wait_for_timeout(1200)
    print("3 after reload: view rest timer present:",await pg.locator("#rl").count(), await pg.locator("#rl").text_content() if await pg.locator("#rl").count() else None)
    await pg.screenshot(path=os.path.join(OUT,"c3.png"))
    # units
    a=await pg.evaluate(ACT)
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("[data-act=unit][data-v=lb]"); await pg.wait_for_timeout(300)
    await pg.click("[data-act=toW]"); await pg.wait_for_timeout(200)
    v_disp=await pg.input_value("#w0_1"); b2=await pg.evaluate(ACT)
    await pg.fill("#w0_1","100"); await pg.wait_for_timeout(700); c=await pg.evaluate(ACT)
    print("4 units: before",a,"after switch",b2,"displayed lb",v_disp,"after typing 100lb",c)
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("[data-act=unit][data-v=kg]"); await pg.wait_for_timeout(200)
    # finish & save
    await pg.click("[data-act=toW]"); await pg.click(".ah [data-act=end]"); await pg.wait_for_timeout(200); await pg.click("[data-act=save]"); await pg.wait_for_timeout(400)
    print("5 saved:",await pg.evaluate(CNT))
    # export
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=exp]"); await pg.wait_for_timeout(300)
    async with pg.expect_download() as di: await pg.click("[data-act=share]")
    dl=await di.value; await dl.save_as(os.path.join(OUT,"backup.json")); print("6 export file:",dl.suggested_filename)
    before=await pg.evaluate(CNT)
    await pg.click("#scr [data-act=reset]"); await pg.click("[data-act=chkAll][data-v='1']"); await pg.click("[data-act=resetYes]"); await pg.wait_for_timeout(500)
    print("7 after reset:",await pg.evaluate(CNT))
    await pg.click("[data-act=tab][data-t=more]")
    await pg.set_input_files("#imf",os.path.join(OUT,"backup.json")); await pg.wait_for_timeout(500); await pg.screenshot(path=os.path.join(OUT,"c7.png"))
    print("  preview:", await pg.locator("#panel .st b").all_text_contents())
    await pg.click("[data-act=impMerge]"); await pg.wait_for_timeout(500)
    after=await pg.evaluate(CNT); print("8 after import:",after,"before export:",before)
    await pg.set_input_files("#imf",os.path.join(OUT,"backup.json")); await pg.wait_for_timeout(500)
    print("9 reimport preview:", await pg.locator("#panel .st b").all_text_contents())
    await pg.click("[data-act=impMerge]"); await pg.wait_for_timeout(400); print("  after reimport:",await pg.evaluate(CNT))
    await pg.click("[data-act=tab][data-t=more]"); await pg.wait_for_timeout(200); await pg.screenshot(path=os.path.join(OUT,"c9.png"),full_page=True)
    await pg.click("[data-act=tab][data-t=body]"); await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(OUT,"c10.png"))
    print("ERRS",errs)
    if errs: sys.exit(1); await b.close()
asyncio.run(main())
