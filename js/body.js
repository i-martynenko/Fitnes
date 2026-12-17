// ПАРАМЕТРИ ТІЛА: список метрик для графіка і оцінка відсотка жиру.
import { S, toU, unit } from './store.js';
import { t } from './i18n.js';

// Метрики, які можна показати на графіку. kind: 'w' — вага (кг/lb), 'cm' — обхват, 'pct' — відсотки
export const METRICS = [
  { k: 'w', kind: 'w' },
  { k: 'fat_est', kind: 'pct' },   // розрахункова, не зберігається
  { k: 'fat', kind: 'pct' },       // введена вручну (ваги, каліпер)
  { k: 'waist', kind: 'cm' }, { k: 'chest', kind: 'cm' }, { k: 'arm', kind: 'cm' },
  { k: 'hip', kind: 'cm' }, { k: 'hips', kind: 'cm' }, { k: 'neck', kind: 'cm' }
];
export const metricUnit = m => m.kind === 'w' ? unit() : m.kind === 'pct' ? '%' : t('cm');
export const metricName = k => t('bm_' + k);

// Оцінка жиру.
// US Navy (обхвати в см): чоловіки — талія, шия, зріст; жінки — ще й таз (обхват стегон).
// Якщо шиї немає — RFM (Relative Fat Mass, 2018): лише зріст і талія.
export function fatEst(r, p = S.profile) {
  if (!p?.sex || !p?.height || !r?.waist) return null;
  const h = p.height, w = r.waist, n = r.neck, hp = r.hips, L = Math.log10;
  let v = null, m = null;
  if (n && p.sex === 'm' && w > n) { v = 495 / (1.0324 - 0.19077 * L(w - n) + 0.15456 * L(h)) - 450; m = 'navy'; }
  else if (n && hp && p.sex === 'f' && w + hp > n) { v = 495 / (1.29579 - 0.35004 * L(w + hp - n) + 0.22100 * L(h)) - 450; m = 'navy'; }
  else { v = (p.sex === 'm' ? 64 : 76) - 20 * h / w; m = 'rfm'; }
  if (!isFinite(v)) return null;
  return { v: Math.round(Math.min(60, Math.max(2, v)) * 10) / 10, m };
}

// Шия і таз змінюються повільно, тому якщо в цьому вимірі їх немає — беремо найближчий
// попередній замір (або наступний, якщо попередніх нема). Так оцінка не стрибає між методами.
export function filled(r) {
  if (!r) return r;
  const out = { ...r };
  for (const k of ['neck', 'hips']) {
    if (out[k] != null) continue;
    const before = S.body.filter(b => b.d <= r.d && b[k] != null).at(-1), after = S.body.find(b => b.d > r.d && b[k] != null);
    out[k] = (before || after)?.[k] ?? null;
  }
  return out;
}

// Значення метрики для запису виміру (у одиницях показу)
export function metricVal(r, k) {
  if (k === 'w') return r.w != null ? Math.round(toU(r.w) * 10) / 10 : null;
  if (k === 'fat_est') return fatEst(filled(r))?.v ?? null;
  return r[k] ?? null;
}

// Що бракує для оцінки жиру (для підказки)
export function fatMissing() {
  const p = S.profile, L = filled(S.body.at(-1)) || {}, need = [];
  if (!p?.sex) need.push(t('pf_sex')); if (!p?.height) need.push(t('pf_height'));
  if (!L.waist) need.push(t('m_waist'));
  if (!L.neck) need.push(t('m_neck'));
  if (p?.sex === 'f' && !L.hips) need.push(t('m_hips'));
  return need;
}
