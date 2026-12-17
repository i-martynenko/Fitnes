// Що створюється в базі при першому запуску (або після «Скинути всі дані»).
// Шаблон: items — вправи з цілями. ex — id з data/exercises.json,
// sets — підходів, reps — повторень (для вправ на час — секунд), rest — відпочинок, с (null — з налаштувань).
const it = (ex, sets, reps, rest = null, note = '') => ({ ex, sets, reps, rest, note });

export const DEFAULT_TEMPLATES = [
  { name: { uk: 'Груди + трицепс', en: 'Chest + triceps' }, items: [it('bench_press', 4, 8, 150), it('incline_db_press', 3, 10, 120), it('dips', 3, 10, 120), it('skull_crusher', 3, 12, 90)] },
  { name: { uk: 'Спина + біцепс', en: 'Back + biceps' }, items: [it('pull_up', 4, 8, 150), it('bb_row', 3, 10, 120), it('bb_curl', 3, 12, 90)] },
  { name: { uk: 'Ноги + прес', en: 'Legs + core' }, items: [it('back_squat', 4, 6, 180), it('db_lunge', 3, 12, 90), it('calf_raise', 3, 15, 60), it('plank', 3, 60, 60)] }
];
// Тижневий план: день тижня (0 = понеділок) → номер шаблону в DEFAULT_TEMPLATES
export const DEFAULT_WEEK = { 0: 0, 2: 1, 4: 2 };

// Пресети нового залу. equipment / attachments — ID з data/equipment.json / attachments.json.
// "all" — усе з каталогу (крім прихованого).
export const GYM_PRESETS = {
  full: { equipment: 'all', attachments: 'all' },
  home: { equipment: ['dumbbell', 'adjustable_dumbbell', 'kettlebell', 'pullup_bar'], attachments: ['bands', 'bench', 'adjustable_bench'] },
  bodyweight: { equipment: ['pullup_bar', 'dip_bars'], attachments: [] },
  empty: { equipment: [], attachments: [] }
};
