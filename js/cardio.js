// КАРДІО: поля підходу, темп, швидкість і калорії.
// Підхід кардіо зберігається як {dist (км), t (секунди), incl (% нахилу), kcal (вручну), done}.
// Які поля має вправа — "fields" в exercises.json (за замовчуванням усі чотири).
// Новий параметр (напр. пульс): додай його сюди в FIELDS + переклад f_<ключ> у lang/*.json.
import { t } from './i18n.js';
import { hms, mmss, num } from './util.js';

const opt = v => (String(v).trim() === '' ? null : num(v));   // порожньо → null, а не 0

// Час: "25:30" → 1530 с; "1:05:00" → 3900 с; просто число — хвилини ("25" → 1500 с)
export function parseDur(s) {
  s = String(s ?? '').trim(); if (!s) return null;
  const p = s.split(':').map(x => Number(x.replace(',', '.')));
  if (p.some(isNaN)) return null;
  return p.length === 1 ? Math.round(p[0] * 60) : Math.round(p.reduce((a, x) => a * 60 + x, 0));
}

export const FIELDS = {
  dist: { unit: () => t('km'), parse: opt, fmt: v => v ?? '', mode: 'decimal', ph: () => '5.0' },
  t: { unit: () => t('hms'), parse: parseDur, fmt: v => v == null ? '' : hms(v), mode: 'text', ph: () => '25:00' },
  incl: { unit: () => '%', parse: opt, fmt: v => v ?? '', mode: 'decimal', ph: () => '0' },
  kcal: { unit: () => t('kcal'), parse: opt, fmt: v => v ?? '', mode: 'numeric', ph: () => t('auto') }
};
export const DEFAULT_FIELDS = ['dist', 't', 'incl', 'kcal'];
export const fieldsOf = e => (e.fields?.length ? e.fields : DEFAULT_FIELDS).filter(k => FIELDS[k]);

export const paceOf = s => s.dist && s.t ? s.t / s.dist : null;          // секунд на км
export const speedOf = s => s.dist && s.t ? s.dist / (s.t / 3600) : null; // км/год

// Калорії одного відрізка.
// 1) Вписано вручну (з табло доріжки) — беремо їх.
// 2) "calc": "acsm" (біг/ходьба) і є відстань + час — формули ACSM з урахуванням нахилу:
//    ходьба (< 7 км/год): VO2 = 0.1·S + 1.8·S·G + 3.5;  біг: VO2 = 0.2·S + 0.9·S·G + 3.5
//    (S — м/хв, G — нахил у частках, VO2 — мл/кг/хв); ккал/хв = VO2 × кг / 200.
// 3) Інакше — MET × кг × години.
export function cardioKcal(s, e, kg) {
  if (s.kcal) return s.kcal;
  if (!kg || !s.t) return null;
  const min = s.t / 60;
  if (e.calc === 'acsm' && s.dist) {
    const S = s.dist * 1000 / min, G = (s.incl || 0) / 100;
    const vo2 = S < 117 ? 0.1 * S + 1.8 * S * G + 3.5 : 0.2 * S + 0.9 * S * G + 3.5;
    return Math.round(vo2 * kg / 200 * min);
  }
  return Math.round((e.met ?? 7) * kg * min / 60);
}

// «5.2 км · 28:10 · 5:25/км · 11.1 км/год · 3% · ≈ 310 ккал»
export function cardioTxt(s, e, kg, { full = true } = {}) {
  const p = paceOf(s), v = speedOf(s), k = cardioKcal(s, e, kg), out = [];
  if (s.dist) out.push(`${s.dist} ${t('km')}`);
  if (s.t) out.push(hms(s.t));
  if (p) out.push(`${mmss(p)}${t('per_km')}`);
  if (full && v) out.push(`${v.toFixed(1)} ${t('kmh')}`);
  if (s.incl) out.push(`${s.incl}%`);
  if (k != null) out.push(`${s.kcal ? '' : '≈ '}${k} ${t('kcal')}`);
  return out.join(' · ') || '—';
}
