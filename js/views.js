// ЕКРАНИ. Кожна функція повертає HTML одного екрана.
// Хочеш змінити розмітку екрана — шукай його тут за назвою (home, cal, active…).
// Дані тільки читаються з S; змінюються — через дії в app.js.
import { esc, today, addDays, wd, same, fmtD, dkey, mmss, hms, now, daysIn } from './util.js';
import { t, tx, lang, LANGS, fmtLong, monthLabel, fmtN } from './i18n.js';
import {
  S, DB, ACCENTS, NEON, APP_VERSION, EXM, exN, itemName, muN, catN, hlOf, unit, fmtW, fmtVol, fmtVolBig, TPL, templates, weekPlan,
  planFor, histOn, mark, lastOf, lastSetsOf, bestOf, doneSets, volOf, needBackup, hasData, counts, kcalOf, metOf, kcalPerMin, kgOf,
  eqItem, eqN, eqCatN, exAccessories, exUsing, attachmentsFor, equipmentFor,
  tplEx, activeGym, gymHas, exMissing, alternatives
} from './store.js';
import { FIELDS, fieldsOf, cardioTxt } from './cardio.js';
import { fig } from './figure.js';
import { METRICS, metricUnit, metricName, metricVal, fatEst, fatMissing, filled } from './body.js';

// ---- Іконки ----
export const ICON = {
  chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/></svg>',
  ex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
  body: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.5" r="2.2"/><path d="M5 9.5h14M12 9.5v5.5M8.5 21l3.5-6 3.5 6"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>'
};

// ---- Дрібні шматки розмітки ----
export const tabsHTML = () => ['home', 'ex', 'body', 'more'].map(k => `<button data-act="tab" data-t="${k}" class="${S.tab === k ? 'on' : ''}">${ICON[k]}${t('tab_' + k)}</button>`).join('');
const bk = () => `<button class="bk" data-act="back">‹ ${t('back')}</button>`;
export const exRow = e => { const miss = exMissing(e); return `<button class="item ${miss.length ? 'na' : ''}" data-act="exd" data-id="${esc(e.id)}"><span><b>${esc(tx(e.name))}</b><small class="mut">${esc(catN('groups', e.group))} · ${(e.equipment || []).map(q => esc(eqN(q))).join(', ')}</small>${miss.length ? `<small class="miss">${t('missing', { list: miss.map(q => esc(eqN(q))).join(', ') })}</small>` : ''}</span>${ICON.chev}</button>`; };
const repsLabel = e => e.tracking === 'time' ? t('sec') : t('reps');
// Підхід текстом: «60×10», «12», «45 с». Вага в базі — кг, показ — у вибраних одиницях
const setTxt = (tr, s) => tr === 'time' ? `${s.r} ${t('sec')}` : tr === 'reps' ? (s.w ? `+${fmtW(s.w)}×${s.r}` : `${s.r}`) : `${fmtW(s.w)}×${s.r}`;
const trOf = it => { const e = EXM(it.ex); return e.missing ? it.tracking : e.tracking; };
// Підходи вправи з історії текстом
const itemSetsTxt = (it, h) => { const e = EXM(it.ex), tr = trOf(it), sets = it.sets.filter(s => s.done); return tr === 'cardio' ? sets.map(s => cardioTxt(s, e, kgOf(h), { full: false })).join(' | ') : sets.map(s => setTxt(tr, s)).join(' · '); };
const nameOf = x => esc(tx(x?.name) || t('free_workout'));
const kcalTxt = w => { const k = kcalOf(w); return k != null ? `≈ ${fmtN(k)} ${t('kcal')}` : '—'; };
const empty = (title, text, btn) => `<div class="empty"><b>${title}</b><p class="mut">${text}</p>${btn || ''}</div>`;

// Клітинка дня (тиждень або місяць)
const dayCell = (d, month) => {
  const T = today(), cls = `${same(d, T) ? 'td' : ''} ${same(d, S.day) ? 'sel' : ''}`;
  return month
    ? `<button class="cd ${cls}" data-act="day" data-d="${d}" aria-label="${fmtLong(d)}"><b>${new Date(d).getDate()}</b><i class="${mark(d)}"></i></button>`
    : `<button class="dy ${cls}" data-act="day" data-d="${d}" aria-label="${fmtLong(d)}"><span>${t('wd' + wd(d))}</span><b>${new Date(d).getDate()}</b><i class="${mark(d)}"></i></button>`;
};

// Картка вибраного дня: результати, план або вихідний
const card = (lab, h, sub, hl, btns) => `<div><div class="lbl">${lab}</div><h2>${h}</h2><div class="ex">${sub}</div></div>${fig('f', hl)}${btns ? `<div class="hb">${btns}</div>` : ''}`;
function dayCard(d) {
  const T = today(), isT = same(d, T), hs = histOn(d), p = planFor(d), tp = p && TPL(p), lab = isT ? t('today') : fmtLong(d);
  if (isT && S.w) return card(t('now'), nameOf(S.w), t('sets_done', { n: doneSets(S.w).length }), hlOf(S.w.items.map(i => i.ex)), `<button class="btn p big" data-act="toW">${t('back_to_workout')}</button>`);
  if (hs.length) {
    const h = hs[0];
    return card(`${lab} · ${t('done')}`, nameOf(h), `${h.dur} ${t('min')} · ${fmtVol(volOf(h))} · ${doneSets(h).length} ${t('sets_short')}${kcalOf(h) != null ? ' · ' + kcalTxt(h) : ''}`,
      hlOf(h.items.map(i => i.ex)), `<button class="btn big" data-act="hist" data-id="${esc(h.id)}">${t('view_results')}</button>`);
  }
  if (d >= T) {
    const btns = (isT ? `<button class="btn p big" data-act="start">${t('start_workout')}</button>` : '') + `<button class="btn big" data-act="plan" data-d="${d}">${tp ? t('change_plan') : t('plan_day')}</button>`;
    return tp
      ? card(isT ? t('today_plan') : `${lab} · ${t('planned')}`, esc(tx(tp.name)), tplEx(tp).map(e => esc(exN(e))).join(' · '), hlOf(tplEx(tp)), btns)
      : card(lab, t('rest_day'), isT ? t('rest_day_sub') : t('nothing_planned'), {}, btns);
  }
  return card(lab, t('no_workout'), tp ? t('was_planned', { n: esc(tx(tp.name)) }) : t('rest_day'), {}, '');
}

export const V = {
  // ============ ГОЛОВНА: тиждень + картка дня ============
  home() {
    const T = today(), ws = addDays(S.day, -wd(S.day)), wk = [...Array(7)].map((_, i) => addDays(ws, i));
    const cw = addDays(T, -wd(T)), wh = S.hist.filter(h => h.start >= cw), mins = wh.reduce((a, h) => a + h.dur, 0);
    const banner = needBackup() ? `<div class="banner"><span><b>${t('backup_banner')}</b><br><span class="mut">${S.meta.lastBackup ? t('last_backup_was', { d: fmtLong(S.meta.lastBackup) }) : t('never_backed')}</span></span><button class="btn p" data-act="exp">${t('backup_now')}</button></div>` : '';
    return `<div class="row sp"><h1>${t('tab_home')}</h1><button class="ib" data-act="openCal" aria-label="${t('calendar')}">${ICON.cal}</button></div>
    ${banner}
    <div class="row sp wh"><button class="ib" data-act="week" data-n="-1" aria-label="${t('prev_week')}">‹</button><b>${monthLabel(addDays(ws, 3))}</b><button class="ib" data-act="week" data-n="1" aria-label="${t('next_week')}">›</button></div>
    <div class="wk" id="swipe">${wk.map(d => dayCell(d)).join('')}</div>
    <div class="hero">${dayCard(S.day)}</div>
    ${same(S.day, T) ? '' : `<button class="lnk" data-act="goToday">‹ ${t('back_today')}</button>`}
    ${S.hist.length ? `<div class="sec"><h2>${t('this_week')}</h2><div class="stats">
      <div class="st"><span class="lbl">${t('workouts')}</span><b class="num">${wh.length}</b></div>
      <div class="st"><span class="lbl">${t('volume')}</span><b class="num">${fmtVolBig(wh.reduce((a, h) => a + volOf(h), 0))}</b></div>
      <div class="st"><span class="lbl">${t('time')}</span><b class="num">${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}</b></div></div></div>
    <div class="sec"><h2>${t('history')}</h2>${S.hist.slice(0, 6).map(h => `<button class="item" data-act="hist" data-id="${esc(h.id)}"><span><b>${nameOf(h)}</b><small class="mut">${fmtLong(h.start)} · ${h.dur} ${t('min')} · ${fmtVol(volOf(h))}</small></span>${ICON.chev}</button>`).join('')}
    <button class="lnk" data-act="openCal">${t('all_in_calendar')} ›</button></div>`
      : `<div class="sec">${empty(t('empty_hist_title'), t('empty_hist_text'), `<button class="lnk" data-act="demo">${t('load_demo')}</button>`)}</div>`}`;
  },

  // ============ КАЛЕНДАР НА МІСЯЦЬ ============
  cal() {
    const m = S.cm, lead = wd(m), n = daysIn(m), md = new Date(m), T = today();
    const cells = '<span></span>'.repeat(lead) + [...Array(n)].map((_, i) => dayCell(addDays(m, i), true)).join('');
    const mh = S.hist.filter(h => new Date(h.start).getMonth() === md.getMonth() && new Date(h.start).getFullYear() === md.getFullYear());
    const planned = [...Array(n)].map((_, i) => addDays(m, i)).filter(d => d >= T && planFor(d)).length;
    return `${bk()}<div class="row sp"><h1>${t('m' + md.getMonth())} <span class="mut">${md.getFullYear()}</span></h1>
      <div class="row" style="gap:6px"><button class="ib" data-act="mon" data-n="-1" aria-label="${t('prev_month')}">‹</button><button class="ib" data-act="mon" data-n="1" aria-label="${t('next_month')}">›</button></div></div>
    <div class="mg" id="swipe"><div class="mh">${[0, 1, 2, 3, 4, 5, 6].map(i => `<span>${t('wd' + i)}</span>`).join('')}</div><div class="mc">${cells}</div></div>
    <div class="row sp" style="margin-top:8px"><span class="note" style="margin:0"><i class="lg dn"></i>${t('legend_done')}<i class="lg pl"></i>${t('legend_plan')}</span><button class="lnk" data-act="goToday">${t('today')}</button></div>
    <div class="hero">${dayCard(S.day)}</div>
    <div class="sec"><h2>${t('this_month')}</h2><div class="stats">
      <div class="st"><span class="lbl">${t('workouts')}</span><b class="num">${mh.length}</b></div>
      <div class="st"><span class="lbl">${t('volume')}</span><b class="num">${fmtVolBig(mh.reduce((a, h) => a + volOf(h), 0))}</b></div>
      <div class="st"><span class="lbl">${t('planned_ahead')}</span><b class="num">${planned}</b></div></div></div>`;
  },

  // ============ ПЕРЕД ТРЕНУВАННЯМ ============
  pre() {
    const lw = S.body.at(-1);
    return `${bk()}<h1>${t('before_workout')}</h1><p class="mut">${nameOf(S.pend)} · ${t('can_skip')}</p>
    <div class="card sec">
      <div class="g2"><label class="fl">${t('weight')}, ${unit()}<input class="f num" id="pw" inputmode="decimal" value="${lw ? fmtW(lw.w) : ''}"></label>
      <label class="fl">${t('sleep_h')}<input class="f num" id="ps" inputmode="decimal" value="7"></label></div>
      <div class="fl">${t('feeling')}<div class="chips">${[1, 2, 3, 4, 5].map(n => `<button class="chip ${S.feel === n ? 'on' : ''}" data-act="feel" data-n="${n}" aria-pressed="${S.feel === n}">${n}</button>`).join('')}</div><span class="note" style="margin:0">${t('feeling_hint')}</span></div>
      <label class="fl">${t('note')}<textarea class="f" id="pn" placeholder="${t('note_ph')}"></textarea></label>
    </div>
    <div class="g2 sec"><button class="btn big" data-act="go" data-skip="1">${t('skip')}</button><button class="btn p big" data-act="go">${t('start')}</button></div>`;
  },

  // ============ АКТИВНЕ ТРЕНУВАННЯ ============
  active() {
    const w = S.w, c = w.cur, ph = w.ph, all = w.items.reduce((a, i) => a + i.sets.length, 0), dn = doneSets(w).length;
    let center, btns, off = 603.2 * (1 - (all ? dn / all : 0));
    if (ph === 'set') {
      center = `<small>${t('set_running', { n: c.j + 1 })}</small><b id="st" class="num">${mmss((now() - w.t0) / 1000)}</b><span>${esc(exN(w.items[c.i].ex))}</span>`;
      btns = `<button class="btn p big w" data-act="fin">${t('finished')}</button>`; off = 0;
    } else if (ph === 'rest') {
      const left = (w.restEnd - now()) / 1000; off = 603.2 * (1 - left / w.restTotal);
      center = `<small>${t('rest')}</small><b id="rl" class="num">${mmss(left)}</b><span>${c ? t('next') + ': ' + esc(exN(w.items[c.i].ex)) : t('all_sets_done')}</span>`;
      btns = `<div class="g3"><button class="btn" data-act="adj" data-d="-15">−15 ${t('sec')}</button><button class="btn" data-act="skip">${t('skip')}</button><button class="btn" data-act="adj" data-d="15">+15 ${t('sec')}</button></div>`;
    } else if (c) {
      const it = w.items[c.i], s = it.sets[c.j], e = EXM(it.ex);
      const what = e.tracking === 'cardio' ? [s.dist ? s.dist + ' ' + t('km') : null, s.incl ? s.incl + '%' : null].filter(Boolean).join(' · ') || t('cardio_go')
        : e.tracking === 'time' ? s.r + ' ' + t('sec') : (e.tracking === 'reps' && !s.w ? '' : (e.tracking === 'reps' ? '+' : '') + fmtW(s.w) + ' ' + unit() + ' × ') + s.r;
      center = `<small>${e.tracking === 'cardio' ? t('next_segment') : t('next_set')}</small><b class="nm">${esc(itemName(it))}</b><span class="num">${c.j + 1} / ${it.sets.length} · ${what}</span>`;
      btns = `<button class="btn p big w" data-act="go1">${t('start_set')}</button>`;
    } else {
      center = `<small>${dn ? t('ready') : t('empty_workout')}</small><b class="nm">${dn ? t('all_sets_done') : t('add_first')}</b>`;
      btns = dn ? `<button class="btn p big w" data-act="end">${t('finish_workout')}</button>` : `<button class="btn p big w" data-act="addEx">${t('add_exercise')}</button>`;
    }
    return `<div class="ah"><div><div class="lbl">${t('workout')} · <span id="wt" class="num">${hms((now() - w.start) / 1000)}</span></div><h1>${nameOf(w)}</h1></div><button class="btn" data-act="end">${t('finish')}</button></div>
    <div class="tc ${ph === 'set' ? 'set' : ''}"><div class="rw"><svg class="ring" viewBox="0 0 220 220"><circle class="rb" cx="110" cy="110" r="96"/><circle id="rg" class="rf" cx="110" cy="110" r="96" stroke-dasharray="603.2" stroke-dashoffset="${off}"/></svg><div class="cc">${center}</div></div>${btns}</div>
    ${w.items.map((it, i) => {
      const e = EXM(it.ex), tr = trOf(it), lv = lastOf(it.ex) || [], kg = kgOf(w);
      const head = `<div class="exh"><button class="lnk" data-act="exd" data-id="${esc(it.ex)}">${esc(itemName(it))}</button><span class="mut">${(e.primary || []).map(muN).join(', ')}${it.rest ? ` · ${t('rest')} ${it.rest} ${t('sec')}` : ''}</span>${it.note ? `<span class="tnote">${esc(it.note)}</span>` : ''}`
        + (tr === 'reps' && e.bw_factor ? `<span class="note" style="margin:2px 0 0">${t('bw_hint', { f: e.bw_factor, kg: kg ? fmtW(kg * e.bw_factor) + ' ' + unit() : '—' })}</span>` : '') + `</div>`;
      if (tr === 'cardio') {
        const ls = lastSetsOf(it.ex);
        return `<section class="exb">${head}${ls ? `<p class="note" style="margin:0 0 6px">${t('last_time')}: ${ls.map(x => cardioTxt(x, e, kg, { full: false })).join(' | ')}</p>` : ''}
        ${it.sets.map((s, j) => {
          const cu = c && c.i === i && c.j === j;
          return `<div class="cset ${s.done ? 'dn' : ''} ${cu ? 'cu' : ''}"><div class="row sp"><span class="lbl">${t('segment')} ${j + 1}</span><button class="ck" data-act="tog" data-i="${i}" data-j="${j}" aria-label="${t('done')}" aria-pressed="${s.done}">${s.done ? ICON.check : ''}</button></div>
          <div class="cg">${fieldsOf(e).map(k => { const F = FIELDS[k]; return `<label class="cf"><span>${t('f_' + k)}, ${F.unit()}</span><input class="si num" id="${k}${i}_${j}" inputmode="${F.mode}" placeholder="${esc(F.ph())}" data-i="${i}" data-j="${j}" data-k="${k}" value="${esc(F.fmt(s[k]))}"></label>`; }).join('')}</div>
          <div class="cm mut num" id="cm${i}_${j}">${cardioTxt(s, e, kg)}</div></div>`;
        }).join('')}
        <button class="lnk" data-act="addSet" data-i="${i}">+ ${t('segment')}</button></section>`;
      }
      return `<section class="exb">${head}
      <div class="sr hd"><span>#</span><span>${t('last_time')}</span><span>${tr === 'weight_reps' ? unit() : '+' + unit()}</span><span>${repsLabel({ tracking: tr })}</span><span></span></div>
      ${it.sets.map((s, j) => {
        const cu = c && c.i === i && c.j === j, pv = lv[j];
        return `<div class="sr ${s.done ? 'dn' : ''} ${cu ? 'cu' : ''}"><span class="mut">${j + 1}</span><span class="mut num">${pv ? setTxt(tr, { w: pv[0], r: pv[1] }) : '—'}</span>`
          + `<input class="si num" id="w${i}_${j}" inputmode="decimal" aria-label="${unit()} ${j + 1}" data-i="${i}" data-j="${j}" data-k="w" value="${fmtW(s.w)}">`
          + `<input class="si num" id="r${i}_${j}" inputmode="numeric" aria-label="${repsLabel({ tracking: tr })} ${j + 1}" data-i="${i}" data-j="${j}" data-k="r" value="${s.r}">`
          + `<button class="ck" data-act="tog" data-i="${i}" data-j="${j}" aria-label="${t('done')}" aria-pressed="${s.done}">${s.done ? ICON.check : ''}</button></div>`;
      }).join('')}
      <button class="lnk" data-act="addSet" data-i="${i}">+ ${t('set')}</button></section>`;
    }).join('')}
    <button class="btn w sec" data-act="addEx">+ ${t('add_exercise')}</button>`;
  },

  // ============ ПІДСУМОК ============
  summary() {
    const w = S.w, hl = hlOf(w.items.filter(it => it.sets.some(s => s.done)).map(it => it.ex));
    return `<h1>${t('workout_done')}</h1><p class="mut">${nameOf(w)} · ${fmtLong(w.start)}</p>
    <div class="stats s4"><div class="st"><span class="lbl">${t('time')}</span><b class="num">${Math.max(1, Math.round((w.endT - w.start) / 60000))} ${t('min')}</b></div><div class="st"><span class="lbl">${t('volume')}</span><b class="num">${fmtVol(volOf(w))}</b></div><div class="st"><span class="lbl">${t('sets_cap')}</span><b class="num">${doneSets(w).length}</b></div><div class="st"><span class="lbl">${t('calories')}</span><b class="num">${kcalTxt(w)}</b></div></div>
    ${kcalOf(w) != null ? `<p class="note">${t('kcal_note')}</p>` : `<p class="note">${t('kcal_need_weight')}</p>`}
    <div class="sec"><h2>${t('muscles_worked')}</h2><div class="figs">${fig('f', hl)}${fig('b', hl)}</div></div>
    <div class="g2 sec"><button class="btn big" data-act="discard">${t('dont_save')}</button><button class="btn p big" data-act="save">${t('save')}</button></div>
    ${w.template_id ? '' : `<button class="lnk" data-act="tplFromW">+ ${t('save_as_template')}</button>`}`;
  },

  // ============ БАЗА ВПРАВ ============
  ex() {
    if (S.exMode === 'eq') return equipmentList();
    return `<div class="row sp"><h1>${t('tab_ex')}</h1><button class="btn p" data-act="exnew">+ ${t('new')}</button></div>
    ${segHTML()}
    ${gymLine()}
    <input class="f" id="q" type="search" placeholder="${t('search_ex')}" value="${esc(S.exQ)}" autocomplete="off">
    <div class="chips" style="margin:12px 0 4px">${activeGym() ? `<button class="chip ${S.exAvail ? 'on' : ''}" data-act="exAvail">${t('only_available')}</button>` : ''}${['all', ...Object.keys(DB.cat.groups)].map(g => `<button class="chip ${S.exG === g ? 'on' : ''}" data-act="grp" data-g="${g}">${g === 'all' ? t('all') : esc(catN('groups', g))}</button>`).join('')}</div>
    <div id="exl">${exList()}</div>`;
  },

  exd() {
    const e = EXM(S.exSel), hl = hlOf([e.id]), pv = lastOf(e.id), best = bestOf(e), tech = tx(e.technique) || [], mis = tx(e.mistakes) || [];
    const media = e.media?.gif ? `<img src="${esc(e.media.gif)}" alt="${esc(tx(e.name))}">` : e.media?.video ? `<video src="${esc(e.media.video)}" autoplay loop muted playsinline></video>`
      : `<svg width="130" height="60" viewBox="0 0 130 60"><rect x="8" y="27" width="114" height="6" rx="3" fill="var(--fm)"/><rect x="20" y="10" width="11" height="40" rx="3" fill="var(--acc)"/><rect x="34" y="16" width="7" height="28" rx="2" fill="var(--acc)" opacity=".6"/><rect x="99" y="10" width="11" height="40" rx="3" fill="var(--acc)"/><rect x="89" y="16" width="7" height="28" rx="2" fill="var(--acc)" opacity=".6"/></svg>${t('media_placeholder')}`;
    const tags = [catN('groups', e.group), e.mechanics && catN('mechanics', e.mechanics), e.pattern && catN('pattern', e.pattern), e.level && catN('level', e.level), e.unilateral && t('unilateral'), 'MET ' + metOf(e), e.bw_factor && t('bw_tag', { f: e.bw_factor }), e.custom && t('custom'), ...(e.tags || [])].filter(Boolean);
    const gear = [...(e.equipment || []).filter(q => q !== 'bodyweight').map(q => [q, 'eq']), ...exAccessories(e).map(q => [q, 'acc'])];
    return `${bk()}<h1>${esc(tx(e.name))}</h1><div class="tags">${tags.map(x => `<span>${esc(x)}</span>`).join('')}</div>
    ${gear.length ? `<div class="gear">${gear.map(([q, k]) => eqItem(q) ? `<button class="gchip ${k}" data-act="eqd" data-id="${esc(q)}">${esc(eqN(q))}</button>` : `<span class="gchip ${k}">${esc(q)}</span>`).join('')}</div>` : ''}
    ${(() => { const miss = exMissing(e); if (!miss.length) return ''; const alt = alternatives(e);
      return `<div class="warn" style="margin:0 0 16px">${t('ex_unavailable', { gym: esc(activeGym().name), list: miss.map(q => esc(eqN(q))).join(', ') })}</div>${alt.length ? `<h2>${t('alternatives')}</h2>${alt.map(exRow).join('')}<div style="height:16px"></div>` : ''}`; })()}
    <div class="media">${media}</div>
    <div class="sec"><h2>${t('muscles')}</h2><div class="figs">${fig('f', hl)}${fig('b', hl)}</div>
    <p style="margin-top:10px"><i class="dot"></i>${t('primary')}: ${(e.primary || []).map(muN).join(', ')}${(e.secondary || []).length ? `<br><i class="dot s"></i>${t('secondary')}: ${e.secondary.map(muN).join(', ')}` : ''}</p></div>
    <div class="sec"><h2>${t('technique')}</h2>${tech.length ? `<ol class="steps">${tech.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : `<p class="mut">${t('no_description')}</p>`}</div>
    ${mis.length ? `<div class="sec"><h2>${t('mistakes')}</h2><ul class="steps">${mis.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <div class="sec"><h2>${t('your_results')}</h2>${e.tracking === 'cardio' ? (lastSetsOf(e.id) ? `<div class="g2"><div class="st"><span class="lbl">${t('record')}</span><b class="num" style="font-size:17px">${best || '—'}</b></div><div class="st"><span class="lbl">${t('last_set')}</span><b class="num" style="font-size:15px">${cardioTxt(lastSetsOf(e.id).at(-1), e, S.body.at(-1)?.w, { full: false })}</b></div></div>` : `<p class="mut">${t('not_done_yet')}</p>`)
      : pv ? `<div class="g2"><div class="st"><span class="lbl">${t('record')}</span><b class="num">${best}</b></div><div class="st"><span class="lbl">${t('last_set')}</span><b class="num">${setTxt(e.tracking, { w: pv.at(-1)[0], r: pv.at(-1)[1] })}</b></div></div>` : `<p class="mut">${t('not_done_yet')}</p>`}
    ${e.calc === 'acsm' ? `<p class="note">${t('acsm_note')}</p>` : ''}
    <p class="note">${kcalPerMin(e) ? t('kcal_per_min', { n: kcalPerMin(e).toFixed(1), met: metOf(e) }) : t('kcal_per_min_need')}</p></div>
    <button class="btn p w big sec" data-act="${S.w ? 'pick' : 'startEx'}" data-id="${esc(e.id)}">${S.w ? t('add_to_workout') : t('start_with_ex')}</button>`;
  },

  exnew() {
    const sel = (id, kind) => `<select class="f" id="${id}">${Object.keys(DB.cat[kind]).map(k => `<option value="${k}">${esc(catN(kind, k))}</option>`).join('')}</select>`;
    const ch = k => Object.keys(DB.mu).map(m => `<button class="chip" data-act="nxm" data-k="${k}" data-m="${m}" aria-pressed="false">${esc(muN(m))}</button>`).join('');
    return `${bk()}<h1>${t('new_exercise')}</h1>
    <label class="fl">${t('name')}<input class="f" id="nn" placeholder="${t('name_ph')}"></label>
    <div class="g2"><label class="fl">${t('group')}${sel('ng', 'groups')}</label><label class="fl">${t('equipment')}${eqSelect()}</label>
    <label class="fl">${t('mechanics')}${sel('nm', 'mechanics')}</label><label class="fl">${t('level')}${sel('nl', 'level')}</label></div>
    <label class="fl">${t('tracking')}${sel('ntr', 'tracking')}</label>

    <div class="fl" id="nbwrow" hidden>${t('bw_factor')}
      <div class="chips">${[[1, 'bw_f_full'], [0.9, 'bw_f_dips'], [0.65, 'bw_f_push']].map(([v, k]) => `<button class="chip" data-act="nbwc" data-v="${v}">${t(k)}</button>`).join('')}</div>
      <input class="f num" id="nbw" inputmode="decimal" placeholder="1.0">
      <span class="note" style="margin:0">${t('bw_factor_hint')}</span></div>

    <div class="fl" id="ncardio" hidden>${t('cardio_fields')}
      <div class="chips wr">${Object.keys(FIELDS).map(k => `<button class="chip on" data-act="ncf" data-k="${k}" aria-pressed="true">${t('f_' + k)}</button>`).join('')}</div>
      <div class="srow" style="border:0;padding:4px 0"><span><b>${t('acsm_toggle')}</b><br><span class="mut" style="font-size:14px">${t('acsm_toggle_sub')}</span></span><button class="tg" id="nacsm" data-act="nacsm" aria-pressed="true" aria-label="${t('acsm_toggle')}"></button></div></div>

    <div class="fl">${t('met_label')}
      <div class="chips wr">${[[3.5, 'met_light'], [5, 'met_moderate'], [6, 'met_heavy'], [8, 'met_intense']].map(([v, k]) => `<button class="chip ${v === 5 ? 'on' : ''}" data-act="nmetc" data-v="${v}">${t(k)} · ${v}</button>`).join('')}</div>
      <input class="f num" id="nmet" inputmode="decimal" value="5">
      <span class="note" style="margin:0">${t('met_hint')}</span></div>

    <div class="fl">${t('accessories_opt')}<div class="chips wr">${DB.att.map(a => `<button class="chip" data-act="nacc" data-id="${esc(a.id)}" aria-pressed="false">${esc(tx(a.name))}</button>`).join('')}</div></div>
    <div class="fl">${t('primary_muscles')}<div class="chips wr">${ch('p')}</div></div>
    <div class="fl">${t('secondary_muscles')}<div class="chips wr">${ch('s')}</div></div>
    <label class="fl">${t('technique_hint')}<textarea class="f" id="nt"></textarea></label>
    <button class="btn p w big" data-act="nxsave">${t('save_exercise')}</button>
    <p class="note">${t('exnew_note')}</p>`;
  },

  // ============ КАРТКА ОБЛАДНАННЯ / АКСЕСУАРА ============
  eqd() {
    const x = eqItem(S.eqSel);
    if (!x) return `${bk()}<h1>${esc(S.eqSel)}</h1><p class="mut">${t('eq_unknown')}</p>`;
    const other = x.name?.[lang() === 'uk' ? 'en' : 'uk'], uses = exUsing(x.id), isAtt = x.kind === 'attachment';
    const rel = isAtt ? equipmentFor(x.id) : attachmentsFor(x.id);
    const relCats = isAtt ? (x.compatible?.categories || []) : [];
    return `${bk()}<h1>${esc(tx(x.name))}</h1>${other && other !== tx(x.name) ? `<p class="mut" style="margin-top:-10px">${esc(other)}</p>` : ''}
    <div class="tags"><span>${esc(eqCatN(x.category))}</span>${x.generic ? `<span>${t('eq_generic')}</span>` : ''}</div>
    ${x.image ? `<div class="media"><img src="${esc(x.image)}" alt="${esc(tx(x.name))}"></div>` : ''}
    <p>${esc(tx(x.description))}</p>
    ${activeGym() && !x.generic ? `<div class="srow gymrow"><span><b>${t('in_my_gym')}</b><br><span class="mut" style="font-size:14px">${esc(activeGym().name)}${x.optional ? ' · ' + t('optional_acc') : ''}</span></span><button class="tg" data-act="eqGym" data-id="${esc(x.id)}" aria-pressed="${(activeGym()[isAtt ? 'attachments' : 'equipment'] || []).includes(x.id)}" aria-label="${t('in_my_gym')}"></button></div>` : ''}
    ${x.variants?.length ? `<div class="sec"><h2>${t('eq_variants')}</h2><div class="tags" style="margin:0">${x.variants.map(v => `<span>${esc(tx(v.name))}</span>`).join('')}</div></div>` : ''}
    <div class="sec"><h2>${isAtt ? t('eq_fits') : t('eq_compatible_acc')}</h2>
      ${relCats.length ? `<p class="mut">${t('eq_all_in', { list: relCats.map(c => esc(eqCatN(c))).join(', ') })}</p>` : ''}
      ${rel.length ? rel.map(eqRow).join('') : `<p class="mut">${isAtt ? t('eq_fits_none') : t('eq_no_acc')}</p>`}</div>
    <div class="sec"><h2>${t('eq_exercises')}</h2>${uses.length ? uses.map(exRow).join('') : `<p class="mut">${t('eq_no_ex')}</p>`}</div>`;
  },

  // ============ ТІЛО ============
  body() {
    const map = `<div class="sec"><div class="row sp"><h2>${t('muscle_map')}</h2><div class="chips"><button class="chip ${S.side === 'f' ? 'on' : ''}" data-act="side" data-s="f">${t('front')}</button><button class="chip ${S.side === 'b' ? 'on' : ''}" data-act="side" data-s="b">${t('backside')}</button></div></div>
    <div class="bmap"><p class="mut">${t('tap_muscle')}</p>${fig(S.side, {}, true)}</div>
    <p class="note">${t('model3d_later')}</p></div>`;
    const p = S.profile, age = p?.birth_year ? new Date().getFullYear() - p.birth_year : null;
    const prof = `<button class="pcard" data-act="profile">${p?.sex || p?.height
      ? `<span><span class="lbl">${t('profile')}</span><b>${[p.sex ? t('sex_' + p.sex) : null, p.height ? p.height + ' ' + t('cm') : null, age ? t('age_y', { n: age }) : null].filter(Boolean).join(' · ')}</b></span><span class="lnk">${t('edit')}</span>`
      : `<span><b>${t('profile_empty')}</b><span class="mut">${t('profile_why')}</span></span><span class="lnk">${t('fill')}</span>`}</button>`;
    const head = `<div class="row sp"><h1>${t('tab_body')}</h1><button class="btn p" data-act="bnew">+ ${t('measurements')}</button></div>${prof}`;
    if (!S.body.length) return head + `<div class="sec">` + empty(t('empty_body_title'), t('empty_body_text'), `<button class="btn p" data-act="bnew">${t('add_first_meas')}</button>`) + `</div>` + map;

    // параметри, для яких є хоч одне значення
    const avail = METRICS.filter(m => S.body.some(b => metricVal(b, m.k) != null));
    if (!avail.find(m => m.k === S.bm)) S.bm = avail[0]?.k || 'w';
    const m = METRICS.find(x => x.k === S.bm), pts = S.body.filter(b => metricVal(b, m.k) != null);
    const L = pts.at(-1), F = pts[0], lv = metricVal(L, m.k), dv = (lv - metricVal(F, m.k)).toFixed(1);
    const fe = fatEst(filled(S.body.at(-1))), miss = fatMissing(), manual = S.body.at(-1)?.fat;
    const latest = k => { const r = [...S.body].reverse().find(b => b[k] != null); return r ? r[k] : null; };
    return `${head}
    <div class="card sec">
      <div class="chips bmc">${avail.map(x => `<button class="chip ${x.k === m.k ? 'on' : ''}" data-act="bm" data-k="${x.k}">${metricName(x.k)}</button>`).join('')}</div>
      <div class="lbl" style="margin-top:12px">${metricName(m.k)} · ${fmtD(L.d)}</div>
      <div class="row" style="align-items:baseline;flex-wrap:wrap"><span class="big-n num">${m.k === 'fat_est' ? '≈' : ''}${lv}</span><span class="mut">${metricUnit(m)}</span>${pts.length > 1 ? `<span class="chg num">${dv > 0 ? '+' : ''}${dv} ${metricUnit(m)} ${t('since')} ${fmtD(F.d)}</span>` : ''}</div>
      ${pts.length > 1 ? `<svg id="wch" role="img" aria-label="${metricName(m.k)}"></svg>` : `<p class="note">${t('chart_need_two')}</p>`}
    </div>
    <div class="card sec"><div class="row sp" style="align-items:flex-start"><div><h2>${t('fat_title')}</h2>
      ${fe ? `<div class="row" style="align-items:baseline"><span class="big-n num">≈${fe.v}</span><span class="mut">%</span></div><p class="note" style="margin-top:4px">${t('fat_method_' + fe.m)}</p>`
           : `<p class="mut">${t('fat_need', { list: miss.join(', ') })}</p>`}
      ${manual != null ? `<p class="note">${t('fat_manual', { n: manual })}</p>` : ''}</div></div>
      <p class="note">${t('fat_trend_note')}</p>
      ${fe && fe.m === 'rfm' && miss.length ? `<p class="note">${t('fat_better', { list: miss.join(', ') })}</p>` : ''}</div>
    <div class="ms sec">${['waist', 'chest', 'arm', 'hip', 'hips', 'neck'].filter(k => latest(k) != null).map(k => { const f = S.body.find(b => b[k] != null)[k], l = latest(k), d = (l - f).toFixed(1); return `<div class="st"><span class="lbl">${t('m_' + k)}, ${t('cm')}</span><b class="num">${(+l).toFixed(1)}</b><small class="num">${d > 0 ? '+' : ''}${d} ${t('for_period')}</small></div>`; }).join('')}</div>
    ${map}`;
  },

  bnew() {
    const L = S.body.at(-1) || {}, v = x => x == null ? '' : (+x).toFixed(1);
    const F = [['bw', t('weight') + ', ' + unit(), L.w != null ? fmtW(L.w) : ''], ['bwa', t('m_waist') + ', ' + t('cm'), v(L.waist)], ['bch', t('m_chest') + ', ' + t('cm'), v(L.chest)], ['bar', t('m_arm') + ', ' + t('cm'), v(L.arm)], ['bhi', t('m_hip') + ', ' + t('cm'), v(L.hip)], ['bhs', t('m_hips') + ', ' + t('cm'), v(L.hips)], ['bnk', t('m_neck') + ', ' + t('cm'), v(L.neck)], ['bfat', t('fat'), '']];
    return `${bk()}<h1>${t('new_measurements')}</h1><p class="mut">${fmtLong(today())}. ${t('fill_what')}</p>
    <div class="g2 sec">${F.map(([id, n, val]) => `<label class="fl">${n}<input class="f num" id="${id}" inputmode="decimal" value="${val}"></label>`).join('')}</div>
    <p class="note">${t('meas_hint')}</p>
    <button class="btn p w big" data-act="bsave">${t('save')}</button>`;
  },

  // ============ ЩЕ / НАЛАШТУВАННЯ ============
  more() {
    const sw = (k, n, d) => `<div class="srow"><span><b>${n}</b>${d ? `<br><span class="mut" style="font-size:14px">${d}</span>` : ''}</span><button class="tg" data-act="sw" data-k="${k}" aria-pressed="${!!S.set[k]}" aria-label="${n}"></button></div>`;
    const chips = (act, val, list) => `<div class="chips">${list.map(([v, n]) => `<button class="chip ${String(S.set[val]) === String(v) ? 'on' : ''}" data-act="${act}" data-v="${v}">${n}</button>`).join('')}</div>`;
    const c = counts(), secure = window.isSecureContext;
    return `<h1>${t('tab_more')}</h1>
    <div class="card"><h2>${t('appearance')}</h2>
      <div class="fl" style="margin-top:12px">${t('theme')}${chips('theme', 'theme', [['dark', t('th_dark')], ['light', t('th_light')], ['auto', t('th_auto')], ['neon', t('th_neon')]])}</div>
      ${S.set.theme === 'neon' ? `<div class="fl">${t('neon_palette')}<div class="sws">${Object.entries(NEON).map(([k, [c1, c2]]) => `<button class="swt nsw" style="--c:${c1};--c2:${c2}" data-act="neonPal" data-v="${k}" aria-pressed="${S.set.neon === k}" aria-label="${t('neon_' + k)}" title="${t('neon_' + k)}"></button>`).join('')}</div><span class="note" style="margin:0">${t('neon_' + S.set.neon)}</span></div>` : ''}
      <div class="fl" ${S.set.theme === 'neon' ? 'hidden' : ''}>${t('accent')}<div class="sws">${Object.entries(ACCENTS).map(([k, col]) => `<button class="swt" style="--c:${col}" data-act="accent" data-v="${k}" aria-pressed="${S.set.accent === k}" aria-label="${t('col_' + k)}" title="${t('col_' + k)}"></button>`).join('')}</div></div>
      <div class="fl" style="margin-bottom:0">${t('language')}${chips('lang', 'lang', Object.entries(LANGS))}</div></div>
    <div class="card sec"><h2>${t('data')}</h2>
      <div class="srow"><span><b>${t('last_backup')}</b><br><span class="mut" style="font-size:14px">${S.meta.lastBackup ? fmtLong(S.meta.lastBackup) : t('never')}</span></span></div>
      <div class="g2" style="margin:8px 0"><button class="btn" data-act="exp">${t('export')}</button><button class="btn" data-act="imp">${t('import')}</button></div>
      ${sw('backup', t('backup_remind'), t('weekly'))}
      <div class="srow"><span><b>${t('in_db')}</b><br><span class="mut num" style="font-size:14px">${t('db_counts', { w: c.w, b: c.b, t: c.t, c: c.c })}</span></span></div>
      <div class="g2" style="margin-top:8px"><button class="btn" data-act="demo">${t('load_demo')}</button><button class="btn danger" data-act="reset">${t('reset_all')}</button></div></div>
    <div class="card sec"><h2>${t('storage')}</h2>
      <div class="srow"><span><b>${t('address')}</b><br><span class="mut" style="font-size:14px;overflow-wrap:anywhere">${esc(location.origin)}</span></span></div>
      <div class="srow"><span><b>${t('offline_mode')}</b><br><span class="mut" style="font-size:14px">${navigator.serviceWorker?.controller ? t('offline_on') : /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? t('offline_dev') : t('offline_off')}</span></span></div>
      ${secure ? `<p class="mut" style="margin-top:8px">${t('secure_ok')}</p>` : `<div class="warn">${t('insecure_warn')}</div>`}</div>
    <div class="card sec"><h2>${t('sync')}</h2><p class="mut">${t('sync_local')}</p>
      <label class="fl">${t('access_key')}<input class="f" id="akey" autocomplete="off" placeholder="${t('access_key_ph')}"></label>
      <button class="btn w" data-act="conn">${t('connect')}</button></div>
    <div class="card sec"><h2>${t('training')}</h2>
      <div class="fl" style="margin-top:10px">${t('default_rest')}${chips('rest', 'rest', [60, 90, 120, 180].map(s => [s, s + ' ' + t('sec')]))}</div>
      <div class="fl">${t('units')}${chips('unit', 'unit', [['kg', t('kg')], ['lb', t('lb')]])}</div>
      ${sw('sound', t('sound'), t('sound_sub'))}</div>
    <div class="card sec"><h2>${t('templates')}</h2>
      ${templates().map(tp => `<button class="item" data-act="tpled" data-id="${esc(tp.id)}"><span><b>${esc(tx(tp.name))}</b><small class="mut">${tp.items.length} ${t('exercises_n')} · ${Object.keys(weekPlan()).filter(d => weekPlan()[d] === tp.id).map(d => t('wd' + d)).join(', ') || t('no_plan')}</small></span>${ICON.chev}</button>`).join('')}
      <button class="lnk" data-act="tplnew">+ ${t('new_template')}</button>
      <div class="g2" style="margin-top:4px"><button class="btn" data-act="tplExp">${t('tpl_export')}</button><button class="btn" data-act="tplImp">${t('tpl_import')}</button></div>
      <p class="note">${t('tpl_io_hint')}</p></div>
    <div class="card sec"><h2>${t('week_plan')}</h2><p class="mut">${t('week_plan_hint')}</p>
      ${[0, 1, 2, 3, 4, 5, 6].map(d => `<label class="wprow"><span>${t('wd' + d)}</span><select class="f" id="wp${d}" data-wp="${d}"><option value="">${t('rest_day')}</option>${templates().map(tp => `<option value="${esc(tp.id)}" ${weekPlan()[d] === tp.id ? 'selected' : ''}>${esc(tx(tp.name))}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="card sec"><h2>${t('my_gyms')}</h2>
      ${S.gyms.length ? `<div class="chips wr" style="margin-top:8px">${S.gyms.map(g => `<button class="chip ${g.active ? 'on' : ''}" data-act="gymAct" data-id="${esc(g.id)}">${esc(g.name)}</button>`).join('')}<button class="chip ${activeGym() ? '' : 'on'}" data-act="gymAct" data-id="">${t('gym_off')}</button></div>
        <p class="note">${t('gym_active_hint')}</p>` : `<p class="mut">${t('gym_intro')}</p>`}
      <div class="g2" style="margin-top:8px"><button class="btn" data-act="gyms">${t('gym_manage')}</button><button class="btn" data-act="gymNew">+ ${t('gym_new')}</button></div></div>
    <input type="file" id="imf" accept=".json,application/json" hidden>
    <input type="file" id="tmf" accept=".json,application/json" hidden>
    <p class="note">${t('version', { v: APP_VERSION })}</p>`;
  }
};

// Рядок «Зал: …» над списками
const gymLine = () => { const g = activeGym(); return `<button class="gymline" data-act="gyms"><span>${g ? t('gym_current', { name: esc(g.name) }) : t('gym_none')}</span><span class="lnk">${S.gyms.length ? t('change') : t('gym_setup')} ›</span></button>`; };

// ---- Каталог обладнання ----
const segHTML = () => `<div class="seg" role="tablist"><button class="${S.exMode !== 'eq' ? 'on' : ''}" data-act="exMode" data-v="ex" role="tab" aria-selected="${S.exMode !== 'eq'}">${t('tab_ex')}</button><button class="${S.exMode === 'eq' ? 'on' : ''}" data-act="exMode" data-v="eq" role="tab" aria-selected="${S.exMode === 'eq'}">${t('equipment_tab')}</button></div>`;
const allGear = () => [...DB.eq.filter(x => !x.hidden), ...DB.att];
export const eqRow = x => {
  const other = x.name?.[lang() === 'uk' ? 'en' : 'uk'], n = exUsing(x.id).length;
  const g = activeGym(), has = g && !x.generic && (g[x.kind === 'attachment' ? 'attachments' : 'equipment'] || []).includes(x.id);
  return `<button class="item" data-act="eqd" data-id="${esc(x.id)}"><span><b>${has ? '<i class="ingym" title="✓"></i>' : ''}${esc(tx(x.name))}</b><small class="mut">${esc(other || '')}${n ? ` · ${t('eq_ex_n', { n })}` : ''}${x.generic ? ` · ${t('eq_generic')}` : ''}</small></span>${ICON.chev}</button>`;
};
function equipmentList() {
  const counts = Object.fromEntries(DB.eqCats.map(c => [c.id, allGear().filter(x => x.category === c.id).length]));
  return `<div class="row sp"><h1>${t('equipment_tab')}</h1></div>
  ${segHTML()}
  ${gymLine()}
  <input class="f" id="eqq" type="search" placeholder="${t('search_eq')}" value="${esc(S.eqQ)}" autocomplete="off">
  <div class="chips" style="margin:12px 0 4px">${['all', ...DB.eqCats.map(c => c.id)].map(c => `<button class="chip ${S.eqC === c ? 'on' : ''}" data-act="eqCat" data-c="${c}">${c === 'all' ? t('all') : esc(eqCatN(c))} <span class="cnt">${c === 'all' ? allGear().length : counts[c]}</span></button>`).join('')}</div>
  <div id="eql">${eqList()}</div>`;
}
// Пошук за українською і англійською назвою, а також варіантами
export function eqList() {
  const q = S.eqQ.trim().toLowerCase();
  const hit = x => !q || [x.name?.uk, x.name?.en, ...(x.variants || []).flatMap(v => [v.name?.uk, v.name?.en])].some(n => String(n || '').toLowerCase().includes(q));
  const list = allGear().filter(x => (S.eqC === 'all' || x.category === S.eqC) && hit(x));
  if (!list.length) return `<p class="mut sec">${t('nothing_found_eq')}</p>`;
  if (S.eqC !== 'all' || q) {
    const c = S.eqC !== 'all' && DB.eqCats.find(x => x.id === S.eqC);
    return (c ? `<p class="note" style="margin:6px 0 4px">${esc(tx(c.description))}</p>` : '') + list.map(eqRow).join('');
  }
  return DB.eqCats.map(c => { const l = list.filter(x => x.category === c.id); return l.length ? `<div class="sec"><h2>${esc(tx(c.name))}</h2><p class="note" style="margin:-6px 0 4px">${esc(tx(c.description))}</p>${l.map(eqRow).join('')}</div>` : ''; }).join('');
}
// Список обладнання для форми нової вправи: групи за категоріями, «Без обладнання» першим
const eqSelect = () => `<select class="f" id="ne"><option value="bodyweight">${esc(eqN('bodyweight'))}</option>${DB.eqCats.filter(c => c.id !== 'accessories').map(c => `<optgroup label="${esc(tx(c.name))}">${DB.eq.filter(x => x.category === c.id && !x.hidden).map(x => `<option value="${esc(x.id)}">${esc(tx(x.name))}</option>`).join('')}</optgroup>`).join('')}</select>`;

export function pickList() {
  const q = S.pkQ.trim().toLowerCase(), act = S.pkMode === 't' ? 'tpPick' : 'pick';
  const ok = e => (!q || Object.values(e.name || {}).some(n => String(n).toLowerCase().includes(q))) && (!S.pkAvail || !exMissing(e).length);
  const html = Object.keys(DB.cat.groups).map(gr => {
    const l = DB.ex.filter(e => e.group === gr && ok(e));
    return l.length ? `<div class="lbl" style="margin-top:14px">${esc(catN('groups', gr))}</div>${l.map(e => { const miss = exMissing(e); return `<button class="item ${miss.length ? 'na' : ''}" data-act="${act}" data-id="${esc(e.id)}"><span><b>${esc(tx(e.name))}</b><small class="mut">${(e.equipment || []).map(q => esc(eqN(q))).join(', ')}</small>${miss.length ? `<small class="miss">${t('missing', { list: miss.map(q => esc(eqN(q))).join(', ') })}</small>` : ''}</span>+</button>`; }).join('')}` : '';
  }).join('');
  return html || `<p class="mut sec">${t('nothing_found')}</p>`;
}

export function exList() {
  const q = S.exQ.trim().toLowerCase();
  const r = DB.ex.filter(e => (S.exG === 'all' || e.group === S.exG) && (!S.exAvail || !exMissing(e).length) && (!q || Object.values(e.name || {}).some(n => String(n).toLowerCase().includes(q)) || (e.tags || []).some(x => x.toLowerCase().includes(q))));
  return r.length ? r.map(exRow).join('') : `<p class="mut sec">${t('nothing_found')}</p>`;
}

// ---- Шторки ----
const confirmBox = (title, text, act, label) => `<h2>${title}</h2><p class="mut">${text}</p><div class="g2 sec"><button class="btn big" data-act="close">${t('cancel')}</button><button class="btn p big" data-act="${act}">${label}</button></div>`;
export const SHEETS = {
  start() {
    const p = planFor(today());
    return `<h2>${t('start_workout')}</h2>${templates().map(tp => `<button class="opt ${tp.id === p ? 'p' : ''}" data-act="newW" data-t="${esc(tp.id)}"><span>${esc(tx(tp.name))}${tp.id === p ? `<em>${t('by_plan')}</em>` : ''}</span><small>${tplEx(tp).map(e => esc(exN(e))).join(' · ')}</small></button>`).join('')}
    <button class="opt" data-act="newW" data-t=""><span>${t('empty_workout')}</span><small>${t('empty_sub')}</small></button>
    <button class="lnk" data-act="tplnew">+ ${t('new_template')}</button>`;
  },
  plan(d) {
    const cur = planFor(d), own = dkey(d) in S.dplan;
    return `<h2>${t('plan_for', { d: fmtLong(d) })}</h2>${templates().map(tp => `<button class="opt ${cur === tp.id ? 'p' : ''}" data-act="setPlan" data-v="${esc(tp.id)}"><span>${esc(tx(tp.name))}</span><small>${tplEx(tp).map(e => esc(exN(e))).join(' · ')}</small></button>`).join('')}
    <button class="opt ${!cur ? 'p' : ''}" data-act="setPlan" data-v="-"><span>${t('rest_day')}</span></button>
    ${own ? `<button class="lnk" data-act="setPlan" data-v="*">${t('reset_weekly')}</button>` : ''}`;
  },
  hist(h) {
    return `<h2>${nameOf(h)}</h2><p class="mut">${fmtLong(h.start)}</p>
    <div class="stats s4"><div class="st"><span class="lbl">${t('time')}</span><b class="num">${h.dur} ${t('min')}</b></div><div class="st"><span class="lbl">${t('volume')}</span><b class="num">${fmtVol(volOf(h))}</b></div><div class="st"><span class="lbl">${t('sets_cap')}</span><b class="num">${doneSets(h).length}</b></div><div class="st"><span class="lbl">${t('calories')}</span><b class="num">${kcalTxt(h)}</b></div></div>
    ${h.pre ? `<p class="note">${t('pre_summary', { w: h.pre.weight ? fmtW(h.pre.weight) + ' ' + unit() : '—', s: h.pre.sleep || '—', f: h.pre.feel || '—' })}${h.pre.note ? ' · ' + esc(h.pre.note) : ''}</p>` : ''}
    <div class="sec">${h.items.map(it => `<div class="hs"><b>${esc(itemName(it))}</b><small class="mut num">${itemSetsTxt(it, h)}</small></div>`).join('')}</div>
    <button class="btn p w big sec" data-act="repeat" data-id="${esc(h.id)}">${t('repeat')}</button>
    <button class="btn w" style="margin-top:8px" data-act="tplFromH" data-id="${esc(h.id)}">${t('save_as_template')}</button>`;
  },
  // Вибір вправи: S.pkMode 'w' — у тренування, 't' — у шаблон. Пошук і фільтр «лише доступні в залі».
  pick() {
    const g = activeGym();
    return `<h2>${t('add_exercise')}</h2>
    <input class="f" id="pkq" type="search" placeholder="${t('search_ex')}" value="${esc(S.pkQ)}" autocomplete="off">
    ${g ? `<div class="srow" style="border:0;padding:8px 0 0"><span><b>${t('only_available')}</b><br><span class="mut" style="font-size:14px">${esc(g.name)}</span></span><button class="tg" data-act="pkAvail" aria-pressed="${S.pkAvail}" aria-label="${t('only_available')}"></button></div>` : ''}
    <div id="pkl">${pickList()}</div>`;
  },
  mu(k) {
    const pr = DB.ex.filter(e => (e.primary || []).includes(k)), sc = DB.ex.filter(e => !(e.primary || []).includes(k) && (e.secondary || []).includes(k));
    return `<h2>${esc(muN(k))}</h2><p class="mut">${esc(tx(DB.mu[k]?.info))}</p><div class="lbl" style="margin-top:16px">${t('main_in')}</div>${pr.map(exRow).join('') || `<p class="mut">${t('no_ex_yet')}</p>`}${sc.length ? `<div class="lbl" style="margin-top:16px">${t('helps_in')}</div>${sc.map(exRow).join('')}` : ''}`;
  },
  confirmEnd() {
    return `<h2>${t('no_sets_title')}</h2><p class="mut">${t('cancel_q')}</p><div class="g2 sec"><button class="btn big" data-act="close">${t('continue')}</button><button class="btn p big" data-act="discard">${t('cancel_workout')}</button></div>`;
  },
  exportReady(o, name) {
    const tpl = !o.data, n = tpl ? o.templates.length : Object.values(o.data).reduce((a, l) => a + l.length, 0);
    return `<h2>${t(tpl ? 'tpl_exp_ready' : 'export_ready')}</h2><p class="mut">${esc(name)} · ${tpl ? t('tpl_n', { n }) : t('records_n', { n })}</p>
    <p class="note">${window.isSecureContext && navigator.canShare ? t('export_share_hint') : t('export_dl_hint')}</p>
    <button class="btn p w big sec" data-act="share">${window.isSecureContext && navigator.canShare ? t('share_save') : t('download')}</button>`;
  },
  importPreview(c, o) {
    return `<h2>${t('import_title')}</h2><p class="mut">${t('import_from', { d: esc(String(o.exported_at || '').slice(0, 10)), v: esc(o.app_version || '?') })}</p>
    <div class="stats"><div class="st"><span class="lbl">${t('imp_add')}</span><b class="num">${c.add}</b></div><div class="st"><span class="lbl">${t('imp_update')}</span><b class="num">${c.update}</b></div><div class="st"><span class="lbl">${t('imp_skip')}</span><b class="num">${c.skip}</b></div></div>
    <button class="btn p w big sec" data-act="impMerge">${t('imp_merge')}</button>
    <button class="btn w" style="margin-top:8px" data-act="impReplaceAsk">${t('imp_replace')}</button>
    <p class="note">${t('imp_merge_hint')}</p>`;
  },
  profile() {
    const p = S.profile || {};
    return `<h2>${t('profile')}</h2><p class="mut">${t('profile_why')}</p>
    <div class="fl" style="margin-top:12px">${t('pf_sex')}<div class="chips">${['m', 'f'].map(x => `<button class="chip ${(S.pfSex ?? p.sex) === x ? 'on' : ''}" data-act="pfSex" data-v="${x}" aria-pressed="${(S.pfSex ?? p.sex) === x}">${t('sex_' + x)}</button>`).join('')}</div></div>
    <div class="g2"><label class="fl">${t('pf_height')}, ${t('cm')}<input class="f num" id="pfh" inputmode="decimal" value="${p.height ?? ''}"></label>
    <label class="fl">${t('pf_birth')}<input class="f num" id="pfb" inputmode="numeric" placeholder="1995" value="${p.birth_year ?? ''}"></label></div>
    <button class="btn p w big" data-act="pfSave">${t('save')}</button>
    <p class="note">${t('profile_export_note')}</p>`;
  },
  confirmReplace: () => confirmBox(t('imp_replace_q'), t('imp_replace_text'), 'impReplace', t('imp_replace')),
  confirmDemo: () => confirmBox(t('demo_q'), hasData() ? t('demo_text_has') : t('demo_text'), 'demoYes', t('load_demo'))
};
