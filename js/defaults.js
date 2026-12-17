// Що створюється в базі при першому запуску (або після «Скинути всі дані»).
// ex — id вправ з data/exercises.json.
export const DEFAULT_TEMPLATES = [
  { name: { uk: 'Груди + трицепс', en: 'Chest + triceps' }, ex: ['bench_press', 'incline_db_press', 'dips', 'skull_crusher'] },
  { name: { uk: 'Спина + біцепс', en: 'Back + biceps' }, ex: ['pull_up', 'bb_row', 'bb_curl'] },
  { name: { uk: 'Ноги + прес', en: 'Legs + core' }, ex: ['back_squat', 'db_lunge', 'calf_raise', 'plank'] }
];
// Тижневий план: день тижня (0 = понеділок) → номер шаблону в DEFAULT_TEMPLATES
export const DEFAULT_WEEK = { 0: 0, 2: 1, 4: 2 };
