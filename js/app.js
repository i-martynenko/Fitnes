// ГОЛОВНИЙ ФАЙЛ: запуск, малювання екранів, обробка кнопок і таймери.
import { $, $$, esc, now, today, addDays, addMonths, monthStart, dkey, fmtD, mmss, hms, num } from './util.js';
import { t, tx, lang, loadLang } from './i18n.js';
import {
  S, DB, ACCENTS, NEON, loadData, validate, loadSettings, saveSettings, loadUser, EXM, TPL, mkSets, mkItem, nextSet, doneSets, tplEx, draftFromWorkout,
  saveActive, saveWorkout, discardWorkout, setDayPlan, addCustomExercise, addBody, toU, fromU,
  tplItem, saveTemplate, deleteTemplate, setWeekDay, gymFromPreset, saveGym, deleteGym, setActiveGym, toggleGymItem,
  exportBackup, markBackup, analyzeImport, importBackup, loadDemo, resetData, saveProfile,
  exportTemplates, readTemplatesFile, importTemplates
} from './store.js';
import { V, SHEETS, tabsHTML, exList, eqList, pickList } from './views.js';
import { V_PLAN, SHEETS_PLAN, tpWsHTML } from './views-plan.js';
Object.assign(V, V_PLAN); Object.assign(SHEETS, SHEETS_PLAN);
import { METRICS, metricVal } from './body.js';
import { FIELDS, cardioTxt } from './cardio.js';
import { kgOf } from './store.js';

let UPD = null;   // service worker з новою версією, що чекає на «Оновити»

// ---------- Малювання ----------
function render() {
  const v = S.view || S.tab;
  $('#scr').innerHTML = V[v]();
  $('#tabs').innerHTML = tabsHTML();
  $('#mb').innerHTML = (UPD ? `<button class="mini upd" data-act="update"><span>${t('update_ready')}</span><span>${t('update_now')} ›</span></button>` : '')
    + (S.w && !['active', 'summary', 'pre'].includes(v)
    ? `<button class="mini" data-act="toW"><span>${t('workout')} · <b id="mt" class="num">${hms((now() - S.w.start) / 1000)}</b></span><span>${t('return')} ›</span></button>` : '');
  if (v === 'body') drawW();
}
function nav(v, back = null) { S.view = v; S.back = back; render(); $('#scr').scrollTop = 0; }
function sheet(h) { $('#panel').innerHTML = h; $('#sheet').hidden = false; }
function close() { $('#sheet').hidden = true; }
let tt; function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2600); }

// Тема і акцент. У темі «Неон» кольори задає CSS за атрибутом data-neon (палітра), а не --acc.
function applyLook() {
  const r = document.documentElement;
  r.dataset.ui = S.set.theme;
  if (S.set.theme === 'neon') { r.style.removeProperty('--acc'); r.dataset.neon = NEON[S.set.neon] ? S.set.neon : 'magenta'; }
  else { delete r.dataset.neon; r.style.setProperty('--acc', ACCENTS[S.set.accent] || ACCENTS.coral); }
  const bg = getComputedStyle(r).getPropertyValue('--bg').trim(), m = document.querySelector('meta[name=theme-color]');
  if (m && bg) m.content = bg;
}

// Графік вибраного параметра тіла. Вісь X — за датами (нерівні проміжки між вимірами видно чесно)
function drawW() {
  const sv = $('#wch'); if (!sv) return;
  const pts = S.body.map(b => ({ d: b.d, v: metricVal(b, S.bm) })).filter(p => p.v != null);
  if (pts.length < 2) return;
  const W = sv.clientWidth || 320, H = 150, p = 18, vs = pts.map(q => q.v), pad = Math.max(.4, (Math.max(...vs) - Math.min(...vs)) * .12);
  const mn = Math.min(...vs) - pad, mx = Math.max(...vs) + pad, d0 = pts[0].d, d1 = pts.at(-1).d || d0 + 1;
  const x = d => p + (d - d0) / Math.max(1, d1 - d0) * (W - 2 * p), y = a => 8 + (mx - a) / (mx - mn) * (H - 36);
  const lab = new Set([0, pts.length - 1, Math.round((pts.length - 1) / 3), Math.round(2 * (pts.length - 1) / 3)].filter(i => pts.length < 4 ? i === 0 || i === pts.length - 1 : true));
  sv.setAttribute('viewBox', `0 0 ${W} ${H}`);
  sv.innerHTML = `<polyline points="${pts.map(q => x(q.d) + ',' + y(q.v)).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>`
    + pts.map((q, i) => `<circle cx="${x(q.d)}" cy="${y(q.v)}" r="${i === pts.length - 1 ? 5.5 : 3.5}" fill="${i === pts.length - 1 ? 'var(--acc)' : 'var(--card)'}" stroke="var(--acc)" stroke-width="2"><title>${fmtD(q.d)}: ${q.v}</title></circle>`).join('')
    + [...lab].map(i => `<text x="${x(pts[i].d)}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" fill="var(--mut)" font-size="13">${fmtD(pts[i].d)}</text>`).join('');
}

// ---------- Тренування ----------
// Нове тренування. З шаблону: кількість підходів, повтори, вага і відпочинок — із цілей шаблону.
// Вага: окрема на підхід (ws) → одна на всі (w) → з минулого разу. Без шаблону — як у минулий раз.
function newWorkout() {
  const p = S.pend || { name: null, ids: [] };
  const items = (p.items || p.ids.map(id => ({ ex: id }))).map(ti => {
    const base = mkSets(ti.ex), tr = EXM(ti.ex).tracking, n = ti.sets || base.length;
    const sets = Array.from({ length: n }, (_, j) => { const src = { ...(base[j] || base.at(-1) || {}) }; if (ti.reps != null && tr !== 'cardio') src.r = ti.reps;
      const tw = ti.ws?.[j] ?? ti.w; if (tw != null && (tr === 'weight_reps' || tr === 'reps')) src.w = tw;
      src.done = false; return src; });
    return { ...mkItem(ti.ex, sets), rest: ti.rest || null, note: ti.note || '' };
  });
  S.w = { id: null, name: p.name, template_id: p.tpl || null, start: now(), items, ph: 'idle', cur: null };
  S.w.cur = nextSet();
}
// Після кожної зміни тренування — зберегти в active
const changed = () => { saveActive().catch(dbErr); };
const dbErr = e => { console.error(e); toast(t('db_error')); };

// Тимчасові дані експорту / імпорту (між кроками в шторці)
let EXPORT = null, IMPORT = null, TIMPORT = null;

// ---------- Дії кнопок (data-act="…") ----------
const A = {
  tab(b) { S.tab = b.dataset.t; close(); nav(null); },
  close,
  back() { nav(S.back); },

  // календар і план
  day(b) { S.day = +b.dataset.d; S.cm = monthStart(S.day); render(); },
  week(b) { S.day = addDays(S.day, 7 * b.dataset.n); S.cm = monthStart(S.day); render(); },
  mon(b) { S.cm = addMonths(S.cm, +b.dataset.n); render(); },
  openCal() { S.cm = monthStart(S.day); nav('cal'); },
  goToday() { S.day = today(); S.cm = monthStart(S.day); render(); },
  plan(b) { S.planDay = +b.dataset.d; sheet(SHEETS.plan(S.planDay)); },
  async setPlan(b) { const v = b.dataset.v; await setDayPlan(S.planDay, v === '-' ? null : v); close(); render(); toast(t('plan_saved')); },

  // старт тренування
  start() { sheet(SHEETS.start()); },
  newW(b) { const tp = TPL(b.dataset.t); S.pend = tp ? { name: tp.name, ids: tplEx(tp), items: tp.items, tpl: tp.id } : { name: null, ids: [] }; close(); nav('pre', S.view); },
  startEx(b) { const e = EXM(b.dataset.id); S.pend = { name: e.name, ids: [e.id] }; nav('pre', 'exd'); },
  repeat(b) { const h = S.hist.find(x => x.id === b.dataset.id), d = draftFromWorkout(h); S.pend = { name: h.name, ids: d.items.map(i => i.ex), items: d.items, tpl: h.template_id }; close(); nav('pre', S.view); },
  feel(b) { S.feel = +b.dataset.n; $$('[data-act=feel]').forEach(c => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); },
  go(b) {
    newWorkout();
    if (!b.dataset.skip) { const pw = num($('#pw').value); S.w.pre = { weight: pw ? fromU(pw) : null, sleep: num($('#ps').value) || null, feel: S.feel, note: $('#pn').value.trim() }; }
    changed(); nav('active');
  },
  toW() { nav('active'); },

  // підходи і відпочинок
  go1() { const c = nextSet(); if (!c) return; S.w.cur = c; S.w.ph = 'set'; S.w.t0 = now(); changed(); render(); },
  fin() {
    const w = S.w, s = w.items[w.cur.i].sets[w.cur.j];
    s.done = true; s.dur = Math.round((now() - w.t0) / 1000);
    if (EXM(w.items[w.cur.i].ex).tracking === 'cardio' && !s.t) s.t = s.dur;   // кардіо: час відрізка = таймер
    const rest = w.items[w.cur.i].rest || S.set.rest;   // відпочинок з шаблону або з налаштувань
    w.cur = nextSet();
    if (w.cur) { w.ph = 'rest'; w.restTotal = rest; w.restEnd = now() + rest * 1000; }
    else { w.ph = 'idle'; toast(t('all_sets_done')); }
    changed(); render();
  },
  skip() { S.w.ph = 'idle'; S.w.cur = nextSet(); changed(); render(); },
  adj(b) { const d = +b.dataset.d; S.w.restEnd += d * 1000; S.w.restTotal = Math.max(1, S.w.restTotal + d); changed(); },
  tog(b) { const w = S.w, s = w.items[+b.dataset.i].sets[+b.dataset.j]; s.done = !s.done; if (w.ph !== 'set') w.cur = nextSet(); changed(); render(); },
  addSet(b) {
    const it = S.w.items[+b.dataset.i], l = it.sets.at(-1) || { w: 20, r: 10 };
    it.sets.push(EXM(it.ex).tracking === 'cardio' ? { dist: l.dist ?? null, t: null, incl: l.incl ?? null, kcal: null, done: false } : { w: l.w, r: l.r, done: false }); if (S.w.ph === 'idle') S.w.cur = nextSet(); changed(); render(); },
  addEx() { S.pkMode = 'w'; S.pkQ = ''; sheet(SHEETS.pick()); },
  pkAvail(b) { S.pkAvail = !S.pkAvail; b.setAttribute('aria-pressed', S.pkAvail); $('#pkl').innerHTML = pickList(); },
  exAvail() { S.exAvail = !S.exAvail; render(); },
  pick(b) { S.w.items.push(mkItem(b.dataset.id, mkSets(b.dataset.id))); if (S.w.ph === 'idle') S.w.cur = nextSet(); changed(); close(); nav('active'); toast(t('ex_added')); },
  end() { if (!doneSets(S.w).length) { sheet(SHEETS.confirmEnd()); return; } S.w.endT = now(); S.w.ph = 'idle'; changed(); nav('summary'); },
  async discard() { await discardWorkout(); close(); S.tab = 'home'; nav(null); },
  async save() { await saveWorkout(); S.tab = 'home'; S.day = today(); nav(null); toast(t('saved_history')); },
  hist(b) { sheet(SHEETS.hist(S.hist.find(x => x.id === b.dataset.id))); },

  // ---------- редактор шаблону (чернетка S.tdraft) ----------
  tpled(b) { const tp = TPL(b.dataset.id); S.tdraft = structuredClone(tp); close(); nav('tpled', S.view); },
  tplnew() { S.tdraft = { name: { uk: '', en: '' }, items: [] }; close(); nav('tpled', S.view); },
  tplFromW() { S.tdraft = draftFromWorkout(S.w); nav('tpled', S.view); },
  tplFromH(b) { S.tdraft = draftFromWorkout(S.hist.find(x => x.id === b.dataset.id)); close(); nav('tpled', S.view); },
  tpDay(b) {
    const d = S.tdraft, k = +b.dataset.d;
    d.days ??= Object.keys(S.week).filter(x => S.week[x] === d.id).map(Number);
    d.days = d.days.includes(k) ? d.days.filter(x => x !== k) : [...d.days, k];
    const on = d.days.includes(k); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  },
  tpMove(b) { const a = S.tdraft.items, i = +b.dataset.i, j = i + +b.dataset.d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; render(); },
  tpDel(b) { S.tdraft.items.splice(+b.dataset.i, 1); render(); },
  tpAdd() { S.pkMode = 't'; S.pkQ = ''; sheet(SHEETS.pick()); },
  tpPick(b) { S.tdraft.items.push(tplItem(b.dataset.id)); close(); render(); toast(t('ex_added')); },
  async tpSave() {
    const d = S.tdraft, n = $('#tpn').value.trim();
    if (!n) { toast(t('need_name')); $('#tpn').focus(); return; }
    if (!d.items.length) { toast(t('tpl_need_ex')); return; }
    const L = lang(), O = L === 'uk' ? 'en' : 'uk', old = tx(d.name);
    d.name = { ...(d.name || {}) }; if (!d.name[O] || d.name[O] === old) d.name[O] = n; d.name[L] = n;
    const { days, ...rec } = d;
    await saveTemplate(rec, days);
    S.tdraft = null; nav(S.back); toast(t('tpl_saved'));
  },
  async tpDup() {
    const { id, created_at, updated_at, days, ...rest } = S.tdraft, n = ($('#tpn').value.trim() || tx(rest.name)) + ' ' + t('copy_suffix');
    const rec = await saveTemplate({ ...rest, name: { uk: n, en: n }, order: undefined });
    S.tdraft = structuredClone(TPL(rec.id)); render(); toast(t('tpl_duplicated'));
  },
  tpWs(b) {   // перемкнути: одна вага на всі підходи ↔ окрема вага на кожен підхід
    const it = S.tdraft.items[+b.dataset.i];
    if (it.ws) { it.w = it.ws.find(x => x != null) ?? null; it.ws = null; }
    else it.ws = Array.from({ length: Math.max(1, it.sets || 1) }, () => it.w ?? null);
    render();
  },
  tpRemove() { sheet(SHEETS.confirmDelTpl()); },
  async tpRemoveYes() { await deleteTemplate(S.tdraft.id); S.tdraft = null; close(); S.tab = 'more'; nav(null); toast(t('tpl_deleted')); },

  // ---------- мої зали (чернетка S.gdraft) ----------
  gyms() { close(); nav('gyms', S.view === 'gyms' ? S.back : S.view); },
  gymNew() { sheet(SHEETS.gymNew()); },
  gymCreate(b) { S.gdraft = gymFromPreset(b.dataset.v, $('#gnn').value.trim()); S.gyQ = ''; close(); nav('gymed', 'gyms'); },
  gymEdit(b) { S.gdraft = structuredClone(S.gyms.find(g => g.id === b.dataset.id)); S.gyQ = ''; nav('gymed', 'gyms'); },
  gyT(b) {
    const k = b.dataset.key, set = new Set(S.gdraft[k]), id = b.dataset.id;
    set.has(id) ? set.delete(id) : set.add(id); S.gdraft[k] = [...set];
    b.setAttribute('aria-pressed', set.has(id));
    const c = b.dataset.c, all = $$(`[data-act=gyT][data-c=${c}]`), cnt = $(`#gc_${c}`);
    if (cnt && !(S.gyQ || '').trim()) cnt.textContent = `${all.filter(x => x.getAttribute('aria-pressed') === 'true').length}/${all.length}`;
  },
  gyAll(b) {
    const c = b.dataset.c, isAtt = c === 'accessories', k = isAtt ? 'attachments' : 'equipment';
    const ids = (isAtt ? DB.att : DB.eq.filter(x => x.category === c && !x.hidden && !x.generic)).map(x => x.id);
    const set = new Set(S.gdraft[k]); ids.forEach(id => b.dataset.v === '1' ? set.add(id) : set.delete(id)); S.gdraft[k] = [...set];
    const y = $('#scr').scrollTop; render(); $('#scr').scrollTop = y;
  },
  async gymSave() { S.gdraft.name = $('#gyn').value.trim(); await saveGym(S.gdraft); S.gdraft = null; nav('gyms', null); toast(t('gym_saved')); },
  gymDel() { sheet(SHEETS.confirmDelGym()); },
  async gymDelYes() { await deleteGym(S.gdraft.id); S.gdraft = null; close(); nav('gyms', null); toast(t('gym_deleted')); },
  async gymAct(b) { await setActiveGym(b.dataset.id || null); render(); toast(b.dataset.id ? t('gym_activated') : t('gym_deactivated')); },
  async eqGym(b) { await toggleGymItem(b.dataset.id); render(); },

  // вправи
  grp(b) { S.exG = b.dataset.g; render(); },
  exd(b) { const from = S.view; S.exSel = b.dataset.id; close(); nav('exd', from === 'exd' ? S.back : from); },
  exnew() { nav('exnew'); },
  // каталог обладнання
  exMode(b) { S.exMode = b.dataset.v; render(); },
  eqCat(b) { S.eqC = b.dataset.c; render(); },
  eqd(b) { const from = S.view; S.eqSel = b.dataset.id; close(); nav('eqd', from === 'eqd' ? S.back : from); },
  nacc(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); },
  // форма нової вправи: MET, частка ваги тіла, поля кардіо
  nmetc(b) { $('#nmet').value = b.dataset.v; $('#nmet').dataset.touched = '1'; $$('[data-act=nmetc]').forEach(c => c.classList.toggle('on', c === b)); },
  nbwc(b) { $('#nbw').value = b.dataset.v; $$('[data-act=nbwc]').forEach(c => c.classList.toggle('on', c === b)); },
  ncf(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); },
  nacsm(b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); },
  nxm(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); },
  async nxsave() {
    const n = $('#nn').value.trim(); if (!n) { toast(t('need_name')); $('#nn').focus(); return; }
    const sel = k => $$(`[data-act=nxm][data-k=${k}][aria-pressed=true]`).map(x => x.dataset.m);
    const p = sel('p'); if (!p.length) { toast(t('need_muscle')); return; }
    const tr = $('#ntr').value, met = num($('#nmet').value), bw = num($('#nbw').value);
    if (!(met > 0 && met < 20)) { toast(t('met_bad')); return; }
    const fields = $$('[data-act=ncf][aria-pressed=true]').map(x => x.dataset.k);
    if (tr === 'cardio' && !fields.length) { toast(t('cardio_need_field')); return; }
    await addCustomExercise({
      name: { uk: n, en: n }, group: $('#ng').value, primary: p, secondary: sel('s').filter(m => !p.includes(m)),
      equipment: [$('#ne').value], accessories: $$('[data-act=nacc][aria-pressed=true]').map(x => x.dataset.id), mechanics: $('#nm').value, pattern: tr === 'cardio' ? 'cardio' : null, level: $('#nl').value, tracking: tr, unilateral: false,
      met, ...(tr === 'reps' && bw > 0 ? { bw_factor: Math.min(1.5, bw) } : {}),
      ...(tr === 'cardio' ? { fields, ...($('#nacsm').getAttribute('aria-pressed') === 'true' ? { calc: 'acsm' } : {}) } : {}),
      defaults: { sets: tr === 'cardio' ? 1 : 3, reps: 10, rest: S.set.rest },
      technique: { uk: $('#nt').value.split('\n').map(x => x.trim()).filter(Boolean), en: [] }, mistakes: { uk: [], en: [] }, media: { gif: null, video: null }, tags: []
    });
    S.tab = 'ex'; S.exG = 'all'; S.exQ = ''; nav(null); toast(t('ex_saved'));
  },

  // тіло
  mu(b) { sheet(SHEETS.mu(b.dataset.m)); },
  side(b) { S.side = b.dataset.s; render(); },
  bnew() { nav('bnew'); },
  bm(b) { S.bm = b.dataset.k; render(); },
  profile() { S.pfSex = null; sheet(SHEETS.profile()); },
  pfSex(b) { S.pfSex = b.dataset.v; $$('[data-act=pfSex]').forEach(c => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); },
  async pfSave() {
    const h = num($('#pfh').value), y = Math.round(num($('#pfb').value)), yr = new Date().getFullYear();
    if (h && (h < 100 || h > 250)) { toast(t('pf_bad_height')); return; }
    if (y && (y < yr - 100 || y > yr - 8)) { toast(t('pf_bad_year')); return; }
    await saveProfile({ sex: S.pfSex ?? S.profile?.sex ?? null, height: h || null, birth_year: y || null });
    close(); render(); toast(t('profile_saved'));
  },
  async bsave() {
    const g = id => { const v = $('#' + id).value.trim(); return v === '' ? null : num(v); }, w = g('bw');
    if (!w) { toast(t('need_weight')); return; }
    await addBody({ d: today(), w: fromU(w), waist: g('bwa'), chest: g('bch'), arm: g('bar'), hip: g('bhi'), hips: g('bhs'), neck: g('bnk'), fat: g('bfat') });
    S.tab = 'body'; nav(null); toast(t('measurements_saved'));
  },

  // дані: експорт, імпорт, демо, скидання
  async exp() {
    const o = await exportBackup(), name = `fitnes-backup-${dkey(now())}.json`;
    EXPORT = { o, name, blob: new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }) };
    sheet(SHEETS.exportReady(o, name));
  },
  // Окремий крок, бо iOS дозволяє «Поділитися» лише одразу після натискання
  async share() {
    if (!EXPORT) return;
    const { blob, name } = EXPORT;
    let ok = false;
    if (window.isSecureContext && navigator.canShare && typeof File === 'function') {
      const f = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare({ files: [f] })) {
        try { await navigator.share({ files: [f], title: name }); ok = true; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
    }
    if (!ok) {
      const u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 5000);
    }
    const tplFile = EXPORT.kind === 'tpl';
    if (!tplFile) await markBackup();
    EXPORT = null; close(); render(); toast(t(tplFile ? 'tpl_exp_done' : 'backup_done'));
  },
  imp() { $('#imf').value = ''; $('#imf').click(); },
  async impMerge() { await importBackup(IMPORT, 'merge'); IMPORT = null; close(); render(); toast(t('import_done')); },
  impReplaceAsk() { sheet(SHEETS.confirmReplace()); },
  async impReplace() { await importBackup(IMPORT, 'replace'); IMPORT = null; close(); render(); toast(t('import_done')); },
  demo() { sheet(SHEETS.confirmDemo()); },
  async demoYes() { await loadDemo(); close(); render(); toast(t('demo_loaded')); },
  reset() { sheet(SHEETS.resetPick()); },
  chkT(b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); },
  chkAll(b) { $$(`#${b.dataset.box} .chk`).forEach(c => c.setAttribute('aria-pressed', b.dataset.v === '1')); },
  async resetYes() {
    const keys = $$('#rsl .chk[aria-pressed=true]').map(c => c.dataset.k);
    if (!keys.length) { toast(t('reset_none')); return; }
    await resetData(keys);
    if (keys.includes('settings')) { try { await loadLang(S.set.lang); } catch (_) { } applyLook(); }
    close(); S.tab = 'home'; nav(null); toast(t('reset_done'));
  },

  // експорт / імпорт шаблонів (імпорт завжди ДОДАЄ нові шаблони)
  tplExp() { if (!S.tpl.length) { toast(t('tpl_none')); return; } sheet(SHEETS.tplExport()); },
  tplExpGo() {
    const ids = $$('#txl .chk[aria-pressed=true]').map(c => c.dataset.id);
    if (!ids.length) { toast(t('tpl_none_sel')); return; }
    const o = exportTemplates(ids), name = `fitnes-templates-${dkey(now())}.json`;
    EXPORT = { o, name, kind: 'tpl', blob: new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }) };
    sheet(SHEETS.exportReady(o, name));
  },
  tplImp() { $('#tmf').value = ''; $('#tmf').click(); },
  async tplImpGo() {
    const idx = $$('#til .chk[aria-pressed=true]').map(c => +c.dataset.i);
    if (!idx.length) { toast(t('tpl_none_sel')); return; }
    const n = await importTemplates(TIMPORT, idx); TIMPORT = null; close(); render(); toast(t('tpl_imp_done', { n }));
  },

  // налаштування (localStorage)
  theme(b) { S.set.theme = b.dataset.v; saveSettings(); applyLook(); render(); },
  accent(b) { S.set.accent = b.dataset.v; saveSettings(); applyLook(); render(); },
  neonPal(b) { S.set.neon = b.dataset.v; saveSettings(); applyLook(); render(); },
  async lang(b) { try { await loadLang(b.dataset.v); S.set.lang = b.dataset.v; saveSettings(); render(); } catch (_) { toast('lang/' + b.dataset.v + '.json ?'); } },
  rest(b) { S.set.rest = +b.dataset.v; saveSettings(); render(); },
  unit(b) { S.set.unit = b.dataset.v; saveSettings(); render(); },
  sw(b) { const k = b.dataset.k; S.set[k] = !S.set[k]; saveSettings(); b.setAttribute('aria-pressed', S.set[k]); },
  update() { if (UPD) UPD.postMessage('skip'); },
  conn() { toast($('#akey').value.trim() ? t('no_server') : t('need_key')); },
  tpl() { toast(t('templates_soon')); }
};

// ---------- Події ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const f = A[b.dataset.act]; if (!f) return;
  e.preventDefault();
  try { Promise.resolve(f(b)).catch(dbErr); } catch (err) { dbErr(err); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.k && S.w && el.dataset.i != null) {
    const k = el.dataset.k, i = +el.dataset.i, j = +el.dataset.j, it = S.w.items[i], set = it.sets[j];
    if (FIELDS[k]) {   // кардіо: розібрати поле і оновити рядок «темп · швидкість · ккал»
      set[k] = FIELDS[k].parse(el.value);
      const cm = $(`#cm${i}_${j}`); if (cm) cm.textContent = cardioTxt(set, EXM(it.ex), kgOf(S.w));
    } else { const v = num(el.value); set[k] = k === 'w' ? fromU(v) : v; }   // вага → кг
    saveActive(true);
  }
  if (el.id === 'q') { S.exQ = el.value; $('#exl').innerHTML = exList(); }
  if (el.id === 'eqq') { S.eqQ = el.value; $('#eql').innerHTML = eqList(); }
  if (el.id === 'pkq') { S.pkQ = el.value; $('#pkl').innerHTML = pickList(); }
  if (el.id === 'gyq') { S.gyQ = el.value; const p = el.selectionStart; render(); const f = $('#gyq'); f.focus(); f.setSelectionRange(p, p); }
  if (el.dataset.ti != null && S.tdraft) {   // поля редактора шаблону
    const i = +el.dataset.ti, it = S.tdraft.items[i], k = el.dataset.tk, empty = el.value.trim() === '';
    if (k === 'note') it.note = el.value;
    else if (k === 'w' || k === 'ws') {   // вага: введене в кг/lb → кг; порожньо — «як минулого разу»
      const v = num(el.value), kg = empty || !isFinite(v) ? null : Math.max(0, fromU(v));
      if (k === 'w') it.w = kg; else it.ws[+el.dataset.tj] = kg;
    } else {
      it[k] = empty ? null : Math.max(0, Math.round(num(el.value)));
      if (k === 'sets' && it.ws) {   // кількість підходів змінилась — перемалювати поля ваги (значення не губляться)
        const n = Math.max(1, it.sets || 1); while (it.ws.length < n) it.ws.push(it.ws.at(-1) ?? null);
        const box = $('#tpws' + i); if (box) box.innerHTML = tpWsHTML(it, i);
      }
    }
  }
});
document.addEventListener('change', async e => {
  // форма нової вправи: показати потрібні поля для типу і підставити MET за замовчуванням
  if (e.target.id === 'ntr' || e.target.id === 'nm') {
    const tr = $('#ntr').value, m = $('#nmet');
    $('#nbwrow').hidden = tr !== 'reps'; $('#ncardio').hidden = tr !== 'cardio';
    if (m && !m.dataset.touched) {
      const v = tr === 'cardio' ? 7 : tr === 'reps' ? 8 : $('#nm').value === 'compound' ? 5 : 3.5;
      m.value = v; $$('[data-act=nmetc]').forEach(c => c.classList.toggle('on', +c.dataset.v === v));
    }
    return;
  }
  if (e.target.dataset.wp != null) { await setWeekDay(+e.target.dataset.wp, e.target.value || null); toast(t('plan_saved')); return; }
  if (e.target.id === 'nmet') { e.target.dataset.touched = '1'; $$('[data-act=nmetc]').forEach(c => c.classList.toggle('on', +c.dataset.v === num(e.target.value))); return; }
  if (e.target.id === 'tmf') {   // файл шаблонів (або повний бекап — беруться лише шаблони)
    const f = e.target.files[0]; if (!f) return;
    try {
      const r = readTemplatesFile(JSON.parse(await f.text()));
      if (!r.list.length) { toast(t('tpl_imp_empty')); return; }
      TIMPORT = r; sheet(SHEETS.tplImport(r));
    } catch (err) {
      console.warn(err);
      toast(err.message === 'newer-format' ? t('imp_newer') : t('not_tpl_file'));
    }
    return;
  }
  if (e.target.id !== 'imf') return;
  const f = e.target.files[0]; if (!f) return;
  try {
    const o = JSON.parse(await f.text());
    const c = await analyzeImport(o);
    IMPORT = o; sheet(SHEETS.importPreview(c, o));
  } catch (err) {
    console.warn(err);
    toast(err.message === 'newer-format' ? t('imp_newer') : err instanceof SyntaxError || err.message === 'bad-format' ? t('not_backup') : t('db_error'));
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') close();
  // м'язи на карті (SVG-контури з role=button) натискаються і з клавіатури
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-act]:not(button)')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
  const v = S.view || S.tab; if (e.target.matches('input,textarea,select')) return;
  if (v === 'cal' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { S.cm = addMonths(S.cm, e.key === 'ArrowLeft' ? -1 : 1); render(); }
});

// Свайп по календарю: вліво/вправо — наступний/попередній тиждень або місяць
let sx = null, sy = null;
document.addEventListener('touchstart', e => { if (e.target.closest('#swipe')) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = null; }, { passive: true });
document.addEventListener('touchend', e => {
  if (sx == null) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
  if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
  const n = dx < 0 ? 1 : -1;
  if ((S.view || S.tab) === 'cal') S.cm = addMonths(S.cm, n); else { S.day = addDays(S.day, 7 * n); S.cm = monthStart(S.day); }
  render();
}, { passive: true });

// Таймер: оновлює цифри 4 рази на секунду, не перемальовуючи екран
setInterval(() => {
  const w = S.w; if (!w) return; const tm = now();
  const el = $('#wt'); if (el) el.textContent = hms((tm - w.start) / 1000);
  const m = $('#mt'); if (m) m.textContent = hms((tm - w.start) / 1000);
  if (w.ph === 'set') { const s = $('#st'); if (s) s.textContent = mmss((tm - w.t0) / 1000); }
  if (w.ph === 'rest') {
    const left = (w.restEnd - tm) / 1000;
    if (left <= 0) { w.ph = 'idle'; w.cur = nextSet(); changed(); if (S.view === 'active') render(); toast(t('rest_over')); return; }
    const r = $('#rl'); if (r) r.textContent = mmss(left);
    const g = $('#rg'); if (g) g.style.strokeDashoffset = 603.2 * (1 - left / w.restTotal);
  }
}, 250);

const ro = new ResizeObserver(() => { if ((S.view || S.tab) === 'body') drawW(); });
ro.observe($('#scr'));

// ---------- Service worker (офлайн і оновлення) ----------
// Працює лише на HTTPS. На localhost вимкнений, щоб під час розробки не бачити старі файли з кешу
// (увімкнути для тесту: http://localhost:8000/?sw=1).
function setupSW() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const dev = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !location.search.includes('sw=1');
  if (dev) { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => { }); return; }
  navigator.serviceWorker.register('sw.js').then(reg => {
    const check = () => { if (reg.waiting && navigator.serviceWorker.controller) { UPD = reg.waiting; render(); } };
    check();
    reg.addEventListener('updatefound', () => { const n = reg.installing; n?.addEventListener('statechange', () => { if (n.state === 'installed') check(); }); });
    // перевіряти оновлення, коли повертаєшся в програму
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
  }).catch(e => console.warn('SW:', e));
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

// ---------- Запуск ----------
async function start() {
  loadSettings(); applyLook();
  try { await Promise.all([loadLang(S.set.lang), loadData()]); }
  catch (err) {
    $('#scr').innerHTML = `<div class="err"><h2>Не вдалося завантажити файли</h2><p>Не знайдено <code>${esc(err.message)}</code>.</p>
      <p>Якщо ти відкрив <code>index.html</code> подвійним кліком, браузер не дає читати JSON. Запусти в папці проєкту:</p>
      <p><code>python -m http.server 8000</code></p><p>і відкрий <code>http://localhost:8000</code>.</p><p class="note">Couldn't load project files. Run a local server (see README).</p></div>`;
    return;
  }
  try { await loadUser(); }
  catch (err) {
    console.error(err);
    $('#scr').innerHTML = `<div class="err"><h2>${t('idb_fail_title')}</h2><p>${t('idb_fail_text')}</p><p class="note">${esc(err.message || err)}</p></div>`;
    return;
  }
  // Відновлення незавершеного тренування (наприклад, iOS закрив програму під час відпочинку)
  if (S.w) {
    if (S.w.ph === 'rest' && S.w.restEnd <= now()) { S.w.ph = 'idle'; S.w.cur = nextSet(); changed(); }
    S.view = ['summary'].includes(S.view) ? S.view : (S.w.endT ? 'summary' : 'active');
  }
  render();
  try { setupSW(); } catch (e) { console.warn(e); }
  if (S.w) toast(t('restored'));
  const bad = validate();
  if (bad) toast(t('json_errors', { n: bad }));
}
start();
