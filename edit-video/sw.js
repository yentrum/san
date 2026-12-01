/* YT Studio – service worker: mở nhanh, dùng được khi mạng yếu */
const VER = 'ytedit-v11';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/lib.js', 'js/engine.js', 'js/auto.js', 'js/pro.js', 'js/voice.js', 'js/broll.js', 'js/asr.js', 'js/makeup.js', 'js/ui.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', '../logo.png', '../favicon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const own = url.origin === self.location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!own && !font) return; // không đụng tới OpenAI hay nơi khác
  // trang + code: lấy bản mới trên mạng trước, mất mạng thì dùng bản đã lưu
  // font: dùng bản đã lưu trước cho nhanh
  const fresh = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(VER).then((c) => c.put(req, cp)); } return r; });
  e.respondWith(font ? caches.match(req).then((m) => m || fresh) : fresh.catch(() => caches.match(req).then((m) => m || caches.match('index.html'))));
});
