// ГОЛОВНИЙ ФАЙЛ: запуск, малювання екранів, обробка кнопок і таймери.
import { $, $$, esc, now, today, addDays, addMonths, monthStart, dkey, fmtD, mmss, hms, num } from './util.js';
import { t, tx, loadLang } from './i18n.js';
import { S, DB, ACCENTS, loadData, validate, loadSettings, saveSettings, EXM, TPL, mkSets, nextSet, doneSets } from './store.js';
import { sampleHistory, sampleBody } from './sample.js';
import { V, SHEETS, tabsHTML, exList } from './views.js';

// ---------- Малювання ----------
function render() {
  const v = S.view || S.tab;
  $('#scr').innerHTML = V[v]();
  $('#tabs').innerHTML = tabsHTML();
  $('#mb').innerHTML = S.w && !['active', 'summary', 'pre'].includes(v)
    ? `<button class="mini" data-act="toW"><span>${t('workout')} · <b id="mt" class="num">${hms((now() - S.w.start) / 1000)}</b></span><span>${t('return')} ›</span></button>` : '';
  if (v === 'body') drawW();
}
function nav(v, back = null) { S.view = v; S.back = back; render(); $('#scr').scrollTop = 0; }
function sheet(h) { $('#panel').innerHTML = h; $('#sheet').hidden = false; }
function close() { $('#sheet').hidden = true; }
let tt; function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2400); }

// Тема і акцентний колір
function applyLook() {
  const r = document.documentElement;
  r.dataset.ui = S.set.theme;
  r.style.setProperty('--acc', ACCENTS[S.set.accent] || ACCENTS.coral);
}

// Графік ваги
function drawW() {
  const sv = $('#wch'); if (!sv) return;
  const W = sv.clientWidth || 320, H = 150, p = 16, v = S.body.map(b => b.w), mn = Math.min(...v) - .4, mx = Math.max(...v) + .4;
  const x = i => p + i * (W - 2 * p) / Math.max(1, v.length - 1), y = a => 8 + (mx - a) / (mx - mn) * (H - 36);
  sv.setAttribute('viewBox', `0 0 ${W} ${H}`);
  sv.innerHTML = `<polyline points="${v.map((a, i) => x(i) + ',' + y(a)).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>`
    + v.map((a, i) => `<circle cx="${x(i)}" cy="${y(a)}" r="${i === v.length - 1 ? 5.5 : 3.5}" fill="${i === v.length - 1 ? 'var(--acc)' : 'var(--card)'}" stroke="var(--acc)" stroke-width="2"/>`).join('')
    + S.body.map((b, i) => (v.length - 1 - i) % 2 ? '' : `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" fill="var(--mut)" font-size="13">${fmtD(b.d)}</text>`).join('');
}

// ---------- Тренування ----------
function newWorkout() {
  const p = S.pend || { name: null, ids: [] };
  S.w = { name: p.name, start: now(), items: p.ids.map(id => ({ ex: id, sets: mkSets(id) })), ph: 'idle', cur: null };
  S.w.cur = nextSet();
}
const restFor = () => S.set.rest;

// ---------- Дії кнопок (data-act="…") ----------
const A = {
  tab(b) { S.tab = b.dataset.t; close(); nav(null); },
  close,
  back() { nav(S.back); },

  // календар
  day(b) { S.day = +b.dataset.d; S.cm = monthStart(S.day); render(); },
  week(b) { S.day = addDays(S.day, 7 * b.dataset.n); S.cm = monthStart(S.day); render(); },
  mon(b) { S.cm = addMonths(S.cm, +b.dataset.n); render(); },
  openCal() { S.cm = monthStart(S.day); nav('cal'); },
  goToday() { S.day = today(); S.cm = monthStart(S.day); render(); },
  plan(b) { S.planDay = +b.dataset.d; sheet(SHEETS.plan(S.planDay)); },
  setPlan(b) {
    const k = dkey(S.planDay), v = b.dataset.v;
    if (v === '*') delete S.dplan[k]; else S.dplan[k] = v === '-' ? null : v;
    close(); render(); toast(t('plan_saved'));
  },

  // старт тренування
  start() { sheet(SHEETS.start()); },
  newW(b) { const tp = TPL(b.dataset.t); S.pend = tp ? { name: tp.name, ids: tp.ex } : { name: null, ids: [] }; close(); nav('pre', S.view); },
  startEx(b) { const e = EXM(b.dataset.id); S.pend = { name: e.name, ids: [e.id] }; nav('pre', 'exd'); },
  repeat(b) { const h = S.hist.find(x => x.id === b.dataset.id); S.pend = { name: h.name, ids: h.items.map(i => i.ex) }; close(); nav('pre', S.view); },
  feel(b) { S.feel = +b.dataset.n; $$('[data-act=feel]').forEach(c => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); },
  go(b) {
    newWorkout();
    if (!b.dataset.skip) S.w.pre = { weight: num($('#pw').value), sleep: num($('#ps').value), feel: S.feel, note: $('#pn').value };
    nav('active');
  },
  toW() { nav('active'); },

  // підходи і відпочинок
  go1() { const c = nextSet(); if (!c) return; S.w.cur = c; S.w.ph = 'set'; S.w.t0 = now(); render(); },
  fin() {
    const w = S.w, s = w.items[w.cur.i].sets[w.cur.j];
    s.done = true; s.dur = Math.round((now() - w.t0) / 1000);
    w.cur = nextSet();
    if (w.cur) { w.ph = 'rest'; w.restTotal = restFor(); w.restEnd = now() + restFor() * 1000; }
    else { w.ph = 'idle'; toast(t('all_sets_done')); }
    render();
  },
  skip() { S.w.ph = 'idle'; S.w.cur = nextSet(); render(); },
  adj(b) { const d = +b.dataset.d; S.w.restEnd += d * 1000; S.w.restTotal = Math.max(1, S.w.restTotal + d); },
  tog(b) { const w = S.w, s = w.items[+b.dataset.i].sets[+b.dataset.j]; s.done = !s.done; if (w.ph !== 'set') w.cur = nextSet(); render(); },
  addSet(b) { const it = S.w.items[+b.dataset.i], l = it.sets.at(-1) || { w: 20, r: 10 }; it.sets.push({ w: l.w, r: l.r, done: false }); if (S.w.ph === 'idle') S.w.cur = nextSet(); render(); },
  addEx() { sheet(SHEETS.pick()); },
  pick(b) { S.w.items.push({ ex: b.dataset.id, sets: mkSets(b.dataset.id) }); if (S.w.ph === 'idle') S.w.cur = nextSet(); close(); nav('active'); toast(t('ex_added')); },
  end() { if (!doneSets(S.w).length) { sheet(SHEETS.confirmEnd()); return; } S.w.endT = now(); S.w.ph = 'idle'; nav('summary'); },
  discard() { S.w = null; close(); S.tab = 'home'; nav(null); },
  save() {
    const w = S.w;
    S.hist.unshift({ id: 'h' + now(), d: w.start, name: w.name, dur: Math.max(1, Math.round((w.endT - w.start) / 60000)), items: w.items.map(it => ({ ex: it.ex, sets: it.sets.filter(s => s.done) })).filter(it => it.sets.length) });
    S.w = null; S.tab = 'home'; S.day = today(); nav(null); toast(t('saved_history'));
  },
  hist(b) { sheet(SHEETS.hist(S.hist.find(x => x.id === b.dataset.id))); },

  // вправи
  grp(b) { S.exG = b.dataset.g; render(); },
  exd(b) { const from = S.view; S.exSel = b.dataset.id; close(); nav('exd', from === 'exd' ? S.back : from); },
  exnew() { nav('exnew'); },
  nxm(b) { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); },
  nxsave() {
    const n = $('#nn').value.trim(); if (!n) { toast(t('need_name')); $('#nn').focus(); return; }
    const sel = k => $$(`[data-act=nxm][data-k=${k}][aria-pressed=true]`).map(x => x.dataset.m);
    const p = sel('p'); if (!p.length) { toast(t('need_muscle')); return; }
    DB.ex.push({
      id: 'custom_' + now(), name: { uk: n, en: n }, group: $('#ng').value, primary: p, secondary: sel('s').filter(m => !p.includes(m)),
      equipment: [$('#ne').value], mechanics: $('#nm').value, pattern: null, level: $('#nl').value, tracking: $('#ntr').value, unilateral: false,
      technique: { uk: $('#nt').value.split('\n').map(x => x.trim()).filter(Boolean), en: [] }, mistakes: { uk: [], en: [] }, media: { gif: null, video: null }, tags: [], custom: true
    });
    S.tab = 'ex'; S.exG = 'all'; S.exQ = ''; nav(null); toast(t('ex_saved'));
  },

  // тіло
  mu(b) { sheet(SHEETS.mu(b.dataset.m)); },
  side(b) { S.side = b.dataset.s; render(); },
  bnew() { nav('bnew'); },
  bsave() {
    const g = id => num($('#' + id).value), L = S.body.at(-1), w = g('bw');
    if (!w) { toast(t('need_weight')); return; }
    S.body.push({ d: today(), w, waist: g('bwa') || L.waist, chest: g('bch') || L.chest, arm: g('bar') || L.arm, hip: g('bhi') || L.hip });
    S.tab = 'body'; nav(null); toast(t('measurements_saved'));
  },

  // налаштування (зберігаються в браузері)
  theme(b) { S.set.theme = b.dataset.v; saveSettings(); applyLook(); render(); },
  accent(b) { S.set.accent = b.dataset.v; saveSettings(); applyLook(); render(); },
  async lang(b) { try { await loadLang(b.dataset.v); S.set.lang = b.dataset.v; saveSettings(); render(); } catch (_) { toast('lang/' + b.dataset.v + '.json ?'); } },
  rest(b) { S.set.rest = +b.dataset.v; saveSettings(); render(); },
  unit(b) { S.set.unit = b.dataset.v; saveSettings(); render(); },
  sw(b) { const k = b.dataset.k; S.set[k] = !S.set[k]; saveSettings(); b.setAttribute('aria-pressed', S.set[k]); },
  conn() { toast($('#akey').value.trim() ? t('no_server') : t('need_key')); },
  exp() { toast(t('export_soon')); },
  imp() { $('#imf').click(); },
  tpl() { toast(t('templates_soon')); }
};

// ---------- Події ----------
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const f = A[b.dataset.act]; if (f) { e.preventDefault(); f(b); } });
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.k && S.w) S.w.items[+el.dataset.i].sets[+el.dataset.j][el.dataset.k] = num(el.value);
  if (el.id === 'q') { S.exQ = el.value; $('#exl').innerHTML = exList(); }
});
document.addEventListener('change', e => {
  if (e.target.id !== 'imf') return; const f = e.target.files[0]; if (!f) return;
  f.text().then(x => { try { JSON.parse(x); toast(t('file_read', { kb: Math.round(f.size / 1024) })); } catch (_) { toast(t('not_json')); } });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') close();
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
    if (left <= 0) { w.ph = 'idle'; w.cur = nextSet(); if (S.view === 'active') render(); toast(t('rest_over')); return; }
    const r = $('#rl'); if (r) r.textContent = mmss(left);
    const g = $('#rg'); if (g) g.style.strokeDashoffset = 603.2 * (1 - left / w.restTotal);
  }
}, 250);

const ro = new ResizeObserver(() => { if ((S.view || S.tab) === 'body') drawW(); });
ro.observe($('#scr'));

// ---------- Запуск ----------
async function start(saved) {
  loadSettings(); applyLook();
  try { await Promise.all([loadLang(S.set.lang), loadData()]); }
  catch (err) {
    $('#scr').innerHTML = `<div class="err"><h2>Не вдалося завантажити файли</h2><p>Не знайдено <code>${esc(err.message)}</code>.</p>
      <p>Якщо ти відкрив <code>index.html</code> подвійним кліком, браузер не дає читати JSON. Запусти в папці проєкту:</p>
      <p><code>python -m http.server 8000</code></p><p>і відкрий <code>http://localhost:8000</code>.</p><p class="note">Couldn't load project files. Run a local server (see README).</p></div>`;
    return;
  }
  S.hist = sampleHistory(); S.body = sampleBody();
  if (saved?.S) { const keep = S.set; Object.assign(S, saved.S, { set: keep }); if (saved.ex) DB.ex = saved.ex; }
  render();
  const bad = validate();
  if (bad) toast(t('json_errors', { n: bad }));
}
const H = window.claude?.hot;
H?.snapshot?.(() => ({ S, ex: DB.ex }));
H?.ready ? H.ready(start) : start(H?.data ?? {});
