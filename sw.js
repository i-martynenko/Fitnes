// SERVICE WORKER: кешує файли програми, щоб вона відкривалась без інтернету.
//
// ВАЖЛИВО: при кожному релізі змінюй VERSION (і APP_VERSION у js/store.js на те саме).
// Новий VERSION → браузер бачить, що sw.js змінився → завантажує нову версію у фоні →
// програма показує плашку «Доступна нова версія».
const VERSION = '0.7.0';
const CACHE = 'fitnes-' + VERSION;

// Файли, які завантажуються одразу при встановленні (каркас програми)
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/fonts.css',
  'fonts/manrope-cyrillic-wght-normal.woff2', 'fonts/manrope-latin-wght-normal.woff2', 'fonts/manrope-latin-ext-wght-normal.woff2',
  'js/app.js', 'js/views.js', 'js/store.js', 'js/db.js', 'js/defaults.js', 'js/sample.js', 'js/util.js', 'js/i18n.js', 'js/figure.js', 'js/body.js', 'js/cardio.js', 'js/views-plan.js',
  'lang/uk.json', 'lang/en.json', 'data/exercises.json', 'data/muscles.json', 'data/catalog.json',
  'data/equipment_categories.json', 'data/equipment.json', 'data/attachments.json',
  'icons/icon-192.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
  // не активуємось одразу — чекаємо, поки користувач натисне «Оновити»
});

self.addEventListener('activate', e => {
  // прибрати кеші старих версій
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fitnes-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Програма надсилає 'skip', коли користувач натиснув «Оновити»
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

// Спершу з кешу, інакше з мережі (і покласти в кеш — так кешуються й нові файли, напр. media/*.gif)
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error()))
  );
});
