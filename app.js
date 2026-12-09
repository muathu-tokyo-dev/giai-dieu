/* Giai Điệu — trình nghe nhạc cá nhân, không quảng cáo.
   Chạy hoàn toàn trên máy: nhạc lưu trong IndexedDB của trình duyệt. */
'use strict';

/* ---------------- tiện ích ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* Tên mặc định lưu trong dữ liệu là tiếng Việt; chỉ dịch lúc hiện ra (dữ liệu và đường dẫn giữ nguyên). */
function shown(s) { return s === 'Nghệ sĩ không rõ' || s === 'Không tên' ? T(s) : s; }
/* Tên playlist mặc định ("Playlist của tôi #3", "My Playlist #3"…) đổi theo ngôn ngữ đang chọn, kể cả khi được tạo
   bằng ngôn ngữ khác. Lưu luôn ở dạng tiếng Việt; tên tự đặt giữ nguyên. */
const PL_DEFAULT = new RegExp('^(?:' + ['Playlist của tôi #{0}', ...(I18N['Playlist của tôi #{0}'] || [])]
  .map(x => x.trim().replace(/[.*+?^$(){}|[\]\\]/g, '\\$&').replace('\\{0\\}', '(\\d+)')).join('|') + ')$');
function plDefaultNo(name) { const m = PL_DEFAULT.exec(String(name || '').trim()); return m ? m.slice(1).find(Boolean) : null; }
function plName(p) { const n = plDefaultNo(p.name); return n ? T('Playlist của tôi #{0}', n) : p.name; }
const plStore = name => { const n = plDefaultNo(name); return n ? 'Playlist của tôi #' + n : name; };
const byTitle = (a, b) => norm(a.title).localeCompare(norm(b.title));

/* ---------------- icon ---------------- */
const IC = {
  home: ['s', '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'],
  search: ['s', '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'],
  library: ['s', '<path d="M5 3v18M10 3v18M15 4l5 16"/>'],
  gear: ['s', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'],
  play: ['f', '<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/>'],
  pause: ['f', '<rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/>'],
  next: ['f', '<path d="M5 6.2v11.6a.8.8 0 0 0 1.2.7L15 12.7a.8.8 0 0 0 0-1.4L6.2 5.5A.8.8 0 0 0 5 6.2z"/><rect x="16.5" y="5" width="2.5" height="14" rx="1"/>'],
  prev: ['f', '<path d="M19 6.2v11.6a.8.8 0 0 1-1.2.7L9 12.7a.8.8 0 0 1 0-1.4l8.8-5.8a.8.8 0 0 1 1.2.7z"/><rect x="5" y="5" width="2.5" height="14" rx="1"/>'],
  shuffle: ['s', '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'],
  repeat: ['s', '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>'],
  repeat1: ['s', '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><path d="M11 10.5l1.5-1V15" stroke-width="1.8"/>'],
  heart: ['s', '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"/>'],
  heartf: ['f', '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"/>'],
  more: ['f', '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>'],
  plus: ['s', '<path d="M12 5v14M5 12h14"/>'],
  back: ['s', '<path d="M15 18l-6-6 6-6"/>'],
  down: ['s', '<path d="M6 9l6 6 6-6"/>'],
  queue: ['s', '<path d="M3 6h13M3 12h13M3 18h8"/><circle cx="17" cy="18" r="2.5"/><path d="M19.5 18V9l2-1"/>'],
  moon: ['s', '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'],
  radio: ['s', '<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'],
  spark: ['s', '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'],
  leaf: ['s', '<path d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15z"/><path d="M5 19l7-7"/>'],
  bolt: ['s', '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
  run: ['s', '<circle cx="14" cy="4.5" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-4 4 1 2 4h4M11 15l-2-4"/>'],
  game: ['s', '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3M15.5 12h.01M18 14h.01"/>'],
  target: ['s', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'],
  party: ['s', '<path d="M4 20l5-14 9 9z"/><path d="M14 4l1 2M19 5l-2 2M20 10h-2M9 6l1.5 4.5"/>'],
  compass: ['s', '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'],
  note: ['s', '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'],
  user: ['s', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'],
  disc: ['s', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>'],
  list: ['s', '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'],
  next1: ['s', '<path d="M4 6h11M4 12h11M4 18h6M17 14l4 3-4 3z"/>'],
  addq: ['s', '<path d="M4 6h12M4 12h12M4 18h7M17 15v6M14 18h6"/>'],
  edit: ['s', '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'],
  trash: ['s', '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'],
  info: ['s', '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'],
  x: ['s', '<path d="M6 6l12 12M18 6L6 18"/>'],
  sort: ['s', '<path d="M3 6h18M6 12h12M10 18h4"/>'],
  cloud: ['s', '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z"/>'],
  sync: ['s', '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>'],
  download: ['s', '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'],
  logout: ['s', '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>'],
  image: ['s', '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>'],
  undo: ['s', '<path d="M3 7v6h6"/><path d="M3 13a9 9 0 1 0 3-7.7L3 8"/>'],
  lyrics: ['s', '<path d="M4 4h16v12H9l-5 4z"/><path d="M8 8h8M8 12h5"/>'],
  drag: ['s', '<path d="M4 9h16M4 15h16"/>'],
  check: ['s', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'],
  minus: ['s', '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'],
  fwd: ['s', '<path d="M9 18l6-6-6-6"/>'],
  panel: ['s', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9.5 4v16M6 8.5h1M6 11.5h1"/>'],
  cast: ['s', '<path d="M6 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/><path d="M12 14.5l5 6.5H7z"/>'],
  expand: ['s', '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'],
  vol: ['s', '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'],
  vol1: ['s', '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>'],
  volx: ['s', '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'],
  select: ['s','<rect x="3" y="3" width="7" height="7" rx="1.5"/><path d="M14 6.5h7M14 17.5h7"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M4.8 17.6l1.5 1.5 2.6-2.8"/>'],
};
function ic(n, cls = '') { const d = IC[n]; return `<svg class="ic ${d[0]} ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d[1]}</svg>`; }

/* ---------------- cơ sở dữ liệu (IndexedDB) ---------------- */
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('giaidieu', 2);
    r.onupgradeneeded = e => {
      const d = r.result;
      if (e.oldVersion < 1) {
        d.createObjectStore('tracks', { keyPath: 'id' });
        d.createObjectStore('blobs');
        d.createObjectStore('art');
        d.createObjectStore('playlists', { keyPath: 'id' });
      }
      if (e.oldVersion < 2) d.createObjectStore('lyrics');   // lời bài hát đã tải (khóa: mã bài)
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const store = (s, m = 'readonly') => db.transaction(s, m).objectStore(s);
const rq = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const dbAll = s => rq(store(s).getAll());
const dbGet = (s, k) => rq(store(s).get(k));
const dbPut = (s, v, k) => rq(k === undefined ? store(s, 'readwrite').put(v) : store(s, 'readwrite').put(v, k));
const dbDel = (s, k) => rq(store(s, 'readwrite').delete(k));
const dbKeys = s => rq(store(s).getAllKeys());

/* Lưu file nhạc vào IndexedDB mà không chép cả file vào RAM: trình duyệt tự ghi
   dữ liệu của File xuống đĩa. Đọc lại để chắc chắn đã lưu đủ; nếu không được
   (một số bản iOS cũ lỗi khi lưu File) thì quay về cách cũ: chép vào bộ nhớ rồi lưu. */
async function storeAudio(id, f) {
  const type = f.type || guessType(f.name);
  try {
    await dbPut('blobs', f.slice(0, f.size, type), id);
    const back = await dbGet('blobs', id);
    if (back && back.size === f.size) return;
  } catch (e) { console.warn('storeAudio', e); }
  await dbPut('blobs', new Blob([await f.arrayBuffer()], { type }), id);
}

function mediaDuration(blob) {
  return new Promise(res => {
    const a = document.createElement('audio'), url = URL.createObjectURL(blob);
    let done = false;
    const fin = v => { if (done) return; done = true; URL.revokeObjectURL(url); a.removeAttribute('src'); res(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => fin(isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => fin(-1);
    setTimeout(() => fin(0), 3000);
    a.src = url;
  });
}

/* ---------------- trạng thái ---------------- */
const S = {
  tracks: [], byId: new Map(), playlists: [], art: new Map(), artIds: new Set(),
  have: new Set(),          // id các bài đã có file nhạc trên máy (bài từ Supabase có thể chưa tải về)
  artistImg: new Map(),     // tên nghệ sĩ (chữ thường) -> { name, path, got }: ảnh nghệ sĩ trên Supabase
  syncing: false,
  queue: [], orig: null, qi: -1, shuffle: false, repeat: 'off', from: '',
  autoplay: true, autoStart: -1, // tự động phát bài tương tự; autoStart: vị trí bài tự thêm đầu tiên trong danh sách chờ (-1: không có)
  tab: 'home', stack: [], lib: 'songs', sort: 'title', q: '',
  me: { name: '', avatar: '', got: '' }, // hồ sơ: tên hiển thị, ảnh đại diện trên Supabase (và bản nào đã tải về)
  lists: [], needsLoad: false, pendingPos: 0, sleepTimer: null, sleepAt: 0, sleepEnd: false,
};
const audio = $('#audio');
const cur = () => S.byId.get(S.queue[S.qi]);

/* ---------------- thông báo, sheet, modal ---------------- */
let toastT;
function toast(msg, ms = 2200) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms);
}
const overlay = $('#overlay');
let overlayClose = null;
function openOverlay(html, center, onClose) {
  overlay.className = center ? 'center' : '';
  overlay.innerHTML = html;
  overlayClose = onClose || null;
  hydrateArt(overlay);
}
function closeOverlay() {
  overlay.className = 'hidden'; overlay.innerHTML = '';
  const f = overlayClose; overlayClose = null; if (f) f();
}
overlay.addEventListener('click', e => { if (e.target === overlay) closeOverlay(); });

// items: [{label, icon, danger, on, fn}]
function sheet(items, head = '') {
  const html = `<div class="sheet"><div class="grab"></div>${head}` +
    items.map((it, i) => `<button class="it ${it.danger ? 'danger' : ''} ${it.on ? 'on' : ''}" data-i="${i}">${it.icon ? ic(it.icon) : ''}<span>${esc(it.label)}</span></button>`).join('') + '</div>';
  openOverlay(html);
  overlay.querySelectorAll('.it').forEach(b => b.onclick = () => { const it = items[+b.dataset.i]; closeOverlay(); it.fn && it.fn(); });
}
function trackHead(t) {
  return `<div class="sh">${coverHTML(t, 'sm')}<div class="meta"><div class="t">${esc(shown(t.title))}</div><div class="s">${esc(shown(t.artist))}</div></div></div>`;
}
// fields: [{name, label, value, type, ac}] -> Promise<obj|null>
// note: dòng chữ nhỏ dưới tiêu đề; error: dòng báo lỗi (khi mở lại form sau lần nhập sai)
function form(title, fields, okLabel = T('Lưu'), { note = '', error = '' } = {}) {
  return new Promise(res => {
    openOverlay(`<form class="modal"><h3>${esc(title)}</h3>` +
      (note ? `<p class="muted">${esc(note)}</p>` : '') + (error ? `<p class="err">${esc(error)}</p>` : '') +
      fields.map(f => `<label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value || '')}" autocomplete="${f.ac || 'off'}" autocapitalize="off">`).join('') +
      `<div class="mb"><button type="button" class="btn" data-x>${T('Hủy')}</button><button class="btn acc">${esc(okLabel)}</button></div></form>`, true, () => res(null));
    const f = overlay.querySelector('form');
    f.querySelector('[data-x]').onclick = () => closeOverlay();
    f.onsubmit = e => {
      e.preventDefault();
      const v = {}; fields.forEach(x => v[x.name] = x.type === 'password' ? f.elements[x.name].value : f.elements[x.name].value.trim());
      overlayClose = null; closeOverlay(); res(v);
    };
    setTimeout(() => f.elements[fields[0].name].focus(), 50);
  });
}
function confirmBox(title, msg, okLabel) {
  return new Promise(res => {
    openOverlay(`<div class="modal"><h3>${esc(title)}</h3><p class="muted">${esc(msg)}</p>
      <div class="mb"><button class="btn" data-x>${T('Hủy')}</button><button class="btn acc" data-ok>${esc(okLabel)}</button></div></div>`, true, () => res(false));
    overlay.querySelector('[data-x]').onclick = () => closeOverlay();
    overlay.querySelector('[data-ok]').onclick = () => { overlayClose = null; closeOverlay(); res(true); };
  });
}

/* ---------------- ảnh bìa ---------------- */
const GRADS = [['#ff7a59', '#e8456b'], ['#6a5cff', '#2ec5ff'], ['#16a085', '#3ad29f'], ['#f7b733', '#fc4a1a'],
  ['#8e44ad', '#e84393'], ['#2c3e50', '#4ca1af'], ['#c0392b', '#8e44ad'], ['#11998e', '#38ef7d']];
function grad(seed) { const g = GRADS[hash(seed) % GRADS.length]; return `background:linear-gradient(135deg,${g[0]},${g[1]})`; }
/* Ảnh bìa được nạp "lười": lúc mở app chỉ đọc danh sách bài nào có ảnh (S.artIds).
   Ảnh chỉ được đọc từ IndexedDB khi ô bìa sắp hiện trên màn hình, và chỉ giữ tối đa
   ART_MAX ảnh trong bộ nhớ (bỏ ảnh dùng lâu nhất trước). */
const ART_MAX = 200;
const artPending = new Map();
function artUrlCached(id) {
  const u = S.art.get(id);
  if (u) { S.art.delete(id); S.art.set(id, u); } // đánh dấu vừa dùng
  return u;
}
function trimArt() {
  const keep = new Set([...document.querySelectorAll('.cover img')].map(i => i.getAttribute('src')));
  const c = cur(); if (c && S.art.has(c.id)) keep.add(S.art.get(c.id));
  for (const [id, u] of [...S.art]) {
    if (S.art.size <= ART_MAX) break;
    if (keep.has(u)) continue; // đang hiển thị, giữ lại
    URL.revokeObjectURL(u); S.art.delete(id);
  }
}
function artUrl(id) {
  if (!S.artIds.has(id)) return Promise.resolve(null);
  const u = artUrlCached(id); if (u) return Promise.resolve(u);
  if (artPending.has(id)) return artPending.get(id);
  const p = dbGet('art', id).then(b => {
    artPending.delete(id);
    if (!b) { S.artIds.delete(id); return null; }
    if (S.art.has(id)) return S.art.get(id);
    const url = URL.createObjectURL(b); S.art.set(id, url); trimArt(); return url;
  }).catch(() => { artPending.delete(id); return null; });
  artPending.set(id, p); return p;
}
function fillArt(el) {
  const id = el.dataset.art;
  artUrl(id).then(u => {
    if (!u || !el.isConnected || el.dataset.art !== id) return;
    el.removeAttribute('style'); el.removeAttribute('data-art');
    el.innerHTML = `<img src="${u}" alt="">`;
  });
}
const artIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting || !e.target.isConnected) { artIO.unobserve(e.target); if (e.isIntersecting) fillArt(e.target); }
}), { rootMargin: '400px' }) : null;
function hydrateArt(root) {
  root.querySelectorAll('[data-art]').forEach(el => artIO ? artIO.observe(el) : fillArt(el));
  hscrollNav(root);
}
/* Hàng cuộn ngang (playlist, nghệ sĩ, bài hát): máy có chuột thì ẩn thanh cuộn, rê chuột vào hiện nút ‹ › để trượt;
   đang ở đầu hàng thì ẩn ‹, ở cuối hàng thì ẩn ›. (Hàm này chạy mỗi khi nội dung được vẽ, cùng lúc với nạp ảnh.) */
function hscrollNav(root) {
  root.querySelectorAll('.hscroll').forEach(row => {
    if (row.parentNode.classList.contains('hwrap')) { hnavUpdate(row); return; }
    const wrap = document.createElement('div'); wrap.className = 'hwrap';
    row.before(wrap); wrap.append(row);
    for (const [cls, label, icon, dir] of [['l', T('Cuộn sang trái'), 'back', -1], ['r', T('Cuộn sang phải'), 'fwd', 1]]) {
      const b = document.createElement('button');
      b.className = 'hnav ' + cls; b.setAttribute('aria-label', label); b.innerHTML = ic(icon);
      b.addEventListener('click', e => { e.stopPropagation(); row.scrollBy({ left: dir * Math.max(200, row.clientWidth * 0.8), behavior: 'smooth' }); });
      wrap.append(b);
    }
    row.addEventListener('scroll', () => hnavUpdate(row), { passive: true });
    if (hnavRO) hnavRO.observe(row);                       // khung đổi cỡ (thanh bên trượt ra / thu gọn, đổi cửa sổ)
    hnavUpdate(row);
  });
}
function hnavUpdate(row) {
  const wrap = row.parentNode; if (!wrap || !wrap.classList.contains('hwrap')) return;
  const max = row.scrollWidth - row.clientWidth;
  wrap.querySelector('.hnav.l').classList.toggle('off', row.scrollLeft <= 2);
  wrap.querySelector('.hnav.r').classList.toggle('off', row.scrollLeft >= max - 2);
  const c = row.querySelector('.cover, .stc');
  if (c && c.offsetHeight) wrap.style.setProperty('--ch', c.offsetHeight + 4 + 'px');   // nút nằm giữa ảnh, không giữa cả thẻ
}
const hnavRO = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => hnavUpdate(e.target))) : null;
if (!hnavRO) addEventListener('resize', () => document.querySelectorAll('#view .hscroll').forEach(hnavUpdate));
/* Mọi ảnh nằm trong kho "art" của IndexedDB, theo khóa:
     <mã bài>          ảnh bìa bài hát
     ar:<nghệ sĩ>      ảnh nghệ sĩ đồng bộ từ Supabase (tools/tai_len.py tìm trên Deezer)
     cu:pl:<mã>        ảnh bìa bạn tự chọn cho playlist
     cu:ar:<nghệ sĩ>   ảnh bạn tự chọn cho playlist nghệ sĩ */
function artHTML(key, size = '', icon = 'note', seed = 'x') {
  const g = grad(seed);
  if (key && S.artIds.has(key)) {
    const url = artUrlCached(key);
    if (url) return `<div class="cover ${size}"><img src="${url}" alt=""></div>`;
    return `<div class="cover ${size}" style="${g}" data-art="${esc(key)}">${ic(icon)}</div>`;
  }
  return `<div class="cover ${size}" style="${g}">${ic(icon)}</div>`;
}
function coverHTML(t, size = '', icon = 'note', seed) { return artHTML(t && t.id, size, icon, seed || (t ? t.album || t.title : 'x')); }
function dropArtUrl(key) {
  if (S.art.has(key)) { URL.revokeObjectURL(S.art.get(key)); S.art.delete(key); }
  colorCache.delete(key); if (key === lastColorId) lastColorId = null;
}
/* Màu chủ đạo của ảnh (khóa trong kho "art"), để tô nền trình phát và đầu trang playlist / album, như Spotify. */
const colorCache = new Map();
let lastColorId = null;
function coverColor(key) {
  if (!key || !S.artIds.has(key)) return Promise.resolve(null);
  if (colorCache.has(key)) return colorCache.get(key);
  const p = artUrl(key).then(u => u && new Promise(res => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 24;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 24, 24);
        res(pickColor(g.getImageData(0, 0, 24, 24).data));
      } catch (e) { res(null); }
    };
    img.onerror = () => res(null);
    img.src = u;
  })).catch(() => null);
  colorCache.set(key, p);
  // Không nhớ kết quả hỏng (ví dụ iOS trả về canvas trống khi app đang chạy nền), để lần sau tính lại.
  p.then(rgb => { if (!rgb && colorCache.get(key) === p) colorCache.delete(key); });
  return p;
}
/* Đổi bài từ màn hình khóa thì app đang chạy nền: iOS không vẽ ảnh lên canvas lúc đó (ra ảnh trống),
   nên chưa tô màu ngay mà đợi lúc quay lại app (xem visibilitychange bên dưới). */
// Độ sáng của màu lấy từ ảnh bìa: giao diện Tối dùng màu đậm, Sáng / Hồng dùng màu nhạt (chữ tối vẫn dễ đọc).
// Ô lời ở thanh Đang phát luôn đậm (chữ trắng).
const tone = () => document.documentElement.dataset.theme ? { pc: 0.86, mc: 0.9, dc: 0.88, npc: 0.36 } : { pc: 0.36, mc: 0.22, dc: 0.34, npc: 0.36 };
function tintPlayer(t) {
  if (t.id === lastColorId) return;
  if (document.hidden) { lastColorId = null; return; }
  lastColorId = t.id;
  const g = GRADS[hash(t.album || t.title) % GRADS.length];      // trong lúc chờ (hoặc bài không có ảnh): màu theo tên
  player.style.setProperty('--pc', g[0] + '66'); $('#mini').style.removeProperty('--mc'); $('#np').style.setProperty('--npc', g[0]);
  coverColor(t.id).then(rgb => {
    if (!rgb || cur() !== t || lastColorId !== t.id) return;
    const k = tone();
    player.style.setProperty('--pc', uiColor(rgb, k.pc));
    $('#mini').style.setProperty('--mc', uiColor(rgb, k.mc));
    $('#np').style.setProperty('--npc', uiColor(rgb, k.npc));
  });
}
// Ảnh tiêu biểu cho đầu trang: ảnh tự chọn, ảnh nghệ sĩ, hoặc ảnh bìa đầu tiên.
function tintKey(keys, ids) {
  for (const k of keys) if (S.artIds.has(k)) return k;
  return ids.find(id => S.artIds.has(id)) || null;
}
// Đổi giao diện: tô lại màu thanh phát / đầu trang theo độ sáng mới.
addEventListener('gd-theme', () => { lastColorId = null; const t = cur(); if (t) tintPlayer(t); tintHeader(); });
function tintHeader() {
  const el = $('#view .dbg[data-tint]'); if (!el) return;
  const key = el.dataset.tint;
  coverColor(key).then(rgb => { if (rgb && el.isConnected) { el.style.setProperty('--dc', uiColor(rgb, tone().dc)); el.classList.add('on'); } });
}
function firstWithArt(ids) { for (const id of ids) if (S.artIds.has(id)) return S.byId.get(id); return S.byId.get(ids[0]); }
function groupCover(ids, size, icon, seed) { return coverHTML(firstWithArt(ids), size, icon, seed); }
/* Ảnh ghép 2x2 từ ảnh bìa của 4 bài đầu tiên trong ids (mỗi album lấy một ảnh), như Spotify.
   Chưa đủ 4 ảnh khác nhau thì dùng ảnh của bài đầu tiên có ảnh. */
function mosaicHTML(ids, size, icon, seed) {
  const pick = [], albums = new Set();
  for (const id of ids) {
    const t = S.byId.get(id);
    if (!t || !S.artIds.has(id) || pick.includes(id)) continue;
    if (t.album) { const k = norm(t.album); if (albums.has(k)) continue; albums.add(k); }
    pick.push(id); if (pick.length === 4) break;
  }
  if (pick.length < 4) return artHTML(pick[0] || null, size, icon, seed);
  return `<div class="cover ${size} mosaic">${pick.map(id => artHTML(id, '', icon, seed)).join('')}</div>`;
}
const newestFirst = ids => ids.slice().sort((a, b) => ((S.byId.get(b) || {}).addedAt || 0) - ((S.byId.get(a) || {}).addedAt || 0));
// Ảnh bìa playlist: ảnh bạn chọn, nếu không thì ghép 4 bài thêm vào gần nhất.
function playlistCover(p, size = '') {
  const k = 'cu:pl:' + p.id;
  return S.artIds.has(k) ? artHTML(k, size, 'list', p.name) : mosaicHTML(p.trackIds.slice().reverse(), size, 'list', p.name);
}
// Ảnh playlist nghệ sĩ: ảnh bạn chọn > ảnh nghệ sĩ từ Supabase > ghép 4 bài mới thêm gần nhất.
function artistCover(a, size = '') {
  for (const k of ['cu:ar:' + a.key, 'ar:' + a.key]) if (S.artIds.has(k)) return artHTML(k, size + ' round', 'user', a.name);
  return mosaicHTML(newestFirst(a.ids), size + ' round', 'user', a.name);
}

/* ---------------- thư viện ---------------- */
function addTrackToState(t) { S.tracks.push(t); S.byId.set(t.id, t); }
async function saveTrack(t) { await dbPut('tracks', t); }

async function importFiles(files) {
  files = Array.from(files);
  if (!files.length) return;
  let added = 0, skipped = 0, failed = 0, dash = 0, remuxed = 0;
  const known = new Set(S.tracks.map(t => norm(t.title) + '|' + norm(t.artist) + '|' + t.size));
  for (let i = 0; i < files.length; i++) {
    let f = files[i];
    toast(T('Đang thêm {0}/{1}…', i + 1, files.length), 60000);
    let id = null;
    try {
      if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|flac|aiff?|ogg|opus)$/i.test(f.name)) { skipped++; continue; }
      let tag = await readTags(f); // chỉ đọc phần đầu file, không nạp cả file vào RAM
      if (tag.fragmented) {
        // M4A dạng DASH (tải từ YouTube / Google): iPhone không phát được → đóng gói lại thành M4A thường ngay trên máy
        // (chép nguyên âm thanh, không mã hóa lại).
        let out = null;
        try { out = defragMP4(new Uint8Array(await f.arrayBuffer())); } catch (e) { console.warn('defrag', e); }
        if (!out) { dash++; continue; }
        f = new File([out], f.name.replace(/\.[^.]*$/, '') + '.m4a', { type: 'audio/mp4' });
        tag = await readTags(f);
        if (tag.fragmented) { dash++; continue; }
        remuxed++;
      }
      const key = norm(tag.title) + '|' + norm(tag.artist) + '|' + f.size;
      if (known.has(key)) { skipped++; continue; }
      let duration = tag.duration || 0;
      if (!duration) {
        duration = await mediaDuration(f.slice(0, f.size, f.type || guessType(f.name)));
        if (duration < 0) { failed++; continue; } // iPhone không phát được định dạng này
      }
      id = uid();
      const t = { id, title: tag.title, artist: tag.artist, album: tag.album || '', track: tag.track || 0,
        duration, size: f.size, addedAt: Date.now(), playCount: 0, lastPlayed: 0, liked: false };
      await storeAudio(id, f); S.have.add(id);
      if (tag.art) { await dbPut('art', tag.art, id); S.artIds.add(id); }
      await saveTrack(t);
      addTrackToState(t); known.add(key); added++;
    } catch (e) {
      console.error(e); failed++;
      if (id && !S.byId.has(id)) { // dọn phần đã lưu dở
        S.artIds.delete(id); S.have.delete(id); dbDel('blobs', id).catch(() => {}); dbDel('art', id).catch(() => {});
      }
    }
  }
  let msg = T('Đã thêm {0} bài', added);
  if (skipped) msg += T(', bỏ qua {0} (trùng hoặc không phải nhạc)', skipped);
  if (failed) msg += T(', lỗi {0}', failed);
  if (remuxed) msg += T(' (đã tự chuyển {0} file M4A dạng DASH sang M4A thường)', remuxed);
  if (dash) msg += T('. {0} file M4A dạng DASH không chuyển được định dạng: hãy tải lại bài ở dạng MP3 hoặc M4A thường', dash);
  toast(msg, dash || remuxed ? 6000 : 3500);
  if (added && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  render();
}

async function deleteTrack(id) {
  const t = S.byId.get(id); if (!t) return;
  if (t.cloud) { // bài từ máy tính: xóa hẳn trên Supabase, hoặc chỉ xóa bản đã tải
    const items = [{ label: T('Xóa vĩnh viễn (khỏi Supabase và mọi máy)'), icon: 'trash', danger: true, fn: () => deleteCloudTrack(id) }];
    if (S.have.has(id)) items.unshift({ label: T('Chỉ xóa bản đã tải trên {0} (giải phóng bộ nhớ)', DEVICE_NAME), icon: 'cloud', fn: () => removeDownload(id) });
    sheet(items, trackHead(t));
    return;
  }
  if (!await confirmBox(T('Xóa bài hát?'), T('“{0}” sẽ bị xóa khỏi app. File gốc trong app Tệp vẫn còn.', t.title), T('Xóa'))) return;
  await removeLocal(id, true);
  saveState(); updatePlayerUI(); render(); toast(T('Đã xóa'));
}

async function deleteCloudTrack(id) {
  const t = S.byId.get(id); if (!t || !t.cloud) return;
  if (!await confirmBox(T('Xóa vĩnh viễn?'), T('“{0}” sẽ bị xóa khỏi Supabase (cả file nhạc) và biến mất trên mọi máy. Không hoàn tác được.', t.title), T('Xóa vĩnh viễn'))) return;
  try { await Cloud.deleteTrack(id, [t.cloud.audio, t.cloud.cover]); }
  catch (e) { toast(T('Không xóa được trên Supabase: ') + e.message, 3500); return; }
  await removeLocal(id, true);
  saveState(); updatePlayerUI(); render(); toast(T('Đã xóa vĩnh viễn'));
}

// Gỡ hẳn một bài khỏi iPhone: thông tin, file nhạc, ảnh bìa, lời bài hát, playlist, danh sách chờ.
// byUser: bạn tự xóa bài: playlist đã đồng bộ cũng được sửa trên Supabase. (Bài bị gỡ do đồng bộ / đăng xuất thì không.)
async function removeLocal(id, byUser = false, keepInPlaylists = false) {
  dropPrep(id);
  await dbDel('tracks', id); await dbDel('blobs', id); await dbDel('art', id); await dbDel('lyrics', id);
  S.tracks = S.tracks.filter(x => x.id !== id); S.byId.delete(id);
  S.artIds.delete(id); S.have.delete(id);
  dropArtUrl(id);
  if (!keepInPlaylists) for (const p of S.playlists) if (p.trackIds.includes(id)) {
    p.trackIds = p.trackIds.filter(x => x !== id);
    if (byUser) await touchPlaylist(p); else await dbPut('playlists', p);
  }
  const wasCur = S.queue[S.qi] === id;
  const ci = S.queue.indexOf(id);
  S.queue = S.queue.filter(x => x !== id);
  if (S.orig) S.orig = S.orig.filter(x => x !== id);
  if (ci >= 0 && ci < S.qi) S.qi--;
  if (ci >= 0 && ci < S.autoStart) S.autoStart--;
  if (S.autoStart >= S.queue.length) S.autoStart = -1;
  if (wasCur) {
    resumeOnReturn = false; audio.pause(); audio.removeAttribute('src');
    if (S.qi >= S.queue.length) S.qi = S.queue.length - 1;
    if (S.qi >= 0) { S.needsLoad = true; S.pendingPos = 0; }
  }
}

async function editTrack(id) {
  const t = S.byId.get(id);
  const v = await form(T('Sửa thông tin'), [
    { name: 'title', label: T('Tên bài hát'), value: t.title },
    { name: 'artist', label: T('Nghệ sĩ'), value: shown(t.artist) },
    { name: 'album', label: 'Album', value: t.album }], T('Lưu'),
    { note: t.cloud ? T('Thay đổi được lưu lên Supabase để mọi máy đều thấy.') : '' });
  if (!v) return;
  const next = { title: v.title || t.title, artist: v.artist && v.artist !== T('Nghệ sĩ không rõ') ? v.artist : 'Nghệ sĩ không rõ', album: v.album };
  if (t.cloud) { // bài từ Supabase: sửa trên máy chủ trước, để lần đồng bộ sau không ghi đè lại
    try { await Cloud.updateTrack(id, { title: next.title, artist: next.artist === 'Nghệ sĩ không rõ' ? '' : next.artist, album: next.album }); }
    catch (e) { toast(T('Không lưu được lên Supabase: ') + e.message, 3500); return; }
  }
  if (next.title !== t.title || next.artist !== t.artist) { await dbDel('lyrics', id); if (Lyrics.id === id) Lyrics.id = null; }
  Object.assign(t, next);
  await saveTrack(t); updatePlayerUI(); render();
}

async function toggleLike(id) {
  const t = S.byId.get(id); if (!t) return;
  await setLiked([t], !t.liked);
  toast(t.liked ? T('Đã thêm vào Bài hát đã thích') : T('Đã bỏ thích'));
  updatePlayerUI(); render();
}
// Thích / bỏ thích nhiều bài. Bài từ máy tính được đánh dấu "chưa gửi" (likeDirty) rồi gửi lên Supabase,
// để máy khác cũng thấy; mất mạng thì gửi ở lần đồng bộ sau.
async function setLiked(list, on) {
  for (const t of list) {
    if (!!t.liked === on) continue;
    t.liked = on; t.likedAt = on ? Date.now() : 0;
    if (t.cloud) t.likeDirty = true;
    await saveTrack(t);
  }
  queuePush();
}

/* ---------------- playlist ---------------- */
const PL_NAME_MAX = 200;
async function createPlaylist(first) {
  const ids = first == null ? [] : [].concat(first);
  const v = await form(T('Tạo playlist'), [{ name: 'name', label: T('Tên playlist'), value: T('Playlist của tôi #{0}', S.playlists.length + 1) }], T('Tạo'));
  if (!v || !v.name) return null;
  const p = { id: uid(), name: plStore(v.name).slice(0, PL_NAME_MAX), trackIds: [...new Set(ids)], createdAt: Date.now(), synced: false, dirty: 0 };
  S.playlists.push(p); await touchPlaylist(p);
  toast(ids.length ? T('Đã thêm vào “{0}”', plName(p)) : T('Đã tạo playlist'));
  render(); return p;
}
// Thêm một hoặc nhiều bài vào playlist (bỏ qua bài đã có).
function addToPlaylistSheet(ids) {
  ids = [].concat(ids);
  const items = [{ label: T('Tạo playlist mới'), icon: 'plus', fn: () => createPlaylist(ids) }]
    .concat(S.playlists.map(p => ({ label: plName(p), icon: 'list', fn: async () => {
      const add = ids.filter(id => !p.trackIds.includes(id));
      if (!add.length) return toast(ids.length > 1 ? T('Các bài này đã có trong playlist') : T('Bài này đã có trong playlist'));
      p.trackIds.push(...add); await touchPlaylist(p);
      toast(ids.length > 1 ? T('Đã thêm {0} bài vào “{1}”', add.length, plName(p)) : T('Đã thêm vào “{0}”', plName(p))); render();
    } })));
  sheet(items, T('<div class="title">Thêm vào playlist</div>'));
}
// Các bài của playlist còn trong thư viện máy này (playlist đồng bộ từ máy khác có thể chứa bài chỉ có ở máy đó).
const plTracks = p => p.trackIds.map(id => S.byId.get(id)).filter(Boolean);
function coverItems(key, def) {
  const items = [{ label: T('Đổi ảnh bìa (chọn từ Ảnh)'), icon: 'image', fn: () => pickCover(key) }];
  if (S.artIds.has(key)) items.push({ label: T('Dùng ảnh mặc định (') + def + ')', icon: 'undo', fn: () => clearCover(key) });
  return items;
}
async function playlistMenu(p) {
  sheet([
    { label: T('Đổi tên'), icon: 'edit', fn: () => renamePlaylist(p) },
    ...(plTracks(p).length > 1 ? [{ label: T('Sửa playlist (sắp xếp, bỏ bài)'), icon: 'drag', fn: () => go({ v: 'plEdit', a: p.id }) }] : []),
    ...coverItems('cu:pl:' + p.id, T('ghép 4 bài gần nhất')),
    { label: T('Xóa playlist'), icon: 'trash', danger: true, fn: async () => {
      if (!await confirmBox(T('Xóa playlist?'), T('“{0}” sẽ bị xóa{1}. Các bài hát vẫn còn trong thư viện.', plName(p), p.synced ? T(' trên mọi máy') : ''), T('Xóa'))) return;
      await deletePlaylist(p); back(); } },
  ], `<div class="sh">${playlistCover(p, 'sm')}<div class="meta"><div class="t">${esc(plName(p))}</div><div class="s">${T('Playlist · {0} bài', plTracks(p).length)}</div></div></div>`);
}
async function renamePlaylist(p) {
  const v = await form(T('Đổi tên playlist'), [{ name: 'name', label: T('Tên mới'), value: plName(p) }]);
  if (v && v.name) { p.name = plStore(v.name).slice(0, PL_NAME_MAX); await touchPlaylist(p); render(); }
}
async function deletePlaylist(p) {
  S.playlists = S.playlists.filter(x => x !== p);
  await dbDel('playlists', p.id); await clearCover('cu:pl:' + p.id, true);
  // Playlist đã có trên Supabase: ghi nhớ để xóa trên máy chủ (ngay, hoặc ở lần đồng bộ sau nếu đang mất mạng).
  if (p.synced || pushingPl.has(p.id) || p.cover) { savePlDel(loadPlDel().concat({ id: p.id, cover: p.cover || null })); queuePush(); }
}
function artistMenu(a) {
  sheet([{ label: T('Radio nghệ sĩ'), icon: 'radio', fn: () => go({ v: 'station', a: 'aradio:' + a.name }) }]
    .concat(coverItems('cu:ar:' + a.key, S.artIds.has('ar:' + a.key) ? T('ảnh nghệ sĩ') : T('ghép 4 bài gần nhất'))),
    `<div class="sh">${artistCover(a, 'sm')}<div class="meta"><div class="t">${esc(shown(a.name))}</div><div class="s">${T('Playlist nghệ sĩ · {0} bài', a.ids.length)}</div></div></div>`);
}

/* ---------------- ảnh bìa tự chọn ---------------- */
const imgInput = $('#imgFile');
function pickImage(fn) {
  imgInput.value = '';
  imgInput.onchange = () => { const f = imgInput.files[0]; imgInput.value = ''; if (f) fn(f); };
  imgInput.click();
}
function pickCover(key) { pickImage(f => setCover(key, f)); }
// Cắt ảnh thành hình vuông ở giữa, thu nhỏ còn tối đa 600x600 (JPEG) cho nhẹ.
async function squareImage(file, size = 600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(T('Không đọc được ảnh này'))); i.src = url;
    });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    if (!s) throw new Error(T('Không đọc được ảnh này'));
    const c = document.createElement('canvas'); c.width = c.height = Math.min(size, s);
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, c.width, c.height);
    return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error(T('Không xử lý được ảnh'))), 'image/jpeg', 0.85));
  } finally { URL.revokeObjectURL(url); }
}
async function setCover(key, file) {
  try {
    const blob = await squareImage(file);
    await dbPut('art', blob, key); dropArtUrl(key); S.artIds.add(key);
    await coverChanged(key);
    render(); toast(T('Đã đổi ảnh bìa'));
  } catch (e) { toast(e.message || T('Không dùng được ảnh này'), 3000); }
}
// Ảnh bìa playlist do bạn chọn cũng được đồng bộ (tải lên <tài khoản>/playlists/).
async function coverChanged(key) {
  const p = key.startsWith('cu:pl:') && S.playlists.find(x => 'cu:pl:' + x.id === key);
  if (p) { p.coverPending = true; await touchPlaylist(p); }
  if (key.startsWith('cu:ar:')) artistCoverChanged(key.slice(6));
}
/* ---------------- hồ sơ: tên hiển thị, ảnh đại diện ----------------
   Ảnh đại diện nằm trong kho "art" (khóa me:avatar). Khi đã đăng nhập, ảnh được tải lên
   <tài khoản>/profile/avatar-<thời điểm>.jpg và đường dẫn lưu trong hồ sơ Supabase (user_metadata),
   để máy khác đăng nhập cùng tài khoản cũng thấy. */
function saveMe() { try { localStorage.setItem('gd_me', JSON.stringify(S.me)); } catch (e) {} }
function loadMe() { try { S.me = { name: '', avatar: '', got: '', ...JSON.parse(localStorage.getItem('gd_me') || '{}') }; } catch (e) {} }
function displayName() {
  if (S.me.name) return S.me.name;
  const e = Cloud.loggedIn && Cloud.user && Cloud.user.email;
  return e ? e.split('@')[0] : T('Bạn');
}
function avatarHTML(size = 'sm') {
  if (S.artIds.has('me:avatar')) return artHTML('me:avatar', size + ' round', 'user', 'me');
  const n = displayName();
  return `<div class="cover ${size} round initial" style="${grad(n)}">${esc((n[0] || '?').toUpperCase())}</div>`;
}
async function changeAvatar(file) {
  let blob;
  try { blob = await squareImage(file, 400); } catch (e) { toast(e.message || T('Không dùng được ảnh này'), 3000); return; }
  await dbPut('art', blob, 'me:avatar'); dropArtUrl('me:avatar'); S.artIds.add('me:avatar');
  render(); toast(T('Đã đổi ảnh đại diện'));
  if (!Cloud.loggedIn) return;
  const old = S.me.avatar, path = `${Cloud.user.id}/profile/avatar-${Date.now().toString(36)}.jpg`;
  try {
    await Cloud.upload(path, blob, 'image/jpeg');
    await Cloud.updateProfile({ avatar: path });
    S.me.avatar = S.me.got = path; saveMe();
    if (old && old !== path) Cloud.remove([old]).catch(() => {});
  } catch (e) { toast(T('Đã đổi trên máy này, nhưng chưa lưu được lên Supabase: ') + e.message, 4000); }
}
async function removeAvatar() {
  await clearCover('me:avatar', true); render();
  if (Cloud.loggedIn && S.me.avatar) {
    const old = S.me.avatar;
    try { await Cloud.updateProfile({ avatar: '' }); Cloud.remove([old]).catch(() => {}); S.me.avatar = S.me.got = ''; }
    catch (e) { toast(T('Chưa xóa được trên Supabase: ') + e.message, 3500); }
  }
  saveMe(); toast(T('Đã xóa ảnh đại diện'));
}
async function renameMe() {
  const v = await form(T('Tên hiển thị'), [{ name: 'name', label: T('Tên của bạn'), value: S.me.name || displayName() }]);
  if (!v) return;
  S.me.name = v.name; saveMe(); render();
  if (Cloud.loggedIn) {
    try { await Cloud.updateProfile({ name: v.name }); } catch (e) { toast(T('Chưa lưu được lên Supabase: ') + e.message, 3500); }
  }
}
// Lấy hồ sơ trên Supabase (máy khác có thể đã đổi tên / ảnh).
async function syncProfile() {
  let p;
  try { p = await Cloud.getProfile(); } catch (e) { return; }
  if (p.name) S.me.name = p.name;
  S.me.avatar = p.avatar;
  if (p.avatar && p.avatar !== S.me.got) {
    try {
      const b = await Cloud.download(p.avatar);
      await dbPut('art', b.type ? b : new Blob([b], { type: 'image/jpeg' }), 'me:avatar');
      dropArtUrl('me:avatar'); S.artIds.add('me:avatar'); S.me.got = p.avatar;
    } catch (e) {}
  } else if (!p.avatar && S.me.got) {                       // đã xóa ảnh ở máy khác
    await clearCover('me:avatar', true); S.me.got = '';
  }
  saveMe();
}

async function clearCover(key, quiet) {
  if (!S.artIds.has(key)) return;
  await dbDel('art', key); S.artIds.delete(key); dropArtUrl(key);
  if (!quiet) { await coverChanged(key); render(); toast(T('Đã dùng lại ảnh mặc định')); }
}

/* ---------------- menu bài hát ---------------- */
function trackMenu(id, ctx) {
  const t = S.byId.get(id); if (!t) return;
  const items = [
    { label: t.liked ? T('Bỏ thích') : T('Thích'), icon: t.liked ? 'heartf' : 'heart', fn: () => toggleLike(id) },
    { label: T('Phát tiếp theo'), icon: 'next1', fn: () => playNext(id) },
    { label: T('Thêm vào danh sách chờ'), icon: 'addq', fn: () => addToQueue(id) },
    { label: T('Thêm vào playlist'), icon: 'plus', fn: () => addToPlaylistSheet(id) },
    { label: T('Mở radio theo bài này'), icon: 'radio', fn: () => { closePlayer(); go({ v: 'station', a: 'radio:' + id }); } },
  ];
  if (ctx && ctx.playlist) items.push({ label: T('Xóa khỏi playlist này'), icon: 'x', fn: async () => {
    const p = ctx.playlist; p.trackIds = p.trackIds.filter(x => x !== id); await touchPlaylist(p); render(); } });
  const arts = artistsOf(t);
  items.push({ label: T('Đến nghệ sĩ'), icon: 'user', fn: () => {
    if (arts.length === 1) { closePlayer(); go({ v: 'artist', a: arts[0] }); return; }
    sheet(arts.map(n => ({ label: shown(n), icon: 'user', fn: () => { closePlayer(); go({ v: 'artist', a: n }); } })),
      T('<div class="title">Chọn nghệ sĩ</div>'));
  } });
  if (t.album) items.push({ label: T('Đến album'), icon: 'disc', fn: () => { closePlayer(); go({ v: 'album', a: t.album }); } });
  if (t.cloud && !S.have.has(id)) items.push({ label: T('Tải về để nghe offline'), icon: 'download', fn: () => downloadOne(id) });
  if (t.cloud && S.have.has(id)) items.push({ label: T('Xóa bản đã tải (vẫn còn trên mây)'), icon: 'cloud', fn: () => removeDownload(id) });
  items.push(
    { label: T('Sửa thông tin'), icon: 'edit', fn: () => editTrack(id) },
    { label: T('Xóa khỏi thư viện'), icon: 'trash', danger: true, fn: () => deleteTrack(id) });
  sheet(items, trackHead(t));
}

/* ---------------- trình phát ---------------- */
let curUrl = null, curLoadedId = null, retried = false, countedId = null;
let curStream = false; // bài đang phát bằng link trực tuyến (chưa có trên máy)

// iOS chỉ cho phát âm thanh sau khi người dùng chạm. Ở lần chạm đầu tiên ta "mở khóa"
// thẻ <audio> bằng một đoạn im lặng, để sau đó app tự phát được (bài tiếp theo, v.v.).
const silentUrl = (() => {
  const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
})();
// Chỉ coi là "đã mở khóa" khi thẻ <audio> phát được thật (sự kiện playing). Trước đây cái chạm đầu tiên
// luôn bị dùng hết, kể cả khi đó chỉ là vuốt cuộn trang (iOS không tính là thao tác) → các lần chọn bài sau
// đó, vì phải chờ đọc dữ liệu bài hát xong mới gọi play(), đều bị iOS chặn: phải bấm nút phát mới chạy.
let unlocked = false;
audio.addEventListener('playing', () => { unlocked = true; });
// Gọi ĐỒNG BỘ ngay trong lúc người dùng chạm (trước mọi await). replace: được thay bài đang dừng bằng
// đoạn im lặng (dùng khi sắp nạp bài mới).
function primeAudio(replace) {
  if (unlocked) return;
  const ua = navigator.userActivation;
  if (ua && !ua.isActive) return;
  const real = audio.getAttribute('src') && audio.src !== silentUrl;
  if (real ? !replace || !audio.paused : !audio.paused) return;
  audio.src = silentUrl;
  const p = audio.play();
  if (p) p.then(() => { if (audio.src === silentUrl) audio.pause(); }).catch(() => {});
}
const unlockAudio = () => primeAudio(false);
['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, true));

let loadSeq = 0;
async function loadTrack(autoplay, startAt = 0) {
  const t = cur(); if (!t) return;
  const seq = ++loadSeq;
  if (autoplay) primeAudio(true);
  let blob = await dbGet('blobs', t.id);
  if (!blob && t.cloud) {
    // Bài từ Supabase chưa có trên máy: phát NGAY bằng link tạm (nghe trực tuyến, trình duyệt chỉ tải phần
    // đang nghe), đồng thời tải cả bài về máy ở chế độ nền để lần sau phát tức thì và nghe được khi mất mạng.
    if (audio.getAttribute('src') && audio.src !== silentUrl) audio.pause();
    S.needsLoad = true; S.pendingPos = startAt; updatePlayerUI();
    let link = null;
    try { link = await Cloud.signUrl(t.cloud.audio); } catch (e) { /* mất mạng / lỗi: thử tải cả bài như cũ */ }
    if (seq !== loadSeq) return;
    if (link) {
      downloadTrack(t).catch(() => {});
      if (curUrl) URL.revokeObjectURL(curUrl);
      curUrl = null; curStream = true; curLoadedId = t.id; retried = false; countedId = null;
      S.needsLoad = false; S.pendingPos = startAt;
      audio.src = link;
      const p = autoplay ? audio.play().catch(e => console.warn(e)) : null;
      updatePlayerUI(); updateMediaSession(); render(); saveState();
      prepareNext();
      await p;
      return;
    }
    try {
      blob = await downloadTrack(t, (got, total) => {
        if (seq === loadSeq) toast(T('Đang tải “{0}”', t.title) + (total ? ` ${Math.floor(got / total * 100)}%` : '…'), 60000);
      });
      if (seq === loadSeq) toast('', 1);
    } catch (e) {
      if (seq !== loadSeq) return;
      toast(T('Không tải được “{0}”: {1}', t.title, e.message), 3500);
      if (autoplay) skipToDownloaded(); // mất mạng: chuyển sang bài kế tiếp đã có trên máy
      return;
    }
  }
  if (seq !== loadSeq) return; // người dùng đã chọn bài khác trong lúc chờ
  if (!blob) { toast(T('Không tìm thấy dữ liệu bài hát')); return; }
  if (curUrl) URL.revokeObjectURL(curUrl);
  curUrl = URL.createObjectURL(blob); curStream = false; curLoadedId = t.id; retried = false; countedId = null;
  S.needsLoad = false; S.pendingPos = startAt;
  audio.src = curUrl;
  // Phát trước, cập nhật giao diện ngay sau đó (không chờ play() xong mới vẽ lại).
  const p = autoplay ? audio.play().catch(e => console.warn(e)) : null;
  updatePlayerUI(); updateMediaSession(); render(); saveState();
  prepareNext();
  await p;
}

function startQueue(ids, i, opts = {}) {
  if (!ids.length) return;
  S.queue = ids.slice(); S.orig = null; S.qi = i < 0 ? 0 : i; S.from = opts.from || ''; S.autoStart = -1;
  if (opts.shuffle) { S.shuffle = true; S.qi = Math.floor(Math.random() * ids.length); }
  if (S.shuffle) applyShuffle();
  loadTrack(true);
}
function applyShuffle() {
  const id = S.queue[S.qi];
  S.orig = S.queue.slice();
  const rest = shuffleArr(S.queue.filter((_, i) => i !== S.qi));
  S.queue = id ? [id].concat(rest) : rest; S.qi = id ? 0 : -1;
}
function setShuffle(on) {
  S.shuffle = on; S.autoStart = -1;
  if (S.queue.length) {
    if (on) applyShuffle();
    else if (S.orig) { const id = S.queue[S.qi]; S.queue = S.orig; S.orig = null; S.qi = Math.max(0, S.queue.indexOf(id)); }
  }
  toast(on ? T('Bật phát ngẫu nhiên') : T('Tắt phát ngẫu nhiên'), 1200);
  updatePlayerUI(); saveState(); prepareNext();
}
function cycleRepeat() {
  S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat];
  toast({ off: T('Tắt lặp lại'), all: T('Lặp lại danh sách'), one: T('Lặp lại bài này') }[S.repeat], 1200);
  updatePlayerUI(); saveState(); prepareNext();
}
function togglePlay() {
  if (!cur()) { if (S.tracks.length) startQueue(S.tracks.slice().sort(byTitle).map(t => t.id), 0, { shuffle: true, from: T('Tất cả bài hát') }); return; }
  if (S.needsLoad) { loadTrack(true, S.pendingPos); return; }
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}
function next(auto) {
  if (!S.queue.length) return;
  if (auto && S.repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); return; }
  let i;
  if (S.qi < S.queue.length - 1) i = S.qi + 1;
  else if (S.repeat === 'all') i = 0;
  else if (maybeAutoplay()) i = S.qi + 1;
  else if (!auto) i = 0;
  else { resumeOnReturn = false; audio.pause(); audio.currentTime = 0; updatePlayerUI(); return; }
  if (switchToPrepared(i)) return;
  S.qi = i;
  loadTrack(true);
}

/* ---------------- chuyển bài liền mạch khi chạy nền ----------------
   Khi app chạy nền hoặc khóa màn hình, iOS có thể tạm dừng JavaScript ngay khi một bài vừa hết,
   nên bài kế tiếp không kịp phát nếu còn phải chờ đọc IndexedDB hay tải mạng. Vì vậy trong lúc
   bài hiện tại đang phát, ta chuẩn bị sẵn bài kế tiếp (tải về + tạo link); hết bài thì đổi nguồn
   phát ngay trong sự kiện "ended", không có bước chờ nào. */
let prep = null; // { id, url }
function nextId() {
  const i = S.qi < S.queue.length - 1 ? S.qi + 1 : (S.repeat === 'all' && S.queue.length ? 0 : -1);
  return i >= 0 ? S.queue[i] : null;
}
function dropPrep(id) {
  if (!prep || (id && prep.id !== id)) return;
  if (prep.url !== curUrl) URL.revokeObjectURL(prep.url);
  prep = null;
}
async function prepareNext() {
  maybeAutoplay();                                         // bài cuối: thêm sẵn bài tương tự để chuyển bài liền mạch
  const id = nextId();
  if (!id || id === curLoadedId) { dropPrep(); return; }
  if (prep && prep.id === id) return;
  const t = S.byId.get(id); if (!t) return;
  try {
    if (t.cloud && !S.have.has(id)) await downloadTrack(t);
    const blob = await dbGet('blobs', id);
    if (!blob || nextId() !== id || (prep && prep.id === id)) return; // danh sách chờ đã đổi trong lúc chuẩn bị
    dropPrep(); prep = { id, url: URL.createObjectURL(blob) };
  } catch (e) { /* mất mạng: lúc hết bài sẽ thử tải lại như bình thường */ }
}
function switchToPrepared(i) {
  const id = S.queue[i];
  if (!prep || prep.id !== id) return false;
  const url = prep.url; prep = null;
  if (curUrl) URL.revokeObjectURL(curUrl);
  curUrl = url; curStream = false; curLoadedId = id; retried = false; countedId = null; loadSeq++;
  S.qi = i; S.needsLoad = false; S.pendingPos = 0;
  audio.src = url;
  audio.play().catch(() => {});
  // Phần còn lại không gấp: làm sau, khi trình duyệt rảnh.
  setTimeout(() => { updatePlayerUI(); updateMediaSession(); render(); saveState(); prepareNext(); }, 0);
  return true;
}
function prev() {
  if (!S.queue.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  S.qi = S.qi > 0 ? S.qi - 1 : (S.repeat === 'all' ? S.queue.length - 1 : 0);
  loadTrack(true);
}
function playNext(ids) {
  ids = [].concat(ids);
  if (!cur()) { startQueue(ids, 0); return; }
  S.queue.splice(S.qi + 1, 0, ...ids);
  if (S.autoStart > S.qi) S.autoStart += ids.length;
  if (S.orig) S.orig.push(...ids);
  toast(ids.length > 1 ? T('Sẽ phát {0} bài tiếp theo', ids.length) : T('Sẽ phát tiếp theo')); saveState(); prepareNext();
}
// Thêm vào cuối phần bạn tự chọn (trước các bài tự động phát), như Spotify.
function addToQueue(ids) {
  ids = [].concat(ids);
  if (!cur()) { startQueue(ids, 0); return; }
  if (S.autoStart > S.qi) { S.queue.splice(S.autoStart, 0, ...ids); S.autoStart += ids.length; }
  else S.queue.push(...ids);
  if (S.orig) S.orig.push(...ids);
  toast(ids.length > 1 ? T('Đã thêm {0} bài vào danh sách chờ', ids.length) : T('Đã thêm vào danh sách chờ')); saveState(); prepareNext();
}

/* ---------------- playlist tự động: theo tâm trạng, Radio, Mix hằng ngày, Gợi ý hôm nay, Khám phá lại ----------------
   Dựng từ đặc điểm âm thanh (tools/phan_tich.py, cột features) + thể loại + thói quen nghe trên máy này. Thuật toán
   trong lib.js (moodVectors, buildMood, featSim, clusterTracks). Danh sách "hằng ngày" giữ nguyên trong ngày (xáo theo
   hạt giống là ngày), đổi khi sang ngày mới hoặc khi thư viện thay đổi. */
const AUTO = { key: '', vecs: new Map(), lists: new Map() };
function autoData() {
  const key = dayKey() + '|' + S.tracks.map(t => t.id + (t.feat ? '+' : '')).join(',');
  if (AUTO.key !== key) { AUTO.key = key; AUTO.vecs = moodVectors(S.tracks); AUTO.lists = new Map(); }
  return AUTO;
}
const DAY = 86400000;
const tasteWeight = t => Math.log1p(t.playCount || 0) + (t.liked ? 1.5 : 0) + (Date.now() - (t.lastPlayed || 0) < 14 * DAY ? 0.5 : 0);
const sameArtist = (a, b) => { const s = new Set(artistsOf(a).map(akey)); return artistsOf(b).some(n => s.has(akey(n)) && n !== UNKNOWN_ARTIST); };
function topArtists(ids, n = 3) {
  const c = new Map();
  for (const id of ids) for (const a of artistsOf(S.byId.get(id))) if (a !== UNKNOWN_ARTIST) c.set(a, (c.get(a) || 0) + 1);
  return [...c].sort((x, y) => y[1] - x[1]).slice(0, n).map(x => x[0]);
}
const artistLine = ids => { const a = topArtists(ids); return a.length ? a.join(', ') + T(' và hơn nữa') : ''; };
function dailyMixes(A) {
  const day = dayKey();
  const all = S.tracks.filter(t => A.vecs.has(t.id));
  const taste = all.filter(t => t.playCount > 0 || t.liked);
  const base = taste.length >= 8 ? taste : all;
  if (base.length < 8) return [];
  const k = base.length >= 30 ? 3 : base.length >= 16 ? 2 : 1;
  const groups = clusterTracks(base.map(t => [t.id, A.vecs.get(t.id)]), k, seededRng('mix|' + base.length));
  return groups.filter(g => g.length >= 3).map((g, i) => {
    const rng = seededRng(day + ':mix' + i), inG = new Set(g);
    const members = g.map(id => S.byId.get(id)).sort((a, b) => tasteWeight(b) - tasteWeight(a) || (a.id < b.id ? -1 : 1)).slice(0, 15).map(t => t.id);
    const c = centroid(g.map(id => [A.vecs.get(id), 1]));
    const more = [...A.vecs].filter(([id]) => !inG.has(id)).map(([id, v]) => [featSim(c, v) + rng() * 0.15, id])
      .sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, 25 - members.length)).map(x => x[1]);
    return seededShuffle(members.concat(more), rng);
  }).filter(ids => ids.length >= 8);
}
function profileOf(A, tracks) {
  return centroid(tracks.filter(t => A.vecs.has(t.id)).map(t => [A.vecs.get(t.id), 1 + tasteWeight(t)]));
}
function rediscover(A) {
  const played = S.tracks.filter(t => t.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed);
  if (played.length < 5) return [];
  const prof = profileOf(A, played.slice(0, 30)), rng = seededRng(dayKey() + ':discover'), cut = Date.now() - 21 * DAY;
  const c = S.tracks.filter(t => !t.playCount || (t.lastPlayed || 0) < cut)
    .map(t => [(prof && A.vecs.has(t.id) ? featSim(prof, A.vecs.get(t.id)) : 0.45) + (t.liked ? 0.1 : 0) + rng() * 0.2, t.id])
    .sort((a, b) => b[0] - a[0]).slice(0, 25).map(x => x[1]);
  return c.length >= 5 ? c : [];
}
function todayPicks(A) {
  if (S.tracks.length < 6) return [];
  const rng = seededRng(dayKey() + ':today'), now = Date.now();
  const fav = S.tracks.filter(t => (t.playCount > 0 || t.liked) && now - (t.lastPlayed || 0) > 20 * 3600000)
    .map(t => [tasteWeight(t) + rng(), t]).sort((a, b) => b[0] - a[0]).slice(0, 8).map(x => x[1]);
  const prof = profileOf(A, fav.length ? fav : S.tracks.filter(t => t.playCount > 0 || t.liked));
  const favIds = new Set(fav.map(t => t.id));
  const fresh = S.tracks.filter(t => !favIds.has(t.id))
    .map(t => [(prof && A.vecs.has(t.id) ? featSim(prof, A.vecs.get(t.id)) : 0.5) + 0.5 / (1 + (t.playCount || 0)) + rng() * 0.6, t.id])
    .sort((a, b) => b[0] - a[0]).slice(0, 25 - fav.length).map(x => x[1]);
  return seededShuffle(fav.map(t => t.id).concat(fresh), rng);
}
function trackRadio(A, id) {
  const t = S.byId.get(id); if (!t) return [];
  const sv = A.vecs.get(id), rng = seededRng(dayKey() + ':radio:' + id), g = sv ? sv.genre : norm(t.genre || '');
  const rest = S.tracks.filter(o => o.id !== id).map(o => {
    const v = A.vecs.get(o.id);
    return [(sv && v ? featSim(sv, v) : 0.4) * 0.55 + (sameArtist(t, o) ? 0.25 : 0) + (g && norm(o.genre || '') === g ? 0.1 : 0)
      + (t.album && o.album === t.album ? 0.05 : 0) + rng() * 0.12, o.id];
  }).sort((a, b) => b[0] - a[0]).slice(0, 29).map(x => x[1]);
  return [id, ...rest];
}
function artistRadio(A, name) {
  const a = findArtist(name); if (!a.ids.length) return [];
  const rng = seededRng(dayKey() + ':aradio:' + a.key), own = new Set(a.ids);
  const c = centroid(a.ids.filter(id => A.vecs.has(id)).map(id => [A.vecs.get(id), 1]));
  const genres = new Set(a.ids.map(id => norm((S.byId.get(id) || {}).genre || '')).filter(Boolean));
  const mine = seededShuffle(a.ids, rng).slice(0, 12);
  const others = S.tracks.filter(o => !own.has(o.id)).map(o => [(c && A.vecs.has(o.id) ? featSim(c, A.vecs.get(o.id)) : 0.4) * 0.7
      + (genres.has(norm(o.genre || '')) ? 0.15 : 0) + rng() * 0.15, o.id]).sort((x, y) => y[0] - x[0]).slice(0, 30 - mine.length).map(x => x[1]);
  const out = [];                                           // xen kẽ: bài của nghệ sĩ, rồi 1–2 bài giống
  while (mine.length || others.length) { if (mine.length) out.push(mine.shift()); for (let j = 0; j < 2 && others.length; j++) out.push(others.shift()); }
  return out;
}
/* Một "trạm": { id, title, sub, ids, icon, c (2 màu), short (nhãn trên ảnh), kind }. id dạng:
   mood:<tâm trạng> · today · mix:<1-3> · discover · radio:<mã bài> · aradio:<tên nghệ sĩ> */
function station(id) {
  const A = autoData();
  if (A.lists.has(id)) return A.lists.get(id);
  const k = id.indexOf(':'), kind = k < 0 ? id : id.slice(0, k), arg = k < 0 ? '' : id.slice(k + 1);
  let st = null;
  if (kind === 'mood') {
    const m = MOODS.find(x => x.id === arg);
    if (m) st = { title: T(m.name), sub: T(m.desc), ids: buildMood(m, A.vecs, dayKey()), icon: m.icon, c: m.c, short: T(m.name), kind };
  } else if (kind === 'today') {
    st = { title: T('Gợi ý hôm nay'), sub: T('Bài bạn thích và vài bài nên nghe lại, đổi mỗi ngày'), ids: todayPicks(A), icon: 'spark', c: ['#e8590c', '#fcc419'], short: T('Hôm nay'), kind };
  } else if (kind === 'mix') {
    const ids = dailyMixes(A)[+arg - 1];
    const c = [['#5f3dc4', '#b197fc'], ['#087f5b', '#63e6be'], ['#c92a2a', '#ffa8a8']][(+arg - 1) % 3];
    if (ids) st = { title: T('Mix hằng ngày ') + arg, sub: artistLine(ids), ids, icon: 'note', c, short: 'Mix ' + arg, kind };
  } else if (kind === 'discover') {
    st = { title: T('Khám phá lại'), sub: T('Bài lâu rồi chưa nghe, hợp với gu gần đây của bạn'), ids: rediscover(A), icon: 'compass', c: ['#0b7285', '#66d9e8'], short: T('Khám phá'), kind };
  } else if (kind === 'radio') {
    const t = S.byId.get(arg);
    if (t) st = { title: 'Radio: ' + t.title, sub: T('Bài nghe giống “') + t.title + '”', ids: trackRadio(A, arg), icon: 'radio', c: ['#343a40', '#868e96'], short: 'Radio', kind };
  } else if (kind === 'aradio') {
    const a = findArtist(arg);
    if (a.ids.length) st = { title: 'Radio ' + shown(a.name), sub: shown(a.name) + T(' và các bài nghe giống'), ids: artistRadio(A, arg), icon: 'radio', c: ['#343a40', '#868e96'], short: 'Radio', kind };
  }
  if (st) { st.id = id; A.lists.set(id, st); }
  return st;
}
// Ảnh vẽ theo chủ đề (tools/tao_anh_tram.py) cho playlist theo tâm trạng, Gợi ý hôm nay, Khám phá lại.
const stationArt = st => st.kind === 'mood' ? st.id.slice(5) : st.kind === 'today' || st.kind === 'discover' ? st.kind : '';
function stationCover(st, size = '') {
  const art = stationArt(st);
  if (art) return `<div class="cover ${size} st art" style="background-image:url(icons/st/${encodeURIComponent(art)}.jpg),linear-gradient(135deg,${st.c[0]},${st.c[1]})"><b>${esc(st.short)}</b></div>`;
  const ids = st.kind === 'radio' ? [st.ids[0]] : st.ids;
  return `<div class="stc ${size}">${st.kind === 'radio' ? coverHTML(S.byId.get(ids[0]), size) : mosaicHTML(ids, size, st.icon, st.title)}<span class="stl" style="background:${st.c[0]}">${ic(st.icon, 'xs')} ${esc(st.short)}</span></div>`;
}
function stationCard(st, title) {
  return `<button class="card" data-go="station:${esc(st.id)}">${stationCover(st, 'md')}<div class="t">${esc(title || st.title)}</div><div class="s">${esc(title ? st.title : st.sub)}</div></button>`;
}
function autoSections() {
  const A = autoData(), cards = [];
  const hour = moodForHour(new Date().getHours()), hm = station('mood:' + hour.id);
  if (hm && hm.ids.length) cards.push(stationCard(hm, T(hour.title)));
  for (const id of ['today', 'mix:1', 'mix:2', 'mix:3', 'discover']) { const st = station(id); if (st && st.ids.length) cards.push(stationCard(st)); }
  let h = cards.length ? `<h2>${T('Dành cho bạn')}</h2><div class="hscroll">${cards.join('')}</div>` : '';
  const moods = MOODS.map(m => station('mood:' + m.id)).filter(st => st && st.ids.length);
  if (moods.length) h += `<h2>${T('Theo tâm trạng')}</h2><div class="hscroll">${moods.map(st => stationCard(st)).join('')}</div>`;
  const cloud = S.tracks.filter(t => t.cloud), todo = cloud.filter(t => !A.vecs.has(t.id)).length;
  if (cloud.length && todo > cloud.length / 2) h += `<p class="muted hint">${ic('info', 'xs')} ${A.vecs.size
    ? `${T('Đã phân tích {0}/{1} bài từ máy tính. Chạy', cloud.length - todo, cloud.length)} <b>them_nhac.bat</b> ${T('để phân tích các bài còn lại cho playlist theo tâm trạng.')}`
    : T('Playlist theo tâm trạng (Chill, Chạy bộ, Chơi game…) cần phân tích nhạc: chạy lại <b>supabase/setup.sql</b>, rồi chạy <b>them_nhac.bat</b> trên máy tính.')}</p>`;
  return h;
}
function stationMenu(st) {
  sheet([{ label: T('Lưu thành playlist'), icon: 'plus', fn: () => createPlaylist(st.ids) },
    { label: T('Thêm vào danh sách chờ'), icon: 'addq', fn: () => addToQueue(st.ids) }],
    `<div class="sh">${stationCover(st, 'sm')}<div class="meta"><div class="t">${esc(st.title)}</div><div class="s">${T('{0} bài', st.ids.length)}</div></div></div>`);
}

/* ---------------- tự động phát bài tương tự ----------------
   Hết danh sách chờ (và không bật lặp lại) thì phát tiếp các bài giống những bài vừa nghe, như Spotify: cùng nghệ sĩ
   trước, rồi cùng album, bài bạn đã thích / nghe nhiều, kèm chút ngẫu nhiên để mỗi lần một khác. Không lặp lại các bài
   vừa nghe. Mất mạng thì chỉ chọn bài đã có trên máy. Các bài này được thêm SẴN khi bài cuối bắt đầu phát, để chuyển
   bài liền mạch cả khi khóa màn hình. */
function similarTracks(n = 10) {
  const recent = S.queue.slice(Math.max(0, S.qi - 9), S.qi + 1).map(id => S.byId.get(id)).filter(Boolean);
  if (!recent.length) return [];
  const wt = new Map(), albums = new Set();
  recent.forEach((t, k) => {
    const v = 1 + k / recent.length;                        // bài càng gần đây càng quan trọng
    for (const a of artistsOf(t)) if (a !== UNKNOWN_ARTIST) wt.set(akey(a), Math.max(wt.get(akey(a)) || 0, v));
    if (t.album) albums.add(norm(t.album));
  });
  const offline = navigator.onLine === false;
  const can = t => !offline || !t.cloud || S.have.has(t.id);
  const played = new Set(S.queue.slice(Math.max(0, S.qi - 40)));
  let pool = S.tracks.filter(t => !played.has(t.id) && can(t));
  if (pool.length < n) {                                    // thư viện nhỏ: cho nghe lại, trừ vài bài gần nhất
    const last = new Set(S.queue.slice(Math.max(0, S.qi - 2), S.qi + 1));
    pool = S.tracks.filter(t => !last.has(t.id) && can(t));
  }
  const A = autoData();                                      // nghe giống (nhịp, độ sôi động…) các bài vừa nghe
  const pv = centroid(recent.filter(t => A.vecs.has(t.id)).map((t, k) => [A.vecs.get(t.id), 1 + k / recent.length]));
  const score = t => {
    let a = 0; for (const n of artistsOf(t)) a = Math.max(a, wt.get(akey(n)) || 0);
    return a * 5 + (t.album && albums.has(norm(t.album)) ? 1 : 0) + (t.liked ? 1 : 0) + Math.log1p(t.playCount || 0) * 0.4 + Math.random() * 1.5
      + (pv && A.vecs.has(t.id) ? featSim(pv, A.vecs.get(t.id)) * 2.5 : 0);
  };
  return pool.map(t => [score(t), t.id]).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
}
function maybeAutoplay() {
  if (!S.autoplay || S.repeat !== 'off' || !S.queue.length || S.qi !== S.queue.length - 1) return false;
  const ids = similarTracks();
  if (!ids.length) return false;
  if (S.autoStart < 0 || S.autoStart > S.queue.length) S.autoStart = S.queue.length;
  S.queue.push(...ids); if (S.orig) S.orig.push(...ids);
  saveState();
  return true;
}
function setAutoplay(on) {
  S.autoplay = on;
  if (!on && S.autoStart >= 0) {                            // bỏ các bài tự thêm chưa phát
    const from = Math.max(S.autoStart, S.qi + 1), gone = new Set(S.queue.slice(from));
    S.queue.splice(from);
    if (S.orig) S.orig = S.orig.filter(id => !gone.has(id) || S.queue.includes(id));
    S.autoStart = -1;
  }
  toast(on ? T('Bật tự động phát bài tương tự') : T('Tắt tự động phát'), 1400);
  saveState(); prepareNext(); updatePlayerUI();
}
const playingAuto = () => S.autoStart >= 0 && S.qi >= S.autoStart;

audio.addEventListener('loadedmetadata', () => {
  if (audio.src === silentUrl) return;
  if (S.pendingPos) { try { audio.currentTime = S.pendingPos; } catch (e) {} S.pendingPos = 0; }
  const t = cur();
  // Sửa thời lượng ước tính sai của nhạc nhập bằng nút +. Bài từ máy tính đã có thời lượng chính xác
  // (đọc bằng mutagen khi tải lên) nên giữ nguyên.
  if (t && !t.cloud && isFinite(audio.duration) && Math.abs((t.duration || 0) - audio.duration) > 2) { t.duration = audio.duration; saveTrack(t); }
});
audio.addEventListener('play', () => {
  updatePlayerUI();
  const t = cur();
  if (t && countedId !== t.id && audio.src !== silentUrl) {
    countedId = t.id; t.playCount = (t.playCount || 0) + 1; t.lastPlayed = Date.now(); saveTrack(t);
  }
});
audio.addEventListener('pause', () => { updatePlayerUI(); saveState(); });
audio.addEventListener('ended', () => {
  if (audio.src === silentUrl) return;
  if (S.sleepEnd) { S.sleepEnd = false; resumeOnReturn = false; updateTimerTxt(); audio.currentTime = 0; updatePlayerUI(); return; }
  next(true);
});
let lastSave = 0;
audio.addEventListener('timeupdate', () => {
  checkSleep();
  updateProgress();
  countListen();
  if (npVisible()) syncLyrics();
  if (Date.now() - lastSave > 5000) { lastSave = Date.now(); saveState(); }
});
audio.addEventListener('error', async () => {
  if (!audio.getAttribute('src') || audio.src === silentUrl || !curLoadedId) return;
  // Thử lại một lần: tạo lại dữ liệu (đôi khi iOS làm mất liên kết blob), hoặc với bài đang nghe trực tuyến
  // (mạng chập chờn, link tạm hết hạn) thì chuyển sang bản tải về máy.
  if (!retried) {
    retried = true;
    const id = curLoadedId, pos = audio.currentTime, seq = loadSeq;
    try {
      let blob = await dbGet('blobs', id);
      if (!blob && curStream) blob = await downloadTrack(S.byId.get(id));
      if (seq !== loadSeq || curLoadedId !== id) return;   // đã chuyển bài trong lúc chờ
      const copy = curStream ? blob : new Blob([await blob.arrayBuffer()], { type: blob.type });
      if (curUrl) URL.revokeObjectURL(curUrl);
      curUrl = URL.createObjectURL(copy); curStream = false;
      S.pendingPos = pos; audio.src = curUrl; audio.play().catch(() => {});
      return;
    } catch (e) {}
  }
  const code = audio.error ? audio.error.code : 0;
  const why = { 2: T('lỗi mạng'), 3: T('file bị hỏng'), 4: T('định dạng iPhone không hỗ trợ') }[code] || T('không rõ lý do');
  toast(T('Không phát được bài này ({0}, mã {1}), chuyển bài tiếp', why, code), 4000); setTimeout(() => next(true), 800);
});

async function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const t = cur(); if (!t) return;
  const art = await artUrl(t.id);
  if (cur() !== t) return; // đã chuyển sang bài khác trong lúc chờ
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: shown(t.title), artist: shown(t.artist), album: t.album || '',
      artwork: art ? [{ src: art, sizes: '512x512' }] : [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
  } catch (e) {}
  setMediaHandlers();
}
/* Nút trên màn hình khóa: ⏮ bài trước · ⏯ phát/tạm dừng · ⏭ bài sau.
   iOS hiện nút tua ±10 giây khi không thấy nút chuyển bài, và có lúc tự xóa các nút đã đăng ký mỗi khi
   thẻ <audio> đổi nguồn phát. Vì vậy đăng ký lại sau mỗi lần đổi bài / bắt đầu phát, và không đăng ký tua ±10 giây. */
function setMediaHandlers() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession, set = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
  set('seekbackward', null); set('seekforward', null);
  set('play', () => togglePlay()); set('pause', () => { resumeOnReturn = false; audio.pause(); });
  set('stop', null);
  set('previoustrack', () => prev()); set('nexttrack', () => next(false));
  set('seekto', d => { if (d.seekTime != null) audio.currentTime = d.seekTime; });
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  setMediaHandlers();
  audio.addEventListener('loadedmetadata', setMediaHandlers);
  audio.addEventListener('play', () => { if (audio.src !== silentUrl) { ms.playbackState = 'playing'; setMediaHandlers(); } });
  audio.addEventListener('pause', () => { ms.playbackState = 'paused'; });
}

/* ---------------- giao diện trình phát ---------------- */
/* Thanh kéo tự vẽ bằng thẻ div (thanh thời lượng, âm lượng). Không dùng <input type=range> vì Safari trên iPhone
   không vẽ phần đã chạy của thanh. Chạm / bấm vào bất kỳ đâu trên thanh để tua, kéo để tua liên tục; có phím mũi tên. */
function makeSlider(el, { input = () => {}, commit = () => {}, step = 0.05, label = f => Math.round(f * 100) + '%' } = {}) {
  el.innerHTML = '<div class="fill"></div><div class="knob"></div>';
  el.setAttribute('role', 'slider'); el.tabIndex = 0;
  el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100');
  let drag = false, val = 0;
  const show = f => { val = f; el.style.setProperty('--p', f * 100 + '%'); el.setAttribute('aria-valuenow', Math.round(f * 100)); el.setAttribute('aria-valuetext', label(f)); };
  const at = e => { const r = el.getBoundingClientRect(); return r.width ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0; };
  el.addEventListener('pointerdown', e => {
    if (e.button) return;
    drag = true; el.classList.add('drag'); try { el.setPointerCapture(e.pointerId); } catch (er) {}
    const f = at(e); show(f); input(f); e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener('pointermove', e => { if (!drag) return; const f = at(e); show(f); input(f); });
  const end = e => { if (!drag) return; drag = false; el.classList.remove('drag'); const f = e.type === 'pointercancel' ? val : at(e); show(f); commit(f); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', e => e.stopPropagation());
  el.addEventListener('keydown', e => {
    const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, Home: -1, End: 1 }[e.key];
    if (d == null) return;
    e.preventDefault(); e.stopPropagation();
    const f = Math.min(1, Math.max(0, val + d)); show(f); input(f); commit(f);
  });
  show(0);
  return { set(f) { if (!drag) show(f); }, get dragging() { return drag; }, el };
}
const durNow = () => audio.duration || (cur() || {}).duration || 0;
function seekTo(f) {
  if (S.needsLoad) { S.pendingPos = f * ((cur() || {}).duration || 0); updateProgress(); return; }
  const d = audio.duration || 0; if (d) audio.currentTime = f * d;
}
const seekLabel = f => fmt(f * durNow()) + ' / ' + fmt(durNow());
const seekers = [['#seek', '#tCur'], ['#dSeek', '#dCur']].map(([s, c]) => makeSlider($(s), {
  step: 0.02, label: seekLabel,
  input: f => { $(c).textContent = fmt(f * durNow()); },
  commit: f => seekTo(f),
}));

/* Âm lượng (máy tính, Android). iPhone/iPad không cho web đổi âm lượng (chỉnh bằng nút cạnh máy) nên ẩn thanh này. */
const volOK = (() => { try { const a = document.createElement('audio'); a.volume = 0.5; return Math.abs(a.volume - 0.5) < 0.01; } catch (e) { return false; } })();
document.documentElement.classList.toggle('novol', !volOK);
const VOL = { v: 1, muted: false };
try { const st = JSON.parse(localStorage.getItem('gd_vol') || 'null'); if (st) { VOL.v = Math.min(1, Math.max(0, +st.v || 0)); VOL.muted = !!st.muted; } } catch (e) {}
function applyVol(save) {
  const v = VOL.muted ? 0 : VOL.v;
  if (volOK) audio.volume = v * v;                     // tai người nghe theo thang log: kéo nửa thanh ≈ nhỏ đi rõ rệt
  vols.forEach(s => s.set(v));
  const icon = ic(v === 0 ? 'volx' : v < 0.5 ? 'vol1' : 'vol');
  document.querySelectorAll('.mute').forEach(b => { b.innerHTML = icon; b.setAttribute('aria-label', v === 0 ? T('Bật tiếng') : T('Tắt tiếng')); });
  if (save) try { localStorage.setItem('gd_vol', JSON.stringify(VOL)); } catch (e) {}
}
const vols = ['#dVol', '#pVol'].map(s => makeSlider($(s), {
  input: f => { VOL.v = f; VOL.muted = false; applyVol(false); },
  commit: f => { VOL.muted = f === 0; VOL.v = VOL.muted ? 0.5 : f; applyVol(true); },   // kéo về 0 = tắt tiếng, bật lại ở mức 50%
}));
function toggleMute() { if (!VOL.muted && VOL.v === 0) VOL.v = 0.5; VOL.muted = !VOL.muted; applyVol(true); }
document.querySelectorAll('.mute').forEach(b => { b.onclick = e => { e.stopPropagation(); toggleMute(); }; });
applyVol(false);

/* Chọn loa / tai nghe: AirPlay (Safari, iPhone: bảng chọn có cả tai nghe Bluetooth), chọn thiết bị âm thanh (Firefox),
   Chromecast (Chrome Android). Trình duyệt khác không cho web chọn loa: hướng dẫn chọn trong cài đặt của máy. */
function pickOutput() {
  if (typeof audio.webkitShowPlaybackTargetPicker === 'function') { try { audio.webkitShowPlaybackTargetPicker(); return; } catch (e) {} }
  const md = navigator.mediaDevices;
  if (md && typeof md.selectAudioOutput === 'function' && typeof audio.setSinkId === 'function') {
    md.selectAudioOutput().then(d => audio.setSinkId(d.deviceId).then(() => toast(T('Đang phát qua ') + (d.label || T('thiết bị đã chọn')))))
      .catch(e => { if (e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') outputHelp(); });
    return;
  }
  if (/Android/i.test(navigator.userAgent) && audio.remote && typeof audio.remote.prompt === 'function') {
    audio.remote.prompt().catch(e => { if (!e || e.name !== 'AbortError') outputHelp(); });
    return;
  }
  outputHelp();
}
function outputHelp() {
  const mac = /Mac/.test(navigator.platform || navigator.userAgent), android = /Android/i.test(navigator.userAgent);
  const how = android ? T('Vuốt thanh thông báo xuống → chạm vào khung đang phát nhạc → chọn loa hoặc tai nghe Bluetooth.')
    : mac ? T('Bấm biểu tượng Âm thanh (hoặc Trung tâm điều khiển) trên thanh menu → chọn loa, tai nghe Bluetooth hoặc AirPlay.')
    : T('Bấm biểu tượng loa ở góc phải thanh tác vụ Windows → bấm mũi tên cạnh thanh âm lượng → chọn loa hoặc tai nghe Bluetooth.');
  sheet([], `<div class="title">${T('Chọn loa / tai nghe')}</div><p>${T('Trình duyệt này không cho trang web tự chọn thiết bị phát. {0}', esc(how))}</p>
    <p>${T('Mở app bằng')} <b>Safari</b> ${T('(iPhone, iPad, Mac) để chọn AirPlay và tai nghe Bluetooth ngay trong app.')}</p>`);
}
document.querySelectorAll('.cast').forEach(b => { b.onclick = e => { e.stopPropagation(); pickOutput(); }; });
if (window.WebKitPlaybackTargetAvailabilityEvent) {
  audio.addEventListener('webkitplaybacktargetavailabilitychanged', e => {
    document.querySelectorAll('.cast').forEach(b => b.classList.toggle('avail', e.availability === 'available'));
  });
}

function updateProgress() {
  const t = cur();
  const real = !S.needsLoad && audio.src !== silentUrl && !!audio.getAttribute('src');
  const d = (real && isFinite(audio.duration) && audio.duration) || (t && t.duration) || 0;
  const c = real ? audio.currentTime : S.pendingPos;
  const p = d ? Math.min(1, c / d) : 0;
  $('#miniProg').style.width = p * 100 + '%';
  seekers.forEach((sk, k) => { if (!sk.dragging) { sk.set(p); $(k ? '#dCur' : '#tCur').textContent = fmt(c); } });
  $('#tDur').textContent = $('#dDur').textContent = fmt(d);
  if (real && 'mediaSession' in navigator && navigator.mediaSession.setPositionState && d && isFinite(audio.duration)) {
    try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: 1 }); } catch (e) {}
  }
}
function updatePlayerUI() {
  const t = cur();
  $('#mini').classList.toggle('hidden', !t);
  $('#app').classList.toggle('hasnp', !!t);
  if (!t) { closePlayer(); return; }
  const playing = !audio.paused && audio.src !== silentUrl;
  $('#miniArt').outerHTML = coverHTML(t, 'sm').replace('class="cover', 'id="miniArt" class="cover');
  $('#miniTitle').textContent = shown(t.title); $('#miniArtist').textContent = shown(t.artist);
  $('#miniPlay').innerHTML = ic(playing ? 'pause' : 'play');
  $('#miniLike').innerHTML = ic(t.liked ? 'heartf' : 'heart'); $('#miniLike').classList.toggle('on', !!t.liked);
  $('#plArt').outerHTML = coverHTML(t, 'xl').replace('class="cover', 'id="plArt" class="cover');
  if (npShown !== t.id) {                                   // thanh Đang phát: chỉ vẽ lại ảnh khi đổi bài
    npShown = t.id;
    $('#npArt').outerHTML = coverHTML(t, 'xl').replace('class="cover', 'id="npArt" class="cover');
    const el = $('#npArt'); if (el.dataset.art) fillArt(el);
  }
  $('#npTitle').textContent = $('#npTopT').textContent = shown(t.title); $('#npArtist').textContent = shown(t.artist);
  $('#npLike').innerHTML = ic(t.liked ? 'heartf' : 'heart'); $('#npLike').classList.toggle('on', !!t.liked);
  $('#npLike').setAttribute('aria-label', t.liked ? T('Bỏ thích') : T('Thích (thêm vào Bài hát đã thích)'));
  ['#miniArt', '#plArt'].forEach(s => { const el = $(s); if (el.dataset.art) fillArt(el); });
  $('#plTitle').textContent = shown(t.title); $('#plArtist').textContent = shown(t.artist);
  $('#plFrom').textContent = playingAuto() ? T('Tự động phát · bài tương tự') : S.from || t.album || T('Thư viện');
  $('#plLike').innerHTML = ic(t.liked ? 'heartf' : 'heart'); $('#plLike').classList.toggle('on', !!t.liked);
  $('#bPlay').innerHTML = $('#dPlay').innerHTML = ic(playing ? 'pause' : 'play');
  ['#bPlay', '#dPlay', '#miniPlay'].forEach(b => $(b).setAttribute('aria-label', playing ? T('Tạm dừng') : T('Phát')));
  ['#bShuf', '#dShuf'].forEach(b => $(b).classList.toggle('on', S.shuffle));
  ['#bRep', '#dRep'].forEach(b => { $(b).innerHTML = ic(S.repeat === 'one' ? 'repeat1' : 'repeat'); $(b).classList.toggle('on', S.repeat !== 'off'); });
  tintPlayer(t);
  updateProgress();
  document.querySelectorAll('.row[data-id]').forEach(r => { const el = r.querySelector('.t'); if (el) el.classList.toggle('on', r.dataset.id === t.id); });
  // Chỉ tìm lời khi trình phát đang mở (đóng trình phát thì không gửi gì tới LRCLIB khi chuyển bài).
  ensureLyrics();
}
const player = $('#player');
/* ---------------- thanh "Đang phát" bên phải (máy tính, cửa sổ rộng từ 1100px) ----------------
   Chọn bài là thanh trượt ra từ bên phải: ảnh bìa (tối, rê chuột thì sáng lên và hiện nút thu gọn), tên bài, nút thích,
   và ô lời bài hát mang màu của ảnh bìa. Thu gọn thì còn một dải hẹp có mũi tên; bấm vào để mở lại. Nhớ lựa chọn. */
let npShown = null;
const npWide = () => matchMedia('(min-width: 1100px)').matches;
const npVisible = () => npWide() && !!cur() && !$('#app').classList.contains('npmin');
function setNpMin(on) {
  $('#app').classList.toggle('npmin', on);
  try { localStorage.setItem('gd_npmin', on ? '1' : ''); } catch (e) {}
  if (!on) { ensureLyrics(); setTimeout(() => syncLyrics(true), 280); }
}
$('#npHide').onclick = e => { e.currentTarget.blur(); setNpMin(true); };
// cuộn xuống: thanh chứa nút thu gọn / toàn màn hình dính lại ở trên và đậm màu lại
$('#np .np-scroll').addEventListener('scroll', e => $('#np').classList.toggle('scrolled', e.currentTarget.scrollTop > 8), { passive: true });
// Đang thu gọn: rê chuột thì thanh hé ra (CSS), bấm vào bất kỳ đâu trên thanh để mở hẳn.
$('#np').addEventListener('click', e => {
  if (!$('#app').classList.contains('npmin')) return;
  e.preventDefault(); e.stopPropagation(); setNpMin(false);
}, true);
$('#npLike').onclick = () => cur() && toggleLike(cur().id);
// mở trình phát toàn màn hình (trang bài hát), không bật lời
$('#npLyrFull').onclick = () => { if (!cur()) return; if (Lyrics.open) toggleLyrics(false); openPlayer(); };
$('#app').classList.toggle('npmin', localStorage.getItem('gd_npmin') === '1');
addEventListener('resize', () => { if (npVisible()) ensureLyrics(); });
function openPlayer() {
  if (!cur()) return; player.classList.add('open'); player.setAttribute('aria-hidden', 'false');
  if (Lyrics.open) { if (Lyrics.id !== cur().id) showLyrics(); else syncLyrics(true); lyricsLoop(); }
}
function closePlayer() { player.classList.remove('open'); player.setAttribute('aria-hidden', 'true'); }

$('#mini').addEventListener('click', e => {
  if (e.target.closest('#miniPlay')) return togglePlay();
  if (e.target.closest('#miniLike')) return toggleLike(cur().id);
  // Máy tính: thanh phát có đủ nút, chỉ mở trình phát to khi bấm ảnh bìa / tên bài / nút phóng to.
  if (isDesk() && !e.target.closest('#miniArt, .mini-l .meta, #dFull')) return;
  openPlayer();
});
$('#dPlay').onclick = togglePlay;
$('#dNext').onclick = () => next(false);
$('#dPrev').onclick = () => prev();
$('#dShuf').onclick = () => setShuffle(!S.shuffle);
$('#dRep').onclick = () => cycleRepeat();
$('#dQueue').onclick = () => showQueue();
$('#dLyr').onclick = () => { if (!player.classList.contains('open')) { openPlayer(); if (!Lyrics.open) toggleLyrics(true); } else toggleLyrics(); };
$('#plClose').onclick = closePlayer;
$('#plMore').onclick = () => cur() && trackMenu(cur().id);
$('#plLike').onclick = () => cur() && toggleLike(cur().id);
$('#bPlay').onclick = togglePlay;
$('#bNext').onclick = () => next(false);
$('#bPrev').onclick = prev;
$('#bShuf').onclick = () => setShuffle(!S.shuffle);
$('#bRep').onclick = cycleRepeat;
$('#bQueue').onclick = showQueue;
$('#bLyr').onclick = () => toggleLyrics();
$('#bTimer').onclick = timerMenu;
// vuốt xuống để đóng trình phát
(() => {
  let y0 = null;
  const grab = $('#plGrab'), art = $('.pl-art-wrap');
  [grab, art].forEach(el => {
    el.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchmove', e => { if (y0 == null) return; const dy = e.touches[0].clientY - y0;
      if (dy > 0) { player.style.transition = 'none'; player.style.transform = `translateY(${dy}px)`; } }, { passive: true });
    el.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null;
      player.style.transition = ''; player.style.transform = ''; if (dy > 110) closePlayer(); });
  });
})();

function showQueue() {
  const keep = overlay.querySelector('.sheet.queue');
  const scroll = keep ? keep.scrollTop : 0;
  const A = S.autoStart > S.qi ? S.autoStart : S.autoStart >= 0 && S.qi >= S.autoStart ? S.qi + 1 : S.queue.length;
  const row = i => {
    const t = S.byId.get(S.queue[i]); if (!t) return '';
    const now = i === S.qi;
    return `<div class="qrow ${now ? 'now' : ''}" data-qi="${i}">${coverHTML(t, 'sm')}<div class="meta"><div class="t ${now ? 'on' : ''}">${esc(shown(t.title))}</div>` +
      `<div class="s">${esc(shown(t.artist))}</div></div>${now ? '' : `<button class="icbtn rm" data-rm="${i}" aria-label="${T('Bỏ khỏi danh sách chờ')}">${ic('x')}</button>` +
      `<span class="handle" aria-label="${T('Kéo để đổi thứ tự')}">${ic('drag')}</span>`}</div>`;
  };
  const upto = Math.min(S.queue.length, S.qi + 200), manual = [], auto = [];
  for (let i = S.qi + 1; i < upto; i++) (i >= A && S.autoStart >= 0 ? auto : manual).push(i);
  let html = `<div class="sheet queue"><div class="grab"></div><div class="title">${T('Danh sách chờ')}</div>`;
  if (S.qi >= 0) html += `<div class="qh">${T('Đang phát')}</div>` + row(S.qi);
  html += `<div class="qlist">`;
  if (manual.length) html += `<div class="qh">${T('Tiếp theo{0}', S.from && !playingAuto() ? ' · ' + esc(S.from) : '')}</div>` + manual.map(row).join('');
  if (auto.length) html += `<div class="qh">${T('Tự động phát · bài tương tự')}</div>` + auto.map(row).join('');
  html += `</div>`;
  if (!manual.length && !auto.length) html += T('<p>Không còn bài nào tiếp theo.</p>');
  html += `<button class="it toggle" data-auto><span>${T('Tự động phát')}<small>${T('Hết danh sách thì phát tiếp bài tương tự')}</small></span>` +
    `<span class="sw ${S.autoplay ? 'on' : ''}" role="switch" aria-checked="${S.autoplay}"></span></button></div>`;
  openOverlay(html);
  const sh = overlay.querySelector('.sheet'); sh.scrollTop = scroll;
  sortable(sh.querySelector('.qlist'), '.qrow', (f, t) => {
    const items = [...sh.querySelectorAll('.qlist .qrow')].map(x => +x.dataset.qi);
    moveInQueue(items[f], items[t]); showQueue();
  });
  sh.addEventListener('click', e => {
    if (e.target.closest('.handle')) return;
    if (e.target.closest('[data-auto]')) { setAutoplay(!S.autoplay); showQueue(); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) { removeFromQueue(+rm.dataset.rm); showQueue(); return; }
    const r = e.target.closest('[data-qi]');
    if (r && +r.dataset.qi !== S.qi) { S.qi = +r.dataset.qi; closeOverlay(); loadTrack(true); }
  });
}
function removeFromQueue(i) {
  if (i <= S.qi || i >= S.queue.length) return;
  const [id] = S.queue.splice(i, 1);
  if (S.orig) { const k = S.orig.indexOf(id); if (k >= 0) S.orig.splice(k, 1); }
  if (i < S.autoStart) S.autoStart--;
  if (S.autoStart >= S.queue.length) S.autoStart = -1;
  saveState(); prepareNext();
}
// Chuyển bài ở vị trí f tới vị trí t (vị trí sau khi chuyển) trong phần chưa phát của danh sách chờ.
function moveInQueue(f, t) {
  if (f === t || f <= S.qi || t <= S.qi || f >= S.queue.length || t >= S.queue.length) return;
  const [id] = S.queue.splice(f, 1); S.queue.splice(t, 0, id);
  const A = S.autoStart;
  if (A >= 0) { if (f < A && t >= A) S.autoStart--; else if (f >= A && t < A) S.autoStart++; }
  if (S.autoStart >= S.queue.length) S.autoStart = -1;      // không còn bài tự động phát nào
  saveState(); prepareNext();
}

/* ---------------- kéo thả để sắp xếp ----------------
   Giữ biểu tượng ≡ rồi kéo lên / xuống (chuột, ngón tay, bút: Pointer Events). Kéo gần mép thì tự cuộn.
   onDrop(từ, tới): vị trí trong danh sách các mục, "tới" là vị trí sau khi thả. */
function scrollParent(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return document.scrollingElement || document.documentElement;
}
function sortable(list, itemSel, onDrop) {
  if (!list) return;
  list.addEventListener('pointerdown', e => {
    const h = e.target.closest('.handle');
    if (!h || !list.contains(h) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = h.closest(itemSel); if (!el) return;
    e.preventDefault();
    const items = [...list.querySelectorAll(itemSel)], from = items.indexOf(el);
    const sc = scrollParent(list), s0 = sc.scrollTop, H = el.offsetHeight;
    const mids = items.map(x => { const r = x.getBoundingClientRect(); return r.top + r.height / 2 + s0; });
    let to = from, y = e.clientY, raf = 0;
    el.classList.add('dragging'); list.classList.add('sorting');
    const place = () => {
      const dy = y - e.clientY + (sc.scrollTop - s0);
      el.style.transform = `translateY(${dy}px)`;
      const c = mids[from] + dy;
      to = 0; for (let i = 0; i < items.length; i++) if (i !== from && mids[i] < c) to++;
      items.forEach((x, i) => {
        if (i === from) return;
        const j = i < from ? i : i - 1;
        x.style.transform = i < from && j >= to ? `translateY(${H}px)` : i > from && j < to ? `translateY(${-H}px)` : '';
      });
    };
    const edge = () => {
      const r = sc.getBoundingClientRect(), v = y < r.top + 56 ? -10 : y > r.bottom - 56 ? 10 : 0;
      if (v) { const b = sc.scrollTop; sc.scrollTop += v; if (sc.scrollTop !== b) place(); }
      raf = requestAnimationFrame(edge);
    };
    const move = ev => { if (ev.pointerId === e.pointerId) { y = ev.clientY; place(); } };
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      items.forEach(x => { x.style.transform = ''; }); el.classList.remove('dragging'); list.classList.remove('sorting');
      if (ev.type === 'pointerup' && to !== from) onDrop(from, to);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    raf = requestAnimationFrame(edge);
  });
}

function timerMenu() {
  const setT = min => {
    clearTimeout(S.sleepTimer); S.sleepEnd = false; S.sleepAt = 0;
    if (min === 'end') { S.sleepEnd = true; toast(T('Sẽ dừng khi hết bài này')); }
    else if (min) { S.sleepAt = Date.now() + min * 60000;
      S.sleepTimer = setTimeout(checkSleep, min * 60000);
      toast(T('Sẽ dừng phát sau {0} phút', min)); }
    else toast(T('Đã tắt hẹn giờ'));
    updateTimerTxt();
  };
  sheet([15, 30, 45, 60].map(m => ({ label: `${m} phút`, fn: () => setT(m) }))
    .concat([{ label: 'Khi hết bài này', fn: () => setT('end') }, { label: 'Tắt hẹn giờ', fn: () => setT(0) }]),
    T('<div class="title">Hẹn giờ tắt nhạc</div>'));
}
/* Khi app chạy nền, iOS có thể trì hoãn setTimeout. Vì vậy ngoài bộ đếm giờ, ta còn
   so với giờ hẹn (S.sleepAt) mỗi khi nhạc đang chạy (timeupdate) và khi mở lại app. */
function checkSleep() {
  if (!S.sleepAt || Date.now() < S.sleepAt) return;
  S.sleepAt = 0; clearTimeout(S.sleepTimer);
  resumeOnReturn = false;
  if (!audio.paused) { audio.pause(); toast(T('Đã dừng theo hẹn giờ')); }
  updateTimerTxt();
}
function updateTimerTxt() {
  checkSleep();
  const el = $('#timerTxt');
  if (S.sleepEnd) el.textContent = T('Dừng khi hết bài');
  else if (S.sleepAt > Date.now()) el.textContent = T('Dừng sau ') + Math.ceil((S.sleepAt - Date.now()) / 60000) + T(' phút');
  else el.textContent = '';
  $('#bTimer').classList.toggle('on', !!el.textContent);
}
setInterval(updateTimerTxt, 20000);

/* ---------------- lời bài hát (LRCLIB) ----------------
   Lấy từ lrclib.net (miễn phí, không cần tài khoản), CHỈ khi bạn mở phần lời: gửi đi tên bài, nghệ sĩ (không gửi
   gì khác, không cookie). Lời đã tải được lưu trên máy (kho "lyrics") để lần sau xem offline;
   không tìm thấy thì 3 ngày sau mới tìm lại (hoặc bấm "Tìm lại"). */
const Lyrics = { api: 'https://lrclib.net/api', open: false, id: null, lines: null, idx: -1, holdUntil: 0, raf: 0 };
const LYR_MAX = 200000;
async function fetchJSON(url, ms = 12000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(T('máy chủ lời bài hát lỗi ') + r.status);
    const txt = await r.text();
    if (txt.length > 5e6) throw new Error(T('dữ liệu quá lớn'));
    return JSON.parse(txt);
  } catch (e) { throw new Error(e.name === 'AbortError' ? T('hết thời gian chờ') : e.message || T('lỗi mạng')); }
  finally { clearTimeout(tm); }
}
async function findLyrics(t) {
  const arts = artistsOf(t).filter(a => a !== UNKNOWN_ARTIST);
  const want = { title: t.title, artists: arts, duration: t.duration };
  const tries = arts.length ? [{ track_name: t.title, artist_name: arts[0] }, { q: t.title + ' ' + arts[0] }] : [{ track_name: t.title }];
  for (const q of tries) {
    const best = bestLyrics(await fetchJSON(`${Lyrics.api}/search?${new URLSearchParams(q)}`), want);
    if (best) return best;
  }
  return null;
}
async function getLyrics(t, force, cacheOnly) {
  if (!force) {
    const c = await dbGet('lyrics', t.id);
    if (c && (c.found || Date.now() - c.at < 3 * 86400000)) return c;
    if (cacheOnly) return null;
  }
  const b = await findLyrics(t);
  const str = v => typeof v === 'string' ? v.slice(0, LYR_MAX) : '';
  const rec = b ? { found: true, at: Date.now(), synced: str(b.syncedLyrics), plain: str(b.plainLyrics), instrumental: !!b.instrumental }
    : { found: false, at: Date.now() };
  if (S.byId.get(t.id) === t) await dbPut('lyrics', rec, t.id);
  return rec;
}
function toggleLyrics(on = !Lyrics.open) {
  Lyrics.open = on;
  player.classList.toggle('lyr', on); $('#bLyr').classList.toggle('on', on);
  if (on) { if (Lyrics.id !== (cur() || {}).id || !Lyrics.html) showLyrics(); else syncLyrics(true); lyricsLoop(); }
}
/* Lời hiện ở 2 nơi: trình phát to (#lyr) và thanh Đang phát bên phải trên máy tính (#npLyr). Thanh bên phải chỉ tự tìm lời
   trên LRCLIB sau khi bạn bấm "Hiện lời bài hát" một lần (gd_npLyr); trước đó chỉ hiện lời đã lưu trên máy. */
const lyrBoxes = () => [$('#lyr'), $('#npLyr')];
const npLyrOn = () => localStorage.getItem('gd_npLyr') === '1';
const lyrShown = box => box.id === 'lyr' ? Lyrics.open && player.classList.contains('open') : npVisible();
async function showLyrics(force, { cacheOnly = false } = {}) {
  const t = cur();
  if (!t) return;
  Lyrics.id = t.id; Lyrics.lines = null; Lyrics.idx = -1; Lyrics.holdUntil = 0; Lyrics.html = '';
  const msg = (m, retry) => `<div class="lmsg"><p>${esc(m)}</p>${retry ? `<button class="btn" data-lyr="retry">${T('{0} Tìm lại', ic('sync'))}</button>` : ''}</div>`;
  const put = (h, keep) => { if (Lyrics.id !== t.id) return; if (keep) Lyrics.html = h; lyrBoxes().forEach(b => { b.innerHTML = h; b.scrollTop = 0; }); };
  put(msg(cacheOnly ? '' : T('Đang tìm lời bài hát…')));
  let rec;
  try { rec = await getLyrics(t, force, cacheOnly); }
  catch (e) { put(msg(T('Không tải được lời bài hát ({0}). Lần đầu xem lời cần có mạng.', e.message), true)); return; }
  if (Lyrics.id !== t.id) return;                          // đã chuyển bài
  if (!rec) {                                              // thanh bên phải, chưa bật tự tìm lời, máy chưa lưu lời bài này
    put(`<div class="lmsg"><button class="btn" data-lyr="enable">${T('{0} Hiện lời bài hát', ic('lyrics'))}</button>
      <small>${T('Lời được tìm trên LRCLIB, chỉ gửi đi tên bài và nghệ sĩ.')}</small></div>`);
    Lyrics.id = null; return;
  }
  const lines = rec.synced ? parseLRC(rec.synced) : [];
  const src = T('<p class="lsrc">Lời bài hát: LRCLIB</p>');
  if (lines.length) {
    Lyrics.lines = lines;
    put(lines.map((x, i) => `<p class="ln" data-li="${i}">${esc(x.l) || '♪'}</p>`).join('') + src, true);
    syncLyrics(true);
  } else if (rec.plain) {
    put(T('<p class="lnote">Lời chưa có mốc thời gian</p>') +
      rec.plain.split(/\r?\n/).map(l => `<p class="ln plain">${esc(l.trim()) || '&nbsp;'}</p>`).join('') + src, true);
  } else put(msg(rec.instrumental ? T('Bài này là nhạc không lời.') : T('Chưa tìm thấy lời cho bài này.'), !rec.instrumental), true);
}
// Cần lời của bài đang phát ở đâu đó (trình phát to đang mở phần lời, hoặc thanh bên phải đang hiện) mà chưa có: tìm.
function ensureLyrics() {
  const t = cur(); if (!t || Lyrics.id === t.id) return;
  if (Lyrics.open && player.classList.contains('open')) showLyrics();
  else if (npVisible()) showLyrics(false, { cacheOnly: !npLyrOn() });
}
// Tô sáng dòng đang hát và cuộn tới đó (trừ khi bạn vừa tự cuộn xem lời).
function syncLyrics(jump) {
  const t = cur();
  if (!Lyrics.lines || !t || Lyrics.id !== t.id) return;
  const real = !S.needsLoad && audio.src !== silentUrl && !!audio.getAttribute('src');
  const i = lyricIndex(Lyrics.lines, real ? audio.currentTime : S.pendingPos);
  if (i === Lyrics.idx && !jump) return;
  const prevI = Lyrics.idx;
  Lyrics.idx = i;
  for (const box of lyrBoxes()) {
    box.querySelectorAll('.ln').forEach((el, k) => { el.classList.toggle('on', k === i); el.classList.toggle('past', k < i); });
    if (!lyrShown(box) || (!jump && Date.now() < Lyrics.holdUntil)) continue;
    const el = box.querySelector(`.ln[data-li="${Math.max(0, i)}"]`);
    // vị trí dòng tính trong chính ô lời (không dùng offsetTop: ô lời ở thanh bên phải nằm dưới ảnh bìa, offsetTop cộng cả ảnh)
    const y = el && el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (el) box.scrollTo({ top: Math.max(0, y - box.clientHeight * 0.35), behavior: jump || Math.abs(i - prevI) > 3 ? 'auto' : 'smooth' });
  }
}
function lyricsLoop() {
  if (Lyrics.raf) return;
  const step = () => {
    if (!Lyrics.open || !player.classList.contains('open')) { Lyrics.raf = 0; return; }
    syncLyrics(); Lyrics.raf = requestAnimationFrame(step);
  };
  Lyrics.raf = requestAnimationFrame(step);
}
lyrBoxes().forEach(box => {
  const hold = () => { Lyrics.holdUntil = Date.now() + 3500; };
  box.addEventListener('wheel', hold, { passive: true });
  box.addEventListener('touchmove', hold, { passive: true });
  box.addEventListener('click', e => {
    if (e.target.closest('[data-lyr="retry"]')) { showLyrics(true); return; }
    if (e.target.closest('[data-lyr="enable"]')) { localStorage.setItem('gd_npLyr', '1'); showLyrics(); return; }
    const ln = e.target.closest('.ln[data-li]');
    if (!ln || !Lyrics.lines) return;
    const t = Lyrics.lines[+ln.dataset.li].t;               // chạm một dòng: tua tới dòng đó
    Lyrics.holdUntil = 0;
    if (S.needsLoad) { S.pendingPos = t; loadTrack(true, t); return; }
    audio.currentTime = t; if (audio.paused) audio.play().catch(() => {});
    syncLyrics(true);
  });
});

/* ---------------- thời gian nghe theo ngày (biểu đồ ở Hồ sơ) ----------------
   Cộng dồn số giây nhạc thật sự phát (không tính lúc tua, tạm dừng) vào từng ngày, lưu trên máy (gd_listen).
   Lần đầu có tính năng này: ước tính các ngày trước từ lần nghe gần nhất của mỗi bài (gd_listen_from = ngày bắt đầu ghi). */
/* Đồng bộ giữa các máy (bảng listening trên Supabase): mỗi máy có một mã ngẫu nhiên (gd_dev) và chỉ ghi dòng của chính nó,
   nên các máy không ghi đè số liệu của nhau. Số liệu của các máy khác (gd_listen_others) được lấy về khi đồng bộ;
   biểu đồ cộng tất cả lại. Gửi lên khi đồng bộ, khi rời app và mỗi 10 phút lúc đang nghe. */
const Listen = { log: {}, others: {}, last: null, dirty: 0, ver: 0, pushedAt: 0 };
const LOG_DAY = /^\d{4}-\d{2}-\d{2}$/, DEV_ID = /^[0-9a-z]{8,32}$/;
function cleanLog(o) {                                     // chỉ nhận { 'YYYY-MM-DD': số giây hợp lý }, tối đa 1000 ngày
  const out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const k of Object.keys(o).filter(k => LOG_DAY.test(k)).sort().slice(-1000)) {
    const v = +o[k]; if (isFinite(v) && v > 0) out[k] = Math.min(86400, Math.round(v));
  }
  return out;
}
try { Listen.log = JSON.parse(localStorage.getItem('gd_listen') || '{}') || {}; } catch (e) { Listen.log = {}; }
// số liệu có từ trước khi có đồng bộ (chưa từng gửi): đánh dấu để lần đăng nhập tới gửi lên
if (localStorage.getItem('gd_listen_dirty') === null && Object.keys(Listen.log).length) try { localStorage.setItem('gd_listen_dirty', '1'); } catch (e) {}
try { const o = JSON.parse(localStorage.getItem('gd_listen_others') || '{}') || {};
  for (const d of Object.keys(o)) if (DEV_ID.test(d)) Listen.others[d] = cleanLog(o[d]); } catch (e) {}
const DEVICE = (() => {
  let d = localStorage.getItem('gd_dev');
  if (!DEV_ID.test(d || '')) {
    d = Array.from(crypto.getRandomValues(new Uint8Array(14)), b => (b % 36).toString(36)).join('');
    try { localStorage.setItem('gd_dev', d); } catch (e) {}
  }
  return d;
})();
function listenAll() {                                     // máy này + các máy khác của tài khoản
  const all = { ...Listen.log };
  for (const log of Object.values(Listen.others)) for (const [k, v] of Object.entries(log)) all[k] = (all[k] || 0) + v;
  return all;
}
function saveListen() {
  const cut = ymd(new Date(Date.now() - 800 * DAY));
  for (const k of Object.keys(Listen.log)) if (k < cut || !(Listen.log[k] > 0)) delete Listen.log[k];
  try { localStorage.setItem('gd_listen', JSON.stringify(Listen.log)); localStorage.setItem('gd_listen_dirty', '1'); } catch (e) {}
  Listen.dirty = 0; Listen.ver++;
  if (Cloud.loggedIn && Date.now() - Listen.pushedAt > 10 * 60000) pushListening().catch(() => {});
}
async function pushListening() {
  if (!Cloud.ready || !Cloud.loggedIn || localStorage.getItem('gd_listen_dirty') !== '1') return;
  const ver = Listen.ver; Listen.pushedAt = Date.now();
  try { await Cloud.saveListening(DEVICE, cleanLog(Listen.log)); }
  catch (e) {
    if (!Cloud.features.listening) return;                 // chưa chạy lại setup.sql: giữ trên máy, lần sau gửi
    if (e.status === 0 || e.status === 401) throw e;
    console.warn('saveListening', e); return;
  }
  if (Listen.ver === ver) localStorage.setItem('gd_listen_dirty', '0');
}
// Lấy số liệu của các máy khác. Trả về true nếu có thay đổi.
async function pullListening() {
  let rows;
  try { rows = await Cloud.listListening(); }
  catch (e) { if (!Cloud.features.listening) return false; throw e; }
  const others = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r.device !== 'string' || !DEV_ID.test(r.device) || r.device === DEVICE) continue;
    const log = cleanLog(r.log); if (Object.keys(log).length) others[r.device] = log;
  }
  const changed = JSON.stringify(others) !== JSON.stringify(Listen.others);
  Listen.others = others;
  try { localStorage.setItem('gd_listen_others', JSON.stringify(others)); } catch (e) {}
  return changed;
}
// đăng xuất: bỏ số liệu của các máy khác; số của máy này giữ lại và gửi lên tài khoản đăng nhập lần sau
function forgetListenOthers() {
  Listen.others = {}; localStorage.removeItem('gd_listen_others');
  if (Object.keys(Listen.log).length) try { localStorage.setItem('gd_listen_dirty', '1'); } catch (e) {}
}
function countListen() {
  const ct = audio.currentTime;
  if (!audio.paused && audio.src !== silentUrl && !S.needsLoad && Listen.last != null) {
    const d = ct - Listen.last;
    if (d > 0 && d < 2.5) { const k = ymd(new Date()); Listen.log[k] = (Listen.log[k] || 0) + d; if ((Listen.dirty += d) > 20) saveListen(); }
  }
  Listen.last = ct;
}
['seeking', 'pause', 'emptied', 'loadstart'].forEach(ev => audio.addEventListener(ev, () => { Listen.last = null; }));
addEventListener('pagehide', () => { if (Listen.dirty) saveListen(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (Listen.dirty) saveListen();
  if (Cloud.loggedIn && Date.now() - Listen.pushedAt > 60000) pushListening().catch(() => {});   // rời app: gửi số liệu mới
});
function backfillListen() {
  if (localStorage.getItem('gd_listen_from')) return;
  for (const t of S.tracks) if (t.lastPlayed && t.duration) {
    const k = ymd(new Date(t.lastPlayed)); Listen.log[k] = (Listen.log[k] || 0) + Math.min(t.duration, 3600);
  }
  try { localStorage.setItem('gd_listen_from', ymd(new Date())); } catch (e) {}
  saveListen();
}

/* ---------------- lưu / khôi phục trạng thái ---------------- */
function saveState() {
  try {
    localStorage.setItem('gd_state', JSON.stringify({ queue: S.queue, orig: S.orig, qi: S.qi, shuffle: S.shuffle,
      repeat: S.repeat, from: S.from, pos: S.needsLoad ? S.pendingPos : (audio.currentTime || 0), sort: S.sort,
      autoplay: S.autoplay, autoId: S.autoStart >= 0 ? S.queue[S.autoStart] || null : null }));
  } catch (e) {}
}
function restoreState() {
  try {
    const st = JSON.parse(localStorage.getItem('gd_state') || 'null'); if (!st) return;
    S.shuffle = !!st.shuffle; S.repeat = st.repeat || 'off'; S.sort = st.sort || 'title'; S.from = st.from || '';
    const ok = id => S.byId.has(id);
    const curId = (st.queue || [])[st.qi];
    S.queue = (st.queue || []).filter(ok); S.orig = st.orig ? st.orig.filter(ok) : null;
    S.qi = S.queue.indexOf(curId);
    S.autoplay = st.autoplay !== false; S.autoStart = st.autoId ? S.queue.indexOf(st.autoId) : -1;
    if (S.qi >= 0) { S.needsLoad = true; S.pendingPos = st.pos || 0; }
  } catch (e) {}
}
/* iOS đôi khi tự dừng nhạc của web app khi chạy nền / khóa màn hình (lỗi của WebKit), và có lúc không cho
   phát lại từ màn hình khóa. Ghi nhớ lúc rời app nhạc có đang phát không; mở lại app mà nhạc đã bị dừng
   không phải do bạn (bấm dừng, hẹn giờ, hết danh sách) thì tự phát tiếp. */
let resumeOnReturn = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resumeOnReturn = !audio.paused && audio.src !== silentUrl;
    saveState();
    return;
  }
  updateTimerTxt();
  if (cur()) tintPlayer(cur());
  if (resumeOnReturn && cur() && audio.paused) {
    if (S.needsLoad) loadTrack(true, S.pendingPos);
    else audio.play().then(() => toast(T('Tiếp tục phát'), 1500)).catch(() => {});
  }
  resumeOnReturn = false;
});
window.addEventListener('pagehide', saveState);

/* ---------------- đồng bộ với Supabase ---------------- */
/* Bài từ máy tính (tải lên bằng tools/tai_len.py) có t.cloud = { audio, cover, sha, mime }.
   Danh sách bài và ảnh bìa được đồng bộ mỗi khi mở app; file nhạc chỉ tải về khi phát lần đầu
   (hoặc khi bấm "Tải tất cả"), sau đó nghe offline như nhạc nhập bằng nút +. */
const downloading = new Map(); // id -> Promise<Blob>: không tải trùng một bài hai lần cùng lúc

function downloadTrack(t, onProgress) {
  if (downloading.has(t.id)) return downloading.get(t.id);
  const p = (async () => {
    const sha = t.cloud.sha, path = t.cloud.audio;
    const blob = await Cloud.download(path, onProgress);
    const typed = blob.type ? blob : new Blob([blob], { type: t.cloud.mime || 'audio/mpeg' });
    // Bài có thể đã bị xóa hoặc thay file trong lúc tải: khi đó bỏ bản vừa tải.
    if (S.byId.get(t.id) === t && t.cloud && t.cloud.sha === sha && t.cloud.audio === path) {
      await dbPut('blobs', typed, t.id); S.have.add(t.id);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      markRow(t.id);
    }
    return typed;
  })();
  downloading.set(t.id, p);
  p.then(() => downloading.delete(t.id), () => downloading.delete(t.id));
  return p;
}
async function downloadOne(id) {
  const t = S.byId.get(id); if (!t || !t.cloud) return;
  try {
    await downloadTrack(t, (got, total) => toast(T('Đang tải “{0}”', t.title) + (total ? ` ${Math.floor(got / total * 100)}%` : '…'), 60000));
    toast(T('Đã tải về, nghe được khi không có mạng'));
  } catch (e) { toast(T('Không tải được: ') + e.message, 3500); }
}
async function removeDownload(id) {
  dropPrep(id);
  await dbDel('blobs', id); S.have.delete(id); markRow(id);
  toast(T('Đã xóa bản tải về. Bài vẫn còn trên mây, phát lại sẽ tự tải.'));
}
// Không tải được bài (thường do mất mạng): nhảy tới bài kế tiếp đã có trên máy.
function skipToDownloaded() {
  for (let j = S.qi + 1; j < S.queue.length; j++) {
    if (S.have.has(S.queue[j])) { S.qi = j; loadTrack(true); return; }
  }
  updatePlayerUI();
}
// Cập nhật dấu ☁ (chưa tải về) trên các dòng đang hiện, không cần dựng lại cả trang.
function markRow(id) {
  document.querySelectorAll(`.row[data-id="${CSS.escape(id)}"] .cl`).forEach(el => el.classList.toggle('hidden', S.have.has(id)));
}

async function fetchCovers(list) {
  let i = 0;
  const worker = async () => {
    while (i < list.length) {
      const t = list[i++];
      try {
        const blob = await Cloud.download(t.cloud.cover);
        if (!S.byId.has(t.id)) continue;
        await dbPut('art', blob.type ? blob : new Blob([blob], { type: 'image/jpeg' }), t.id);
        dropArtUrl(t.id); S.artIds.add(t.id);
      } catch (e) { if (e.status === 0) return; } // mất mạng: lần đồng bộ sau tải tiếp
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

/* Ảnh nghệ sĩ: tools/tai_len.py tìm trên Deezer và tải lên <tài khoản>/artists/. Danh sách ảnh (và ảnh nào đã
   tải về máy) được ghi nhớ trong localStorage; ảnh nằm trong kho "art" với khóa ar:<tên nghệ sĩ>. */
function saveArtistImgs() {
  try { localStorage.setItem('gd_artists', JSON.stringify([...S.artistImg])); } catch (e) {}
}
function loadArtistImgs() {
  try { S.artistImg = new Map(JSON.parse(localStorage.getItem('gd_artists') || '[]')); } catch (e) { S.artistImg = new Map(); }
}
async function syncArtistImages() {
  let list;
  try { list = await Cloud.listArtistImages(); } catch (e) { return; } // ảnh nghệ sĩ không bắt buộc: lần sau thử lại
  const next = new Map();
  for (const o of list) { const k = akey(o.name); if (!next.has(k)) next.set(k, { name: o.name, path: o.path, got: '' }); }
  for (const [k, o] of S.artistImg) {
    const n = next.get(k);
    if (n && o.got === n.path && S.artIds.has('ar:' + k)) { n.got = o.got; continue; } // đã có đúng ảnh này
    if (S.artIds.has('ar:' + k)) { await dbDel('art', 'ar:' + k); S.artIds.delete('ar:' + k); dropArtUrl('ar:' + k); }
  }
  S.artistImg = next; saveArtistImgs();
  render();
  for (const [k, o] of next) {
    if (o.got) continue;
    try {
      const blob = await Cloud.download(o.path);
      if (S.artistImg.get(k) !== o) continue;              // đã đăng xuất / đồng bộ lại trong lúc tải
      await dbPut('art', blob.type ? blob : new Blob([blob], { type: 'image/jpeg' }), 'ar:' + k);
      dropArtUrl('ar:' + k); S.artIds.add('ar:' + k); o.got = o.path; saveArtistImgs();
    } catch (e) { if (e.status === 0) break; }           // mất mạng: lần đồng bộ sau tải tiếp
  }
}
async function clearArtistImages() {
  for (const k of S.artistImg.keys()) { await dbDel('art', 'ar:' + k); S.artIds.delete('ar:' + k); dropArtUrl('ar:' + k); }
  S.artistImg = new Map(); localStorage.removeItem('gd_artists');
}

/* Ảnh playlist nghệ sĩ bạn tự chọn (khóa cu:ar:<nghệ sĩ>) được đồng bộ giữa các máy qua kho
   <tài khoản>/artists/<nghệ sĩ>.<thời điểm>.cu.jpg (Cloud.listArtistCovers). Ghi nhớ trong localStorage gd_arCu:
     got:  ảnh trên kho mà máy này đang có (nghệ sĩ -> đường dẫn);
     pend: thay đổi chưa gửi (nghệ sĩ -> {op: 'set' | 'clear', v}), gửi cùng playlist, lần đồng bộ sau nếu mất mạng.
   Ảnh mới nhất thắng; máy có thay đổi chưa gửi thì giữ của máy đó. */
const ArCu = { got: new Map(), pend: new Map(), v: 0 };
function saveArCu() {
  try { localStorage.setItem('gd_arCu', JSON.stringify({ got: [...ArCu.got], pend: [...ArCu.pend], v: ArCu.v })); } catch (e) {}
}
function loadArCu() {
  const raw = localStorage.getItem('gd_arCu');
  if (raw == null) {                                       // lần đầu có tính năng này: ảnh đã chọn trước đây cũng được gửi lên
    for (const k of S.artIds) if (k.startsWith('cu:ar:')) ArCu.pend.set(k.slice(6), { op: 'set', v: ++ArCu.v });
    saveArCu(); return;
  }
  try {
    const o = JSON.parse(raw);
    ArCu.got = new Map(o.got || []); ArCu.pend = new Map(o.pend || []); ArCu.v = +o.v || 0;
  } catch (e) {}
}
function artistCoverChanged(k) {
  ArCu.pend.set(k, { op: S.artIds.has('cu:ar:' + k) ? 'set' : 'clear', v: ++ArCu.v }); saveArCu();
  queuePush();
}
async function pushArtistCovers() {
  if (!ArCu.pend.size) return;
  const list = await Cloud.listArtistCovers();
  for (const [k, ch] of [...ArCu.pend]) {
    const old = list.filter(o => o.key === k).map(o => o.path);
    let path = null;
    try {
      if (ch.op === 'set') {
        const blob = await dbGet('art', 'cu:ar:' + k);
        if (blob) {
          path = Cloud.artistCoverPath(k);
          await Cloud.upload(path, blob.type === 'image/jpeg' ? blob : new Blob([blob], { type: 'image/jpeg' }), 'image/jpeg');
        }
      }
    } catch (e) {
      if (e.status === 0 || e.status === 401) throw e;
      console.warn('artist cover', e); continue;            // lỗi khác: giữ thay đổi, lần đồng bộ sau thử lại
    }
    try { await Cloud.remove(old.filter(p => p !== path)); } catch (e) { /* ảnh cũ còn sót: ảnh mới nhất vẫn thắng */ }
    if (path) ArCu.got.set(k, path); else ArCu.got.delete(k);
    if (ArCu.pend.get(k) && ArCu.pend.get(k).v === ch.v) ArCu.pend.delete(k);   // đổi tiếp trong lúc gửi: gửi lại lần sau
    saveArCu();
  }
}
async function pullArtistCovers() {
  let list;
  try { list = await Cloud.listArtistCovers(); } catch (e) { return false; }
  const latest = new Map();
  for (const o of list) { const c = latest.get(o.key); if (!c || o.stamp > c.stamp) latest.set(o.key, o); }
  let changed = false;
  for (const k of [...ArCu.got.keys()]) {                  // máy khác đã bỏ ảnh tự chọn
    if (latest.has(k) || ArCu.pend.has(k)) continue;
    ArCu.got.delete(k);
    if (S.artIds.has('cu:ar:' + k)) { await clearCover('cu:ar:' + k, true); changed = true; }
  }
  saveArCu();
  for (const [k, o] of latest) {
    if (ArCu.pend.has(k) || (ArCu.got.get(k) === o.path && S.artIds.has('cu:ar:' + k))) continue;
    try {
      const blob = await Cloud.download(o.path);
      if (ArCu.pend.has(k) || !Cloud.loggedIn) continue;   // vừa đổi trên máy này / đã đăng xuất trong lúc tải
      await dbPut('art', blob.type ? blob : new Blob([blob], { type: 'image/jpeg' }), 'cu:ar:' + k);
      dropArtUrl('cu:ar:' + k); S.artIds.add('cu:ar:' + k); ArCu.got.set(k, o.path); saveArCu(); changed = true;
    } catch (e) { if (e.status === 0) break; }
  }
  if (changed) render();
  return changed;
}
// Đăng xuất: ảnh lấy từ tài khoản rời khỏi máy; ảnh chưa gửi được thì giữ lại, đăng nhập lại sẽ gửi.
async function forgetArtistCovers() {
  for (const k of ArCu.got.keys()) if (!ArCu.pend.has(k)) await clearCover('cu:ar:' + k, true);
  ArCu.got = new Map(); saveArCu();
}

/* ---------------- đồng bộ playlist và bài đã thích ----------------
   Mỗi thay đổi trên máy này được đánh dấu "chưa gửi" (playlist: p.dirty, bài: t.likeDirty) rồi gửi lên Supabase
   sau 1,5 giây (gộp nhiều thay đổi liền nhau), hoặc ở lần đồng bộ sau nếu đang mất mạng. Khi đồng bộ: gửi thay đổi
   của máy này trước, rồi mới lấy bản trên Supabase, nên không mất thay đổi nào làm lúc offline.
   Playlist bị xóa được ghi nhớ trong gd_plDel cho tới khi xóa được trên máy chủ. */
const PL_ID = /^[0-9A-Za-z_-]{1,64}$/;
const pushingPl = new Set();
const loadPlDel = () => { try { const a = JSON.parse(localStorage.getItem('gd_plDel') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const savePlDel = a => { try { if (a.length) localStorage.setItem('gd_plDel', JSON.stringify(a)); else localStorage.removeItem('gd_plDel'); } catch (e) {} };
async function touchPlaylist(p) {
  p.dirty = (p.dirty || 0) + 1;
  if (S.playlists.includes(p)) await dbPut('playlists', p);
  queuePush();
}
let pushT = null, pushChain = Promise.resolve();
function queuePush(ms = 1500) {
  if (!Cloud.ready || !Cloud.loggedIn) return;
  clearTimeout(pushT);
  pushT = setTimeout(() => pushChanges().catch(e => { if (e.code === 'session_expired') toast(T('Phiên đăng nhập đã hết hạn. Vào Thư viện → ☁ để đăng nhập lại.'), 4000); }), ms);
}
// Chạy lần lượt (không bao giờ hai lần gửi cùng lúc).
function pushChanges() {
  const run = pushChain.then(doPush, doPush);
  pushChain = run.catch(() => {});
  return run;
}
async function doPush() {
  if (!Cloud.ready || !Cloud.loggedIn) return;
  await pushLikes();
  await pushPlaylists();
  await pushArtistCovers();
  await pushListening();
}
// Supabase chưa chạy setup.sql mới (chưa có cột liked / bảng playlists): giữ thay đổi trên máy, lần đồng bộ sau gửi lại.
async function pushLikes() {
  for (const t of S.tracks.filter(x => x.cloud && x.likeDirty)) {
    const v = !!t.liked;
    try { await Cloud.setLike(t.id, t.liked, t.likedAt); }
    catch (e) {
      if (!Cloud.features.likes) return;
      if (e.status === 0 || e.status === 401) throw e;
      console.warn('setLike', e); continue;
    }
    if (!!t.liked === v && S.byId.get(t.id) === t) { t.likeDirty = false; await saveTrack(t); }
  }
}
async function pushPlaylists() {
  try { await pushPlaylistsNow(); }
  catch (e) { if (Cloud.features.playlists) throw e; }
}
async function pushPlaylistsNow() {
  for (const d of loadPlDel()) {
    await Cloud.deletePlaylist(d.id);
    if (d.cover) Cloud.remove([d.cover]).catch(() => {});
    savePlDel(loadPlDel().filter(x => x.id !== d.id));
  }
  for (const p of S.playlists.filter(x => x.dirty)) {
    const ver = p.dirty, pend = !!p.coverPending, old = p.cover || null;
    let cover = old, uploaded = false;
    pushingPl.add(p.id);
    try {
      if (pend) {                                          // ảnh bìa mới (hoặc đã bỏ ảnh bìa)
        const blob = S.artIds.has('cu:pl:' + p.id) ? await dbGet('art', 'cu:pl:' + p.id) : null;
        cover = null;
        if (blob) {
          cover = `${Cloud.user.id}/playlists/${p.id}-${Date.now().toString(36)}.jpg`;
          await Cloud.upload(cover, blob, 'image/jpeg'); uploaded = true;
        }
      }
      await Cloud.savePlaylist({ ...p, cover });
    } catch (e) {
      if (uploaded) Cloud.remove([cover]).catch(() => {});
      if (e.status === 0 || e.status === 401 || !Cloud.features.playlists) throw e;
      console.warn('savePlaylist', e); continue;           // dữ liệu bị máy chủ từ chối: bỏ qua playlist này
    } finally { pushingPl.delete(p.id); }
    p.cover = cover; p.synced = true;
    if (pend) p.coverGot = cover;
    if (p.dirty === ver) { p.dirty = 0; p.coverPending = false; }
    if (old && old !== cover) Cloud.remove([old]).catch(() => {});
    if (S.playlists.includes(p)) await dbPut('playlists', p);
    else { savePlDel(loadPlDel().concat({ id: p.id, cover })); queuePush(); }   // bị xóa trong lúc đang gửi
  }
}
// Lấy playlist trên Supabase. Trả về true nếu có thay đổi trên máy này.
async function pullPlaylists() {
  let rows;
  try { rows = await Cloud.listPlaylists(); }
  catch (e) { if (!Cloud.features.playlists) return false; throw e; }
  const dels = new Set(loadPlDel().map(d => d.id)), folder = Cloud.user.id + '/playlists/', seen = new Set();
  let changed = false;
  for (const r of rows) {
    if (!r || typeof r.id !== 'string' || !PL_ID.test(r.id) || typeof r.name !== 'string' || !r.name || !Array.isArray(r.track_ids)) continue;
    seen.add(r.id);
    if (dels.has(r.id)) continue;                          // vừa xóa trên máy này, chưa kịp xóa trên máy chủ
    const name = r.name.slice(0, PL_NAME_MAX), trackIds = r.track_ids.filter(x => typeof x === 'string' && PL_ID.test(x));
    const cover = typeof r.cover_path === 'string' && r.cover_path.startsWith(folder) && !r.cover_path.includes('..') ? r.cover_path : null;
    let p = S.playlists.find(x => x.id === r.id);
    if (!p) {
      p = { id: r.id, name, trackIds, createdAt: Date.parse(r.created_at) || Date.now(), synced: true, dirty: 0, cover, coverGot: null };
      S.playlists.push(p); await dbPut('playlists', p); changed = true;
    } else if (!p.dirty) {                                 // máy này không sửa gì: lấy bản trên máy chủ
      if (p.name !== name || p.trackIds.join() !== trackIds.join() || (p.cover || null) !== cover || !p.synced) {
        Object.assign(p, { name, trackIds, cover, synced: true }); await dbPut('playlists', p); changed = true;
      }
    } else if (!p.synced) { p.synced = true; await dbPut('playlists', p); }
  }
  for (const p of S.playlists.slice()) {                   // đã bị xóa trên máy khác
    if (p.synced && !p.dirty && !seen.has(p.id)) {
      S.playlists = S.playlists.filter(x => x !== p);
      await dbDel('playlists', p.id); await clearCover('cu:pl:' + p.id, true); changed = true;
    }
  }
  S.playlists.sort((a, b) => a.createdAt - b.createdAt);
  for (const p of S.playlists) {                           // ảnh bìa tự chọn
    if (!p.synced || p.dirty || p.coverPending || (p.cover || null) === (p.coverGot || null)) continue;
    try {
      if (p.cover) {
        const b = await Cloud.download(p.cover);
        if (!S.playlists.includes(p) || p.dirty || p.coverPending) continue;
        await dbPut('art', b.type ? b : new Blob([b], { type: 'image/jpeg' }), 'cu:pl:' + p.id);
        dropArtUrl('cu:pl:' + p.id); S.artIds.add('cu:pl:' + p.id);
      } else await clearCover('cu:pl:' + p.id, true);
      p.coverGot = p.cover || null; await dbPut('playlists', p); changed = true;
    } catch (e) { if (e.status === 0) break; }
  }
  return changed;
}
// Đăng xuất: playlist của tài khoản rời khỏi máy (đăng nhập lại là có). Playlist có thay đổi chưa gửi được thì giữ lại.
async function forgetAccountPlaylists() {
  for (const p of S.playlists.slice()) {
    if (p.synced && !p.dirty) {
      S.playlists = S.playlists.filter(x => x !== p);
      await dbDel('playlists', p.id); await clearCover('cu:pl:' + p.id, true);
    } else if (p.synced || p.cover) {
      Object.assign(p, { synced: false, cover: null, coverGot: null, coverPending: S.artIds.has('cu:pl:' + p.id), dirty: p.dirty || 1 });
      await dbPut('playlists', p);
    }
  }
  savePlDel([]);
}

let lastSync = +localStorage.getItem('gd_lastSync') || 0;
async function syncCloud({ quiet = false } = {}) {
  if (!Cloud.ready || !Cloud.loggedIn) return null;
  if (S.syncing) return S.syncing;
  S.syncing = (async () => {
    const res = { added: 0, updated: 0, removed: 0 };
    setSyncIcon(true);
    try {
      await pushChanges();                                 // gửi thay đổi của máy này trước (kể cả làm lúc mất mạng)
      const rows = await Cloud.listTracks();
      const likes = Cloud.features.likes;
      const seen = new Set(), covers = [];
      const mine = p => typeof p === 'string' && p.startsWith(Cloud.user.id + '/') && !p.includes('..');
      for (const r of rows) {
        if (!r.id || !mine(r.audio_path) || (r.cover_path && !mine(r.cover_path))) continue;   // dữ liệu lạ: bỏ qua
        seen.add(r.id);
        const meta = { title: r.title || 'Không tên', artist: r.artist || 'Nghệ sĩ không rõ', album: r.album || '',
          track: r.track_no || 0, duration: r.duration || 0, size: r.size || 0 };
        const cloud = { audio: r.audio_path, cover: r.cover_path || null, sha: r.sha256, mime: r.mime };
        const liked = likes && !!r.liked, likedAt = liked ? Date.parse(r.liked_at) || 0 : 0;
        // Thể loại + đặc điểm âm thanh (cho playlist theo tâm trạng); dữ liệu lạ thì coi như chưa phân tích.
        const mood = Cloud.features.mood ? { genre: typeof r.genre === 'string' ? r.genre.slice(0, 100) : '', feat: cleanFeatures(r.features) } : null;
        let t = S.byId.get(r.id);
        if (!t) {
          t = { id: r.id, ...meta, addedAt: Date.parse(r.created_at) || Date.now(), playCount: 0, lastPlayed: 0, liked, likedAt, cloud,
            genre: mood ? mood.genre : '', feat: mood ? mood.feat : null };
          await saveTrack(t); addTrackToState(t); res.added++;
        } else {
          if (mood && ((t.genre || '') !== mood.genre || JSON.stringify(t.feat || null) !== JSON.stringify(mood.feat))) {
            if (!t.feat && mood.feat) res.analyzed = (res.analyzed || 0) + 1;
            t.genre = mood.genre; t.feat = mood.feat; await saveTrack(t);
          }
          // Thích / bỏ thích ở máy khác. Máy này có thay đổi chưa gửi được thì giữ của máy này.
          if (likes && !t.likeDirty && (!!t.liked !== liked || (t.likedAt || 0) !== likedAt)) {
            t.liked = liked; t.likedAt = likedAt; await saveTrack(t); res.liked = (res.liked || 0) + 1;
          }
          // File đổi khi nội dung đổi, hoặc khi đường dẫn trên kho đổi (mỗi phiên bản file nằm ở một đường dẫn mới).
          const fileChanged = !t.cloud || t.cloud.sha !== cloud.sha || t.cloud.audio !== cloud.audio;
          const coverChanged = !t.cloud || t.cloud.cover !== cloud.cover || fileChanged;
          const metaChanged = Object.keys(meta).some(k => t[k] !== meta[k]);
          if (fileChanged) dropPrep(t.id);
          if (fileChanged && S.have.has(t.id)) { await dbDel('blobs', t.id); S.have.delete(t.id); } // bản cũ: tải lại khi phát
          if (coverChanged && S.artIds.has(t.id)) { await dbDel('art', t.id); S.artIds.delete(t.id); dropArtUrl(t.id); }
          if (fileChanged || metaChanged) await dbDel('lyrics', t.id);   // tìm lại lời theo tên mới
          if (fileChanged || coverChanged || metaChanged) { Object.assign(t, meta, { cloud }); await saveTrack(t); res.updated++; }
        }
        if (cloud.cover && !S.artIds.has(t.id)) covers.push(t);
      }
      for (const t of S.tracks.filter(x => x.cloud && !seen.has(x.id))) { await removeLocal(t.id); res.removed++; }
      if (res.removed) saveState();
      if (await pullPlaylists()) res.playlists = true;
      await pullListening();
      render(); updatePlayerUI();
      await fetchCovers(covers);
      await syncArtistImages();
      if (await pullArtistCovers()) res.artistCovers = true;
      await syncProfile();
      lastSync = Date.now(); localStorage.setItem('gd_lastSync', String(lastSync));
      const parts = [res.added && T('{0} bài mới', res.added), res.updated && T('{0} bài cập nhật', res.updated), res.removed && T('gỡ {0} bài', res.removed),
        res.playlists && 'playlist', res.liked && T('bài đã thích'), res.artistCovers && T('ảnh nghệ sĩ'),
        res.analyzed && T('phân loại {0} bài theo tâm trạng', res.analyzed)].filter(Boolean);
      if (parts.length) toast(T('Đã đồng bộ: ') + parts.join(', '), 3000);
      else if (!quiet) toast(T('Thư viện đã mới nhất'));
      return res;
    } catch (e) {
      if (e.code === 'session_expired') toast(T('Phiên đăng nhập đã hết hạn. Vào Thư viện → ☁ để đăng nhập lại.'), 4000);
      else if (!quiet) toast(T('Không đồng bộ được: ') + e.message, 3500);
      return null;
    } finally {
      S.syncing = false; setSyncIcon(false); render(); updatePlayerUI();
    }
  })();
  return S.syncing;
}
function setSyncIcon(on) { document.querySelectorAll('[data-act="cloud"]').forEach(b => b.classList.toggle('spin', on)); }

let dlAll = null;
async function downloadAll() {
  if (dlAll) { dlAll.stop = true; return; }
  const list = S.tracks.filter(t => t.cloud && !S.have.has(t.id));
  if (!list.length) return toast(T('Tất cả bài đã có trên máy'));
  dlAll = { stop: false };
  let ok = 0, fail = 0;
  for (const t of list) {
    if (dlAll.stop) break;
    try {
      await downloadTrack(t, (got, total) => toast(T('Đang tải {0}/{1}: {2}', ok + fail + 1, list.length, t.title) +
        (total ? ` ${Math.floor(got / total * 100)}%` : ''), 60000));
      ok++;
    } catch (e) { fail++; if (e.status === 0) break; } // mất mạng: dừng
  }
  const stopped = dlAll.stop; dlAll = null;
  toast(T('{0}Đã tải {1} bài', stopped ? T('Đã dừng. ') : '', ok) + (fail ? T(', lỗi {0}', fail) : '') + (ok + fail < list.length ? T(', còn {0} bài', list.length - ok - fail) : ''), 4000);
  render();
}
async function removeAllDownloads() {
  const list = S.tracks.filter(t => t.cloud && S.have.has(t.id) && t.id !== curLoadedId);
  if (!await confirmBox(T('Xóa các bản đã tải?'), T('{0} bài từ máy tính sẽ bị xóa khỏi bộ nhớ {1} (vẫn còn trên mây, phát lại sẽ tự tải).', list.length, DEVICE_NAME), T('Xóa'))) return;
  for (const t of list) { await dbDel('blobs', t.id); S.have.delete(t.id); }
  render(); toast(T('Đã giải phóng bộ nhớ'));
}

async function login(error = '') {
  const v = await form(T('Đăng nhập Supabase'), [
    { name: 'email', label: 'Email', value: (Cloud.user && Cloud.user.email) || localStorage.getItem('gd_email') || '', type: 'email', ac: 'username' },
    { name: 'password', label: T('Mật khẩu'), type: 'password', ac: 'current-password' }], T('Đăng nhập'),
    { note: T('Đăng nhập để lấy nhạc bạn đã tải lên từ máy tính.'), error });
  if (!v) return false;
  if (!v.email || !v.password) return login(T('Hãy nhập email và mật khẩu.'));
  toast(T('Đang đăng nhập…'), 60000);
  try { await Cloud.login(v.email, v.password); }
  catch (e) { toast('', 1); return login(e.message); }
  localStorage.setItem('gd_email', v.email);
  toast(T('Đã đăng nhập, đang đồng bộ…'), 60000);
  render(); await syncCloud();
  return true;
}
async function logout(everywhere = false) {
  const n = S.tracks.filter(t => t.cloud).length;
  const msg = T('{0} bài từ máy tính và các playlist đã đồng bộ sẽ được gỡ khỏi máy này (vẫn còn trên Supabase, đăng nhập lại là có). Nhạc bạn nhập bằng nút + vẫn giữ nguyên.', n);
  if (!await confirmBox(everywhere ? T('Đăng xuất khỏi mọi thiết bị?') : T('Đăng xuất?'),
    everywhere ? T('Mọi máy đang đăng nhập tài khoản này (kể cả máy bị mất) sẽ bị đăng xuất. ') + msg : msg, T('Đăng xuất'))) return;
  try { await pushChanges(); } catch (e) { /* mất mạng: playlist chưa gửi được vẫn được giữ lại trên máy */ }
  try { await Cloud.logout(everywhere); }
  catch (e) { toast(T('Chưa đăng xuất được các thiết bị khác: ') + e.message + T('. Hãy thử lại khi có mạng.'), 4500); return; }
  clearTimeout(pushT);
  // Playlist giữ lại (có thay đổi chưa gửi) vẫn giữ mã các bài từ máy tính: đăng nhập lại là bài hiện lại,
  // và lần gửi sau không làm mất bài khỏi playlist trên Supabase.
  await forgetAccountPlaylists();
  for (const t of S.tracks.filter(x => x.cloud)) await removeLocal(t.id, false, true);
  await clearArtistImages();
  await forgetArtistCovers();
  forgetListenOthers();
  if (S.me.got) await clearCover('me:avatar', true);         // ảnh đại diện của tài khoản: không giữ sau khi đăng xuất
  S.me = { name: '', avatar: '', got: '' }; localStorage.removeItem('gd_me');
  lastSync = 0; localStorage.removeItem('gd_lastSync');
  saveState(); updatePlayerUI(); render(); toast(T('Đã đăng xuất'));
}
function cloudMenu() {
  if (!Cloud.ready) return toast(T('Chưa cấu hình Supabase (supabase/config.json)'), 3500);
  if (!Cloud.loggedIn) return login();
  const cl = S.tracks.filter(t => t.cloud), missing = cl.filter(t => !S.have.has(t.id));
  const mb = missing.reduce((a, t) => a + (t.size || 0), 0) / 1048576;
  const when = lastSync ? new Date(lastSync).toLocaleString(LOCALE, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : T('chưa');
  const old = !Cloud.features.likes || !Cloud.features.playlists;
  const head = `<div class="title">${T('Nhạc từ máy tính')}</div><p class="muted" style="padding:0 4px 8px">${esc(Cloud.user.email || '')}<br>
    ${T('{0} bài · {1} bài đã tải về máy · đồng bộ lần cuối: {2}', cl.length, cl.length - missing.length, when)}</p>` +
    (old ? `<p class="warn">${T('Playlist và bài đã thích chưa đồng bộ giữa các máy: hãy chạy lại file supabase/setup.sql trong SQL Editor của Supabase.')}</p>`
      : !Cloud.features.listening ? `<p class="warn">${T('Biểu đồ thời gian nghe chưa đồng bộ giữa các máy: hãy chạy lại file supabase/setup.sql trong SQL Editor của Supabase.')}</p>` : '');
  const items = [{ label: S.syncing ? T('Đang đồng bộ…') : T('Đồng bộ ngay'), icon: 'sync', fn: () => syncCloud() }];
  if (dlAll) items.push({ label: T('Dừng tải'), icon: 'x', fn: downloadAll });
  else if (missing.length) items.push({ label: T('Tải tất cả để nghe offline ({0} bài, {1} MB)', missing.length, mb.toFixed(0)), icon: 'download', fn: downloadAll });
  if (cl.length - missing.length) items.push({ label: T('Xóa các bản đã tải (giải phóng bộ nhớ)'), icon: 'trash', fn: removeAllDownloads });
  items.push({ label: T('Đăng xuất'), icon: 'logout', danger: true, fn: logout });
  sheet(items, head);
}

// Kéo trang xuống (khi đang ở đầu trang) để đồng bộ.
(() => {
  const view = $('#view'), ptr = $('#ptr');
  let y0 = null, dy = 0;
  view.addEventListener('touchstart', e => {
    y0 = view.scrollTop <= 0 && Cloud.loggedIn && !S.stack.length ? e.touches[0].clientY : null; dy = 0;
  }, { passive: true });
  view.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 10) { ptr.classList.add('show'); ptr.textContent = dy > 80 ? T('Thả để đồng bộ') : T('Kéo xuống để đồng bộ'); }
  }, { passive: true });
  view.addEventListener('touchend', () => {
    if (y0 == null) return;
    ptr.classList.remove('show'); y0 = null;
    if (dy > 80) syncCloud();
  });
})();

/* ---------------- điều hướng ---------------- */
function route() { return S.stack.length ? S.stack[S.stack.length - 1] : { v: S.tab }; }
function go(r) { S.sel = null; S.stack.push(r); render(); $('#view').scrollTop = 0; }
function back() { S.sel = null; S.stack.pop(); render(); }
function setTab(tab) {
  S.sel = null;
  if (S.tab === tab && !S.stack.length) { scrollToTop($('#view')); return; }
  S.tab = tab; S.stack = [];
  markTabs(); render(); $('#view').scrollTop = 0;
  if (tab === 'search') setTimeout(() => { const i = isDesk() ? $('#tq') : $('#q'); if (i && (!S.q || isDesk())) i.focus(); }, 60);
}
/* Bấm lại tab đang mở (nút Trang chủ…): cuộn lên đầu trang thật nhanh nhưng mượt (chậm lúc đầu, nhanh dần, chậm lại khi tới
   đầu trang), thời gian theo quãng đường, tối đa 0,75 giây. Lăn chuột / chạm vào trang thì dừng ngay. */
function scrollToTop(el) {
  const from = el.scrollTop;
  cancelAnimationFrame(el._toTop);
  if (from <= 0) return;
  if (reduceMotion.matches) { el.scrollTop = 0; return; }
  const dur = Math.min(750, 260 + from / 8), t0 = performance.now();
  const stop = () => { cancelAnimationFrame(el._toTop); el.removeEventListener('wheel', stop); el.removeEventListener('touchstart', stop); };
  el.addEventListener('wheel', stop, { passive: true }); el.addEventListener('touchstart', stop, { passive: true });
  const ease = p => p < 0.5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2;
  const step = now => {
    const p = Math.min(1, (now - t0) / dur);
    el.scrollTop = Math.round(from * (1 - ease(p)));
    if (p < 1) el._toTop = requestAnimationFrame(step); else stop();
  };
  el._toTop = requestAnimationFrame(step);
}
const markTabs = () => document.querySelectorAll('#tabs button, .snav button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
/* Máy tính / tablet: sidebar (tab + playlist của bạn) và thanh trên (quay lại, tìm kiếm, hồ sơ) */
const isDesk = () => matchMedia('(min-width: 768px)').matches;
['#side', '#topbar'].forEach(sel => $(sel).addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'); if (t) { setTab(t.dataset.tab); return; }
  const a = e.target.closest('[data-act]'); if (a) { doAct(a.dataset.act); return; }
  const g = e.target.closest('[data-go]');
  if (g) { const s = g.dataset.go, k = s.indexOf(':'); S.stack = []; go(k < 0 ? { v: s } : { v: s.slice(0, k), a: s.slice(k + 1) }); }
}));
$('#tBack').onclick = () => { if (S.stack.length) back(); };
// Thu gọn / mở rộng thanh bên (chỉ còn icon), nhớ lựa chọn.
function setSideMin(on) {
  $('#app').classList.toggle('sidemin', on);
  const b = $('#sideTog'), label = on ? T('Mở rộng thanh bên') : T('Thu gọn thanh bên');
  b.setAttribute('aria-label', label); b.title = label; b.setAttribute('aria-expanded', String(!on));
  try { localStorage.setItem('gd_sidemin', on ? '1' : ''); } catch (e) {}
}
$('#sideTog').onclick = e => { e.stopPropagation(); setSideMin(!$('#app').classList.contains('sidemin')); };
setSideMin(localStorage.getItem('gd_sidemin') === '1');
const tq = $('#tq');
tq.addEventListener('input', () => {
  S.q = tq.value;
  if (S.tab !== 'search' || S.stack.length) { S.sel = null; S.tab = 'search'; S.stack = []; markTabs(); render(); $('#view').scrollTop = 0; }
  else { S.lists = []; const r = $('#sres'); if (r) { r.innerHTML = searchResults(); hydrateArt(r); } }
});
tq.addEventListener('keydown', e => { if (e.key === 'Escape') tq.blur(); });
function renderSide() {
  if (!isDesk()) return;
  const r = route(), here = r.v + (r.a != null ? ':' + r.a : '');
  const item = (go, cover, t, sub) => `<button class="srow${here === go ? ' on' : ''}" data-go="${esc(go)}" title="${esc(t)}">${cover}<div class="meta"><div class="t">${esc(t)}</div><div class="s">${esc(sub)}</div></div></button>`;
  const h = item('liked', `<div class="cover sm" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div>`, T('Bài hát đã thích'), T('Playlist · {0} bài', liked().length))
    + S.playlists.slice().reverse().map(p => item('playlist:' + p.id, playlistCover(p, 'sm'), plName(p), T('Playlist · {0} bài', plTracks(p).length))).join('')
    + artistPlaylists().map(a => item('artist:' + a.name, artistCover(a, 'sm'), a.name, T('Nghệ sĩ · {0} bài', a.ids.length))).join('');
  const box = $('#sideList');
  if (box._h !== h) { box._h = h; box.innerHTML = h; hydrateArt(box); }
  const av = avatarHTML('sm'), tav = $('#tAv');
  if (tav._h !== av) { tav._h = av; tav.innerHTML = av; hydrateArt(tav); }
  $('#tBack').disabled = !S.stack.length;
  if (document.activeElement !== tq && tq.value !== S.q) tq.value = S.q;
}
let wasDesk = isDesk();
addEventListener('resize', () => { if (isDesk() !== wasDesk) { wasDesk = isDesk(); render(); } });
document.addEventListener('keydown', e => {
  const tg = e.target, typing = tg.closest && tg.closest('input, textarea, [contenteditable], [role="slider"]');
  if ((e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) && isDesk() && !typing) { e.preventDefault(); tq.focus(); tq.select(); return; }
  if (e.key === ' ' && !typing && !tg.closest('button') && !$('#overlay:not(.hidden)') && cur()) { e.preventDefault(); togglePlay(); }
});

/* ---------------- dựng giao diện ---------------- */
function listRef(ids, from) { S.lists.push({ ids, from }); return S.lists.length - 1; }
function rowHTML(t, l, i, sub) {
  const on = cur() && cur().id === t.id ? 'on' : '';
  const sel = S.sel ? (S.sel.ids.has(t.id) ? ' sel' : '') : '';
  return `<div class="row${sel}" data-id="${esc(t.id)}" data-l="${l}" data-i="${i}"><span class="ck">${ic('check')}</span>${coverHTML(t, 'sm')}
    <div class="meta"><div class="t ${on}">${esc(shown(t.title))}</div><div class="s">${t.cloud ? `<span class="cl ${S.have.has(t.id) ? 'hidden' : ''}" title="${T('Chưa tải về máy')}">${ic('cloud', 'xs')}</span>` : ''}${t.liked ? '<span style="color:var(--acc)">♥</span> ' : ''}${esc(sub != null ? sub : shown(t.artist))}</div></div>
    <button class="icbtn more" data-more="${esc(t.id)}" aria-label="${T('Tùy chọn')}">${ic('more')}</button></div>`;
}
function rowsHTML(tracks, from, subFn) {
  const l = listRef(tracks.map(t => t.id), from);
  return tracks.map((t, i) => rowHTML(t, l, i, subFn ? subFn(t) : null)).join('');
}
function cardHTML(t, l, i) {
  return `<button class="card" data-l="${l}" data-i="${i}">${coverHTML(t, 'md')}<div class="t">${esc(shown(t.title))}</div><div class="s">${esc(shown(t.artist))}</div></button>`;
}
const liked = () => S.tracks.filter(t => t.liked);

/* Tên thiết bị cho lời nhắn ("iPhone", "iPad", "điện thoại", "máy tính"). iPad mới báo mình là Mac nên xét thêm màn cảm ứng. */
const DEVICE_NAME = (() => {
  const ua = navigator.userAgent;
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  return /Android|Mobi/.test(ua) ? T('điện thoại') : T('máy tính');
})();
const IS_IOS = DEVICE_NAME === 'iPhone' || DEVICE_NAME === 'iPad';
// Thư viện trống: ai cũng dùng được ngay như khách (nhạc chỉ lưu trong trình duyệt); đăng nhập chỉ dành cho chủ sở hữu.
function emptyHTML() {
  const where = IS_IOS ? T('trong app Tệp trên {0}', DEVICE_NAME) : T('trên {0} của bạn', DEVICE_NAME);
  return `<div class="empty"><div class="big">${ic('note')}</div><h2>${T('Thư viện đang trống')}</h2>
    <p>${T('Chọn các file nhạc (MP3, M4A…) {0}. Nhạc chỉ lưu trong trình duyệt này, không gửi đi đâu.', where)}</p>
    <button class="btn acc" data-act="import">${T('{0} Thêm nhạc của bạn', ic('plus'))}</button>
    ${IS_IOS ? `<p style="margin-top:14px"><button class="btn" data-act="help">${T('{0} Cách đưa nhạc vào {1}', ic('info'), DEVICE_NAME)}</button></p>` : ''}
    ${Cloud.ready && !Cloud.loggedIn ? `<p class="owner muted">${T('Chủ sở hữu?')} <button class="lnk" data-act="cloud">${T('Đăng nhập')}</button></p>` : ''}</div>`;
}
function installBanner() {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
  if (standalone || !isIOS || localStorage.getItem('gd_hideInstall')) return '';
  return `<div class="banner"><div><b>${T('Cài app trước khi thêm nhạc:')}</b> ${T('nhấn nút Chia sẻ')} <b>⬆︎</b> ${T('ở thanh Safari →')} <b>${T('Thêm vào MH chính')}</b>${T('. Nhạc thêm trong Safari sẽ không có trong app đã cài.')}</div>
    <button class="icbtn x" data-act="hideInstall">${ic('x')}</button></div>`;
}

function vHome() {
  const list = greetNow(), lang = list[TW.st.i % list.length][0];
  let html = `<div class="top"><div class="hello"><button class="avbtn mob" data-act="profile" aria-label="${T('Hồ sơ của bạn')}">${avatarHTML('sm')}</button>
    <h1 id="greet" class="tw" lang="${lang}" aria-label="${esc(list[0][1])}">${esc(TW.text)}</h1></div>
    <div class="acts mob"><button class="icbtn" data-act="import" aria-label="${T('Thêm nhạc')}">${ic('plus')}</button></div></div>` + installBanner();
  if (!S.tracks.length) return html + emptyHTML();
  return html + homeSections();
}
/* Lời chào tự gõ: gõ hết câu, đứng một lúc, xóa rồi gõ lại bằng thứ tiếng khác (Việt, Anh, Nhật, Trung, Hàn, Pháp, Đức,
   Tây Ban Nha). Chỉ chạy khi đang ở Trang chủ và app đang hiện; tắt khi máy bật "giảm chuyển động". */
const TW = { st: null, text: '', part: '', timer: 0 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function greetNow() {
  const h = new Date().getHours(), list = greetings(h), part = dayPart(h);
  if (TW.part !== part || reduceMotion.matches) { TW.part = part; TW.st = { i: 0, n: Array.from(list[0][1]).length, del: false }; TW.text = list[0][1]; }
  return list;
}
function typewriter() {
  if (TW.timer || reduceMotion.matches) return;
  const tick = () => {
    TW.timer = 0;
    const el = $('#greet'); if (!el) return;                 // rời Trang chủ: dừng, quay lại thì chạy tiếp
    if (document.hidden) { TW.timer = setTimeout(tick, 1000); return; }
    const list = greetNow(), r = typeStep(list, TW.st);
    TW.st = r.st; TW.text = r.text; el.textContent = r.text; el.lang = list[r.st.i % list.length][0];
    TW.timer = setTimeout(tick, r.wait);
  };
  TW.timer = setTimeout(tick, 2600);
}
function homeSections() {
  let html = '';
  const tiles = [`<button class="tile" data-act="shuffleAll"><div class="cover" style="${grad('all')}">${ic('shuffle')}</div><span>${T('Phát ngẫu nhiên tất cả')}</span></button>`,
    `<button class="tile" data-go="liked"><div class="cover" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div><span>${T('Bài hát đã thích')}</span></button>`]
    .concat(S.playlists.slice(-4).reverse().map(p => `<button class="tile" data-go="playlist:${esc(p.id)}">${playlistCover(p)}<span>${esc(plName(p))}</span></button>`));
  html += `<div class="tiles">${tiles.join('')}</div>`;
  html += autoSections();
  const ap = artistPlaylists().slice(0, 12);
  if (ap.length) html += `<h2>${T('Playlist nghệ sĩ')}</h2><div class="hscroll">${ap.map(a => artistCard(a)).join('')}</div>`;
  const recent = S.tracks.filter(t => t.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 12);
  if (recent.length) { const l = listRef(recent.map(t => t.id), T('Nghe gần đây'));
    html += `<h2>${T('Nghe gần đây')}</h2><div class="hscroll">${recent.map((t, i) => cardHTML(t, l, i)).join('')}</div>`; }
  const top = S.tracks.filter(t => t.playCount > 1).sort((a, b) => b.playCount - a.playCount).slice(0, 10);
  if (top.length >= 3) { const l = listRef(top.map(t => t.id), T('Nghe nhiều nhất'));
    html += `<h2>${T('Nghe nhiều nhất')}</h2><div class="hscroll">${top.map((t, i) => cardHTML(t, l, i)).join('')}</div>`; }
  const added = S.tracks.slice().sort((a, b) => b.addedAt - a.addedAt).slice(0, 8);
  html += `<h2>${T('Mới thêm')}</h2>` + rowsHTML(added, T('Mới thêm'));
  return html;
}

function artistCard(a) {
  return `<button class="card" data-go="artist:${esc(a.name)}">${artistCover(a, 'md')}<div class="t" style="text-align:center">${esc(shown(a.name))}</div><div class="s" style="text-align:center">${T('{0} bài', a.ids.length)}</div></button>`;
}
function artistRow(a, sub) {
  return `<div class="row" data-go="artist:${esc(a.name)}">${artistCover(a, 'sm')}<div class="meta"><div class="t">${esc(shown(a.name))}</div><div class="s">${esc(sub)}</div></div></div>`;
}
function playlistRow(p) {
  return `<div class="row" data-go="playlist:${esc(p.id)}">${playlistCover(p, 'sm')}<div class="meta"><div class="t">${esc(plName(p))}</div><div class="s">${T('Playlist · {0} bài', plTracks(p).length)}</div></div></div>`;
}

function vSearch() {
  return `<div class="top"><h1>${T('Tìm kiếm')}</h1></div>
    <div class="sbox">${ic('search')}<input id="q" type="search" placeholder="${T('Bài hát, nghệ sĩ, album')}" value="${esc(S.q)}" autocomplete="off" autocorrect="off" spellcheck="false"></div>
    <div id="sres">${searchResults()}</div>`;
}
function searchResults(text = S.q) {
  const q = norm(text);
  if (!S.tracks.length) return emptyHTML();
  if (!q) {
    const arts = artistsList().filter(a => a.key !== akey(UNKNOWN_ARTIST)).sort((a, b) => b.ids.length - a.ids.length).slice(0, 8);
    return arts.length ? `<h2>${T('Nghệ sĩ của bạn')}</h2><div class="grid">${arts.map(artistCard).join('')}</div>` : '';
  }
  const words = q.split(/\s+/);
  const match = s => { const n = norm(s); return words.every(w => n.includes(w)); };
  const tr = S.tracks.filter(t => match(t.title + ' ' + t.artist + ' ' + t.album + ' ' + artistsOf(t).join(' '))).sort(byTitle).slice(0, 60);
  const ar = artistsList().filter(a => match(a.name)).slice(0, 6);
  const al = albumsList().filter(a => match(a.name + ' ' + a.artist)).slice(0, 6);
  const pl = S.playlists.filter(p => match(p.name + ' ' + plName(p))).slice(0, 6);
  let h = '';
  if (ar.length) h += `<h2>${T('Nghệ sĩ')}</h2>` + ar.map(a => artistRow(a, T('Nghệ sĩ · {0} bài', a.ids.length))).join('');
  if (al.length) h += `<h2>Album</h2>` + al.map(a => `<div class="row" data-go="album:${esc(a.name)}">${groupCover(a.ids, 'sm', 'disc', a.name)}<div class="meta"><div class="t">${esc(a.name)}</div><div class="s">Album · ${esc(a.artist)}</div></div></div>`).join('');
  if (pl.length) h += `<h2>Playlist</h2>` + pl.map(playlistRow).join('');
  if (tr.length) h += `<h2>${T('Bài hát')}</h2>` + rowsHTML(tr, T('Kết quả tìm kiếm'));
  return h || `<div class="empty"><h2>${T('Không tìm thấy “{0}”', esc(text))}</h2><p>${T('Thử từ khóa khác, không cần gõ dấu.')}</p></div>`;
}

/* ---------------- nghệ sĩ ----------------
   Một bài có thể của nhiều nghệ sĩ ("Sān-Z, HOYO-MiX & Jane Huang"): bài được xếp vào từng người,
   nên "Sān-Z & HOYO-MiX" và "HOYO-MiX & Sān-Z" cùng về hai nghệ sĩ Sān-Z và HOYO-MiX.
   Cách tách GIỐNG HỆT split_artists() trong tools/tra_cuu.py. Không tách ở "/" liền chữ (AC/DC)
   và chữ "x" cuối tên (Lil Nas X). */
const UNKNOWN_ARTIST = 'Nghệ sĩ không rõ';
const SPLIT_ARTISTS = /\s*(?:,|&|;|、|\s\/\s|\s(?:feat\.?|ft\.?|featuring|x|và|with)\s)\s*/i;
const akey = n => String(n || '').normalize('NFC').trim().toLowerCase();
function splitArtists(a) {
  const out = [], seen = new Set();
  for (let p of String(a || '').normalize('NFC').split(SPLIT_ARTISTS)) {
    p = p.trim();
    if (p && !seen.has(p.toLowerCase())) { seen.add(p.toLowerCase()); out.push(p); }
  }
  return out;
}
// Các nghệ sĩ của một bài. Tên ghép mà chính nó là MỘT nghệ sĩ (có ảnh nghệ sĩ trên Supabase, ví dụ nhóm
// "Earth, Wind & Fire") thì giữ nguyên, như tools/tai_len.py.
function artistsOf(t) {
  const a = (t.artist || '').normalize('NFC').trim() || UNKNOWN_ARTIST;
  if (S.artistImg.has(akey(a))) return [a];
  const parts = splitArtists(a);
  return parts.length ? parts : [UNKNOWN_ARTIST];
}
function artistsList() {
  const m = new Map();
  for (const t of S.tracks) for (const n of artistsOf(t)) {
    const k = akey(n);
    let a = m.get(k);
    if (!a) m.set(k, a = { name: (S.artistImg.get(k) || {}).name || n, key: k, ids: [] });
    a.ids.push(t.id);
  }
  return [...m.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
}
function findArtist(name) {
  const k = akey(name), ids = S.tracks.filter(t => artistsOf(t).some(n => akey(n) === k)).map(t => t.id);
  return { name: (S.artistImg.get(k) || {}).name || (ids.length ? artistsOf(S.byId.get(ids[0])).find(n => akey(n) === k) : name), key: k, ids };
}
// Playlist nghệ sĩ: tự động, cho mỗi nghệ sĩ có từ 2 bài trở lên (nhiều bài nhất trước).
const artistPlaylists = () => artistsList().filter(a => a.ids.length >= 2 && a.key !== akey(UNKNOWN_ARTIST))
  .sort((a, b) => b.ids.length - a.ids.length || norm(a.name).localeCompare(norm(b.name)));
function albumsList() {
  const m = new Map();
  for (const t of S.tracks) { if (!t.album) continue; if (!m.has(t.album)) m.set(t.album, { name: t.album, artist: t.artist, ids: [] }); m.get(t.album).ids.push(t.id); }
  return [...m.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
}

function vLibrary() {
  const cloudBtn = Cloud.ready ? `<button class="icbtn ${Cloud.loggedIn ? 'on' : ''} ${S.syncing ? 'spin' : ''}" data-act="cloud" aria-label="${T('Nhạc từ máy tính')}">${ic('cloud')}</button>` : '';
  let h = `<div class="top"><h1>${T('Thư viện')}</h1><div class="acts">${cloudBtn}
    <button class="icbtn" data-act="info" aria-label="${T('Thông tin')}">${ic('info')}</button>
    <button class="icbtn" data-act="import" aria-label="${T('Thêm nhạc')}">${ic('plus')}</button></div></div>`;
  h += `<div class="chips">` + [['songs', T('Bài hát')], ['playlists', T('Playlist')], ['artists', T('Nghệ sĩ')], ['albums', T('Album')]]
    .map(([k, n]) => `<button class="chip ${S.lib === k ? 'on' : ''}" data-lib="${k}">${n}</button>`).join('') + `</div>`;
  if (!S.tracks.length && S.lib !== 'playlists') return h + emptyHTML();
  if (S.lib === 'songs') {
    const list = S.tracks.slice().sort(S.sort === 'added' ? (a, b) => b.addedAt - a.addedAt : byTitle);
    h += `<div class="dacts"><div class="l" style="gap:6px"><button class="btn" data-act="sort">${ic('sort')} ${S.sort === 'added' ? T('Mới thêm') : 'A–Z'}</button>
      <button class="icbtn" data-act="select" aria-label="${T('Chọn nhiều bài')}">${ic('select')}</button></div>
      <div class="l"><span class="muted" style="align-self:center;margin-right:8px;font-size:13px">${T('{0} bài', list.length)}</span>
      <button class="playround" data-act="shuffleAll" aria-label="${T('Phát ngẫu nhiên')}">${ic('shuffle')}</button></div></div>`;
    h += rowsHTML(list, T('Tất cả bài hát'));
  } else if (S.lib === 'playlists') {
    h += `<div class="row" data-act="newPlaylist"><div class="cover sm" style="background:var(--bg3)">${ic('plus')}</div><div class="meta"><div class="t">${T('Tạo playlist')}</div></div></div>`;
    h += `<div class="row" data-go="liked"><div class="cover sm" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div><div class="meta"><div class="t">${T('Bài hát đã thích')}</div><div class="s">${T('Playlist · {0} bài', liked().length)}</div></div></div>`;
    h += S.playlists.slice().reverse().map(playlistRow).join('');
    const ap = artistPlaylists();
    if (ap.length) h += `<h2>${T('Playlist nghệ sĩ')} <small class="muted">${T('· tự động')}</small></h2>` + ap.map(a => artistRow(a, T('Playlist nghệ sĩ · {0} bài', a.ids.length))).join('');
  } else if (S.lib === 'artists') {
    h += artistsList().map(a => artistRow(a, T('{0} bài', a.ids.length))).join('');
  } else {
    const al = albumsList();
    h += al.length ? `<div class="grid">${al.map(a => `<button class="card" data-go="album:${esc(a.name)}">${groupCover(a.ids, 'md', 'disc', a.name)}<div class="t">${esc(a.name)}</div><div class="s">${esc(shown(a.artist))}</div></button>`).join('')}</div>`
      : `<p class="muted">${T('Chưa có album nào. Album được lấy từ thông tin trong file nhạc, hoặc bạn có thể tự điền qua “Sửa thông tin”.')}</p>`;
  }
  return h;
}

function detail(title, sub, coverH, tracks, opts = {}) {
  const l = listRef(tracks.map(t => t.id), title);
  let h = (opts.tint ? `<div class="dbg" data-tint="${esc(opts.tint)}"></div>` : opts.color ? `<div class="dbg on" style="--dc:${opts.color}"></div>` : '') +
    `<div class="subtop"><button class="icbtn" data-act="back" aria-label="${T('Quay lại')}">${ic('back')}</button></div>
    <div class="dhead">${coverH}<h1>${esc(title)}</h1><div class="muted">${esc(sub)}</div></div>
    <div class="dacts"><div class="l">${opts.menu ? `<button class="icbtn" data-act="${opts.menu}" aria-label="${T('Tùy chọn')}">${ic('more')}</button>` : ''}
    ${opts.edit ? `<button class="icbtn" data-act="${opts.edit}" aria-label="${T('Sửa playlist')}">${ic('edit')}</button>` : ''}
    ${tracks.length ? `<button class="icbtn" data-act="select" aria-label="${T('Chọn nhiều bài')}">${ic('select')}</button>` : ''}</div>
    <div class="l" style="gap:10px">${tracks.length ? `<button class="icbtn" data-playl="${l}" data-shuf="1" aria-label="${T('Phát ngẫu nhiên')}">${ic('shuffle')}</button>
    <button class="playround" data-playl="${l}" aria-label="${T('Phát')}">${ic('play')}</button>` : ''}</div></div>`;
  if (!tracks.length) h += `<p class="muted" style="text-align:center;padding:30px 10px">${opts.emptyMsg || T('Chưa có bài hát nào.')}</p>`;
  h += tracks.map((t, i) => rowHTML(t, l, i, opts.sub ? opts.sub(t) : null)).join('');
  return h;
}
function totalTime(tracks) {
  const s = tracks.reduce((a, t) => a + (t.duration || 0), 0);
  const hh = Math.floor(s / 3600), mm = Math.round((s % 3600) / 60);
  return hh ? T('{0} giờ {1} phút', hh, mm) : T('{0} phút', mm);
}

function vDetail(r) {
  if (r.v === 'profile') return vProfile();
  if (r.v === 'plEdit') return vPlEdit(r);
  if (r.v === 'liked') {
    const tr = liked().sort((a, b) => (b.likedAt || 0) - (a.likedAt || 0) || byTitle(a, b));   // thích gần nhất lên đầu
    return detail(T('Bài hát đã thích'), T('{0} bài · {1}', tr.length, totalTime(tr)),
      `<div class="cover lg" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div>`, tr,
      { emptyMsg: T('Nhấn ♡ ở bài hát bạn thích để lưu vào đây.'), color: '#3f2a99' });
  }
  if (r.v === 'playlist') {
    const p = S.playlists.find(x => x.id === r.a); if (!p) { S.stack.pop(); return vMain(); }
    const tr = plTracks(p);
    S.ctx = { playlist: p };
    return detail(plName(p), T('Playlist · {0} bài · {1}', tr.length, totalTime(tr)), playlistCover(p, 'lg'), tr,
      { menu: 'plMenu', edit: tr.length > 1 ? 'plEdit' : '', emptyMsg: T('Nhấn ⋯ ở một bài hát rồi chọn “Thêm vào playlist”.'),
        tint: tintKey(['cu:pl:' + p.id], p.trackIds.slice().reverse()) });
  }
  if (r.v === 'artist') {
    const a = findArtist(r.a), tr = a.ids.map(id => S.byId.get(id)).sort(byTitle);
    return detail(shown(a.name), T('Playlist nghệ sĩ · {0} bài · {1}', tr.length, totalTime(tr)), artistCover(a, 'lg'), tr,
      { menu: 'arMenu', sub: t => shown(akey(t.artist) === a.key ? t.album || t.artist : t.artist),
        tint: tintKey(['cu:ar:' + a.key, 'ar:' + a.key], newestFirst(a.ids)) });
  }
  if (r.v === 'station') {
    const st = station(r.a); if (!st) { S.stack.pop(); return vMain(); }
    const tr = st.ids.map(id => S.byId.get(id)).filter(Boolean);
    return detail(st.title, [st.sub, tr.length + T(' bài'), totalTime(tr)].filter(Boolean).join(' · '), stationCover(st, 'lg'), tr,
      { menu: 'stMenu', color: st.c[0], emptyMsg: T('Chưa đủ bài để tạo danh sách này.') });
  }
  if (r.v === 'album') {
    const tr = S.tracks.filter(t => t.album === r.a).sort((a, b) => (a.track || 999) - (b.track || 999) || byTitle(a, b));
    return detail(r.a, T('Album · {0} · {1} bài', tr[0] ? shown(tr[0].artist) : '', tr.length), groupCover(tr.map(t => t.id), 'lg', 'disc', r.a), tr,
      { tint: tintKey([], tr.map(t => t.id)) });
  }
  return '';
}
// Sửa playlist: kéo ≡ để đổi thứ tự, nhấn ⊖ để bỏ bài.
function vPlEdit(r) {
  const p = S.playlists.find(x => x.id === r.a); if (!p) { S.stack.pop(); return vMain(); }
  const tr = plTracks(p);
  return `<div class="subtop edit"><button class="icbtn" data-act="back" aria-label="${T('Quay lại')}">${ic('back')}</button><b>${T('Sửa playlist')}</b>
    <button class="btn acc sm" data-act="back">Xong</button></div>
    <div class="dhead">${playlistCover(p, 'md')}<button class="btn" data-act="plRename">${ic('edit')} ${esc(plName(p))}</button>
    <div class="muted">${T('Giữ {0} rồi kéo để đổi thứ tự · nhấn {1} để bỏ bài', ic('drag', 'xs'), ic('minus', 'xs'))}</div></div>
    <div class="sortlist" data-sort="pl">${tr.map(t => `<div class="row edit" data-eid="${esc(t.id)}">
      <button class="icbtn minus" data-unpl="${esc(t.id)}" aria-label="${T('Bỏ khỏi playlist')}">${ic('minus')}</button>${coverHTML(t, 'sm')}
      <div class="meta"><div class="t">${esc(shown(t.title))}</div><div class="s">${esc(shown(t.artist))}</div></div>
      <span class="handle" aria-label="${T('Kéo để đổi thứ tự')}">${ic('drag')}</span></div>`).join('')}</div>` +
    (tr.length ? '' : T('<p class="muted" style="text-align:center;padding:30px 10px">Playlist trống.</p>'));
}
// Đổi thứ tự các bài có trên máy này; bài chỉ có trên máy khác giữ nguyên vị trí.
async function reorderPlaylist(p, f, t) {
  const vis = plTracks(p).map(x => x.id);
  if (f === t || f < 0 || t < 0 || f >= vis.length || t >= vis.length) return;
  const [id] = vis.splice(f, 1); vis.splice(t, 0, id);
  const here = new Set(vis); let k = 0;
  p.trackIds = p.trackIds.map(x => here.has(x) ? vis[k++] : x);
  await touchPlaylist(p); render();
}
async function removeFromPlaylist(p, ids) {
  const gone = new Set(ids);
  p.trackIds = p.trackIds.filter(x => !gone.has(x));
  await touchPlaylist(p); render();
}

function vProfile() {
  const plays = S.tracks.reduce((a, t) => a + (t.playCount || 0), 0);
  const fav = artistsList().filter(a => a.key !== akey(UNKNOWN_ARTIST))
    .map(a => ({ ...a, plays: a.ids.reduce((n, id) => n + (S.byId.get(id).playCount || 0), 0) }))
    .filter(a => a.plays).sort((a, b) => b.plays - a.plays).slice(0, 6);
  const email = Cloud.loggedIn && Cloud.user ? Cloud.user.email : '';
  let h = `<div class="subtop"><button class="icbtn" data-act="back" aria-label="${T('Quay lại')}">${ic('back')}</button></div>
    <div class="dhead"><button class="avbtn big" data-act="avatar" aria-label="${T('Đổi ảnh đại diện')}">${avatarHTML('lg')}<span class="cam">${ic('image')}</span></button>
    <h1>${esc(displayName())}</h1><div class="muted">${email ? esc(email) : T('Khách')}</div></div>
    ${email ? '' : `<p class="guest-note">${ic('info')}<span>${T('Bạn đang dùng như khách — nhạc chỉ lưu trên trình duyệt này.')}</span></p>`}
    <div class="stats"><div><b>${S.tracks.length}</b><small>${T('bài hát')}</small></div><div><b>${S.playlists.length}</b><small>playlist</small></div>
    <div><b>${liked().length}</b><small>${T('đã thích')}</small></div><div><b>${plays}</b><small>${T('lượt nghe')}</small></div></div>`;
  h += listenChartHTML();
  h += `<div class="plist">
    <button class="it" data-act="avatar">${ic('image')}<span>${T('Đổi ảnh đại diện')}</span></button>
    ${S.artIds.has('me:avatar') ? `<button class="it" data-act="avatarDel">${ic('trash')}<span>${T('Xóa ảnh đại diện')}</span></button>` : ''}
    <button class="it" data-act="rename">${ic('edit')}<span>${T('Đổi tên hiển thị')}</span></button>
    ${Cloud.ready ? `<button class="it" data-act="cloud">${ic('cloud')}<span>${Cloud.loggedIn ? T('Nhạc từ máy tính (Supabase)') : T('Chủ sở hữu? Đăng nhập')}</span></button>` : ''}
    <button class="it" data-act="info">${ic('info')}<span>${T('Thông tin bộ nhớ')}</span></button>
    ${Cloud.loggedIn ? `<button class="it danger" data-act="logout">${ic('logout')}<span>${T('Đăng xuất')}</span></button>
    <button class="it danger" data-act="logoutAll">${ic('logout')}<span>${T('Đăng xuất khỏi mọi thiết bị')}</span></button>` : ''}</div>`;
  if (fav.length) h += `<h2>${T('Nghệ sĩ bạn nghe nhiều')}</h2><div class="hscroll">${fav.map(a => artistCard({ ...a, ids: a.ids })).join('')}</div>`;
  return h;
}
/* Biểu đồ đường: thời gian nghe theo ngày (Tuần, Tháng) hoặc theo tháng (Năm). Một chuỗi số liệu nên không cần chú thích;
   rê chuột / chạm / phím mũi tên để xem số của từng điểm; có bảng số liệu cho trình đọc màn hình. */
const LC = { range: 'week', idx: -1, data: null };
const LC_RANGES = [['week', T('Tuần'), T('7 ngày qua')], ['month', T('Tháng'), T('30 ngày qua')], ['year', T('Năm'), T('12 tháng qua')]];
function listenChartHTML() {
  const ser = LC.data = listenSeries(listenAll(), LC.range), total = ser.reduce((a, x) => a + x.secs, 0);
  const from = localStorage.getItem('gd_listen_from'), [, , sub] = LC_RANGES.find(r => r[0] === LC.range);
  const nDev = Object.keys(Listen.others).length;
  const syncNote = !Cloud.ready ? '' : !Cloud.loggedIn ? T('Chỉ tính trên máy này. Đăng nhập để cộng thời gian nghe từ các máy khác.')
    : !Cloud.features.listening ? T('Chưa cộng được thời gian nghe từ các máy khác: chạy lại supabase/setup.sql trên Supabase.')
    : nDev ? T('Cộng từ {0} máy của bạn.', nDev + 1) : '';
  const top = ser.reduce((a, x) => x.secs > a.secs ? x : a, ser[0]);
  const fd = from ? from.split('-').reverse().slice(0, 2).map(Number).join('/') : '';
  return `<section class="lchart" aria-label="${T('Thời gian nghe nhạc')}">
    <div class="lc-head"><div><small>${T('Thời gian nghe')}</small><b>${fmtListen(total)}</b><span class="lc-sub">${sub}</span></div>
    <div class="seg" role="group" aria-label="${T('Khoảng thời gian')}">${LC_RANGES.map(([k, n]) =>
      `<button data-lr="${k}" class="${LC.range === k ? 'on' : ''}" aria-pressed="${LC.range === k}">${n}</button>`).join('')}</div></div>
    <div class="lc-plot"><canvas tabindex="0" role="img" aria-label="${esc(T('Biểu đồ thời gian nghe {0}: tổng {1}{2}', sub, fmtListen(total), top.secs ? T(', nhiều nhất {0} ({1})', fmtListen(top.secs), top.full) : ''))}"></canvas><div class="lc-tip" aria-hidden="true"><b></b><span></span></div></div>
    ${from && ser[0].key < from ? `<p class="lc-note muted">${T('Trước {0}: ước tính từ lần nghe gần nhất của mỗi bài. Từ {1}: thời gian nghe thật.', fd, fd)}</p>` : ''}
    ${syncNote ? `<p class="lc-note muted">${esc(syncNote)}</p>` : ''}
    <details><summary>${T('Xem dạng bảng')}</summary><table><thead><tr><th>${LC.range === 'year' ? T('Tháng') : T('Ngày')}</th><th>${T('Thời gian nghe')}</th></tr></thead>
    <tbody>${ser.slice().reverse().map(x => `<tr><td>${esc(x.full)}</td><td>${fmtListen(x.secs)}</td></tr>`).join('')}</tbody></table></details></section>`;
}
function drawListenChart() {
  const cv = document.querySelector('#view .lc-plot canvas'); if (!cv) return;
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
  const ser = LC.data || listenSeries(listenAll(), LC.range), n = ser.length, dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const css = getComputedStyle(document.documentElement), col = v => css.getPropertyValue(v).trim();
  const acc = col('--acc') || '#ff7a59', mut = col('--mut') || '#9b9ba8', grid = col('--line') || '#2c2c35', surf = col('--bg2') || '#18181e';
  const ax = niceAxis(Math.max(0, ...ser.map(x => x.secs)));
  const L = 30, R = 10, T = 20, B = 22, pw = W - L - R, ph = H - T - B;
  const X = i => L + (n > 1 ? i * pw / (n - 1) : pw / 2), Y = secs => T + ph - Math.min(1, secs / ax.div / ax.top) * ph;
  g.font = `11px ${getComputedStyle(document.body).fontFamily}`;
  g.fillStyle = mut; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(ax.unit, 0, 0);
  g.lineWidth = 1; g.strokeStyle = grid; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let v = 0; v <= ax.top + 1e-9; v += ax.step) {
    const y = Math.round(Y(v * ax.div)) + 0.5;
    g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke();
    g.fillText(String(+v.toFixed(1)).replace('.', ','), L - 6, y);
  }
  g.textAlign = 'center'; g.textBaseline = 'top';
  const every = n > 12 ? 5 : W < 360 && n > 7 ? 2 : 1;
  ser.forEach((x, i) => { if ((n - 1 - i) % every === 0) g.fillText(x.label, Math.min(W - R - 8, Math.max(L + 8, X(i))), T + ph + 7); });
  // vùng tô nhạt + đường 2px
  g.beginPath(); ser.forEach((x, i) => i ? g.lineTo(X(i), Y(x.secs)) : g.moveTo(X(i), Y(x.secs)));
  g.lineTo(X(n - 1), T + ph); g.lineTo(X(0), T + ph); g.closePath();
  g.globalAlpha = 0.12; g.fillStyle = acc; g.fill(); g.globalAlpha = 1;
  g.beginPath(); ser.forEach((x, i) => i ? g.lineTo(X(i), Y(x.secs)) : g.moveTo(X(i), Y(x.secs)));
  g.lineWidth = 2; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = acc; g.stroke();
  const dot = i => { g.beginPath(); g.arc(X(i), Y(ser[i].secs), 4, 0, 7); g.fillStyle = acc; g.fill(); g.lineWidth = 2; g.strokeStyle = surf; g.stroke(); };
  const tip = cv.parentNode.querySelector('.lc-tip');
  if (LC.idx >= 0 && LC.idx < n) {
    const i = LC.idx, x = Math.round(X(i)) + 0.5;
    g.beginPath(); g.moveTo(x, T); g.lineTo(x, T + ph); g.lineWidth = 1; g.strokeStyle = mut; g.stroke();
    dot(i);
    tip.querySelector('b').textContent = fmtListen(ser[i].secs); tip.querySelector('span').textContent = ser[i].full;
    tip.classList.add('on');
    const tw = tip.offsetWidth;
    tip.style.left = Math.min(W - tw, Math.max(0, X(i) - tw / 2)) + 'px';
    tip.style.top = Math.max(0, Y(ser[i].secs) - tip.offsetHeight - 12) + 'px';
  } else { dot(n - 1); tip.classList.remove('on'); }
  if (!cv._wired) {
    cv._wired = true;
    const pick = e => { const r = cv.getBoundingClientRect(), nn = (LC.data || []).length || 1;
      LC.idx = Math.max(0, Math.min(nn - 1, Math.round((e.clientX - r.left - L) / Math.max(1, r.width - L - R) * (nn - 1)))); drawListenChart(); };
    cv.addEventListener('pointermove', pick); cv.addEventListener('pointerdown', pick);
    cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { LC.idx = -1; drawListenChart(); } });
    cv.addEventListener('focus', () => { if (LC.idx < 0) { LC.idx = n - 1; drawListenChart(); } });
    cv.addEventListener('blur', () => { LC.idx = -1; drawListenChart(); });
    cv.addEventListener('keydown', e => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return;
      e.preventDefault(); LC.idx = Math.max(0, Math.min(n - 1, (LC.idx < 0 ? n - 1 : LC.idx) + d)); drawListenChart();
    });
  }
}
addEventListener('resize', () => drawListenChart());

function vMain() { return S.tab === 'home' ? vHome() : S.tab === 'search' ? vSearch() : S.tab === 'settings' ? vSettings() : vLibrary(); }

/* ---------------- Cài đặt: giao diện (theme.js) và ngôn ngữ (i18n.js) ---------------- */
const THEME_OPTS = [['dark', 'Tối', 'Mặc định'], ['light', 'Sáng', ''], ['pink', 'Hồng', '']];
function vSettings() {
  const th = window.THEME || 'dark';
  return `<div class="top"><h1>${T('Cài đặt')}</h1></div>
    <h2>${T('Giao diện')}</h2>
    <div class="themes" role="radiogroup" aria-label="${T('Giao diện')}">${THEME_OPTS.map(([id, name, note]) =>
      `<button class="thm thm-${id} ${th === id ? 'on' : ''}" data-theme-pick="${id}" role="radio" aria-checked="${th === id}">
        <span class="thv"><i></i><i></i><i></i></span><b>${T(name)}</b>${note ? `<small>${T(note)}</small>` : ''}</button>`).join('')}</div>
    <h2>${T('Ngôn ngữ')}</h2>
    <div class="langs" role="radiogroup" aria-label="${T('Ngôn ngữ')}">${LANGS.map(([id, name]) =>
      `<button class="it lang ${LANG === id ? 'on' : ''}" data-lang-pick="${id}" role="radio" aria-checked="${LANG === id}" lang="${id}">
        <span>${esc(name)}</span>${LANG === id ? ic('check') : ''}</button>`).join('')}</div>
    <p class="muted setnote">${T('Lời chào ở Trang chủ luôn đổi qua nhiều thứ tiếng, không theo cài đặt ngôn ngữ.')}</p>`;
}
function pickTheme(id) {
  applyTheme(id);
  document.querySelectorAll('[data-theme-pick]').forEach(b => {
    const on = b.dataset.themePick === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
  });
}
function pickLang(id) {
  if (id === LANG) return;
  try { localStorage.setItem('gd_lang', id); } catch (e) {}
  location.reload();
}

function render() {
  S.lists = []; S.ctx = null;
  const r = route();
  const view = $('#view');
  if (S.tab === 'search' && !S.stack.length && $('#q') && document.activeElement === $('#q')) {
    $('#sres').innerHTML = searchResults(); hydrateArt($('#sres')); return; // giữ bàn phím khi đang gõ
  }
  view.innerHTML = S.stack.length ? vDetail(r) : vMain();
  hydrateArt(view); tintHeader();
  view.classList.toggle('selmode', !!S.sel); updateSelBar();
  const sl = view.querySelector('[data-sort="pl"]');
  if (sl) { const p = S.playlists.find(x => x.id === r.a); sortable(sl, '.row', (f, t) => reorderPlaylist(p, f, t)); }
  const q = $('#q');
  if (q) q.addEventListener('input', () => { S.q = q.value; S.lists = []; $('#sres').innerHTML = searchResults(); hydrateArt($('#sres')); });
  if (q) q.addEventListener('input', () => { tq.value = S.q; });
  renderSide();
  if ($('#greet')) typewriter();
  if (view.querySelector('.lc-plot')) { LC.idx = -1; drawListenChart(); }
}

/* ---------------- xử lý chạm trong nội dung ---------------- */
$('#view').addEventListener('click', e => {
  if (Date.now() - longPressAt < 700) { e.preventDefault(); return; }       // vừa nhấn giữ để chọn: bỏ qua cú chạm này
  const selRow = e.target.closest('.row[data-id]');
  if (selRow && (S.sel || e.ctrlKey || e.metaKey) && !e.target.closest('[data-act]')) { toggleSel(selRow.dataset.id); return; }
  if (S.sel && e.target.closest('[data-l]')) return;
  if (e.target.closest('.handle')) return;
  const un = e.target.closest('[data-unpl]');
  if (un) { const p = S.playlists.find(x => x.id === route().a); if (p) removeFromPlaylist(p, [un.dataset.unpl]); return; }
  const more = e.target.closest('[data-more]');
  if (more) { trackMenu(more.dataset.more, S.ctx); return; }
  const act = e.target.closest('[data-act]');
  if (act) { doAct(act.dataset.act); return; }
  const lr = e.target.closest('[data-lr]');
  if (lr) { LC.range = lr.dataset.lr; LC.idx = -1; render(); return; }
  const tp = e.target.closest('[data-theme-pick]');
  if (tp) { pickTheme(tp.dataset.themePick); return; }
  const lp = e.target.closest('[data-lang-pick]');
  if (lp) { pickLang(lp.dataset.langPick); return; }
  const lib = e.target.closest('[data-lib]');
  if (lib) { S.lib = lib.dataset.lib; render(); return; }
  const pl = e.target.closest('[data-playl]');
  if (pl) { const L = S.lists[+pl.dataset.playl]; startQueue(L.ids, 0, { shuffle: !!pl.dataset.shuf, from: L.from }); return; }
  const g = e.target.closest('[data-go]');
  if (g) { const s = g.dataset.go, k = s.indexOf(':'); go(k < 0 ? { v: s } : { v: s.slice(0, k), a: s.slice(k + 1) }); return; }
  const row = e.target.closest('[data-l]');
  if (row) {
    const L = S.lists[+row.dataset.l], i = +row.dataset.i;
    if (cur() && cur().id === L.ids[i] && !S.needsLoad) { openPlayer(); if (audio.paused) audio.play().catch(() => {}); return; }
    S.shuffle = false; startQueue(L.ids, i, { from: L.from });
  }
});
const fileInput = $('#file');
fileInput.addEventListener('change', () => { const f = fileInput.files; importFiles(f).finally(() => { fileInput.value = ''; }); });

function doAct(a) {
  if (a === 'import') fileInput.click();
  else if (a === 'back') back();
  else if (a === 'shuffleAll') startQueue(S.tracks.map(t => t.id), 0, { shuffle: true, from: T('Tất cả bài hát') });
  else if (a === 'sort') { S.sort = S.sort === 'title' ? 'added' : 'title'; saveState(); render(); }
  else if (a === 'newPlaylist') createPlaylist();
  else if (a === 'plMenu') { const p = S.playlists.find(x => x.id === route().a); if (p) playlistMenu(p); }
  else if (a === 'arMenu') artistMenu(findArtist(route().a));
  else if (a === 'stMenu') { const st = station(route().a); if (st) stationMenu(st); }
  else if (a === 'plEdit') go({ v: 'plEdit', a: route().a });
  else if (a === 'plRename') { const p = S.playlists.find(x => x.id === route().a); if (p) renamePlaylist(p); }
  else if (a === 'select') enterSelect();
  else if (a === 'hideInstall') { localStorage.setItem('gd_hideInstall', '1'); render(); }
  else if (a === 'help') showHelp();
  else if (a === 'info') showInfo();
  else if (a === 'cloud') cloudMenu();
  else if (a === 'profile') go({ v: 'profile' });
  else if (a === 'avatar') pickImage(changeAvatar);
  else if (a === 'avatarDel') removeAvatar();
  else if (a === 'rename') renameMe();
  else if (a === 'logout') logout();
  else if (a === 'logoutAll') logout(true);
}

function showHelp() {
  openOverlay(`<div class="sheet"><div class="grab"></div><div class="title">${T('Cách đưa nhạc vào {0}', DEVICE_NAME)}</div>
    <p><b>${T('Cách nhanh nhất (đồng bộ từ máy tính):')}</b> ${T('bỏ file nhạc vào thư mục')} <b>music</b> ${T('trên máy tính (chỉ cần đặt tên file là tên bài: nghệ sĩ và ảnh bìa được tự tìm), nháy đúp')} <b>them_nhac.bat</b>${T('. Trong app: Thư viện → nút ☁ → đăng nhập (chỉ cần một lần). Từ đó, mỗi lần mở app hoặc kéo trang xuống, bài mới sẽ tự hiện. Tải lên xong có thể xóa nhạc trên máy tính; muốn xóa bài thì xóa ngay trong app.')}</p>
    <p style="margin-top:14px"><b>${T('Hoặc nhập thủ công:')}</b></p>
    <p><b>${T('1. Chép nhạc từ máy tính Windows lên iCloud Drive:')}</b> ${T('vào icloud.com → iCloud Drive (hoặc dùng app iCloud cho Windows) và tải các file MP3/M4A lên một thư mục, ví dụ “Nhac”.')}</p>
    <p><b>${T('Cách khác:')}</b> ${T('tải file nhạc trực tiếp bằng Safari trên iPhone (file sẽ nằm trong app Tệp → Tải về), hoặc cắm cáp và dùng iTunes → Chia sẻ tệp.')}</p>
    <p><b>${T('2. Trong app này:')}</b> ${T('nhấn')} <b>+</b> → <b>${T('Duyệt')}</b> ${T('→ mở thư mục chứa nhạc → nhấn')} <b>${T('Chọn')}</b> ${T('ở góc trên → chọn nhiều bài →')} <b>${T('Mở')}</b>.</p>
    <p>${T('Nhạc được sao chép vào app nên nghe được cả khi không có mạng. Hỗ trợ MP3, M4A/AAC, WAV, FLAC, AIFF. Nhạc mua trên Apple Music/iTunes có DRM sẽ không dùng được.')}</p></div>`);
}
async function showInfo() {
  let used = '';
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate();
    used = `<p>${T('Dung lượng đang dùng:')} <b>${(e.usage / 1048576).toFixed(0)} MB</b>${e.quota ? T(' / khoảng {0} GB cho phép', (e.quota / 1073741824).toFixed(1)) : ''}.</p>`; } } catch (e) {}
  const bytes = S.tracks.reduce((a, t) => a + (t.size || 0), 0);
  const cl = S.tracks.filter(t => t.cloud).length;
  openOverlay(`<div class="sheet"><div class="grab"></div><div class="title">${T('Giai Điệu')}</div>
    <p><b>${S.tracks.length}</b> ${T('bài hát ·')} <b>${(bytes / 1048576).toFixed(0)} MB</b> · <b>${S.playlists.length}</b> ${T('playlist · tổng {0}', totalTime(S.tracks))}</p>${used}
    ${cl ? `<p>${T('{0} bài đồng bộ từ máy tính qua Supabase (kho riêng tư, chỉ tài khoản của bạn đọc được). Xóa app khỏi màn hình chính thì chỉ mất bản đã tải; đăng nhập lại là có.', cl)}</p>` : ''}
    <p>${T('Nhạc thêm bằng nút + chỉ lưu trong trình duyệt trên {0} này, không gửi đi đâu. Xóa dữ liệu trình duyệt{1} thì nhạc đó cũng bị xóa.', DEVICE_NAME, IS_IOS ? T(' hoặc xóa app khỏi màn hình chính') : '')}</p>
    ${IS_IOS ? `<button class="it" data-h>${ic('info')}<span>${T('Cách đưa nhạc vào {0}', DEVICE_NAME)}</span></button>` : ''}</div>`);
  const h = overlay.querySelector('[data-h]'); if (h) h.onclick = showHelp;
}

/* ---------------- chọn nhiều bài ----------------
   Nhấn giữ một bài (máy tính: chuột phải, hoặc Ctrl / ⌘ + bấm), hoặc nút "Chọn": chạm để chọn / bỏ chọn từng bài,
   rồi dùng thanh tác vụ phía dưới: phát, phát tiếp, thêm vào danh sách chờ / playlist, thích, tải về, bỏ khỏi playlist. */
let longPressAt = 0;
const selBar = $('#selbar');
function enterSelect(id) {
  S.sel = { ids: new Set(id ? [id] : []) };
  render();
}
function exitSelect() { S.sel = null; render(); }
function toggleSel(id) {
  if (!S.sel) S.sel = { ids: new Set() };
  if (S.sel.ids.has(id)) S.sel.ids.delete(id); else S.sel.ids.add(id);
  $('#view').classList.add('selmode');
  document.querySelectorAll(`#view .row[data-id="${CSS.escape(id)}"]`).forEach(r => r.classList.toggle('sel', S.sel.ids.has(id)));
  updateSelBar();
}
// Các bài đã chọn, theo thứ tự trên màn hình.
function selIds() {
  if (!S.sel) return [];
  const order = [...new Set([...document.querySelectorAll('#view .row[data-id]')].map(r => r.dataset.id))];
  const out = order.filter(id => S.sel.ids.has(id) && S.byId.has(id));
  for (const id of S.sel.ids) if (!out.includes(id) && S.byId.has(id)) out.push(id);
  return out;
}
function updateSelBar() {
  const on = !!S.sel;
  selBar.classList.toggle('hidden', !on); $('#app').classList.toggle('selecting', on);
  if (!on) return;
  const ids = selIds(), list = ids.map(id => S.byId.get(id)), n = ids.length;
  $('#selN').textContent = n ? T('Đã chọn {0} bài', n) : T('Chạm để chọn bài');
  const r = route(), pl = r.v === 'playlist' && S.playlists.find(x => x.id === r.a);
  const allLiked = n && list.every(t => t.liked), dl = list.filter(t => t.cloud && !S.have.has(t.id)).length;
  const acts = [['play', 'play', T('Phát')], ['next', 'next1', T('Phát tiếp')], ['queue', 'addq', T('Thêm vào chờ')], ['playlist', 'plus', 'Playlist'],
    ['like', allLiked ? 'heartf' : 'heart', allLiked ? T('Bỏ thích') : T('Thích')]];
  if (dl) acts.push(['download', 'download', T('Tải về')]);
  if (pl) acts.push(['unpl', 'x', T('Bỏ khỏi playlist')]);
  selBar.querySelector('.sb-acts').innerHTML = acts.map(([k, i, l]) => `<button data-s="${k}" ${n ? '' : 'disabled'}>${ic(i)}<small>${l}</small></button>`).join('');
}
selBar.addEventListener('click', async e => {
  const b = e.target.closest('[data-s]'); if (!b || b.disabled) return;
  const k = b.dataset.s;
  if (k === 'cancel') return exitSelect();
  if (k === 'all') {
    for (const r of document.querySelectorAll('#view .row[data-id]')) S.sel.ids.add(r.dataset.id);
    render(); return;
  }
  const ids = selIds(), list = ids.map(id => S.byId.get(id));
  if (!ids.length) return;
  const r = route(), pl = r.v === 'playlist' && S.playlists.find(x => x.id === r.a);
  exitSelect();
  if (k === 'play') { S.shuffle = false; startQueue(ids, 0, { from: T('{0} bài đã chọn', ids.length) }); }
  else if (k === 'next') playNext(ids);
  else if (k === 'queue') addToQueue(ids);
  else if (k === 'playlist') addToPlaylistSheet(ids);
  else if (k === 'like') {
    const on = !list.every(t => t.liked);
    await setLiked(list, on); updatePlayerUI(); render();
    toast(on ? T('Đã thích {0} bài', ids.length) : T('Đã bỏ thích {0} bài', ids.length));
  } else if (k === 'unpl' && pl) { await removeFromPlaylist(pl, ids); toast(T('Đã bỏ {0} bài khỏi playlist', ids.length)); }
  else if (k === 'download') downloadMany(list.filter(t => t.cloud && !S.have.has(t.id)));
});
async function downloadMany(list) {
  let ok = 0;
  for (const t of list) {
    try { await downloadTrack(t, (got, total) => toast(T('Đang tải {0}/{1}: {2}', ok + 1, list.length, t.title) + (total ? ` ${Math.floor(got / total * 100)}%` : ''), 60000)); ok++; }
    catch (e) { if (e.status === 0) break; }
  }
  toast(T('Đã tải {0}/{1} bài về máy', ok, list.length), 3000);
}
// Nhấn giữ một bài để bắt đầu chọn (iPhone / Android); chuột phải trên máy tính.
(() => {
  const view = $('#view');
  let timer = 0, x0 = 0, y0 = 0, fired = false;
  const cancel = () => { clearTimeout(timer); timer = 0; };
  view.addEventListener('pointerdown', e => {
    const row = e.target.closest('.row[data-id]');
    if (!row || e.target.closest('.more, .handle, [data-act]') || (e.pointerType === 'mouse')) return;
    x0 = e.clientX; y0 = e.clientY; cancel();
    timer = setTimeout(() => {
      timer = 0; longPressAt = Date.now(); fired = true;
      if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {}
      if (S.sel) toggleSel(row.dataset.id); else enterSelect(row.dataset.id);
    }, 480);
  });
  view.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
  // Thả tay sau khi nhấn giữ (dù giữ bao lâu): cú chạm đi kèm không được bỏ chọn bài vừa chọn.
  view.addEventListener('pointerup', () => { cancel(); if (fired) { fired = false; longPressAt = Date.now(); } }, { passive: true });
  ['pointercancel', 'scroll'].forEach(ev => view.addEventListener(ev, cancel, { passive: true }));
  view.addEventListener('contextmenu', e => {
    const row = e.target.closest('.row[data-id]'); if (!row) return;
    e.preventDefault();
    // Android: nhấn giữ vừa chọn bài xong thì trình duyệt còn mở menu ngữ cảnh: bỏ qua, không bỏ chọn lại.
    if (fired || timer || Date.now() - longPressAt < 1500) { cancel(); return; }
    longPressAt = Date.now();
    if (S.sel) toggleSel(row.dataset.id); else enterSelect(row.dataset.id);
  });
})();
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.sel) exitSelect(); });

/* ---------------- icon tĩnh trong HTML ---------------- */
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ic(el.dataset.ic); });

/* ---------------- hiệu ứng nền ----------------
   Máy có chuột + màn hình rộng: lưới chấm mờ, rê chuột tới đâu các chấm gần đó sáng xanh và bị hút về phía con trỏ
   (canvas, chỉ vẽ lại khi chuột di chuyển hoặc chấm còn đang trôi về chỗ cũ). Điện thoại / tablet: vài đốm lấp lánh
   nhẹ bằng CSS (chạy trên GPU, gần như không tốn pin). Tắt chuyển động khi máy bật "giảm chuyển động". */
(function backgroundFx() {
  const box = $('#fx'), cv = box.querySelector('canvas'), ctx = cv.getContext && cv.getContext('2d');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const GAP = 26, R = 150;
  let mode = '', dots = [], W = 0, H = 0, dpr = 1, raf = 0, mx = -1e4, my = -1e4, C = null;
  // màu chấm theo giao diện (biến --dot, --dota, --dotglow trong style.css)
  function colors() {
    const cs = getComputedStyle(document.documentElement), rgb = v => (cs.getPropertyValue(v).trim() || '255,255,255').split(',').map(Number);
    return { dot: rgb('--dot'), a: parseFloat(cs.getPropertyValue('--dota')) || 0.14, glow: rgb('--dotglow'),
      // lõi chấm sáng: giao diện Tối giữ đúng màu xanh nhạt như trước; Sáng / Hồng dùng màu phát sáng đậm hơn
      core: document.documentElement.dataset.theme ? [rgb('--dotglow'), rgb('--dotglow')] : [[200, 215, 255], [110, 195, 255]] };
  }
  function sparkles() {
    const n = Math.min(36, Math.round(innerWidth * innerHeight / 15000));
    for (let k = 0; k < n; k++) {
      const i = document.createElement('i'), st = i.style, z = (1.2 + Math.random() * 1.8).toFixed(1) + 'px';
      st.left = (Math.random() * 100).toFixed(2) + '%'; st.top = (Math.random() * 100).toFixed(2) + '%'; st.width = st.height = z;
      st.setProperty('--d', (4 + Math.random() * 7).toFixed(1) + 's');
      st.setProperty('--dl', (-Math.random() * 11).toFixed(1) + 's');
      st.setProperty('--o', (0.25 + Math.random() * 0.5).toFixed(2));
      box.append(i);
    }
  }
  function grid() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    dots = [];
    for (let y = GAP / 2; y < H; y += GAP) for (let x = GAP / 2; x < W; x += GAP) dots.push({ x, y, ox: 0, oy: 0, g: 0 });
    draw();
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!C) C = colors();
    ctx.fillStyle = `rgba(${C.dot},${C.a})`;
    const hot = []; let moving = false;
    for (const d of dots) {
      const dx = mx - d.x, dy = my - d.y, far = Math.abs(dx) > R || Math.abs(dy) > R;
      let tx = 0, ty = 0, tg = 0;
      if (!far) { const dist = Math.hypot(dx, dy); if (dist < R) { const t = 1 - dist / R, k = t * t; tx = dx * k * 0.4; ty = dy * k * 0.4; tg = k; } }
      if (far && !d.g && !d.ox && !d.oy) { ctx.fillRect(d.x - 0.8, d.y - 0.8, 1.6, 1.6); continue; }
      d.ox += (tx - d.ox) * 0.16; d.oy += (ty - d.oy) * 0.16; d.g += (tg - d.g) * 0.16;
      if (Math.abs(tx - d.ox) + Math.abs(ty - d.oy) < 0.05 && Math.abs(tg - d.g) < 0.004) { d.ox = tx; d.oy = ty; d.g = tg; } else moving = true;
      if (d.g > 0.015) hot.push(d); else ctx.fillRect(d.x + d.ox - 0.8, d.y + d.oy - 0.8, 1.6, 1.6);
    }
    for (const d of hot) {
      const x = d.x + d.ox, y = d.y + d.oy;
      ctx.fillStyle = `rgba(${C.glow},${(d.g * 0.38).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, 2.5 + d.g * 7, 0, 7); ctx.fill();
      const [[r0, g0, b0], [r1, g1, b1]] = C.core, k = d.g;
      ctx.fillStyle = `rgba(${Math.round(r0 + (r1 - r0) * k)},${Math.round(g0 + (g1 - g0) * k)},${Math.round(b0 + (b1 - b0) * k)},${(0.3 + d.g * 0.7).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, 1 + d.g * 2, 0, 7); ctx.fill();
    }
    return moving;
  }
  const loop = () => { raf = 0; if (draw()) raf = requestAnimationFrame(loop); };
  const kick = () => { if (!raf && mode === 'dots') raf = requestAnimationFrame(loop); };
  function setup() {
    const want = fine.matches && isDesk() && ctx ? 'dots' : 'sparkle';
    if (want === mode) { if (mode === 'dots') grid(); return; }
    mode = want;
    box.querySelectorAll('i').forEach(n => n.remove());
    cv.style.display = mode === 'dots' ? 'block' : 'none';
    if (mode === 'dots') grid(); else sparkles();
  }
  addEventListener('pointermove', e => {
    if (mode !== 'dots' || e.pointerType !== 'mouse' || reduceMotion.matches) return;
    if (player.classList.contains('open')) { if (mx > -1e4) { mx = my = -1e4; kick(); } return; }
    mx = e.clientX; my = e.clientY; kick();
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { mx = my = -1e4; kick(); });
  // Đổi zoom trình duyệt / tỉ lệ màn hình (kéo cửa sổ sang màn hình khác) cũng đổi devicePixelRatio: vẽ lại cho nét và khớp chuột.
  let rt; const later = () => { clearTimeout(rt); rt = setTimeout(setup, 150); };
  addEventListener('resize', later);
  (function watchDpr() {
    const mq = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const f = () => { mq.removeEventListener('change', f); later(); watchDpr(); };
    if (mq.addEventListener) mq.addEventListener('change', f);
  })();
  fine.addEventListener && fine.addEventListener('change', setup);
  addEventListener('gd-theme', () => { C = null; if (mode === 'dots') draw(); });   // đổi giao diện: vẽ lại bằng màu mới
  setup();
})();

/* ---------------- khởi động ---------------- */
function hideSplash() {
  const sp = $('#splash'); if (!sp) return;
  sp.classList.add('out'); setTimeout(() => sp.remove(), 450);
}
// Không cho trang của tên miền khác nhúng app (lừa bấm "Xóa vĩnh viễn", "Đăng xuất"…). GitHub Pages không đặt
// được header chống nhúng (frame-ancestors), nên kiểm tra bằng mã: trang chứa app phải cùng tên miền.
function framedByOtherSite() {
  if (window.top === window.self) return false;
  try { return window.top.location.origin !== location.origin; } catch (e) { return true; }
}
(async function init() {
  if (framedByOtherSite()) {
    document.body.innerHTML = T('<p style="padding:24px;color:#fff">Giai Điệu không chạy khi bị nhúng vào trang khác. Hãy mở trực tiếp.</p>');
    return;
  }
  try {
    db = await openDB();
    const [tracks, pls] = await Promise.all([dbAll('tracks'), dbAll('playlists')]);
    tracks.forEach(addTrackToState);
    S.playlists = pls.sort((a, b) => a.createdAt - b.createdAt);
    for (const p of S.playlists) if (p.synced === undefined) { p.synced = false; p.dirty = p.dirty || 1; }   // playlist tạo trước khi có đồng bộ
    S.artIds = new Set(await dbKeys('art')); // chỉ đọc khóa, chưa nạp ảnh
    S.have = new Set(await dbKeys('blobs'));
    loadArtistImgs(); loadArCu(); loadMe(); backfillListen();
  } catch (e) {
    console.error(e); hideSplash();
    $('#view').innerHTML = `<div class="empty"><h2>${T('Không mở được bộ nhớ')}</h2><p>${T('Hãy tắt chế độ Duyệt web riêng tư rồi mở lại app.')}</p></div>`;
    return;
  }
  restoreState();
  try { render(); updatePlayerUI(); updateTimerTxt(); } finally { hideSplash(); }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // Kết nối Supabase sau khi giao diện đã hiện, để mở app nhanh kể cả khi mạng chậm.
  if (await Cloud.init()) { render(); syncCloud({ quiet: true }); }
})();

// Quay lại app sau một lúc: đồng bộ lại (tối đa 5 phút một lần).
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Cloud.loggedIn && Date.now() - lastSync > 5 * 60000) syncCloud({ quiet: true });
});
