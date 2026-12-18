// ЯДРО ДАНИХ: тонка обгортка над IndexedDB.
// Екрани сюди не звертаються — тільки через store.js. Коли з'явиться сервер,
// синхронізація додасться тут, а екрани не зміняться.
import { newId, now } from './util.js';

const NAME = 'fitnes';

// Сховища з даними користувача (йдуть в експорт / імпорт)
export const DATA_STORES = ['workouts', 'body', 'templates', 'plan', 'exercises_custom', 'profile', 'gyms'];
// + службові: active (незавершене тренування) і meta (id пристрою, бекап, версія даних)
const ALL = [...DATA_STORES, 'active', 'meta'];

// ---------- МІГРАЦІЇ СТРУКТУРИ ----------
// Елемент [i] переводить базу з версії i на i+1. Новий елемент = нова версія схеми.
// НІКОЛИ не змінюй старі елементи — тільки додавай нові в кінець.
// Кожен крок перелічує сховища ЯВНО (не через ALL), бо ALL з часом росте.
const SCHEMA = [
  /* 0 → 1 */ db => ['workouts', 'body', 'templates', 'plan', 'exercises_custom', 'active', 'meta'].forEach(s => db.createObjectStore(s, { keyPath: 'id' })),
  /* 1 → 2 */ db => db.createObjectStore('profile', { keyPath: 'id' }),  // профіль: стать, зріст, рік народження
  /* 2 → 3 */ db => db.createObjectStore('gyms', { keyPath: 'id' })      // мої зали: наявне обладнання й аксесуари
  // /* 2 → 3 */ (db, tx) => tx.objectStore('workouts').createIndex('start', 'start')
];

// ---------- МІГРАЦІЇ ДАНИХ ----------
// Виконуються по черзі після відкриття бази; номер виконаної зберігається в meta.data_version.
// ctx — помічники з store.js (напр. перетворення старого шаблону), бо db.js не знає про вправи.
const DATA = [
  /* 0 → 1: шаблон {ex: [id…]} → {items: [{ex, sets, reps, rest, note}]} */
  async ctx => { for (const t of await getAll('templates', { all: true })) if (!t.items && Array.isArray(t.ex)) await putRaw('templates', ctx.normTpl(t)); }
];

// ---------- Відкриття ----------
let dbp = null;
export function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!self.indexedDB) return rej(new Error('IndexedDB недоступна в цьому браузері'));
    let r;
    try { r = indexedDB.open(NAME, SCHEMA.length); } catch (e) { return rej(e); }
    r.onupgradeneeded = e => { for (let v = e.oldVersion; v < SCHEMA.length; v++) SCHEMA[v](r.result, r.transaction); };
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); location.reload(); }; res(d); };
    r.onerror = () => rej(r.error || new Error('Не вдалося відкрити IndexedDB'));
    r.onblocked = () => rej(new Error('База зайнята іншою вкладкою — закрий її'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}

// ---------- Низькорівневі помічники ----------
const P = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Транзакцію скасовано')); });
async function os(name, mode = 'readonly') { const d = await open(); const tx = d.transaction(name, mode); return [tx.objectStore(name), tx]; }

// ---------- API ----------
// Усі записи сховища (без м'яко видалених, якщо не {all:true})
export async function getAll(name, { all = false } = {}) { const [s] = await os(name); const r = await P(s.getAll()); return all ? r : r.filter(x => !x.deleted); }
export async function get(name, id) { const [s] = await os(name); return P(s.get(id)); }
// Записати як є (без зміни службових полів)
export async function putRaw(name, rec) { const [s, tx] = await os(name, 'readwrite'); s.put(rec); await done(tx); return rec; }
// Проставити id / created_at / updated_at / deleted
export const stamp = rec => { const t = now(); return { ...rec, id: rec.id || newId(), created_at: rec.created_at || t, updated_at: t, deleted: !!rec.deleted }; };
// Звичайний запис: зі штампом часу. Повертає збережений запис (з id)
export const put = (name, rec) => putRaw(name, stamp(rec));
export async function putMany(name, recs) { const [s, tx] = await os(name, 'readwrite'); const out = recs.map(stamp); out.forEach(r => s.put(r)); await done(tx); return out; }
// М'яке видалення: запис лишається з deleted=true (потрібно для синхронізації)
export async function softDelete(name, id) { const r = await get(name, id); if (!r) return; r.deleted = true; r.updated_at = now(); return putRaw(name, r); }
// Жорстке видалення — лише для службових сховищ (active)
export async function del(name, id) { const [s, tx] = await os(name, 'readwrite'); s.delete(id); await done(tx); }
// Повністю очистити вибрані сховища (для «Скинути дані» з вибором)
export async function clearStores(names) { const d = await open(); const tx = d.transaction(names, 'readwrite'); names.forEach(n => tx.objectStore(n).clear()); await done(tx); }
export async function clearAll() { const d = await open(); const tx = d.transaction(ALL, 'readwrite'); ALL.forEach(n => tx.objectStore(n).clear()); await done(tx); }

export const getMeta = async k => (await get('meta', k))?.value;
export const setMeta = (k, value) => putRaw('meta', { id: k, value });

export async function migrateData(ctx) {
  let v = (await getMeta('data_version')) || 0;
  while (v < DATA.length) { await DATA[v](ctx); v++; await setMeta('data_version', v); }
}

// ---------- Експорт / імпорт ----------
export const FORMAT = 'fitnes-backup', FORMAT_VERSION = 1;

export async function exportAll(appVersion) {
  const data = {};
  for (const n of DATA_STORES) data[n] = await getAll(n, { all: true });   // разом з видаленими
  return { format: FORMAT, format_version: FORMAT_VERSION, exported_at: new Date().toISOString(), device_id: await getMeta('device'), app_version: appVersion, data };
}

export function checkBackup(o) {
  if (!o || o.format !== FORMAT || typeof o.data !== 'object' || !o.data) throw new Error('bad-format');
  if (!(o.format_version <= FORMAT_VERSION)) throw new Error('newer-format');
}

// Підсумок перед імпортом: скільки записів додасться / оновиться / пропуститься
export async function analyzeImport(o) {
  checkBackup(o);
  const c = { add: 0, update: 0, skip: 0, total: 0 };
  for (const n of DATA_STORES) {
    const ex = new Map((await getAll(n, { all: true })).map(r => [r.id, r]));
    for (const r of o.data[n] || []) {
      c.total++;
      if (!r?.id) { c.skip++; continue; }
      const e = ex.get(r.id);
      if (!e) c.add++; else if ((r.updated_at || 0) > (e.updated_at || 0)) c.update++; else c.skip++;
    }
  }
  return c;
}

// merge: злиття за id, новіший updated_at перемагає. replace: дані користувача стираються і замінюються файлом.
export async function importData(o, mode = 'merge') {
  checkBackup(o);
  const ex = {};
  if (mode === 'merge') for (const n of DATA_STORES) ex[n] = new Map((await getAll(n, { all: true })).map(r => [r.id, r]));
  const d = await open(), tx = d.transaction(DATA_STORES, 'readwrite');
  for (const n of DATA_STORES) {
    const s = tx.objectStore(n);
    if (mode === 'replace') s.clear();
    for (const r of o.data[n] || []) {
      if (!r?.id) continue;
      const e = mode === 'merge' && ex[n].get(r.id);
      if (!e || (r.updated_at || 0) > (e.updated_at || 0)) s.put(r);
    }
  }
  await done(tx);
}
