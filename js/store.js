// Стан програми, довідники (з data/*.json) і функції над даними.
import { today, monthStart, dkey, wd, same } from './util.js';
import { t, tx } from './i18n.js';
import { TEMPLATES, WEEK_PLAN, LAST } from './sample.js';

// Довідники: вправи, м'язи, каталог тегів
export const DB = { ex: [], mu: {}, cat: {} };

// Акцентні кольори для налаштувань
export const ACCENTS = { coral: '#ff5b37', blue: '#3d8bff', violet: '#9b6bff', teal: '#14b8a6', yellow: '#f5b82e', pink: '#ff4f8b' };

// Весь стан інтерфейсу
export const S = {
  tab: 'home', view: null, back: null,
  exQ: '', exG: 'all', exSel: null, side: 'f',
  day: today(), cm: monthStart(today()), planDay: null,
  dplan: {},          // план на конкретні дати: {'2026-12-20': 't2' | null}
  w: null,            // активне тренування
  pend: null,         // тренування, яке готуємось почати
  feel: 4,
  hist: [], body: [],
  set: { theme: 'dark', accent: 'coral', lang: 'uk', rest: 90, unit: 'kg', sound: true, backup: true }
};

// ---- Налаштування зберігаються в браузері ----
const SKEY = 'fitnes.settings';
export function loadSettings() { try { Object.assign(S.set, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (_) { } }
export function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(S.set)); } catch (_) { } }

// ---- Завантаження довідників ----
export async function loadData() {
  const j = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };
  const [ex, mu, cat] = await Promise.all([j('data/exercises.json'), j('data/muscles.json'), j('data/catalog.json')]);
  Object.assign(DB, { ex, mu, cat });
}

// Перевірка exercises.json: усі теги мають існувати в catalog.json / muscles.json
export function validate() {
  const bad = [], ids = new Set();
  const chk = (e, kind, v) => { if (v != null && !DB.cat[kind]?.[v]) bad.push(`${e.id}: ${kind} "${v}"`); };
  DB.ex.forEach((e, i) => {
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

// ---- Вправи ----
export const EXM = id => DB.ex.find(e => e.id === id) || { id, name: { uk: id, en: id }, primary: [], secondary: [], equipment: [], tracking: 'weight_reps' };
export const exN = id => tx(EXM(id).name);
export const muN = k => tx(DB.mu[k]?.name) || k;
export const catN = (kind, k) => tx(DB.cat[kind]?.[k]) || k;
export const hlOf = ids => { const h = {}; ids.forEach(id => { const e = EXM(id); (e.secondary || []).forEach(m => h[m] = h[m] || 2); (e.primary || []).forEach(m => h[m] = 1); }); return h; };
export const unit = () => t(S.set.unit);

// ---- Шаблони і план ----
export const TPL = id => TEMPLATES.find(x => x.id === id);
export const templates = () => TEMPLATES;
export const weekPlan = () => WEEK_PLAN;
export const planFor = ts => { const k = dkey(ts); return k in S.dplan ? S.dplan[k] : (WEEK_PLAN[wd(ts)] || null); };
export const histOn = ts => S.hist.filter(h => same(h.d, ts));
export const mark = ts => histOn(ts).length ? 'dn' : (ts >= today() && planFor(ts)) ? 'pl' : '';

// ---- Підходи ----
export const mkSets = id => (LAST[id] || Array(EXM(id).defaults?.sets || 3).fill([20, EXM(id).defaults?.reps || 10])).map(([w, r]) => ({ w, r, done: false }));
export const lastOf = id => LAST[id];
export const doneSets = w => w.items.flatMap(it => it.sets.filter(s => s.done));
export const volOf = w => doneSets(w).reduce((a, s) => a + s.w * s.r, 0);
export function nextSet() { const it = S.w.items; for (let i = 0; i < it.length; i++) for (let j = 0; j < it[i].sets.length; j++) if (!it[i].sets[j].done) return { i, j }; return null; }
