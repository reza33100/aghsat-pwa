const CACHE = 'aghsat-v1'; // بعد از هر تغییر در فایل‌ها، این شماره را زیاد کنید
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json', 'vazirmatn.woff2', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k.startsWith('aghsat-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => e.respondWith(
  caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))));
