/* Giai Điệu — kết nối Supabase: đăng nhập, lấy danh sách bài, tải nhạc và ảnh bìa.
   Gọi thẳng REST API bằng fetch, không cần thư viện supabase-js.

   Bảo mật: app chỉ có KHÓA CÔNG KHAI (supabase/config.json). Mọi dữ liệu nằm trong kho riêng tư;
   chỉ khi đăng nhập, máy chủ mới cho đọc nhạc của chính tài khoản đó (xem supabase/setup.sql).
   Phiên đăng nhập (token) lưu trong localStorage của app trên máy này. */
'use strict';
const Cloud = (() => {
  const SESSION_KEY = 'gd_session';
  const COLS = 'id,title,artist,album,track_no,duration,size,mime,audio_path,cover_path,sha256,created_at,updated_at';
  const PL_COLS = 'id,name,track_ids,cover_path,created_at,updated_at';
  let cfg = null, session = null, refreshing = null;
  // Tính năng cần bản supabase/setup.sql mới (cột liked, bảng playlists). Chưa chạy lại file đó thì app vẫn chạy,
  // chỉ tạm không đồng bộ bài đã thích / playlist (và nhắc bạn chạy lại).
  // mood: cột genre, features (playlist theo tâm trạng); listening: bảng thời gian nghe (biểu đồ ở Hồ sơ)
  const features = { likes: true, playlists: true, mood: true, listening: true };
  const missingColumn = e => e.code === '42703' || e.code === 'PGRST204' || /column .*(does not exist|could not find)/i.test(e.message);
  const missingTable = e => e.code === 'PGRST205' || e.code === '42P01' || e.status === 404;

  class CloudError extends Error {
    constructor(status, message, code = '') { super(message); this.status = status; this.code = code; }
  }

  function loadSession() {
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { session = null; }
  }
  function setSession(s) {
    if (s) {
      const exp = s.expires_at ? s.expires_at * 1000 : Date.now() + (s.expires_in || 3600) * 1000;
      session = { access: s.access_token, refresh: s.refresh_token, exp,
        user: { id: s.user && s.user.id, email: s.user && s.user.email } };
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      session = null; localStorage.removeItem(SESSION_KEY);
    }
  }

  /* Chỉ nhận cấu hình an toàn: Supabase qua HTTPS (mật khẩu và phiên đăng nhập không bao giờ đi qua kết nối
     không mã hóa; http chỉ cho máy chủ thử nghiệm trên chính máy này), và khóa phải là khóa CÔNG KHAI:
     lỡ dán nhầm khóa bí mật (secret / service_role) thì app từ chối dùng, không gửi nó đi đâu. */
  function safeConfig(c) {
    if (!c || typeof c.url !== 'string' || typeof c.publishableKey !== 'string') return false;
    let u; try { u = new URL(c.url); } catch (e) { return false; }
    const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return false;
    if (/^sb_secret_/i.test(c.publishableKey) || jwtRole(c.publishableKey) === 'service_role') return false;
    if (c.bucket != null && !/^[a-z0-9_-]{1,63}$/.test(c.bucket)) return false;
    return true;
  }
  function jwtRole(k) {
    try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch (e) { return null; }
  }

  // Đọc cấu hình công khai (URL + khóa công khai). Không có cấu hình thì tính năng đồng bộ bị tắt.
  async function init(url = 'supabase/config.json') {
    loadSession();
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (r.ok) { const c = await r.json(); if (safeConfig(c)) cfg = { bucket: 'library', ...c, url: c.url.replace(/\/$/, '') }; }
    } catch (e) { /* không có mạng và chưa có bản lưu: vẫn chạy được phần nghe offline */ }
    return !!cfg;
  }

  async function parseError(res) {
    let msg = res.statusText || T('lỗi {0}', res.status), code = '';
    try {
      const j = await res.json();
      msg = j.msg || j.message || j.error_description || j.error || msg;
      code = String(j.code || j.error_code || j.error || '');
    } catch (e) {}
    return new CloudError(res.status, msg, code);
  }

  async function call(method, path, { body, blob, headers = {}, auth = true, raw = false, retry = true } = {}) {
    if (!cfg) throw new CloudError(0, T('Chưa cấu hình Supabase'));
    const h = { apikey: cfg.publishableKey, ...headers };
    if (auth) h.Authorization = 'Bearer ' + await accessToken();
    let payload = blob;                                    // blob: gửi nguyên file (tải ảnh lên kho)
    if (body !== undefined) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    let res;
    try { res = await fetch(cfg.url + path, { method, headers: h, body: payload, cache: 'no-store' }); }
    catch (e) { throw new CloudError(0, T('Không kết nối được, hãy kiểm tra mạng')); }
    if (!res.ok) {
      const err = await parseError(res);
      // Token bị từ chối (hết hạn sớm, đồng hồ máy lệch…): xin token mới rồi thử lại một lần.
      // REST API trả 401; kho file trả 400/403 kèm thông báo "jwt …".
      if (auth && retry && session && (err.status === 401 || (err.status < 500 && /jwt|token/i.test(err.message)))) {
        await refresh(true);
        return call(method, path, { body, blob, headers, auth, raw, retry: false });
      }
      throw err;
    }
    if (raw) return res;
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  async function accessToken() {
    if (!session) throw new CloudError(401, T('Chưa đăng nhập'), 'not_logged_in');
    if (Date.now() > session.exp - 60000) await refresh();
    return session.access;
  }

  // Xin token mới bằng refresh token. Chỉ chạy một yêu cầu cùng lúc (refresh token chỉ dùng được một lần).
  function refresh(force) {
    if (refreshing) return refreshing;
    if (!force && session && Date.now() <= session.exp - 60000) return Promise.resolve();
    refreshing = (async () => {
      try {
        if (!session) throw new CloudError(401, T('Chưa đăng nhập'), 'not_logged_in');
        const s = await call('POST', '/auth/v1/token?grant_type=refresh_token',
          { body: { refresh_token: session.refresh }, auth: false });
        setSession(s);
      } catch (e) {
        if (e.status === 400 || e.status === 401 || e.status === 403) {   // phiên đã bị thu hồi / hết hạn hẳn
          setSession(null);
          throw new CloudError(401, T('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại'), 'session_expired');
        }
        throw e;   // lỗi mạng: giữ phiên, thử lại sau
      } finally { refreshing = null; }
    })();
    return refreshing;
  }

  async function login(email, password) {
    try {
      setSession(await call('POST', '/auth/v1/token?grant_type=password', { body: { email, password }, auth: false }));
    } catch (e) {
      if (e.status === 400 || e.status === 401) throw new CloudError(e.status, T('Sai email hoặc mật khẩu'), 'invalid_credentials');
      throw e;
    }
    return session.user;
  }

  // everywhere = false: chỉ đăng xuất máy này. true: thu hồi phiên trên MỌI thiết bị (ví dụ khi mất điện thoại);
  // trường hợp này phải thành công, nếu không thì báo lỗi để bạn biết các máy khác vẫn còn đăng nhập.
  async function logout(everywhere = false) {
    try { if (session) await call('POST', `/auth/v1/logout?scope=${everywhere ? 'global' : 'local'}`, { retry: false }); }
    catch (e) { if (everywhere) throw e; /* chỉ máy này: vẫn xóa phiên trên máy */ }
    setSession(null);
  }

  async function listTracks() {
    let rows = [];
    const page = 1000;
    // Thử lại mỗi lần (có thể bạn vừa chạy lại setup.sql): đủ cột mới → thiếu cột genre/features → thiếu cả cột liked.
    const tries = [[true, true], [true, false], [false, false]];
    let k = 0;
    for (;;) {
      const [likes, mood] = tries[k];
      const cols = COLS + (likes ? ',liked,liked_at' : '') + (mood ? ',genre,features' : '');
      let batch;
      try { batch = await call('GET', `/rest/v1/tracks?select=${cols}&order=created_at&limit=${page}&offset=${rows.length}`); }
      catch (e) {
        if (k === tries.length - 1 || !missingColumn(e)) throw e;
        k++; rows = []; continue;                                      // chưa có cột mới: đọc như bản cũ
      }
      features.likes = likes; features.mood = mood;
      rows.push(...batch);
      if (batch.length < page) return rows;
    }
  }

  async function setLike(id, liked, at) {
    try {
      await call('PATCH', `/rest/v1/tracks?id=eq.${encodeURIComponent(id)}`,
        { body: { liked: !!liked, liked_at: liked && at ? new Date(at).toISOString() : null }, headers: { Prefer: 'return=minimal' } });
    } catch (e) { if (missingColumn(e)) features.likes = false; throw e; }
  }

  // Playlist: một dòng mỗi playlist, khóa (owner, id). Ghi bằng "upsert": tạo mới hoặc ghi đè bản trên máy chủ.
  async function listPlaylists() {
    const rows = [], page = 1000;
    for (;;) {
      let batch;
      try { batch = await call('GET', `/rest/v1/playlists?select=${PL_COLS}&order=created_at&limit=${page}&offset=${rows.length}`); }
      catch (e) { if (missingTable(e)) features.playlists = false; throw e; }
      features.playlists = true;
      rows.push(...batch);
      if (batch.length < page) return rows;
    }
  }
  async function savePlaylist(p) {
    try {
      await call('POST', '/rest/v1/playlists?on_conflict=owner,id', {
        body: { owner: session.user.id, id: p.id, name: p.name, track_ids: p.trackIds, cover_path: p.cover || null,
          created_at: new Date(p.createdAt || Date.now()).toISOString() },
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    } catch (e) { if (missingTable(e)) features.playlists = false; throw e; }
  }
  async function deletePlaylist(id) {
    try { await call('DELETE', `/rest/v1/playlists?id=eq.${encodeURIComponent(id)}`, { headers: { Prefer: 'return=minimal' } }); }
    catch (e) { if (missingTable(e)) features.playlists = false; throw e; }
  }

  // Thời gian nghe: mỗi máy một dòng (owner, device), log = { 'YYYY-MM-DD': giây }. Máy nào chỉ ghi dòng của máy đó.
  async function listListening() {
    try { const rows = await call('GET', '/rest/v1/listening?select=device,log,updated_at&limit=200'); features.listening = true; return rows; }
    catch (e) { if (missingTable(e)) features.listening = false; throw e; }
  }
  async function saveListening(device, log) {
    try {
      await call('POST', '/rest/v1/listening?on_conflict=owner,device', {
        body: { owner: session.user.id, device, log }, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
      features.listening = true;
    } catch (e) { if (missingTable(e)) features.listening = false; throw e; }
  }

  async function updateTrack(id, fields) {
    await call('PATCH', `/rest/v1/tracks?id=eq.${encodeURIComponent(id)}`, { body: fields, headers: { Prefer: 'return=minimal' } });
  }

  // Xóa hẳn một bài: dòng trong bảng trước (app không bao giờ thấy bài mất file), rồi tới file trên kho.
  async function deleteTrack(id, paths) {
    await call('DELETE', `/rest/v1/tracks?id=eq.${encodeURIComponent(id)}`, { headers: { Prefer: 'return=minimal' } });
    const ps = paths.filter(Boolean);
    if (ps.length) {
      try { await call('DELETE', `/storage/v1/object/${cfg.bucket}`, { body: { prefixes: ps } }); }
      catch (e) { /* file còn sót chỉ tốn chỗ, bài đã bị xóa */ }
    }
  }

  // Ảnh nghệ sĩ do tools/tai_len.py tải lên: <tài khoản>/artists/<tên nghệ sĩ dạng base64url>.<mã băm>.jpg
  function artistFromObject(f) {
    const p = String(f || '').split('.');
    if (p.length !== 3 || p[2] !== 'jpg' || !p[0]) return null;
    try {
      const b = atob(p[0].replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - p[0].length % 4) % 4));
      return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(b, c => c.charCodeAt(0))) || null;
    } catch (e) { return null; }
  }
  async function listArtistFolder() {
    const uid = session && session.user && session.user.id;
    if (!uid) return { folder: '', names: [] };
    const folder = `${uid}/artists/`, names = [], page = 1000;
    for (let off = 0; ; off += page) {
      const batch = await call('POST', `/storage/v1/object/list/${cfg.bucket}`, { body: { prefix: folder, limit: page, offset: off } });
      for (const o of batch || []) if (o && typeof o.name === 'string') names.push(o.name);
      if (!batch || batch.length < page) return { folder, names };
    }
  }
  async function listArtistImages() {
    const { folder, names } = await listArtistFolder(), out = [];
    for (const f of names) { const name = artistFromObject(f); if (name) out.push({ name, path: folder + f }); }
    return out;
  }
  /* Ảnh playlist nghệ sĩ bạn tự chọn trong app: <tài khoản>/artists/<khóa nghệ sĩ dạng base64url>.<thời điểm>.cu.jpg
     (4 phần, nên tools/tai_len.py và listArtistImages bỏ qua, không lẫn với ảnh Deezer). */
  const b64url = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function artistCoverPath(key) {
    return `${session.user.id}/artists/${b64url(key)}.${Date.now()}.cu.jpg`;
  }
  async function listArtistCovers() {
    const { folder, names } = await listArtistFolder(), out = [];
    for (const f of names) {
      const p = f.split('.');
      if (p.length !== 4 || p[2] !== 'cu' || p[3] !== 'jpg' || !/^\d{1,16}$/.test(p[1])) continue;
      const key = artistFromObject(p[0] + '.x.jpg');
      if (key) out.push({ key, stamp: +p[1], path: folder + f });
    }
    return out;
  }

  // Link tạm (mặc định 1 giờ, hết hạn thì app tự chuyển sang bản tải về) để thẻ <audio> phát thẳng từ kho, không phải chờ tải cả bài.
  async function signUrl(path, expiresIn = 3600) {
    const r = await call('POST', `/storage/v1/object/sign/${cfg.bucket}/${objectPath(path)}`, { body: { expiresIn } });
    const u = r && (r.signedURL || r.signedUrl);
    if (!u) throw new CloudError(500, T('Không tạo được link phát nhạc'));
    return /^https?:/.test(u) ? u : cfg.url + '/storage/v1' + (u.startsWith('/') ? u : '/' + u);
  }

  async function upload(path, blob, mime) {
    await call('POST', `/storage/v1/object/${cfg.bucket}/${objectPath(path)}`,
      { blob, headers: { 'Content-Type': mime, 'x-upsert': 'true', 'cache-control': '31536000' } });
  }
  async function remove(paths) {
    const ps = paths.filter(Boolean);
    if (ps.length) await call('DELETE', `/storage/v1/object/${cfg.bucket}`, { body: { prefixes: ps } });
  }

  // Hồ sơ (tên hiển thị, đường dẫn ảnh đại diện) lưu trong user_metadata của tài khoản Supabase.
  async function getProfile() {
    const u = await call('GET', '/auth/v1/user');
    const m = (u && u.user_metadata) || {};
    return { email: u && u.email, name: m.display_name || '', avatar: m.avatar_path || '' };
  }
  async function updateProfile(fields) {
    const data = {};
    if ('name' in fields) data.display_name = fields.name;
    if ('avatar' in fields) data.avatar_path = fields.avatar;
    await call('PUT', '/auth/v1/user', { body: { data } });
  }

  const objectPath = p => p.split('/').map(encodeURIComponent).join('/');

  // Tải một file trong kho riêng tư. onProgress(đã tải, tổng) để hiện phần trăm.
  async function download(path, onProgress) {
    const res = await call('GET', `/storage/v1/object/authenticated/${cfg.bucket}/${objectPath(path)}`, { raw: true });
    const type = (res.headers.get('Content-Type') || '').split(';')[0];
    const total = +res.headers.get('Content-Length') || 0;
    if (!onProgress || !res.body || !res.body.getReader) return new Blob([await res.arrayBuffer()], { type });
    const reader = res.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length; onProgress(got, total);
    }
    return new Blob(parts, { type });
  }

  return {
    init, safeConfig, login, logout, listTracks, updateTrack, deleteTrack, listArtistImages, listArtistCovers, artistCoverPath, artistFromObject, download, CloudError,
    signUrl, upload, remove, getProfile, updateProfile, setLike, listPlaylists, savePlaylist, deletePlaylist,
    listListening, saveListening, features,
    get ready() { return !!cfg; },
    get user() { return session && session.user; },
    get loggedIn() { return !!session; },
  };
})();
