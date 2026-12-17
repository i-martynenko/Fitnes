# Кардіо (темп, ACSM-калорії), вага тіла в підтягуваннях, форма нової вправи.
# Запуск: див. tests/README.md (потрібен запущений локальний сервер і Playwright).
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("FITNES_URL", "http://localhost:8000").rstrip("/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
LAUNCH = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(**LAUNCH)
    ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2); pg=await ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type in("error","warning") and '404' not in m.text else None)
    await pg.goto(BASE+"/"); await pg.wait_for_timeout(1000)
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=demo]"); await pg.click("[data-act=demoYes]"); await pg.wait_for_timeout(500)
    await pg.click("[data-act=tab][data-t=home]")
    await pg.click(".hero [data-act=start]"); await pg.click("[data-act=newW][data-t='']"); await pg.click("[data-act=go][data-skip]")
    await pg.click("#scr [data-act=addEx]"); await pg.click("[data-act=pick][data-id=treadmill]"); await pg.wait_for_timeout(200)
    await pg.fill("#dist0_0","5"); await pg.fill("#t0_0","25:00"); await pg.fill("#incl0_0","3"); await pg.wait_for_timeout(300)
    print("cardio line:", await pg.text_content("#cm0_0"))
    await pg.click("#scr [data-act=addEx] >> nth=-1"); await pg.click("[data-act=pick][data-id=pull_up]"); await pg.wait_for_timeout(200)
    print("bw hint:", await pg.locator(".exh .note").first.text_content())
    await pg.fill("#w1_0","10"); await pg.wait_for_timeout(100)
    await pg.screenshot(path=os.path.join(OUT,"f1.png"), full_page=True)
    # do sets: treadmill + 1 pull-up set
    await pg.click("[data-act=tog][data-i='0'][data-j='0']"); await pg.click("[data-act=tog][data-i='1'][data-j='0']"); await pg.wait_for_timeout(200)
    await pg.click(".ah [data-act=end]"); await pg.wait_for_timeout(300)
    print("summary:", await pg.locator(".stats.s4 .st b").all_text_contents())
    await pg.click("[data-act=save]"); await pg.wait_for_timeout(300)
    await pg.click(".hero [data-act=hist]"); await pg.wait_for_timeout(200)
    print("hist sets:", await pg.locator("#panel .hs small").all_text_contents())
    await pg.screenshot(path=os.path.join(OUT,"f2.png"))
    await pg.keyboard.press("Escape")
    # new exercise form
    await pg.click("[data-act=tab][data-t=ex]"); await pg.click("[data-act=exnew]"); await pg.wait_for_timeout(200)
    await pg.select_option("#ntr","cardio"); await pg.wait_for_timeout(100)
    print("cardio box visible:", await pg.is_visible("#ncardio"), "bw visible:", await pg.is_visible("#nbwrow"), "met:", await pg.input_value("#nmet"))
    await pg.select_option("#ntr","reps"); await pg.wait_for_timeout(100)
    print("reps -> bw visible:", await pg.is_visible("#nbwrow"), "met:", await pg.input_value("#nmet"))
    await pg.click("[data-act=nmetc][data-v='3.5']"); await pg.select_option("#nm","compound")
    print("touched met stays:", await pg.input_value("#nmet"))
    await pg.select_option("#ntr","cardio"); await pg.fill("#nn","Велотренажер"); await pg.click("[data-act=nacsm]"); await pg.click("[data-act=ncf][data-k=incl]")
    await pg.fill("#nmet","6.8"); await pg.click("[data-act=nxm][data-k=p][data-m=quads]")
    await pg.screenshot(path=os.path.join(OUT,"f3.png"), full_page=True)
    await pg.click("[data-act=nxsave]"); await pg.wait_for_timeout(300)
    await pg.fill("#q","Велотр"); await pg.wait_for_timeout(100); await pg.click("#exl [data-act=exd]"); await pg.wait_for_timeout(200)
    print("custom tags:", await pg.locator(".tags span").all_text_contents())
    await pg.click("[data-act=tab][data-t=ex]"); await pg.fill("#q",""); await pg.click("[data-act=grp][data-g=cardio]"); await pg.click("#exl [data-act=exd][data-id=treadmill]"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=os.path.join(OUT,"f4.png"), full_page=True)
    print("ERRS",errs)
    if errs: sys.exit(1); await b.close()
asyncio.run(main())
