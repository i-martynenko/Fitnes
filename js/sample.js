// ГЕНЕРАТОР ДЕМО-ДАНИХ (кнопка «Завантажити демо-дані» в «Ще»).
// Повертає записи у форматі бази; id, created_at, updated_at проставить store.js.
// Вага — завжди в кг.
import { today, addDays, wd } from './util.js';

// Типові підходи для вправ: [вага кг, повторення або секунди]
const SETS = {
  bench_press: [[60, 10], [70, 8], [75, 6]], incline_db_press: [[22, 10], [24, 8], [24, 8]], db_fly: [[12, 12], [12, 12], [12, 10]],
  dips: [[0, 12], [10, 10], [10, 8]], skull_crusher: [[30, 10], [30, 10], [30, 8]], pull_up: [[0, 10], [0, 8], [0, 7]],
  bb_row: [[60, 10], [60, 10], [65, 8]], bb_curl: [[30, 10], [30, 9], [30, 8]], back_squat: [[80, 8], [90, 6], [90, 6]],
  db_lunge: [[16, 12], [16, 12], [18, 10]], calf_raise: [[60, 15], [60, 15], [60, 12]], plank: [[0, 60], [0, 60], [0, 45]],
  crunch: [[0, 20], [0, 20], [0, 15]], deadlift: [[100, 5], [110, 5], [120, 3]], ohp: [[40, 8], [40, 8], [42.5, 6]], lateral_raise: [[10, 12], [10, 12], [10, 10]]
};

// Тренування за ~6 тижнів за тижневим планом (кожне 7-ме пропущене — для реалізму)
// templates — шаблони з бази, week — {деньТижня: id шаблону}, item(id, sets) — збирає вправу зі знімком назви
export function demoWorkouts(templates, week, item) {
  const out = [], T = today(), durs = [58, 64, 71, 55, 62, 69, 60, 66];
  let k = 0;
  for (let i = 42; i >= 1; i--) {
    const d = addDays(T, -i), tp = templates.find(x => x.id === week[wd(d)]);
    if (!tp || ++k % 7 === 0) continue;
    const prog = 1 - i / 200, start = d + 18 * 36e5, dur = durs[k % durs.length];
    out.push({
      start, end: start + dur * 6e4, dur, name: tp.name, template_id: tp.id, pre: null,
      items: (tp.items || []).map(i => i.ex).map(id => item(id, (SETS[id] || [[20, 10]]).map(([w, r]) => ({ w: Math.round(w * prog * 2) / 2, r, done: true }))))
    });
  }
  return out;
}

export function demoBody() {
  const ws = [82.4, 82.1, 81.6, 81.9, 81.2, 80.8, 80.9, 80.3], wa = [88, 87.8, 87.5, 87.2, 87, 86.6, 86.2, 85.8];
  return ws.map((w, i) => ({
    d: addDays(today(), -(7 - i) * 7), w, waist: wa[i], chest: +(104 + i * .1).toFixed(1), arm: +(37 + i * .08).toFixed(1), hip: +(58 + i * .06).toFixed(1),
    hips: +(99 - i * .15).toFixed(1), neck: i % 2 ? null : 39, fat: null
  }));
}
