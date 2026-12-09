// Lưu giao diện app vào bộ nhớ đệm để mở được khi không có mạng.
// Khi sửa code: tăng VERSION ở đây VÀ số ?v=… trong index.html (test báo nếu lệch) để máy tải bản mới.
const VERSION = 24;
const CACHE = 'giaidieu-v' + VERSION;
const ASSETS = ['./', 'index.html', ...['style.css', 'theme.js', 'i18n.js', 'lib.js', 'cloud.js', 'app.js'].map(f => `${f}?v=${VERSION}`), 'manifest.json', 'supabase/config.json',
  'icons/logo.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['chill', 'motivation', 'running', 'gaming', 'focus', 'party', 'night', 'today', 'discover'].map(n => `icons/st/${n}.jpg`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

// Chỉ xóa bộ đệm của Giai Điệu: các app khác cùng tên miền github.io (vd. Vastra) dùng chung Cache Storage.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('giaidieu-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  // Cấu hình Supabase: lấy bản mới trên mạng trước, mất mạng thì dùng bản đã lưu.
  // (Yêu cầu tới Supabase là khác tên miền nên không đi qua đây.)
  if (new URL(req.url).pathname.endsWith('/supabase/config.json')) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('supabase/config.json', copy)); }
      return res;
    }).catch(() => caches.match('supabase/config.json')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
