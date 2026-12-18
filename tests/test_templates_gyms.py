# Шаблони (міграція формату, редактор, тижневий план, «зберегти як шаблон»), зали (пресети, доступність, заміни), бекап.
# Запуск: див. tests/README.md (потрібен запущений локальний сервер і Playwright).
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("FITNES_URL", "http://localhost:8000").rstrip("/")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out"); os.makedirs(OUT, exist_ok=True)
LAUNCH = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {}
SEED="""async()=>{await new Promise((res)=>{const r=indexedDB.open('fitnes',2);r.onupgradeneeded=()=>{const d=r.result;['workouts','body','templates','plan','exercises_custom','active','meta','profile'].forEach(s=>d.createObjectStore(s,{keyPath:'id'}))};r.onsuccess=()=>{const d=r.result;const tx=d.transaction(['templates','plan','meta','body'],'readwrite');
const T=tx.objectStore('templates');
T.put({id:'tpl-default-1',name:{uk:'Груди + трицепс',en:'Chest + triceps'},ex:['bench_press','incline_db_press','dips','skull_crusher'],order:0,created_at:0,updated_at:0,deleted:false});
T.put({id:'tpl-default-2',name:{uk:'Спина + біцепс',en:'Back + biceps'},ex:['pull_up','bb_row','bb_curl'],order:1,created_at:0,updated_at:0,deleted:false});
T.put({id:'tpl-default-3',name:{uk:'Ноги + прес',en:'Legs + core'},ex:['back_squat','db_lunge','calf_raise','plank'],order:2,created_at:0,updated_at:0,deleted:false});
T.put({id:'my-old',name:{uk:'Мій старий',en:'My old'},ex:['ohp','lateral_raise'],order:3,created_at:5,updated_at:5,deleted:false});
tx.objectStore('plan').put({id:'week',week:{0:'tpl-default-1',2:'tpl-default-2',4:'tpl-default-3'},created_at:0,updated_at:0,deleted:false});
tx.objectStore('body').put({id:'b1',d:Date.now()-86400000,w:80,created_at:1,updated_at:1,deleted:false});
tx.objectStore('meta').put({id:'seeded',value:1});tx.objectStore('meta').put({id:'device',value:'d'});
tx.oncomplete=()=>{d.close();res()}}})}"""
DBGET="""async(store)=>{const d=await new Promise(r=>{const q=indexedDB.open('fitnes');q.onsuccess=()=>r(q.result)});const o={version:d.version};o.rows=await new Promise(r=>{const q=d.transaction(store).objectStore(store).getAll();q.onsuccess=()=>r(q.result)});const m=await new Promise(r=>{const q=d.transaction('meta').objectStore('meta').get('data_version');q.onsuccess=()=>r(q.result)});o.dv=m&&m.value;d.close();return o}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(**LAUNCH)
    ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,accept_downloads=True); pg=await ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type in("error","warning") and '404' not in m.text else None)
    await pg.goto(BASE+"/README.md"); await pg.evaluate(SEED)
    await pg.goto(BASE+"/"); await pg.wait_for_timeout(1200)
    r=await pg.evaluate(DBGET,'templates')
    print("1 migration: version",r['version'],"data_version",r['dv'])
    for t in r['rows']: print("   ",t['id'],'ex' in t,[ (i['ex'],i['sets'],i['reps'],i['rest']) for i in t.get('items',[])][:2])
    # --- edit template 1
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("[data-act=tpled][data-id=tpl-default-1]"); await pg.wait_for_timeout(200)
    await pg.fill("#tpsets0","5"); await pg.fill("#tprest0","200"); await pg.fill("#tpnote0","пауза внизу")
    await pg.click("[data-act=tpMove][data-i='1'][data-d='-1']"); await pg.click("[data-act=tpDel][data-i='3']")
    await pg.click("[data-act=tpAdd]"); await pg.fill("#pkq","тяга верх"); await pg.wait_for_timeout(100); await pg.click("#pkl [data-act=tpPick] >> nth=0"); await pg.wait_for_timeout(100)
    await pg.click("[data-act=tpDay][data-d='5']")
    await pg.screenshot(path=os.path.join(OUT,"h1.png"), full_page=True)
    await pg.click("[data-act=tpSave]"); await pg.wait_for_timeout(300)
    r=await pg.evaluate(DBGET,'templates'); t1=[t for t in r['rows'] if t['id']=='tpl-default-1'][0]
    print("2 edited:", [(i['ex'],i['sets'],i['reps'],i['rest'],i['note']) for i in t1['items']])
    w=await pg.evaluate(DBGET,'plan'); print("   week:", [x['week'] for x in w['rows'] if x['id']=='week'][0])
    # --- weekly plan select: Sunday -> my-old
    await pg.select_option("#wp6","my-old"); await pg.wait_for_timeout(300)
    w=await pg.evaluate(DBGET,'plan'); print("3 week after select:", [x['week'] for x in w['rows'] if x['id']=='week'][0])
    # --- start workout from template 1
    await pg.click("[data-act=tab][data-t=home]"); await pg.click("[data-act=goToday]") if await pg.locator("[data-act=goToday]").count() else None
    await pg.click(".hero [data-act=start]"); await pg.click("[data-act=newW][data-t=tpl-default-1]"); await pg.click("[data-act=go][data-skip]"); await pg.wait_for_timeout(200)
    sets0=await pg.locator(".exb >> nth=0").locator(".sr:not(.hd)").count()
    print("4 workout: sets in ex0 =",sets0,"note:",await pg.locator(".tnote").first.text_content(),"reps0:",await pg.input_value("#r0_0"))
    await pg.click("[data-act=go1]"); await pg.wait_for_timeout(300); await pg.click("[data-act=fin]"); await pg.wait_for_timeout(300)
    print("   rest timer:", await pg.text_content("#rl"))
    await pg.click("[data-act=skip]"); await pg.click(".ah [data-act=end]"); await pg.wait_for_timeout(200)
    await pg.click("[data-act=save]"); await pg.wait_for_timeout(300)
    # --- save as template from history
    await pg.click(".hero [data-act=hist]"); await pg.click("[data-act=tplFromH]"); await pg.wait_for_timeout(200)
    await pg.fill("#tpn","З історії"); await pg.click("[data-act=tpSave]"); await pg.wait_for_timeout(300)
    r=await pg.evaluate(DBGET,'templates'); h=[t for t in r['rows'] if t['name']['uk']=='З історії']
    print("5 from history:", [(i['ex'],i['sets'],i['reps']) for i in h[0]['items']] if h else None)
    # --- gyms
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=gymNew]"); await pg.fill("#gnn","Дім"); await pg.click("[data-act=gymCreate][data-v=home]"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=os.path.join(OUT,"h2.png"))
    await pg.click("[data-act=gyT][data-id=ez_bar]"); await pg.click("[data-act=gymSave]"); await pg.wait_for_timeout(300)
    g=await pg.evaluate(DBGET,'gyms'); print("6 gyms:", [(x['name'],x['active'],len(x['equipment']),len(x['attachments'])) for x in g['rows']])
    await pg.click("[data-act=tab][data-t=ex]"); await pg.wait_for_timeout(200)
    tot=await pg.locator("#exl .item").count(); na=await pg.locator("#exl .item.na").count()
    await pg.click("[data-act=exAvail]"); await pg.wait_for_timeout(100); av=await pg.locator("#exl .item").count()
    print("7 exercises total",tot,"unavailable",na,"available-only",av)
    await pg.screenshot(path=os.path.join(OUT,"h3.png"))
    await pg.click("[data-act=exAvail]"); await pg.fill("#q","жим штанги"); await pg.click("#exl [data-act=exd]"); await pg.wait_for_timeout(200)
    print("8 bench warn:", await pg.locator(".warn").first.text_content()); print("   alternatives:", await pg.locator(".item b").all_text_contents())
    await pg.screenshot(path=os.path.join(OUT,"h4.png"), full_page=True)
    await pg.click(".gear [data-act=eqd][data-id=barbell]"); await pg.wait_for_timeout(200); await pg.click("[data-act=eqGym]"); await pg.wait_for_timeout(300)
    await pg.click("[data-act=back]"); await pg.wait_for_timeout(200)
    print("   after adding barbell, warn:", await pg.locator(".warn").count())
    # second gym full, activate
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=gymNew]"); await pg.fill("#gnn","Зал"); await pg.click("[data-act=gymCreate][data-v=full]"); await pg.click("[data-act=gymSave]"); await pg.wait_for_timeout(300)
    await pg.screenshot(path=os.path.join(OUT,"h5.png"))
    g=await pg.evaluate(DBGET,'gyms'); gid=[x['id'] for x in g['rows'] if x['name']=='Зал'][0]
    await pg.click(f"#scr [data-act=gymAct][data-id='{gid}']"); await pg.wait_for_timeout(300)
    g=await pg.evaluate(DBGET,'gyms'); print("9 active:", [(x['name'],x['active']) for x in g['rows']])
    # export/reset/import
    await pg.click("[data-act=tab][data-t=more]"); await pg.click("#scr [data-act=exp]"); await pg.wait_for_timeout(300)
    async with pg.expect_download() as di: await pg.click("[data-act=share]")
    dl=await di.value; await dl.save_as(os.path.join(OUT,"b3.json")); bk=json.load(open(os.path.join(OUT,"b3.json")))
    print("10 backup gyms:", len(bk['data']['gyms']), "templates items:", all('items' in x for x in bk['data']['templates']))
    await pg.click("#scr [data-act=reset]"); await pg.click("[data-act=chkAll][data-v='1']"); await pg.click("[data-act=resetYes]"); await pg.wait_for_timeout(400)
    await pg.click("[data-act=tab][data-t=more]"); await pg.set_input_files("#imf",os.path.join(OUT,"b3.json")); await pg.wait_for_timeout(400); await pg.click("[data-act=impMerge]"); await pg.wait_for_timeout(400)
    g=await pg.evaluate(DBGET,'gyms'); r=await pg.evaluate(DBGET,'templates')
    print("11 after import: gyms", [(x['name'],x['active']) for x in g['rows']], "templates", len([x for x in r['rows'] if not x['deleted']]))
    t1=[t for t in r['rows'] if t['id']=='tpl-default-1'][0]; print("   tpl1 kept edits:", t1['items'][0]['sets'], t1['items'][0]['rest'])
    print("ERRS",errs)
    if errs: sys.exit(1); await b.close()
asyncio.run(main())
