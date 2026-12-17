// Дрібні допоміжні функції: DOM, екранування тексту, дати, формат часу.
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const now = () => Date.now();
export const DAY = 864e5;
// Початок доби (локальний час) для будь-якої дати
export const day0 = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const today = () => day0(now());
export const addDays = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + n); return day0(d); };
export const wd = ts => (new Date(ts).getDay() + 6) % 7;          // 0 = понеділок
export const same = (a, b) => day0(a) === day0(b);
export const dkey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const fmtD = ts => { const d = new Date(ts); return d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0'); };
export const monthStart = ts => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
export const addMonths = (ts, n) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
export const daysIn = ts => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };

export const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const hms = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600); return h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') : mmss(s); };
export const num = v => { const x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? 0 : x; };

// Єдиний генератор id: UUID v7 = 48 біт часу (мс) + випадкова частина.
// Використовує crypto.getRandomValues, тому працює і без HTTPS (http://192.168.x.x).
// Ніде в коді не викликай crypto.randomUUID напряму — тільки newId().
export function newId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let ts = Date.now();
  for (let i = 5; i >= 0; i--) { b[i] = ts % 256; ts = Math.floor(ts / 256); }
  b[6] = (b[6] & 0x0f) | 0x70;   // версія 7
  b[8] = (b[8] & 0x3f) | 0x80;   // варіант RFC 4122
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
