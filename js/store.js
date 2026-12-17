// СТАН ПРОГРАМИ і операції над даними.
// Тут живе кеш даних з IndexedDB (S.hist, S.body…) і всі записи в базу.
// Екрани читають S, а змінюють дані лише через функції з цього файлу.
import * as db from './db.js';
import { today, monthStart, dkey, wd, same, now, newId, DAY } from './util.js';
import { t, tx, fmtN } from './i18n.js';
import { DEFAULT_TEMPLATES, DEFAULT_WEEK } from './defaults.js';
import { demoWorkouts, demoBody } from './sample.js';

export const APP_VERSION = '0.3.0';

// Довідники: вправи (каталог + свої), м'язи, каталог тегів
export const DB = { ex: [], mu: {}, cat: {} };
let BASE_EX = [];

export const ACCENTS = { coral: '#ff5b37', blue: '#3d8bff', violet: '#9b6bff', teal: '#14b8a6', yellow: '#f5b82e', pink: '#ff4f8b' };

export const S = {
  tab: 'home', view: null, back: null,
  exQ: '', exG: 'all', exSel: null, side: 'f',
  day: today(), cm: monthStart(today()), planDay: null,
  w: null, pend: null, feel: 4,
  // кеш бази
  hist: [],      // завершені тренування, новіші першими
  body: [],      // виміри, старіші першими
  tpl: [],       // шаблони
  week: {},      // тижневий план {0..6: id шаблону}
  dplan: {},     // план на дати {'YYYY-MM-DD': id шаблону | null}
  meta: { lastBackup: null, device: null },
  set: { theme: 'dark', accent: 'coral', lang: 'uk', rest: 90, unit: 'kg', sound: true, backup: true }
};

// ---------- Налаштування (localStorage) ----------
const SKEY = 'fitnes.settings';
export function loadSettings() { try { Object.assign(S.set, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (_) { } }
export function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(S.set)); } catch (_) { } }

// ---------- Довідники з data/*.json ----------
export async function loadData() {
  const j = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };
  const [ex, mu, cat] = await Promise.all([j('data/exercises.json'), j('data/muscles.json'), j('data/catalog.json')]);
  BASE_EX = ex; Object.assign(DB, { ex: [...ex], mu, cat });
}

export function validate() {
  const bad = [], ids = new Set();
  const chk = (e, kind, v) => { if (v != null && !DB.cat[kind]?.[v]) bad.push(`${e.id}: ${kind} "${v}"`); };
  BASE_EX.forEach((e, i) => {
    if (!e.id) bad.push(`#${i}: немає id`);
    if (ids.has(e.id)) bad.push(`${e.id}: id повторюється`); ids.add(e.id);
    if (!e.name?.uk && !e.name?.en) bad.push(`${e.id}: немає назви`);
    chk(e, 'groups', e.group); chk(e, 'mechanics', e.mechanics); chk(e, 'pattern', e.pattern); chk(e, 'level', e.level); chk(e, 'tracking', e.tracking);
    (e.equipment || []).forEach(q => chk(e, 'equipment', q));
    [...(e.primary || []), ...(e.secondary || [])].forEach(m => { if (!DB.mu[m]) bad.push(`${e.id}: м'яз "${m}"`); });
    if (!(e.primary || []).length) bad.push(`${e.id}: немає основних м'язів`);
  });
  if (bad.length) console.warn('exercises.json — проблеми:\n' + bad.join('\n'));
  return bad.length;
}

// ---------- Запуск: відкрити базу, перший запуск, кеш ----------
export async function loadUser() {
  await db.open();
  await db.migrateData();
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
  const [w, b, tp, pl, cx] = await Promise.all(['workouts', 'body', 'templates', 'plan', 'exercises_custom'].map(n => db.getAll(n)));
  S.hist = w.sort((a, b) => b.start - a.start);
  S.body = b.sort((a, b) => a.d - b.d);
  S.tpl = tp.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  S.week = pl.find(p => p.id === 'week')?.week || {};
  S.dplan = {}; pl.filter(p => p.id.startsWith('day:')).forEach(p => { S.dplan[p.date] = p.template_id; });
  DB.ex = [...BASE_EX, ...cx.map(e => ({ ...e, custom: true }))];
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
export const volOf = w => doneSets(w).reduce((a, s) => a + (s.w || 0) * (s.r || 0), 0);
export const hasData = () => S.hist.length > 0 || S.body.length > 0;

// Підходи з останнього тренування з цією вправою: [[кг, повт], …]
export function lastOf(id) {
  for (const h of S.hist) { const it = h.items.find(i => i.ex === id && i.sets.length); if (it) return it.sets.map(s => [s.w, s.r]); }
  return null;
}
// Рекорд: найбільша вага (або повторення / час, залежно від типу)
export function bestOf(e) {
  const all = S.hist.flatMap(h => h.items.filter(i => i.ex === e.id).flatMap(i => i.sets));
  if (!all.length) return null;
  if (e.tracking === 'time') return Math.max(...all.map(s => s.r)) + ' ' + t('sec');
  if (e.tracking === 'reps') return Math.max(...all.map(s => s.r)) + ' ' + t('reps');
  return fmtW(Math.max(...all.map(s => s.w))) + ' ' + unit();
}

// ---------- Активне тренування ----------
export const mkSets = id => { const e = EXM(id), l = lastOf(id); return (l || Array(e.defaults?.sets || 3).fill([e.tracking === 'weight_reps' ? 20 : 0, e.defaults?.reps || 10])).map(([w, r]) => ({ w, r, done: false })); };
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
    items: w.items.map(it => ({ ...mkItem(it.ex, []), sets: it.sets.filter(s => s.done).map(({ w, r, dur }) => ({ w, r, dur: dur ?? null, done: true })) })).filter(it => it.sets.length)
  });
  S.hist.unshift(rec); S.hist.sort((a, b) => b.start - a.start);
  S.w = null; await saveActive();
}
export async function discardWorkout() { S.w = null; await saveActive(); }

// ---------- Тіло ----------
export async function addBody(r) { await db.put('body', r); await reload(); }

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
export const counts = () => ({ w: S.hist.length, b: S.body.length, t: S.tpl.length, c: DB.ex.filter(e => e.custom).length });
