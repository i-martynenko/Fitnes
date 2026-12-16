// ПРИКЛАД ДАНИХ КОРИСТУВАЧА (шаблони, план, історія, виміри).
// Коли з'явиться ядро, все це житиме в IndexedDB, а цей файл стане лише «демо-режимом».
import { today, addDays, wd } from './util.js';

export const TEMPLATES = [
  { id: 't1', name: { uk: 'Груди + трицепс', en: 'Chest + triceps' }, ex: ['bench_press', 'incline_db_press', 'dips', 'skull_crusher'] },
  { id: 't2', name: { uk: 'Спина + біцепс', en: 'Back + biceps' }, ex: ['pull_up', 'bb_row', 'bb_curl'] },
  { id: 't3', name: { uk: 'Ноги + прес', en: 'Legs + core' }, ex: ['back_squat', 'db_lunge', 'calf_raise', 'plank'] }
];

// Тижневий план: 0 = понеділок … 6 = неділя
export const WEEK_PLAN = { 0: 't1', 2: 't2', 4: 't3' };

// Результати минулого разу для кожної вправи: [вага, повторення або секунди]
export const LAST = {
  bench_press: [[60, 10], [70, 8], [75, 6]], incline_db_press: [[22, 10], [24, 8], [24, 8]], db_fly: [[12, 12], [12, 12], [12, 10]],
  dips: [[0, 12], [10, 10], [10, 8]], skull_crusher: [[30, 10], [30, 10], [30, 8]], pull_up: [[0, 10], [0, 8], [0, 7]],
  bb_row: [[60, 10], [60, 10], [65, 8]], bb_curl: [[30, 10], [30, 9], [30, 8]], back_squat: [[80, 8], [90, 6], [90, 6]],
  db_lunge: [[16, 12], [16, 12], [18, 10]], calf_raise: [[60, 15], [60, 15], [60, 12]], plank: [[0, 60], [0, 60], [0, 45]],
  crunch: [[0, 20], [0, 20], [0, 15]], deadlift: [[100, 5], [110, 5], [120, 3]], ohp: [[40, 8], [40, 8], [42.5, 6]], lateral_raise: [[10, 12], [10, 12], [10, 10]]
};

// Історія за ~6 тижнів за тижневим планом (кожне 7-ме заплановане пропущено — для реалізму)
export function sampleHistory() {
  const out = [], T = today(), durs = [58, 64, 71, 55, 62, 69, 60, 66];
  let k = 0;
  for (let i = 42; i >= 1; i--) {
    const d = addDays(T, -i), tp = TEMPLATES.find(x => x.id === WEEK_PLAN[wd(d)]);
    if (!tp) continue;
    if (++k % 7 === 0) continue;
    const prog = 1 - i / 200; // вага трохи росте з часом
    out.unshift({
      id: 'h' + d, d: d + 18 * 36e5, tpl: tp.id, name: tp.name, dur: durs[k % durs.length],
      items: tp.ex.map(id => ({ ex: id, sets: (LAST[id] || [[20, 10]]).map(([w, r]) => ({ w: Math.round(w * prog * 2) / 2, r, done: true })) }))
    });
  }
  return out;
}

export function sampleBody() {
  const ws = [82.4, 82.1, 81.6, 81.9, 81.2, 80.8, 80.9, 80.3], wa = [88, 87.8, 87.5, 87.2, 87, 86.6, 86.2, 85.8];
  return ws.map((w, i) => ({ d: addDays(today(), -(7 - i) * 7), w, waist: wa[i], chest: 104 + i * .1, arm: 37 + i * .08, hip: 58 + i * .06 }));
}
