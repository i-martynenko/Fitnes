// Переклади. Тексти інтерфейсу лежать у lang/uk.json і lang/en.json.
// t('key', {n: 5}) повертає рядок і підставляє {n}.
// tx({uk:'…', en:'…'}) вибирає мову з об'єкта (для назв вправ, м'язів тощо).
import { wd } from './util.js';

let D = {}, L = 'uk';
export const LANGS = { uk: 'Українська', en: 'English' };

export async function loadLang(l) {
  const r = await fetch(`lang/${l}.json`);
  if (!r.ok) throw new Error(`lang/${l}.json`);
  D = await r.json();
  L = l;
  document.documentElement.lang = l;
}
export const lang = () => L;
export const t = (k, p = {}) => (D[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => p[x] ?? '');
export const tx = o => o == null ? '' : typeof o === 'string' ? o : (o[L] ?? o.uk ?? o.en ?? '');

// «Чт, 17 грудня» / «Thu, 17 December»
export const fmtLong = ts => { const d = new Date(ts); return `${t('wd' + wd(ts))}, ${d.getDate()} ${t('mg' + d.getMonth())}`; };
// «Грудень 2026»
export const monthLabel = ts => { const d = new Date(ts); return `${t('m' + d.getMonth())} ${d.getFullYear()}`; };
export const fmtN = n => Math.round(n).toLocaleString(L === 'uk' ? 'uk-UA' : 'en-GB');
