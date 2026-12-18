// СТАН ПРОГРАМИ і операції над даними.
// Тут живе кеш даних з IndexedDB (S.hist, S.body…) і всі записи в базу.
// Екрани читають S, а змінюють дані лише через функції з цього файлу.
import * as db from './db.js';
import { today, monthStart, dkey, wd, same, now, newId, DAY } from './util.js';
import { t, tx, fmtN } from './i18n.js';
import { DEFAULT_TEMPLATES, DEFAULT_WEEK, GYM_PRESETS } from './defaults.js';
import { demoWorkouts, demoBody } from './sample.js';
import { fieldsOf, cardioKcal, paceOf } from './cardio.js';
import { mmss } from './util.js';

export const APP_VERSION = '0.7.0';   // міняй разом з VERSION у sw.js

// Довідники: вправи (каталог + свої), м'язи, каталог тегів, обладнання
export const DB = { ex: [], mu: {}, cat: {}, eqCats: [], eq: [], att: [] };
let EQMAP = new Map();   // id → запис обладнання або аксесуара (спільний простір ID)
let BASE_EX = [];

export const ACCENTS = { coral: '#ff5b37', blue: '#3d8bff', violet: '#9b6bff', teal: '#14b8a6', yellow: '#f5b82e', pink: '#ff4f8b' };
// Палітри теми «Неон»: [основний колір, другий колір]. Самі кольори фону й тексту — у css/app.css (data-neon).
export const NEON = { magenta: ['#ff2bd6', '#00f0ff'], lime: ['#b8ff1f', '#b8ff1f'], cyan: ['#2ef2ff', '#3d7bff'], synth: ['#ff3c8e', '#ffb03b'] };

export const S = {
  tab: 'home', view: null, back: null,
  exQ: '', exG: 'all', exSel: null, side: 'f',
  exMode: 'ex',              // вкладка «Вправи»: 'ex' — вправи, 'eq' — каталог обладнання
  eqQ: '', eqC: 'all', eqSel: null,
  day: today(), cm: monthStart(today()), planDay: null,
  w: null, pend: null, feel: 4,
  // кеш бази
  hist: [],      // завершені тренування, новіші першими
  body: [],      // виміри, старіші першими
  tpl: [],       // шаблони
  week: {},      // тижневий план {0..6: id шаблону}
  dplan: {},     // план на дати {'YYYY-MM-DD': id шаблону | null}
  gyms: [],      // мої зали {id, name, equipment[], attachments[], active}
  tdraft: null,  // шаблон, що редагується
  gdraft: null,  // зал, що редагується
  exAvail: false, // у списку вправ — лише доступні в активному залі
  pkQ: '', pkAvail: true, pkMode: 'w', // вибір вправи: пошук, лише доступні, куди додаємо ('w' — тренування, 't' — шаблон)
  meta: { lastBackup: null, device: null },
  profile: null, // {sex: 'm'|'f', height: см, birth_year}
  bm: 'w',       // який параметр тіла показує графік
  set: { theme: 'dark', accent: 'coral', neon: 'magenta', lang: 'uk', rest: 90, unit: 'kg', sound: true, backup: true }
};

const DEF_SET = structuredClone(S.set);   // налаштування «з коробки» (для скидання)

// ---------- Налаштування (localStorage) ----------
const SKEY = 'fitnes.settings';
export function loadSettings() { try { Object.assign(S.set, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (_) { } }
export function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(S.set)); } catch (_) { } }

// ---------- Довідники з data/*.json ----------
export async function loadData() {
  const j = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };
  const [ex, mu, cat, eqCats, eq, att] = await Promise.all(['exercises', 'muscles', 'catalog', 'equipment_categories', 'equipment', 'attachments'].map(n => j(`data/${n}.json`)));
  BASE_EX = ex; Object.assign(DB, { ex: [...ex], mu, cat, eqCats: eqCats.sort((a, b) => a.order - b.order), eq, att });
  EQMAP = new Map([...eq.map(x => [x.id, { ...x, kind: 'equipment' }]), ...att.map(x => [x.id, { ...x, kind: 'attachment' }])]);
}

export function validate() {
  const bad = [], ids = new Set();
  const chk = (e, kind, v) => { if (v != null && !DB.cat[kind]?.[v]) bad.push(`${e.id}: ${kind} "${v}"`); };
  BASE_EX.forEach((e, i) => {
    if (!e.id) bad.push(`#${i}: немає id`);
    if (ids.has(e.id)) bad.push(`${e.id}: id повторюється`); ids.add(e.id);
    if (!e.name?.uk && !e.name?.en) bad.push(`${e.id}: немає назви`);
    chk(e, 'groups', e.group); chk(e, 'mechanics', e.mechanics); chk(e, 'pattern', e.pattern); chk(e, 'level', e.level); chk(e, 'tracking', e.tracking);
    (e.equipment || []).forEach(q => { const x = EQMAP.get(q); if (!x) bad.push(`${e.id}: обладнання "${q}"`); else if (x.kind !== 'equipment') bad.push(`${e.id}: "${q}" — це аксесуар, перенеси в "accessories"`); });
    (e.accessories || []).forEach(q => { const x = EQMAP.get(q); if (!x) bad.push(`${e.id}: аксесуар "${q}"`); else if (x.kind !== 'attachment') bad.push(`${e.id}: "${q}" — це обладнання, перенеси в "equipment"`); });
    [...(e.primary || []), ...(e.secondary || [])].forEach(m => { if (!DB.mu[m]) bad.push(`${e.id}: м'яз "${m}"`); });
    if (!(e.primary || []).length) bad.push(`${e.id}: немає основних м'язів`);
    if (e.met != null && !(typeof e.met === 'number' && e.met > 0 && e.met < 20)) bad.push(`${e.id}: met має бути числом (напр. 5.0)`);
    if (e.bw_factor != null && !(typeof e.bw_factor === 'number' && e.bw_factor >= 0 && e.bw_factor <= 1.5)) bad.push(`${e.id}: bw_factor має бути числом 0…1.5`);
    if (e.fields && (!Array.isArray(e.fields) || e.fields.some(f => !['dist', 't', 'incl', 'kcal'].includes(f)))) bad.push(`${e.id}: fields — лише dist, t, incl, kcal`);
    if (e.calc != null && e.calc !== 'acsm') bad.push(`${e.id}: calc може бути лише "acsm"`);
  });
  // каталог обладнання
  const cats = new Set(DB.eqCats.map(c => c.id)), seen = new Set();
  [...DB.eq, ...DB.att].forEach(x => {
    if (seen.has(x.id)) bad.push(`обладнання: id "${x.id}" повторюється (equipment.json + attachments.json мають спільні ID)`); seen.add(x.id);
    if (!cats.has(x.category)) bad.push(`обладнання ${x.id}: категорія "${x.category}"`);
    if (!x.name?.uk || !x.name?.en) bad.push(`обладнання ${x.id}: потрібні назви uk і en`);
  });
  DB.att.forEach(a => {
    (a.compatible?.categories || []).forEach(c => { if (!cats.has(c)) bad.push(`аксесуар ${a.id}: категорія сумісності "${c}"`); });
    (a.compatible?.equipment || []).forEach(q => { if (EQMAP.get(q)?.kind !== 'equipment') bad.push(`аксесуар ${a.id}: обладнання сумісності "${q}"`); });
  });
  if (bad.length) console.warn('exercises.json / обладнання — проблеми:\n' + bad.join('\n'));
  return bad.length;
}

// ---------- Запуск: відкрити базу, перший запуск, кеш ----------
export async function loadUser() {
  await db.open();
  await db.migrateData({ normTpl });
  if (!(await db.getMeta('device'))) await db.setMeta('device', newId());
  if (!(await db.getMeta('seeded'))) await seed(true);
  await reload();
  const a = await db.get('active', 'current');
  S.w = a?.w || null;
}

// Шаблони і тижневий план за замовчуванням.
// Мають СТАЛІ id (tpl-default-N) і updated_at = 0: тоді на всіх пристроях це «ті самі» записи,
// і будь-яка змінена версія (з імпорту чи сервера) завжди новіша — без дублікатів.
async function seed(first) {
  const sys = (id, rec) => ({ ...rec, id, created_at: 0, updated_at: 0, deleted: false });
  const tpls = DEFAULT_TEMPLATES.map((tp, i) => sys(`tpl-default-${i + 1}`, { ...tp, order: i }));
  for (const r of tpls) if (!(await db.get('templates', r.id))) await db.putRaw('templates', r);
  const week = {}; for (const [d, i] of Object.entries(DEFAULT_WEEK)) week[d] = tpls[i].id;
  if (!(await db.get('plan', 'week'))) await db.putRaw('plan', sys('week', { week }));
  await db.setMeta('seeded', now());
  // Попросити браузер не стирати дані (лише HTTPS / localhost)
  if (first && window.isSecureContext && navigator.storage?.persist) { try { await navigator.storage.persist(); } catch (_) { } }
}

// Перечитати весь кеш з бази
export async function reload() {
  const [w, b, tp, pl, cx, gy] = await Promise.all(['workouts', 'body', 'templates', 'plan', 'exercises_custom', 'gyms'].map(n => db.getAll(n)));
  S.gyms = gy.sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
  S.hist = w.sort((a, b) => b.start - a.start);
  S.body = b.sort((a, b) => a.d - b.d);
  S.tpl = tp.map(normTpl).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));   // normTpl — на випадок імпорту старого бекапу
  S.week = pl.find(p => p.id === 'week')?.week || {};
  S.dplan = {}; pl.filter(p => p.id.startsWith('day:')).forEach(p => { S.dplan[p.date] = p.template_id; });
  DB.ex = [...BASE_EX, ...cx.map(e => ({ ...e, custom: true }))];
  const pr = await db.get('profile', 'me'); S.profile = pr && !pr.deleted ? pr : null;
  S.meta.lastBackup = await db.getMeta('last_backup');
  S.meta.device = await db.getMeta('device');
}

// ---------- Вправи ----------
export const EXM = id => DB.ex.find(e => e.id === id) || { id, name: { uk: id, en: id }, primary: [], secondary: [], equipment: [], tracking: 'weight_reps', missing: true };
export const exN = id => tx(EXM(id).name);
// Назва вправи в записі: з каталогу, а якщо вправи вже нема — зі знімка
export const itemName = it => { const e = EXM(it.ex); return e.missing ? (tx(it.name) || it.ex) : tx(e.name); };
export const muN = k => tx(DB.mu[k]?.name) || k;
export const catN = (kind, k) => tx(DB.cat[kind]?.[k]) || k;

// ---------- Обладнання і аксесуари ----------
export const eqItem = id => EQMAP.get(id) || null;
export const eqN = id => tx(EQMAP.get(id)?.name) || id;                    // назва за ID (невідомий ID — показуємо як є)
export const eqCatN = id => tx(DB.eqCats.find(c => c.id === id)?.name) || id;
export const exAccessories = e => e.accessories || [];
// Вправи, що використовують обладнання або аксесуар
export const exUsing = id => DB.ex.filter(e => (e.equipment || []).includes(id) || exAccessories(e).includes(id));
// Аксесуари, сумісні з обладнанням (за його ID або категорією)
export const attachmentsFor = id => { const x = EQMAP.get(id); return x ? DB.att.filter(a => (a.compatible?.equipment || []).includes(id) || (a.compatible?.categories || []).includes(x.category)) : []; };
// Обладнання, до якого підходить аксесуар
export const equipmentFor = attId => { const a = EQMAP.get(attId); if (!a) return []; const c = a.compatible || {}; return DB.eq.filter(x => !x.hidden && ((c.equipment || []).includes(x.id) || (c.categories || []).includes(x.category))); };
export const hlOf = ids => { const h = {}; ids.forEach(id => { const e = EXM(id); (e.secondary || []).forEach(m => h[m] = h[m] || 2); (e.primary || []).forEach(m => h[m] = 1); }); return h; };

// Запис вправи в тренуванні + знімок назви і типу
export const mkItem = (id, sets) => { const e = EXM(id); return { ex: id, name: { ...e.name }, tracking: e.tracking || 'weight_reps', sets }; };

export async function addCustomExercise(e) {
  const r = await db.put('exercises_custom', e);
  DB.ex.push({ ...r, custom: true });
  return r;
}

// ---------- Одиниці: у базі завжди кг ----------
const LB = 0.45359237;
export const unit = () => t(S.set.unit);
export const toU = kg => S.set.unit === 'lb' ? kg / LB : kg;                       // кг → одиниця показу
export const fromU = v => Math.round((S.set.unit === 'lb' ? v * LB : v) * 1e4) / 1e4; // введене → кг
export const fmtW = kg => String(Math.round(toU(kg) * 100) / 100);
export const fmtVol = kg => `${fmtN(toU(kg))} ${unit()}`;
export const fmtVolBig = kg => `${(toU(kg) / 1000).toFixed(1)} ${S.set.unit === 'lb' ? t('klb') : t('t')}`;

// ---------- Шаблони і план ----------
export const TPL = id => S.tpl.find(x => x.id === id);
export const templates = () => S.tpl;
export const weekPlan = () => S.week;
export const tplEx = tp => (tp?.items || []).map(i => i.ex);   // ID вправ шаблону

// Старий формат {ex: [id…]} → новий {items: [{ex, sets, reps, rest, note}]}. Цілі — з defaults вправи.
export function normTpl(tp) {
  if (tp.items || !Array.isArray(tp.ex)) return tp;
  const { ex, ...rest } = tp;
  return { ...rest, items: ex.map(id => { const d = EXM(id).defaults || {}; return { ex: id, sets: d.sets || 3, reps: d.reps || 10, w: null, ws: null, rest: d.rest ?? null, note: '' }; }) };
}
export const tplItem = id => { const e = EXM(id), d = e.defaults || {}; return { ex: id, sets: d.sets || 3, reps: e.tracking === 'cardio' ? null : (d.reps || 10), w: null, ws: null, rest: d.rest ?? null, note: '' }; };
// Чи має вправа вагу в шаблоні: силова (вага × повторення) або з власною вагою (додаткова вага на поясі)
export const tplHasW = id => ['weight_reps', 'reps'].includes(EXM(id).tracking);

// Пункт шаблону в «чистому» вигляді: {ex, sets, reps, w, ws, rest, note}.
// w — вага на всі підходи (кг), ws — окрема вага на кожен підхід (кг; масив довжиною sets).
// null — «як минулого разу». Використовується при збереженні та імпорті.
const numOrNull = v => v == null || v === '' || !isFinite(+v) ? null : +v;
export function cleanItem(i) {
  const sets = Math.min(50, Math.max(1, Math.round(+i.sets || 1))), kg = v => { const x = numOrNull(v); return x != null && x >= 0 ? Math.round(x * 1e4) / 1e4 : null; };
  const ws = Array.isArray(i.ws) ? Array.from({ length: sets }, (_, j) => kg(i.ws[j])) : null;
  const reps = numOrNull(i.reps), rest = numOrNull(i.rest);
  return { ex: String(i.ex), sets, reps: reps != null && reps >= 0 ? Math.round(reps) : null, w: ws ? null : kg(i.w), ws: ws && ws.some(x => x != null) ? ws : null,
    rest: rest > 0 ? Math.round(rest) : null, note: String(i.note || '').trim() };
}

export async function saveTemplate(d, days) {
  const rec = await db.put('templates', { ...d, order: d.order ?? S.tpl.length, items: d.items.map(cleanItem) });
  if (days) {   // дні тижня, на які призначено цей шаблон
    const week = { ...S.week };
    for (let k = 0; k < 7; k++) { if (days.includes(k)) week[k] = rec.id; else if (week[k] === rec.id) delete week[k]; }
    await saveWeek(week);
  }
  await reload(); return rec;
}
export async function deleteTemplate(id) {
  await db.softDelete('templates', id);
  const week = { ...S.week }; let ch = false;
  for (const k of Object.keys(week)) if (week[k] === id) { delete week[k]; ch = true; }
  if (ch) await saveWeek(week);
  await reload();
}
export async function saveWeek(week) {
  const old = await db.get('plan', 'week');
  await db.put('plan', { ...(old || {}), id: 'week', week, deleted: false }); S.week = week;
}
export const setWeekDay = (d, id) => { const w = { ...S.week }; if (id) w[d] = id; else delete w[d]; return saveWeek(w); };
// Шаблон із тренування (з підсумку або історії): кількість виконаних підходів, повтори останнього підходу
export function draftFromWorkout(w) {
  return { name: { ...(typeof w.name === 'object' && w.name ? w.name : { uk: tx(w.name) || t('free_workout'), en: tx(w.name) || t('free_workout') }) },
    items: w.items.filter(it => it.sets.some(s => s.done)).map(it => { const d = it.sets.filter(s => s.done); return { ex: it.ex, sets: d.length, reps: it.tracking === 'cardio' ? null : d.at(-1).r ?? null, rest: it.rest ?? null, note: it.note || '' }; }) };
}

// ---------- Мої зали ----------
export const activeGym = () => S.gyms.find(g => g.active) || null;
// Чи є в залі обладнання/аксесуар. «Без обладнання» є завжди; необов'язкові аксесуари (пояс, лямки) не блокують;
// загальні записи («Блоковий тренажер») — є, якщо в залі є щось із їхньої категорії; невідомий старий ID не блокує.
export function gymHas(g, id) {
  if (!g || id === 'bodyweight') return true;
  const x = eqItem(id); if (!x) return true;
  if (x.kind === 'attachment') return !!x.optional || (g.attachments || []).includes(id);
  if (x.generic) return (g.equipment || []).some(q => eqItem(q)?.category === x.category);
  return (g.equipment || []).includes(id);
}
// Чого бракує для вправи в залі ([] — усе є; без активного залу — завжди [])
export const exMissing = (e, g = activeGym()) => g ? [...(e.equipment || []), ...(e.accessories || [])].filter(id => !gymHas(g, id)) : [];
// Схожі вправи, які можна зробити в залі: той самий основний м'яз, спершу той самий тип руху
export function alternatives(e, g = activeGym(), n = 5) {
  const p = new Set(e.primary || []);
  return DB.ex.filter(x => x.id !== e.id && (x.primary || []).some(m => p.has(m)) && !exMissing(x, g).length)
    .map(x => ({ x, sc: (x.pattern && x.pattern === e.pattern ? 2 : 0) + (x.group === e.group ? 1 : 0) + (x.primary || []).filter(m => p.has(m)).length }))
    .sort((a, b) => b.sc - a.sc).slice(0, n).map(a => a.x);
}
export function gymFromPreset(key, name) {
  const pr = GYM_PRESETS[key] || GYM_PRESETS.empty;
  return { name, equipment: pr.equipment === 'all' ? DB.eq.filter(x => !x.hidden && !x.generic).map(x => x.id) : [...pr.equipment],
    attachments: pr.attachments === 'all' ? DB.att.map(x => x.id) : [...pr.attachments], active: false };
}
export async function saveGym(d) {
  const first = !S.gyms.length;
  const rec = await db.put('gyms', { ...d, name: (d.name || '').trim() || t('gym_default_name'), active: d.active || first });
  await reload(); return rec;
}
export async function deleteGym(id) { await db.softDelete('gyms', id); await reload(); }
export async function setActiveGym(id) {   // id = null — без залу (усе доступно)
  for (const g of S.gyms) if (!!g.active !== (g.id === id)) await db.put('gyms', { ...g, active: g.id === id });
  await reload();
}
export async function toggleGymItem(id) {   // швидко з картки обладнання
  const g = activeGym(); if (!g) return;
  const x = eqItem(id), key = x?.kind === 'attachment' ? 'attachments' : 'equipment', list = new Set(g[key] || []);
  list.has(id) ? list.delete(id) : list.add(id);
  await db.put('gyms', { ...g, [key]: [...list] }); await reload();
}
export const planFor = ts => { const k = dkey(ts); return k in S.dplan ? S.dplan[k] : (S.week[wd(ts)] || null); };

export async function setDayPlan(ts, v) {   // v: id шаблону | null (вихідний) | '*' (як у тижневому плані)
  const k = dkey(ts), id = 'day:' + k;
  if (v === '*') { await db.softDelete('plan', id); delete S.dplan[k]; }
  else { const old = await db.get('plan', id); await db.put('plan', { ...(old || {}), id, date: k, template_id: v, deleted: false }); S.dplan[k] = v; }
}

// ---------- Історія ----------
export const histOn = ts => S.hist.filter(h => same(h.start, ts));
export const mark = ts => histOn(ts).length ? 'dn' : (ts >= today() && planFor(ts)) ? 'pl' : '';
export const doneSets = w => w.items.flatMap(it => it.sets.filter(s => s.done));
// Вага тіла для тренування: з «Перед тренуванням» або останній вимір на ту дату
export const kgOf = w => w.pre?.weight || bodyWeightAt(w.start);
// Тоннаж: Σ (додаткова вага + вага тіла × bw_factor) × повторення.
// Кардіо і вправи на час (планка) у тоннаж не входять.
export function volOf(w) {
  const kg = kgOf(w) || 0;
  return w.items.reduce((a, it) => {
    const e = EXM(it.ex), tr = e.missing ? it.tracking : e.tracking;
    if (tr === 'cardio' || tr === 'time') return a;
    const bw = (e.bw_factor || 0) * kg;
    return a + it.sets.filter(s => s.done).reduce((b, s) => b + ((s.w || 0) + bw) * (s.r || 0), 0);
  }, 0);
}
export const hasData = () => S.hist.length > 0 || S.body.length > 0;

// Підходи з останнього тренування з цією вправою: [[кг, повт], …]
// Сирі підходи з останнього тренування з цією вправою (для кардіо)
export function lastSetsOf(id) {
  for (const h of S.hist) { const it = h.items.find(i => i.ex === id && i.sets.length); if (it) return it.sets; }
  return null;
}
export function lastOf(id) {
  for (const h of S.hist) { const it = h.items.find(i => i.ex === id && i.sets.length); if (it) return it.sets.map(s => [s.w, s.r]); }
  return null;
}
// Рекорд: найбільша вага (або повторення / час, залежно від типу)
export function bestOf(e) {
  const all = S.hist.flatMap(h => h.items.filter(i => i.ex === e.id).flatMap(i => i.sets));
  if (!all.length) return null;
  if (e.tracking === 'time') return Math.max(...all.map(s => s.r)) + ' ' + t('sec');
  if (e.tracking === 'cardio') {
    const d = Math.max(...all.map(s => s.dist || 0)), p = Math.min(...all.map(s => paceOf(s) || Infinity));
    return [d ? `${d} ${t('km')}` : null, isFinite(p) ? `${mmss(p)}${t('per_km')}` : null].filter(Boolean).join(' · ') || null;
  }
  if (e.tracking === 'reps') {   // з додатковою вагою — рекорд ваги, без неї — повторень
    const mw = Math.max(...all.map(s => s.w || 0));
    return mw > 0 ? '+' + fmtW(mw) + ' ' + unit() : Math.max(...all.map(s => s.r)) + ' ' + t('reps');
  }
  return fmtW(Math.max(...all.map(s => s.w))) + ' ' + unit();
}

// ---------- Активне тренування ----------
export const mkSets = id => {
  const e = EXM(id);
  if (e.tracking === 'cardio') { const l = lastSetsOf(id); return (l || [{}]).map(x => ({ dist: x.dist ?? null, t: x.t ?? null, incl: x.incl ?? null, kcal: null, done: false })); }
  const l = lastOf(id); return (l || Array(e.defaults?.sets || 3).fill([e.tracking === 'weight_reps' ? 20 : 0, e.defaults?.reps || 10])).map(([w, r]) => ({ w, r, done: false })); };
export function nextSet() { const it = S.w.items; for (let i = 0; i < it.length; i++) for (let j = 0; j < it[i].sets.length; j++) if (!it[i].sets[j].done) return { i, j }; return null; }

// Зберігати після кожної дії. soon=true — з затримкою (для введення з клавіатури)
let saveT = null;
export function saveActive(soon) {
  clearTimeout(saveT);
  if (soon) { saveT = setTimeout(() => saveActive(), 400); return Promise.resolve(); }
  return S.w ? db.putRaw('active', { id: 'current', w: S.w, updated_at: now() }) : db.del('active', 'current');
}

export async function saveWorkout() {
  const w = S.w;
  const rec = await db.put('workouts', {
    start: w.start, end: w.endT, dur: Math.max(1, Math.round((w.endT - w.start) / 6e4)),
    name: w.name, template_id: w.template_id || null, pre: w.pre || null,
    items: w.items.map(it => ({ ...mkItem(it.ex, []), sets: it.sets.filter(s => s.done).map(s => ({ ...s, dur: s.dur ?? null, done: true })) })).filter(it => it.sets.length)
  });
  S.hist.unshift(rec); S.hist.sort((a, b) => b.start - a.start);
  S.w = null; await saveActive();
}
export async function discardWorkout() { S.w = null; await saveActive(); }

// ---------- Тіло і профіль ----------
export async function addBody(r) { await db.put('body', r); await reload(); }
export async function saveProfile(p) { S.profile = await db.put('profile', { ...(S.profile || {}), ...p, id: 'me', deleted: false }); }
// Вага тіла (кг) на дату: останній вимір не пізніше цього дня, інакше найближчий
export function bodyWeightAt(ts) { let w = null; for (const b of S.body) if (b.d <= ts) w = b.w; return w ?? S.body.find(b => b.w)?.w ?? null; }

// ---------- Калорії (оцінка через MET) ----------
// ккал ≈ MET × вага тіла (кг) × час (год). MET вправи — поле "met" в exercises.json.
export const metOf = e => e.met ?? (e.tracking === 'cardio' ? 7 : e.mechanics === 'compound' ? 5 : 3.5);
// Кардіо-відрізки рахуються окремо (cardio.js), решта часу — середній MET силових підходів
export function kcalOf(w) {
  const kg = kgOf(w); if (!kg) return null;
  let cardio = 0, cardioSec = 0; const mets = [];
  for (const it of w.items) {
    const e = EXM(it.ex);
    for (const s of it.sets.filter(s => s.done)) {
      if ((e.missing ? it.tracking : e.tracking) === 'cardio') { cardio += cardioKcal(s, e, kg) || 0; cardioSec += s.t || s.dur || 0; }
      else mets.push(metOf(e));
    }
  }
  if (!mets.length && !cardio) return null;
  const total = w.dur != null ? w.dur * 60 : ((w.endT || now()) - w.start) / 1000;
  const rest = Math.max(0, total - cardioSec) / 3600;
  return Math.round(cardio + (mets.length ? mets.reduce((a, b) => a + b, 0) / mets.length * kg * rest : 0));
}
export const kcalPerMin = e => { const kg = S.body.at(-1)?.w; return kg ? metOf(e) * kg / 60 : null; };

// ---------- Бекап ----------
export async function exportBackup() { return db.exportAll(APP_VERSION); }
export async function markBackup() { const v = now(); await db.setMeta('last_backup', v); S.meta.lastBackup = v; }
export function needBackup() {
  if (!S.set.backup || !hasData()) return false;
  const first = Math.min(...[...S.hist, ...S.body].map(r => r.created_at || now()));
  return now() - (S.meta.lastBackup || first) > 7 * DAY;
}
export const analyzeImport = o => db.analyzeImport(o);
export async function importBackup(o, mode) {
  await db.importData(o, mode);
  // якщо у файлі не було шаблонів/плану — повернути стандартні
  if (!(await db.getAll('templates')).length) await seed(false);
  await reload();
}

// ---------- Демо і скидання ----------
export async function loadDemo() {
  await db.putMany('workouts', demoWorkouts(S.tpl, S.week, mkItem));
  await db.putMany('body', demoBody());
  await reload();
}
export async function resetAll() {
  const device = S.meta.device;
  await db.clearAll();
  await db.setMeta('device', device || newId());
  await seed(false);
  S.w = null; S.day = today();
  await reload();
}
// «Скинути дані» з вибором: ключ групи → сховища
export const RESET_GROUPS = { workouts: ['workouts', 'active'], body: ['body'], templates: ['templates'], plan: ['plan'], custom: ['exercises_custom'], gyms: ['gyms'], profile: ['profile'] };
export async function resetData(keys) {
  const stores = keys.filter(k => RESET_GROUPS[k]).flatMap(k => RESET_GROUPS[k]);
  if (stores.length) await db.clearStores(stores);
  if (keys.includes('templates') || keys.includes('plan')) {
    await seed(false);   // повертає стандартні шаблони / тижневий план, якщо їх нема
    // прибрати з плану посилання на шаблони, яких більше нема
    const ids = new Set((await db.getAll('templates')).map(x => x.id)), wk = await db.get('plan', 'week');
    if (wk) { const w = { ...wk.week }; let ch = false; for (const k of Object.keys(w)) if (!ids.has(w[k])) { delete w[k]; ch = true; } if (ch) await db.put('plan', { ...wk, week: w }); }
    for (const p of await db.getAll('plan')) if (p.date && p.template_id && !ids.has(p.template_id)) await db.softDelete('plan', p.id);
  }
  if (keys.includes('workouts')) S.w = null;
  if (keys.includes('settings')) { try { localStorage.removeItem(SKEY); } catch (_) { } Object.assign(S.set, structuredClone(DEF_SET)); }
  S.day = today(); S.cm = monthStart(S.day);
  await reload();
}

// ---------- Експорт / імпорт шаблонів ----------
// Окремий файл {format: "fitnes-templates"}: шаблони без id і без днів тижня + свої вправи, які вони використовують.
export const TPL_FORMAT = 'fitnes-templates', TPL_FORMAT_VERSION = 1;
export function exportTemplates(ids) {
  const tps = S.tpl.filter(x => ids.includes(x.id)), used = new Set(tps.flatMap(tplEx));
  const custom = DB.ex.filter(e => e.custom && used.has(e.id)).map(({ custom, ...e }) => e);
  return { format: TPL_FORMAT, format_version: TPL_FORMAT_VERSION, exported_at: new Date().toISOString(), app_version: APP_VERSION,
    templates: tps.map(tp => ({ name: { ...tp.name }, items: tp.items.map(cleanItem) })), exercises_custom: custom };
}
// Розібрати файл шаблонів (або повний бекап — з нього беруться шаблони). Нічого не пише в базу.
// → {list: [{name, items}], missing: [невідомі ID вправ — пропускаються], cx: [свої вправи, яких ще нема]}
export function readTemplatesFile(o) {
  let tps, cx;
  if (o?.format === TPL_FORMAT) { if (!(o.format_version <= TPL_FORMAT_VERSION)) throw new Error('newer-format'); tps = o.templates; cx = o.exercises_custom; }
  else if (o?.format === db.FORMAT && o.data) { if (!(o.format_version <= db.FORMAT_VERSION)) throw new Error('newer-format'); tps = (o.data.templates || []).filter(x => x && !x.deleted).map(normTpl); cx = o.data.exercises_custom; }
  else throw new Error('bad-format');
  if (!Array.isArray(tps)) throw new Error('bad-format');
  cx = (Array.isArray(cx) ? cx : []).filter(e => e && typeof e.id === 'string' && !e.deleted);
  const known = id => DB.ex.some(e => e.id === id) || cx.some(e => e.id === id);
  const nm = n => n && typeof n === 'object' ? { uk: String(n.uk ?? n.en ?? ''), en: String(n.en ?? n.uk ?? '') } : { uk: String(n ?? ''), en: String(n ?? '') };
  const list = tps.filter(tp => tp && Array.isArray(tp.items)).map(tp => ({ name: nm(tp.name), items: tp.items.filter(i => i && typeof i.ex === 'string').map(cleanItem) }));
  const missing = [...new Set(list.flatMap(tp => tp.items.map(i => i.ex)).filter(id => !known(id)))];
  list.forEach(tp => { tp.items = tp.items.filter(i => known(i.ex)); });
  const ok = list.filter(tp => tp.items.length);
  return { list: ok, missing, cx: cx.filter(e => !DB.ex.some(x => x.id === e.id) && ok.some(tp => tp.items.some(i => i.ex === e.id))) };
}
// Додати вибрані шаблони як НОВІ (нові id, у кінець списку). Наявні шаблони не змінюються.
// Назва, що вже є, отримує номер: «Ноги (2)». Повертає кількість доданих.
export async function importTemplates(r, idx) {
  const sel = idx.map(i => r.list[i]).filter(Boolean), used = new Set(sel.flatMap(tplEx));
  for (const e of r.cx.filter(e => used.has(e.id))) await db.put('exercises_custom', e);
  const names = new Set(S.tpl.map(tp => tx(tp.name)));
  let order = Math.max(-1, ...S.tpl.map(x => x.order ?? 0)) + 1;
  for (const tp of sel) {
    let name = { ...tp.name }; const base = tx(name) || t('tpl_edit');
    if (!tx(name)) name = { uk: base, en: base };
    if (names.has(tx(name))) { let k = 2; while (names.has(`${base} (${k})`)) k++; name = { uk: `${name.uk || base} (${k})`, en: `${name.en || base} (${k})` }; }
    names.add(tx(name));
    await db.put('templates', { name, items: tp.items, order: order++ });
  }
  await reload(); return sel.length;
}

export const counts = () => ({ w: S.hist.length, b: S.body.length, t: S.tpl.length, c: DB.ex.filter(e => e.custom).length });
