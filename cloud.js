/* Giai Điệu — kết nối Supabase: đăng nhập, lấy danh sách bài, tải nhạc và ảnh bìa.
   Gọi thẳng REST API bằng fetch, không cần thư viện supabase-js.

   Bảo mật: app chỉ có KHÓA CÔNG KHAI (supabase/config.json). Mọi dữ liệu nằm trong kho riêng tư;
   chỉ khi đăng nhập, máy chủ mới cho đọc nhạc của chính tài khoản đó (xem supabase/setup.sql).
   Phiên đăng nhập (token) lưu trong localStorage của app trên máy này. */
'use strict';
const Cloud = (() => {
  const SESSION_KEY = 'gd_session';
  const COLS = 'id,title,artist,album,track_no,duration,size,mime,audio_path,cover_path,sha256,created_at,updated_at';
  let cfg = null, session = null, refreshing = null;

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

  // Đọc cấu hình công khai (URL + khóa công khai). Không có cấu hình thì tính năng đồng bộ bị tắt.
  async function init(url = 'supabase/config.json') {
    loadSession();
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (r.ok) { const c = await r.json(); if (c.url && c.publishableKey) cfg = { bucket: 'library', ...c, url: c.url.replace(/\/$/, '') }; }
    } catch (e) { /* không có mạng và chưa có bản lưu: vẫn chạy được phần nghe offline */ }
    return !!cfg;
  }

  async function parseError(res) {
    let msg = res.statusText || 'lỗi ' + res.status, code = '';
    try {
      const j = await res.json();
      msg = j.msg || j.message || j.error_description || j.error || msg;
      code = String(j.code || j.error_code || j.error || '');
    } catch (e) {}
    return new CloudError(res.status, msg, code);
  }

  async function call(method, path, { body, headers = {}, auth = true, raw = false, retry = true } = {}) {
    if (!cfg) throw new CloudError(0, 'Chưa cấu hình Supabase');
    const h = { apikey: cfg.publishableKey, ...headers };
    if (auth) h.Authorization = 'Bearer ' + await accessToken();
    if (body !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    let res;
    try { res = await fetch(cfg.url + path, { method, headers: h, body, cache: 'no-store' }); }
    catch (e) { throw new CloudError(0, 'Không kết nối được, hãy kiểm tra mạng'); }
    if (!res.ok) {
      const err = await parseError(res);
      // Token bị từ chối (hết hạn sớm, đồng hồ máy lệch…): xin token mới rồi thử lại một lần.
      // REST API trả 401; kho file trả 400/403 kèm thông báo "jwt …".
      if (auth && retry && session && (err.status === 401 || (err.status < 500 && /jwt|token/i.test(err.message)))) {
        await refresh(true);
        return call(method, path, { body: body && JSON.parse(body), headers, auth, raw, retry: false });
      }
      throw err;
    }
    if (raw) return res;
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  async function accessToken() {
    if (!session) throw new CloudError(401, 'Chưa đăng nhập', 'not_logged_in');
    if (Date.now() > session.exp - 60000) await refresh();
    return session.access;
  }

  // Xin token mới bằng refresh token. Chỉ chạy một yêu cầu cùng lúc (refresh token chỉ dùng được một lần).
  function refresh(force) {
    if (refreshing) return refreshing;
    if (!force && session && Date.now() <= session.exp - 60000) return Promise.resolve();
    refreshing = (async () => {
      try {
        if (!session) throw new CloudError(401, 'Chưa đăng nhập', 'not_logged_in');
        const s = await call('POST', '/auth/v1/token?grant_type=refresh_token',
          { body: { refresh_token: session.refresh }, auth: false });
        setSession(s);
      } catch (e) {
        if (e.status === 400 || e.status === 401 || e.status === 403) {   // phiên đã bị thu hồi / hết hạn hẳn
          setSession(null);
          throw new CloudError(401, 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại', 'session_expired');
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
      if (e.status === 400 || e.status === 401) throw new CloudError(e.status, 'Sai email hoặc mật khẩu', 'invalid_credentials');
      throw e;
    }
    return session.user;
  }

  async function logout() {
    try { if (session) await call('POST', '/auth/v1/logout', { retry: false }); } catch (e) { /* bỏ qua: vẫn xóa phiên trên máy */ }
    setSession(null);
  }

  async function listTracks() {
    const rows = [], page = 1000;
    for (;;) {
      const batch = await call('GET', `/rest/v1/tracks?select=${COLS}&order=created_at&limit=${page}&offset=${rows.length}`);
      rows.push(...batch);
      if (batch.length < page) return rows;
    }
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
  async function listArtistImages() {
    const uid = session && session.user && session.user.id;
    if (!uid) return [];
    const folder = `${uid}/artists/`, out = [], page = 1000;
    for (let off = 0; ; off += page) {
      const batch = await call('POST', `/storage/v1/object/list/${cfg.bucket}`, { body: { prefix: folder, limit: page, offset: off } });
      for (const o of batch || []) { const name = artistFromObject(o.name); if (name) out.push({ name, path: folder + o.name }); }
      if (!batch || batch.length < page) return out;
    }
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
    init, login, logout, listTracks, updateTrack, deleteTrack, listArtistImages, artistFromObject, download, CloudError,
    get ready() { return !!cfg; },
    get user() { return session && session.user; },
    get loggedIn() { return !!session; },
  };
})();
