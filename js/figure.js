// Схематична карта м'язів (SVG). Пізніше тут з'явиться 3D-модель.
// hl = {chest: 1, triceps: 2}: 1 — основний м'яз, 2 — допоміжний.
import { muN } from './store.js';

// [м'яз, фігура (e — еліпс, r — прямокутник), x, y, ширина/радіус, висота/радіус]
const SH = {
  f: [['delts', 'e', 62, 88, 14, 12], ['delts', 'e', 138, 88, 14, 12], ['chest', 'e', 84, 104, 17, 13], ['chest', 'e', 116, 104, 17, 13],
    ['biceps', 'e', 54, 128, 8, 19], ['biceps', 'e', 146, 128, 8, 19], ['forearms', 'e', 47, 176, 7, 22], ['forearms', 'e', 153, 176, 7, 22],
    ['abs', 'r', 89, 122, 22, 58], ['obliques', 'e', 75, 154, 7, 20], ['obliques', 'e', 125, 154, 7, 20],
    ['quads', 'e', 86, 252, 14, 40], ['quads', 'e', 114, 252, 14, 40], ['calves', 'e', 85, 330, 9, 26], ['calves', 'e', 115, 330, 9, 26]],
  b: [['traps', 'e', 100, 86, 24, 12], ['delts', 'e', 62, 92, 13, 11], ['delts', 'e', 138, 92, 13, 11], ['lats', 'e', 82, 132, 14, 28], ['lats', 'e', 118, 132, 14, 28],
    ['triceps', 'e', 54, 128, 8, 19], ['triceps', 'e', 146, 128, 8, 19], ['forearms', 'e', 47, 176, 7, 22], ['forearms', 'e', 153, 176, 7, 22],
    ['lowerback', 'r', 90, 152, 20, 34], ['glutes', 'e', 88, 206, 14, 14], ['glutes', 'e', 112, 206, 14, 14],
    ['hamstrings', 'e', 86, 262, 13, 34], ['hamstrings', 'e', 114, 262, 13, 34], ['calves', 'e', 85, 332, 10, 26], ['calves', 'e', 115, 332, 10, 26]]
};

export function fig(side, hl = {}, clickable = false) {
  const L = (pts, w) => `<polyline points="${pts}" fill="none" stroke="var(--fb)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const base = `<circle cx="100" cy="33" r="19" fill="var(--fb)"/><rect x="91" y="48" width="18" height="24" fill="var(--fb)"/><rect x="64" y="70" width="72" height="135" rx="26" fill="var(--fb)"/>`
    + L('66,86 53,150 46,206', 20) + L('134,86 147,150 154,206', 20) + L('88,196 85,296 85,372', 26) + L('112,196 115,296 115,372', 26);
  const mus = SH[side].map(([k, tp, x, y, a, b]) => {
    const v = hl[k], fill = v ? 'var(--acc)' : 'var(--fm)', op = v === 2 ? ' fill-opacity=".42"' : '';
    const at = `fill="${fill}"${op} stroke="var(--bg)" stroke-width="1.5"${clickable ? ` data-act="mu" data-m="${k}" class="hit"` : ''}`;
    const title = `<title>${muN(k)}</title>`;
    return tp === 'e' ? `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" ${at}>${title}</ellipse>` : `<rect x="${x}" y="${y}" width="${a}" height="${b}" rx="7" ${at}>${title}</rect>`;
  }).join('');
  return `<svg class="fig" viewBox="0 0 200 390" role="img">${base}${mus}</svg>`;
}
