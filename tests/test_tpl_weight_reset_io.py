# Вага в шаблоні (одна / по підходах), експорт та імпорт шаблонів (імпорт ДОДАЄ нові), «Скинути дані» з вибором.
# Запуск: див. tests/README.md (потрібен запущений локальний сервер і Playwright).
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("FITNES_URL", "http://localhost:8000").rstrip("/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
LAUNCH = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}
DBGET = """async(store)=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const rows=await new Promise(r=>{const q=d.transaction(store).objectStore(store).getAll();q.onsuccess=()=>r(q.result)});d.close();return rows.filter(x=>!x.deleted)}"""
FAIL = []
def check(name, ok, extra=""):
    print(("  OK  " if ok else "  FAIL") + " " + name + (" — " + str(extra) if extra else ""))
    if not ok: FAIL.append(name)

async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(**LAUNCH)
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, accept_downloads=True)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error",) and '404' not in m.text else None)
    await pg.goto(BASE + "/"); await pg.wait_for_timeout(1200)
    await pg.evaluate("()=>{try{delete navigator.__proto__.canShare}catch(e){}}")

    # ---------- 1. вага в шаблоні ----------
    await pg.click("[data-act=tab][data-t=more]")
    await pg.click("[data-act=tpled][data-id=tpl-default-1]"); await pg.wait_for_timeout(200)
    await pg.fill("#tpw0", "60")                         # жим: одна вага на всі
    await pg.fill("#tpsets1", "3")
    await pg.click("[data-act=tpWs][data-i='1']"); await pg.wait_for_timeout(100)   # друга вправа: по підходах
    await pg.fill("#tpws1_0", "20"); await pg.fill("#tpws1_1", "22,5"); await pg.fill("#tpws1_2", "25")
    await pg.fill("#tpsets1", "4"); await pg.wait_for_timeout(100)                  # 4-й підхід з'являється зі значенням 25
    v4 = await pg.input_value("#tpws1_3")
    check("4-й підхід успадкував вагу", v4 == "25", v4)
    await pg.screenshot(path=os.path.join(OUT, "w1_editor.png"), full_page=True)
    await pg.click("[data-act=tpSave]"); await pg.wait_for_timeout(300)
    tp = [x for x in await pg.evaluate(DBGET, "templates") if x["id"] == "tpl-default-1"][0]
    i0, i1 = tp["items"][0], tp["items"][1]
    check("w збережено в кг", i0["w"] == 60 and i0["ws"] is None, (i0["w"], i0["ws"]))
    check("ws збережено", i1["ws"] == [20, 22.5, 25, 25] and i1["w"] is None and i1["sets"] == 4, (i1["ws"], i1["sets"]))

    # старт тренування з шаблону — ваги підставились
    await pg.click("[data-act=tab][data-t=home]"); await pg.click("[data-act=start]")
    await pg.click("[data-act=newW][data-t=tpl-default-1]"); await pg.wait_for_timeout(200)
    await pg.click("[data-act=go]"); await pg.wait_for_timeout(300)
    w = await pg.evaluate("async()=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const a=await new Promise(r=>{const q=d.transaction('active').objectStore('active').get('current');q.onsuccess=()=>r(q.result)});d.close();return a.w}")
    check("тренування: вага 60 у всіх підходах", [s["w"] for s in w["items"][0]["sets"]] == [60] * len(w["items"][0]["sets"]), [s["w"] for s in w["items"][0]["sets"]])
    check("тренування: вага по підходах", [s["w"] for s in w["items"][1]["sets"]] == [20, 22.5, 25, 25], [s["w"] for s in w["items"][1]["sets"]])
    await pg.screenshot(path=os.path.join(OUT, "w2_active.png"), full_page=True)

    # назад до «одна на всі» — береться перша вага
    await pg.click("[data-act=tab][data-t=more]")
    await pg.click("[data-act=tpled][data-id=tpl-default-1]"); await pg.wait_for_timeout(200)
    await pg.click("[data-act=tpWs][data-i='1']"); await pg.wait_for_timeout(100)
    check("перемикач назад: перша вага", await pg.input_value("#tpw1") == "20")
    await pg.click("[data-act=back]"); await pg.wait_for_timeout(200)

    # ---------- 2. експорт шаблонів ----------
    await pg.click("[data-act=tplExp]"); await pg.wait_for_timeout(200)
    await pg.click("#txl .chk >> nth=2")   # зняти третій
    await pg.screenshot(path=os.path.join(OUT, "w3_export.png"))
    await pg.click("[data-act=tplExpGo]"); await pg.wait_for_timeout(200)
    async with pg.expect_download() as dl:
        await pg.click("[data-act=share]")
    path = await (await dl.value).path(); o = json.load(open(path))
    check("файл шаблонів", o["format"] == "fitnes-templates" and len(o["templates"]) == 2, (o["format"], len(o["templates"])))
    check("без id і днів", all("id" not in t and "days" not in t for t in o["templates"]))
    check("вага у файлі", o["templates"][0]["items"][1]["ws"] == [20, 22.5, 25, 25])
    lb = await pg.evaluate("async()=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const m=await new Promise(r=>{const q=d.transaction('meta').objectStore('meta').get('last_backup');q.onsuccess=()=>r(q.result)});d.close();return m}")
    check("експорт шаблонів не рахується бекапом", lb is None, lb)

    # файл із своєю вправою та невідомою вправою
    o["exercises_custom"] = [{"id": "my_cool_ex", "name": {"uk": "Моя вправа", "en": "My ex"}, "group": "chest", "primary": ["chest"], "tracking": "weight_reps", "created_at": 1, "updated_at": 1, "deleted": False}]
    o["templates"][1]["items"].append({"ex": "my_cool_ex", "sets": 2, "reps": 8, "w": 30})
    o["templates"][1]["items"].append({"ex": "no_such_ex", "sets": 2})
    p2 = os.path.join(OUT, "tpl_in.json"); json.dump(o, open(p2, "w"), ensure_ascii=False)

    # ---------- 3. імпорт (додає нові) ----------
    before = await pg.evaluate(DBGET, "templates")
    await pg.set_input_files("#tmf", p2); await pg.wait_for_timeout(300)
    await pg.screenshot(path=os.path.join(OUT, "w4_import.png"))
    txt = await pg.inner_text(".sheet") if await pg.query_selector(".sheet") else await pg.inner_text("body")
    check("попередження про невідому вправу", "no_such_ex" in txt)
    await pg.click("[data-act=tplImpGo]"); await pg.wait_for_timeout(300)
    after = await pg.evaluate(DBGET, "templates")
    new = [x for x in after if x["id"] not in {y["id"] for y in before}]
    check("додано 2 нових, старі на місці", len(after) == len(before) + 2 and len(new) == 2, (len(before), len(after)))
    names = sorted(x["name"]["uk"] for x in new)
    check("назви з номером", all("(2)" in n for n in names), names)
    imp2 = [x for x in new if any(i["ex"] == "my_cool_ex" for i in x["items"])]
    check("невідома вправа пропущена, своя додана", imp2 and not any(i["ex"] == "no_such_ex" for i in imp2[0]["items"]))
    cx = await pg.evaluate(DBGET, "exercises_custom")
    check("своя вправа імпортована", any(e["id"] == "my_cool_ex" for e in cx))
    # повторний імпорт — ще раз додає, з номером (3)
    await pg.set_input_files("#tmf", p2); await pg.wait_for_timeout(300)
    await pg.click("[data-act=tplImpGo]"); await pg.wait_for_timeout(300)
    after2 = await pg.evaluate(DBGET, "templates")
    check("повторний імпорт додає ще 2 з (3)", len(after2) == len(after) + 2 and sum("(3)" in x["name"]["uk"] for x in after2) == 2)
    # не той файл
    bad = os.path.join(OUT, "bad.json"); json.dump({"hello": 1}, open(bad, "w"))
    await pg.set_input_files("#tmf", bad); await pg.wait_for_timeout(300)
    check("чужий файл — тост", "не файл шаблонів" in await pg.inner_text("body"))
    await pg.wait_for_timeout(2500)

    # ---------- 4. «Скинути дані» з вибором ----------
    await pg.click("[data-act=demo]"); await pg.click("[data-act=demoYes]"); await pg.wait_for_timeout(400)
    await pg.click("[data-act=theme][data-v=light]"); await pg.wait_for_timeout(100)
    hist = await pg.evaluate(DBGET, "workouts"); body = await pg.evaluate(DBGET, "body")
    check("демо завантажено", len(hist) > 0 and len(body) > 0, (len(hist), len(body)))
    await pg.click("[data-act=reset]"); await pg.wait_for_timeout(200)
    await pg.click("[data-act=resetYes]"); await pg.wait_for_timeout(200)
    check("нічого не вибрано — нічого не видалено", len(await pg.evaluate(DBGET, "workouts")) == len(hist))
    await pg.click("#rsl [data-k=workouts]"); await pg.click("#rsl [data-k=settings]")
    await pg.screenshot(path=os.path.join(OUT, "w5_reset.png"))
    await pg.click("[data-act=resetYes]"); await pg.wait_for_timeout(500)
    check("тренування видалено", len(await pg.evaluate(DBGET, "workouts")) == 0)
    check("виміри залишились", len(await pg.evaluate(DBGET, "body")) == len(body))
    check("шаблони залишились", len(await pg.evaluate(DBGET, "templates")) == len(after2))
    th = await pg.evaluate("()=>JSON.parse(localStorage.getItem('fitnes.settings')||'{}').theme||'dark'")
    check("налаштування скинуто (тема dark)", th == "dark", th)
    # скинути шаблони — повертаються стандартні, план без «битих» посилань
    await pg.click("[data-act=tab][data-t=more]")
    await pg.click("[data-act=reset]"); await pg.click("#rsl [data-k=templates]"); await pg.click("#rsl [data-k=custom]")
    await pg.click("[data-act=resetYes]"); await pg.wait_for_timeout(500)
    tps = await pg.evaluate(DBGET, "templates")
    check("стандартні шаблони повернулись", sorted(x["id"] for x in tps) == ["tpl-default-1", "tpl-default-2", "tpl-default-3"], [x["id"] for x in tps])
    check("ваги в стандартних — порожні", all(i.get("w") is None for i in tps[0]["items"]))
    wk = [x for x in await pg.evaluate(DBGET, "plan") if x["id"] == "week"][0]["week"]
    check("план посилається лише на наявні шаблони", all(v in {x["id"] for x in tps} for v in wk.values()), wk)
    check("свої вправи видалено", len(await pg.evaluate(DBGET, "exercises_custom")) == 0)
    check("виміри досі на місці", len(await pg.evaluate(DBGET, "body")) == len(body))

    check("ERRS []", not errs, errs)
    print("ERRS", errs)
    await b.close()
  if FAIL: print("ПРОВАЛЕНО:", FAIL); sys.exit(1)

asyncio.run(main())
