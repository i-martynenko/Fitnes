// ЕКРАНИ ПЛАНУВАННЯ: редактор шаблону, мої зали, редактор залу.
// (Окремий файл, щоб views.js не розростався. Підключаються в app.js через Object.assign.)
import { esc } from './util.js';
import { t, tx } from './i18n.js';
import { S, DB, EXM, exN, eqN, eqCatN, weekPlan, activeGym, exMissing, templates, tplHasW, fmtW, unit, counts } from './store.js';

const bk = () => `<button class="bk" data-act="back">‹ ${t('back')}</button>`;
const ARROW_UP = '↑', ARROW_DOWN = '↓', CROSS = '✕';
const wv = kg => kg == null ? '' : fmtW(kg);   // кг → текст поля в одиницях показу

// Поля «вага на кожен підхід» (перемальовуються з app.js, коли змінюється кількість підходів)
export const tpWsHTML = (it, i) => Array.from({ length: Math.max(1, it.sets || 1) }, (_, j) =>
  `<label class="cf"><span>${j + 1}</span><input class="si num" id="tpws${i}_${j}" inputmode="decimal" data-ti="${i}" data-tk="ws" data-tj="${j}" placeholder="${t('auto')}" value="${wv(it.ws[j])}"></label>`).join('');

// Чекліст у шторці (спільний для скидання, експорту, імпорту) + «Усі · жодного»
const chkList = (box, rows) => `<div class="row" style="gap:4px;justify-content:flex-end"><button class="lnk" data-act="chkAll" data-box="${box}" data-v="1">${t('all')}</button><span class="mut">·</span><button class="lnk" data-act="chkAll" data-box="${box}" data-v="0">${t('none')}</button></div>
  <div id="${box}" class="chkl">${rows.map(r => `<button class="chk" data-act="chkT" ${r.attr} aria-pressed="${!!r.on}"><i></i><span>${r.html}</span></button>`).join('')}</div>`;

export const V_PLAN = {
  // ============ РЕДАКТОР ШАБЛОНУ ============
  // Працює з чернеткою S.tdraft; у базу пишеться лише після «Зберегти».
  tpled() {
    const d = S.tdraft, g = activeGym(), isNew = !d.id;
    const days = d.days ?? Object.keys(weekPlan()).filter(k => weekPlan()[k] === d.id).map(Number);
    const items = d.items.map((it, i) => {
      const e = EXM(it.ex), miss = g ? exMissing(e, g) : [], tr = e.tracking;
      const num = (k, label, ph, val) => `<label class="cf"><span>${label}</span><input class="si num" id="tp${k}${i}" inputmode="numeric" data-ti="${i}" data-tk="${k}" placeholder="${ph}" value="${val ?? ''}"></label>`;
      return `<div class="tpi">
        <div class="row sp" style="align-items:flex-start"><div><span class="lbl">${i + 1}</span> <b>${esc(exN(it.ex))}</b></div>
          <div class="tpbtns"><button class="ib sm" data-act="tpMove" data-i="${i}" data-d="-1" aria-label="${t('move_up')}" ${i ? '' : 'disabled'}>${ARROW_UP}</button><button class="ib sm" data-act="tpMove" data-i="${i}" data-d="1" aria-label="${t('move_down')}" ${i < d.items.length - 1 ? '' : 'disabled'}>${ARROW_DOWN}</button><button class="ib sm" data-act="tpDel" data-i="${i}" aria-label="${t('remove')}">${CROSS}</button></div></div>
        ${miss.length ? `<p class="miss">${t('missing_in', { gym: esc(g.name), list: miss.map(q => esc(eqN(q))).join(', ') })}</p>` : ''}
        <div class="cg c3">${num('sets', t('sets_cap'), '3', it.sets)}${tr === 'cardio' ? '' : num('reps', tr === 'time' ? t('sec') : t('reps_cap'), '10', it.reps)}${num('rest', t('rest_s'), String(S.set.rest), it.rest)}</div>
        ${tplHasW(it.ex) ? `<div class="tpw"><div class="row sp"><span class="lbl">${tr === 'reps' ? t('tpl_w_added') : t('weight')}, ${unit()}</span><button class="lnk sm" data-act="tpWs" data-i="${i}" aria-pressed="${!!it.ws}">${it.ws ? t('tpl_ws_off') : t('tpl_ws_on')}</button></div>
          ${it.ws ? `<div class="cg tpws" id="tpws${i}">${tpWsHTML(it, i)}</div>` : `<div class="cg c3"><input class="si num" id="tpw${i}" inputmode="decimal" data-ti="${i}" data-tk="w" placeholder="${t('auto')}" value="${wv(it.w)}" aria-label="${t('weight')}"></div>`}</div>` : ''}
        <input class="f tpnote" id="tpnote${i}" data-ti="${i}" data-tk="note" placeholder="${t('tpl_note_ph')}" value="${esc(it.note || '')}">
      </div>`;
    }).join('');
    return `${bk()}<h1>${isNew ? t('new_template') : t('tpl_edit')}</h1>
    <label class="fl">${t('name')}<input class="f" id="tpn" value="${esc(tx(d.name))}" placeholder="${t('tpl_name_ph')}"></label>
    <div class="fl">${t('tpl_days')}<div class="chips wr">${[0, 1, 2, 3, 4, 5, 6].map(k => `<button class="chip ${days.includes(k) ? 'on' : ''}" data-act="tpDay" data-d="${k}" aria-pressed="${days.includes(k)}">${t('wd' + k)}</button>`).join('')}</div>
      <span class="note" style="margin:0">${t('tpl_days_hint')}</span></div>
    <h2 class="sec">${t('tab_ex')} <span class="mut">${d.items.length}</span></h2>
    ${items ? `<p class="note" style="margin-top:0">${t('tpl_w_hint')}</p>${items}` : `<p class="mut">${t('tpl_empty')}</p>`}
    <button class="btn w" style="margin-top:10px" data-act="tpAdd">+ ${t('add_exercise')}</button>
    <button class="btn p w big sec" data-act="tpSave">${t('save')}</button>
    ${isNew ? '' : `<div class="g2" style="margin-top:8px"><button class="btn" data-act="tpDup">${t('duplicate')}</button><button class="btn danger" data-act="tpRemove">${t('delete')}</button></div>`}`;
  },

  // ============ МОЇ ЗАЛИ ============
  gyms() {
    const cnt = g => t('gym_counts', { e: (g.equipment || []).length, a: (g.attachments || []).length });
    return `${bk()}<h1>${t('my_gyms')}</h1><p class="mut">${t('gym_intro')}</p>
    ${S.gyms.map(g => `<div class="card gcard ${g.active ? 'act' : ''}"><div class="row sp"><div><b>${esc(g.name)}</b>${g.active ? ` <span class="badge">${t('active')}</span>` : ''}<br><span class="mut" style="font-size:14px">${cnt(g)}</span></div><button class="lnk" data-act="gymEdit" data-id="${esc(g.id)}">${t('edit')}</button></div>
      ${g.active ? '' : `<button class="btn w" style="margin-top:10px" data-act="gymAct" data-id="${esc(g.id)}">${t('make_active')}</button>`}</div>`).join('')}
    ${S.gyms.length && activeGym() ? `<button class="lnk" data-act="gymAct" data-id="">${t('gym_off')}</button>` : ''}
    <button class="btn p w big sec" data-act="gymNew">+ ${t('gym_new')}</button>`;
  },

  // ============ РЕДАКТОР ЗАЛУ (чекліст) ============
  gymed() {
    const d = S.gdraft, q = (S.gyQ || '').trim().toLowerCase();
    const hit = x => !q || [x.name?.uk, x.name?.en].some(n => String(n || '').toLowerCase().includes(q));
    const sec = DB.eqCats.map(c => {
      const isAtt = c.id === 'accessories', key = isAtt ? 'attachments' : 'equipment';
      const all = (isAtt ? DB.att : DB.eq.filter(x => x.category === c.id && !x.hidden && !x.generic));
      const list = all.filter(hit); if (!list.length) return '';
      const on = all.filter(x => d[key].includes(x.id)).length;
      return `<div class="sec"><div class="row sp"><h2 style="margin:0">${esc(tx(c.name))} <span class="mut" id="gc_${c.id}">${on}/${all.length}</span></h2>
        <div class="row" style="gap:4px"><button class="lnk" data-act="gyAll" data-c="${c.id}" data-v="1">${t('all')}</button><span class="mut">·</span><button class="lnk" data-act="gyAll" data-c="${c.id}" data-v="0">${t('none')}</button></div></div>
        ${list.map(x => `<button class="chk" data-act="gyT" data-id="${esc(x.id)}" data-key="${key}" data-c="${c.id}" aria-pressed="${d[key].includes(x.id)}"><i></i><span>${esc(tx(x.name))}${x.optional ? ` <small class="mut">· ${t('optional_acc')}</small>` : ''}</span></button>`).join('')}</div>`;
    }).join('');
    return `${bk()}<h1>${d.id ? t('gym_edit') : t('gym_new')}</h1>
    <label class="fl">${t('name')}<input class="f" id="gyn" value="${esc(d.name || '')}" placeholder="${t('gym_name_ph')}"></label>
    <input class="f" id="gyq" type="search" placeholder="${t('search_eq')}" value="${esc(S.gyQ || '')}" autocomplete="off">
    <p class="note">${t('gym_generic_hint')}</p>
    <div id="gyl">${sec}</div>
    <button class="btn p w big sec" data-act="gymSave">${t('save')}</button>
    ${d.id ? `<button class="btn danger w" style="margin-top:8px" data-act="gymDel">${t('delete')}</button>` : ''}`;
  }
};

export const SHEETS_PLAN = {
  // «Скинути дані»: що видалити — галочками (за замовчуванням нічого не вибрано)
  resetPick() {
    const c = counts(), pl = Object.keys(S.week).length + Object.keys(S.dplan).length;
    const R = [['workouts', c.w], ['body', c.b], ['templates', c.t], ['plan', pl], ['custom', c.c], ['gyms', S.gyms.length], ['profile', S.profile ? 1 : 0], ['settings', null]];
    return `<h2>${t('reset_q')}</h2><p class="mut">${t('reset_text')}</p>
    ${chkList('rsl', R.map(([k, n]) => ({ attr: `data-k="${k}"`, html: `${t('rs_' + k)}${n != null ? ` <small class="mut num">· ${n}</small>` : ''}` })))}
    <p class="note">${t('reset_note')}</p>
    <div class="g2 sec"><button class="btn big" data-act="close">${t('cancel')}</button><button class="btn danger big" data-act="resetYes">${t('reset_sel')}</button></div>`;
  },
  tplExport() {
    return `<h2>${t('tpl_exp_title')}</h2><p class="mut">${t('tpl_exp_hint')}</p>
    ${chkList('txl', templates().map(tp => ({ on: true, attr: `data-id="${esc(tp.id)}"`, html: `${esc(tx(tp.name))} <small class="mut">· ${tp.items.length} ${t('exercises_n')}</small>` })))}
    <button class="btn p w big sec" data-act="tplExpGo">${t('tpl_exp_go')}</button>`;
  },
  tplImport(r) {
    const nm = id => tx(r.cx.find(e => e.id === id)?.name) || exN(id);
    return `<h2>${t('tpl_imp_title')}</h2><p class="mut">${t('tpl_imp_hint')}</p>
    ${r.missing.length ? `<div class="warn">${t('tpl_imp_missing', { list: r.missing.map(esc).join(', ') })}</div>` : ''}
    ${r.cx.length ? `<p class="note">${t('tpl_imp_custom', { n: r.cx.length })}</p>` : ''}
    ${chkList('til', r.list.map((tp, i) => ({ on: true, attr: `data-i="${i}"`, html: `${esc(tx(tp.name)) || '—'}<br><small class="mut">${tp.items.map(it => esc(nm(it.ex))).join(' · ')}</small>` })))}
    <button class="btn p w big sec" data-act="tplImpGo">${t('tpl_imp_go')}</button>`;
  },
  gymNew() {
    const P = [['full', 'gp_full', 'gp_full_sub'], ['home', 'gp_home', 'gp_home_sub'], ['bodyweight', 'gp_bw', 'gp_bw_sub'], ['empty', 'gp_empty', 'gp_empty_sub']];
    return `<h2>${t('gym_new')}</h2>
    <label class="fl">${t('name')}<input class="f" id="gnn" placeholder="${t('gym_name_ph')}"></label>
    <div class="lbl" style="margin-bottom:8px">${t('gym_start_from')}</div>
    ${P.map(([k, n, sub]) => `<button class="opt" data-act="gymCreate" data-v="${k}"><span>${t(n)}</span><small>${t(sub)}</small></button>`).join('')}`;
  },
  confirmDelTpl: () => `<h2>${t('tpl_del_q')}</h2><p class="mut">${t('tpl_del_text')}</p><div class="g2 sec"><button class="btn big" data-act="close">${t('cancel')}</button><button class="btn p big" data-act="tpRemoveYes">${t('delete')}</button></div>`,
  confirmDelGym: () => `<h2>${t('gym_del_q')}</h2><p class="mut">${t('gym_del_text')}</p><div class="g2 sec"><button class="btn big" data-act="close">${t('cancel')}</button><button class="btn p big" data-act="gymDelYes">${t('delete')}</button></div>`
};
