/* Giai Điệu — trình nghe nhạc cá nhân, không quảng cáo.
   Chạy hoàn toàn trên máy: nhạc lưu trong IndexedDB của trình duyệt. */
'use strict';

/* ---------------- tiện ích ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
const fmt = t => { if (!isFinite(t) || t < 0) t = 0; t = Math.floor(t);
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const byTitle = (a, b) => norm(a.title).localeCompare(norm(b.title));
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

/* ---------------- icon ---------------- */
const IC = {
  home: ['s', '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'],
  search: ['s', '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'],
  library: ['s', '<path d="M5 3v18M10 3v18M15 4l5 16"/>'],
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
};
function ic(n, cls = '') { const d = IC[n]; return `<svg class="ic ${d[0]} ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d[1]}</svg>`; }

/* ---------------- cơ sở dữ liệu (IndexedDB) ---------------- */
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('giaidieu', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('tracks', { keyPath: 'id' });
      d.createObjectStore('blobs');
      d.createObjectStore('art');
      d.createObjectStore('playlists', { keyPath: 'id' });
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
function dbCursorAll(s, fn) {
  return new Promise(res => {
    const r = store(s).openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { fn(c.key, c.value); c.continue(); } else res(); };
    r.onerror = () => res();
  });
}

/* ---------------- đọc thông tin bài hát (ID3 / MP4) ---------------- */
const bstr = (u8, p, n) => { let s = ''; for (let i = 0; i < n && p + i < u8.length; i++) s += String.fromCharCode(u8[p + i]); return s; };
const u32 = (u8, p) => ((u8[p] << 24) >>> 0) + (u8[p + 1] << 16) + (u8[p + 2] << 8) + u8[p + 3];
const syncsafe = (u8, p) => (u8[p] & 127) * 2097152 + (u8[p + 1] & 127) * 16384 + (u8[p + 2] & 127) * 128 + (u8[p + 3] & 127);

function decodeStr(bytes, enc) {
  let label = 'utf-8';
  if (enc === 0) label = 'windows-1252';
  else if (enc === 1) label = (bytes[0] === 0xFE && bytes[1] === 0xFF) ? 'utf-16be' : 'utf-16le';
  else if (enc === 2) label = 'utf-16be';
  let s = '';
  try { s = new TextDecoder(label).decode(bytes); } catch (e) { s = bstr(bytes, 0, bytes.length); }
  return s.replace(/^﻿/, '').split('\0')[0].trim();
}

function parseAPIC(d, v22) {
  const enc = d[0]; let p = 1, mime;
  if (v22) { mime = bstr(d, 1, 3).toLowerCase() === 'png' ? 'image/png' : 'image/jpeg'; p = 4; }
  else { const e = d.indexOf(0, p); mime = bstr(d, p, e - p).toLowerCase(); p = e + 1; }
  if (!mime.includes('/')) mime = mime.includes('png') ? 'image/png' : 'image/jpeg';
  p++; // loại ảnh
  if (enc === 1 || enc === 2) { while (p + 1 < d.length && !(d[p] === 0 && d[p + 1] === 0)) p += 2; p += 2; }
  else { while (p < d.length && d[p] !== 0) p++; p++; }
  if (p >= d.length) return null;
  return new Blob([d.slice(p)], { type: mime });
}

function parseID3(u8) {
  const ver = u8[3], flags = u8[5], size = syncsafe(u8, 6);
  const end = Math.min(10 + size, u8.length), out = { tagEnd: 10 + size + (flags & 0x10 ? 10 : 0) };
  let p = 10;
  if (flags & 0x40) p += ver === 4 ? syncsafe(u8, 10) : u32(u8, 10) + 4;
  while (p + 10 < end) {
    let id, fs, hl;
    if (ver === 2) { id = bstr(u8, p, 3); fs = (u8[p + 3] << 16) | (u8[p + 4] << 8) | u8[p + 5]; hl = 6; }
    else { id = bstr(u8, p, 4); fs = ver === 4 ? syncsafe(u8, p + 4) : u32(u8, p + 4); hl = 10; }
    if (!/^[A-Z0-9]{3,4}$/.test(id) || fs <= 0 || p + hl + fs > u8.length) break;
    const d = u8.subarray(p + hl, p + hl + fs);
    switch (id) {
      case 'TIT2': case 'TT2': out.title = decodeStr(d.subarray(1), d[0]); break;
      case 'TPE1': case 'TP1': out.artist = decodeStr(d.subarray(1), d[0]); break;
      case 'TPE2': case 'TP2': out.albumArtist = decodeStr(d.subarray(1), d[0]); break;
      case 'TALB': case 'TAL': out.album = decodeStr(d.subarray(1), d[0]); break;
      case 'TRCK': case 'TRK': out.track = parseInt(decodeStr(d.subarray(1), d[0]), 10) || 0; break;
      case 'APIC': case 'PIC': if (!out.art) { try { out.art = parseAPIC(d, id === 'PIC'); } catch (e) {} } break;
    }
    p += hl + fs;
  }
  return out;
}

function mp3Duration(u8, start) {
  let p = start; const lim = Math.min(u8.length - 4, start + 100000);
  while (p < lim && !(u8[p] === 0xFF && (u8[p + 1] & 0xE0) === 0xE0)) p++;
  if (p >= lim) return 0;
  const b1 = u8[p + 1], b2 = u8[p + 2], b3 = u8[p + 3];
  const ver = (b1 >> 3) & 3, layer = (b1 >> 1) & 3, bri = b2 >> 4, sri = (b2 >> 2) & 3, ch = b3 >> 6;
  if (ver === 1 || layer === 0 || bri === 0 || bri === 15 || sri === 3) return 0;
  const v1 = ver === 3;
  const sr = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }[ver][sri];
  const br = (v1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
                 : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[bri] * 1000;
  const spf = layer === 3 ? 384 : (layer === 2 || v1) ? 1152 : 576;
  const x = p + 4 + (v1 ? (ch === 3 ? 17 : 32) : (ch === 3 ? 9 : 17));
  const tag = bstr(u8, x, 4);
  if ((tag === 'Xing' || tag === 'Info') && (u32(u8, x + 4) & 1)) return u32(u8, x + 8) * spf / sr;
  if (bstr(u8, p + 36, 4) === 'VBRI') return u32(u8, p + 50) * spf / sr;
  return br ? (u8.length - p) * 8 / br : 0;
}

function parseMP4(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = {};
  const keys = { '©nam': 'title', '©ART': 'artist', aART: 'albumArtist', '©alb': 'album' };
  (function walk(s, e, inIlst) {
    let p = s;
    while (p + 8 <= e) {
      let size = dv.getUint32(p), hl = 8; const type = bstr(u8, p + 4, 4);
      if (size === 1) { size = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12); hl = 16; }
      else if (size === 0) size = e - p;
      if (size < hl) break;
      const cs = p + hl, ce = Math.min(p + size, e);
      if (type === 'moov' || type === 'udta' || type === 'ilst') walk(cs, ce, type === 'ilst');
      else if (type === 'meta') walk(bstr(u8, cs + 4, 4) === 'hdlr' ? cs : cs + 4, ce);
      else if (type === 'mvhd') {
        const v = u8[cs];
        const ts = v === 1 ? dv.getUint32(cs + 20) : dv.getUint32(cs + 12);
        const du = v === 1 ? dv.getUint32(cs + 24) * 4294967296 + dv.getUint32(cs + 28) : dv.getUint32(cs + 16);
        if (ts) out.duration = du / ts;
      } else if (inIlst && bstr(u8, cs + 4, 4) === 'data') {
        const ds = dv.getUint32(cs), kind = dv.getUint32(cs + 8) & 0xFFFFFF;
        const payload = u8.subarray(cs + 16, Math.min(cs + ds, ce));
        if (keys[type]) out[keys[type]] = new TextDecoder('utf-8').decode(payload).trim();
        else if (type === 'covr' && !out.art) out.art = new Blob([payload.slice()], { type: kind === 14 ? 'image/png' : 'image/jpeg' });
        else if (type === 'trkn' && payload.length >= 4) out.track = (payload[2] << 8) | payload[3];
      }
      p += size;
    }
  })(0, u8.length, false);
  return out;
}

function parseTags(buf, filename) {
  const u8 = new Uint8Array(buf);
  let t = {};
  try {
    if (bstr(u8, 0, 3) === 'ID3') { t = parseID3(u8); t.duration = mp3Duration(u8, t.tagEnd); }
    else if (bstr(u8, 4, 4) === 'ftyp') t = parseMP4(u8);
    else if (u8[0] === 0xFF && (u8[1] & 0xE0) === 0xE0) t.duration = mp3Duration(u8, 0);
  } catch (e) { console.warn('tag', e); }
  const base = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  if (!t.title) {
    const m = base.match(/^(.+?)\s+-\s+(.+)$/);
    if (m && !t.artist) { t.artist = m[1].replace(/^\d+[.\s-]+/, ''); t.title = m[2]; }
    else t.title = base.replace(/^\d+[.\s-]+/, '') || base;
  }
  t.artist = t.artist || t.albumArtist || 'Nghệ sĩ không rõ';
  return t;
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
function guessType(n) {
  const e = (n.split('.').pop() || '').toLowerCase();
  return { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', ogg: 'audio/ogg', opus: 'audio/ogg' }[e] || 'audio/mpeg';
}

/* ---------------- trạng thái ---------------- */
const S = {
  tracks: [], byId: new Map(), playlists: [], art: new Map(),
  queue: [], orig: null, qi: -1, shuffle: false, repeat: 'off', from: '',
  tab: 'home', stack: [], lib: 'songs', sort: 'title', q: '',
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
  return `<div class="sh">${coverHTML(t, 'sm')}<div class="meta"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.artist)}</div></div></div>`;
}
// fields: [{name,label,value}] -> Promise<obj|null>
function form(title, fields, okLabel = 'Lưu') {
  return new Promise(res => {
    openOverlay(`<form class="modal"><h3>${esc(title)}</h3>` +
      fields.map(f => `<label>${esc(f.label)}</label><input name="${f.name}" value="${esc(f.value || '')}" autocomplete="off">`).join('') +
      `<div class="mb"><button type="button" class="btn" data-x>Hủy</button><button class="btn acc">${esc(okLabel)}</button></div></form>`, true, () => res(null));
    const f = overlay.querySelector('form');
    f.querySelector('[data-x]').onclick = () => closeOverlay();
    f.onsubmit = e => {
      e.preventDefault();
      const v = {}; fields.forEach(x => v[x.name] = f.elements[x.name].value.trim());
      overlayClose = null; closeOverlay(); res(v);
    };
    setTimeout(() => f.elements[fields[0].name].focus(), 50);
  });
}
function confirmBox(title, msg, okLabel) {
  return new Promise(res => {
    openOverlay(`<div class="modal"><h3>${esc(title)}</h3><p class="muted">${esc(msg)}</p>
      <div class="mb"><button class="btn" data-x>Hủy</button><button class="btn acc" data-ok>${esc(okLabel)}</button></div></div>`, true, () => res(false));
    overlay.querySelector('[data-x]').onclick = () => closeOverlay();
    overlay.querySelector('[data-ok]').onclick = () => { overlayClose = null; closeOverlay(); res(true); };
  });
}

/* ---------------- ảnh bìa ---------------- */
const GRADS = [['#ff7a59', '#e8456b'], ['#6a5cff', '#2ec5ff'], ['#16a085', '#3ad29f'], ['#f7b733', '#fc4a1a'],
  ['#8e44ad', '#e84393'], ['#2c3e50', '#4ca1af'], ['#c0392b', '#8e44ad'], ['#11998e', '#38ef7d']];
function grad(seed) { const g = GRADS[hash(seed) % GRADS.length]; return `background:linear-gradient(135deg,${g[0]},${g[1]})`; }
function coverHTML(t, size = '', icon = 'note', seed) {
  const url = t && S.art.get(t.id);
  if (url) return `<div class="cover ${size}"><img src="${url}" alt="" loading="lazy"></div>`;
  return `<div class="cover ${size}" style="${grad(seed || (t ? t.album || t.title : 'x'))}">${ic(icon)}</div>`;
}
function firstWithArt(ids) { for (const id of ids) if (S.art.has(id)) return S.byId.get(id); return S.byId.get(ids[0]); }
function groupCover(ids, size, icon, seed) { return coverHTML(firstWithArt(ids), size, icon, seed); }

/* ---------------- thư viện ---------------- */
function addTrackToState(t) { S.tracks.push(t); S.byId.set(t.id, t); }
async function saveTrack(t) { await dbPut('tracks', t); }

async function importFiles(files) {
  files = Array.from(files);
  if (!files.length) return;
  let added = 0, skipped = 0, failed = 0;
  const known = new Set(S.tracks.map(t => norm(t.title) + '|' + norm(t.artist) + '|' + t.size));
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    toast(`Đang thêm ${i + 1}/${files.length}…`, 60000);
    try {
      if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|flac|aiff?|ogg|opus)$/i.test(f.name)) { skipped++; continue; }
      const buf = await f.arrayBuffer();
      const tag = parseTags(buf, f.name);
      const key = norm(tag.title) + '|' + norm(tag.artist) + '|' + f.size;
      if (known.has(key)) { skipped++; continue; }
      const blob = new Blob([buf], { type: f.type || guessType(f.name) });
      let duration = tag.duration || 0;
      if (!duration) {
        duration = await mediaDuration(blob);
        if (duration < 0) { failed++; continue; } // iPhone không phát được định dạng này
      }
      const t = { id: uid(), title: tag.title, artist: tag.artist, album: tag.album || '', track: tag.track || 0,
        duration, size: f.size, addedAt: Date.now(), playCount: 0, lastPlayed: 0, liked: false };
      await dbPut('blobs', blob, t.id);
      if (tag.art) { await dbPut('art', tag.art, t.id); S.art.set(t.id, URL.createObjectURL(tag.art)); }
      await saveTrack(t);
      addTrackToState(t); known.add(key); added++;
    } catch (e) { console.error(e); failed++; }
  }
  let msg = `Đã thêm ${added} bài`;
  if (skipped) msg += `, bỏ qua ${skipped} (trùng hoặc không phải nhạc)`;
  if (failed) msg += `, lỗi ${failed}`;
  toast(msg, 3500);
  if (added && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  render();
}

async function deleteTrack(id) {
  const t = S.byId.get(id); if (!t) return;
  if (!await confirmBox('Xóa bài hát?', `“${t.title}” sẽ bị xóa khỏi app. File gốc trong app Tệp vẫn còn.`, 'Xóa')) return;
  await dbDel('tracks', id); await dbDel('blobs', id); await dbDel('art', id);
  S.tracks = S.tracks.filter(x => x.id !== id); S.byId.delete(id);
  if (S.art.has(id)) { URL.revokeObjectURL(S.art.get(id)); S.art.delete(id); }
  for (const p of S.playlists) if (p.trackIds.includes(id)) { p.trackIds = p.trackIds.filter(x => x !== id); await dbPut('playlists', p); }
  const wasCur = S.queue[S.qi] === id;
  const ci = S.queue.indexOf(id);
  S.queue = S.queue.filter(x => x !== id);
  if (S.orig) S.orig = S.orig.filter(x => x !== id);
  if (ci >= 0 && ci < S.qi) S.qi--;
  if (wasCur) {
    audio.pause(); audio.removeAttribute('src');
    if (S.qi >= S.queue.length) S.qi = S.queue.length - 1;
    if (S.qi >= 0) { S.needsLoad = true; S.pendingPos = 0; }
  }
  saveState(); updatePlayerUI(); render(); toast('Đã xóa');
}

async function editTrack(id) {
  const t = S.byId.get(id);
  const v = await form('Sửa thông tin', [
    { name: 'title', label: 'Tên bài hát', value: t.title },
    { name: 'artist', label: 'Nghệ sĩ', value: t.artist },
    { name: 'album', label: 'Album', value: t.album }]);
  if (!v) return;
  t.title = v.title || t.title; t.artist = v.artist || 'Nghệ sĩ không rõ'; t.album = v.album;
  await saveTrack(t); updatePlayerUI(); render();
}

async function toggleLike(id) {
  const t = S.byId.get(id); if (!t) return;
  t.liked = !t.liked; await saveTrack(t);
  toast(t.liked ? 'Đã thêm vào Bài hát đã thích' : 'Đã bỏ thích');
  updatePlayerUI(); render();
}

/* ---------------- playlist ---------------- */
async function createPlaylist(firstTrack) {
  const v = await form('Tạo playlist', [{ name: 'name', label: 'Tên playlist', value: `Playlist của tôi #${S.playlists.length + 1}` }], 'Tạo');
  if (!v || !v.name) return null;
  const p = { id: uid(), name: v.name, trackIds: firstTrack ? [firstTrack] : [], createdAt: Date.now() };
  await dbPut('playlists', p); S.playlists.push(p);
  toast(firstTrack ? `Đã thêm vào “${p.name}”` : 'Đã tạo playlist');
  render(); return p;
}
function addToPlaylistSheet(id) {
  const items = [{ label: 'Tạo playlist mới', icon: 'plus', fn: () => createPlaylist(id) }]
    .concat(S.playlists.map(p => ({ label: p.name, icon: 'list', fn: async () => {
      if (p.trackIds.includes(id)) return toast('Bài này đã có trong playlist');
      p.trackIds.push(id); await dbPut('playlists', p); toast(`Đã thêm vào “${p.name}”`); render();
    } })));
  sheet(items, '<div class="title">Thêm vào playlist</div>');
}
async function playlistMenu(p) {
  sheet([
    { label: 'Đổi tên', icon: 'edit', fn: async () => {
      const v = await form('Đổi tên playlist', [{ name: 'name', label: 'Tên mới', value: p.name }]);
      if (v && v.name) { p.name = v.name; await dbPut('playlists', p); render(); } } },
    { label: 'Xóa playlist', icon: 'trash', danger: true, fn: async () => {
      if (!await confirmBox('Xóa playlist?', `“${p.name}” sẽ bị xóa. Các bài hát vẫn còn trong thư viện.`, 'Xóa')) return;
      await dbDel('playlists', p.id); S.playlists = S.playlists.filter(x => x !== p); back(); } },
  ], `<div class="title">${esc(p.name)}</div>`);
}

/* ---------------- menu bài hát ---------------- */
function trackMenu(id, ctx) {
  const t = S.byId.get(id); if (!t) return;
  const items = [
    { label: t.liked ? 'Bỏ thích' : 'Thích', icon: t.liked ? 'heartf' : 'heart', fn: () => toggleLike(id) },
    { label: 'Phát tiếp theo', icon: 'next1', fn: () => playNext(id) },
    { label: 'Thêm vào danh sách chờ', icon: 'addq', fn: () => addToQueue(id) },
    { label: 'Thêm vào playlist', icon: 'plus', fn: () => addToPlaylistSheet(id) },
  ];
  if (ctx && ctx.playlist) items.push({ label: 'Xóa khỏi playlist này', icon: 'x', fn: async () => {
    const p = ctx.playlist; p.trackIds = p.trackIds.filter(x => x !== id); await dbPut('playlists', p); render(); } });
  items.push(
    { label: 'Đến nghệ sĩ', icon: 'user', fn: () => { closePlayer(); go({ v: 'artist', a: t.artist }); } });
  if (t.album) items.push({ label: 'Đến album', icon: 'disc', fn: () => { closePlayer(); go({ v: 'album', a: t.album }); } });
  items.push(
    { label: 'Sửa thông tin', icon: 'edit', fn: () => editTrack(id) },
    { label: 'Xóa khỏi thư viện', icon: 'trash', danger: true, fn: () => deleteTrack(id) });
  sheet(items, trackHead(t));
}

/* ---------------- trình phát ---------------- */
let curUrl = null, curLoadedId = null, retried = false, countedId = null;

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
let unlocked = false;
function unlockAudio() {
  if (unlocked) return; unlocked = true;
  if (audio.getAttribute('src')) return;
  audio.src = silentUrl;
  const p = audio.play();
  if (p) p.then(() => { if (audio.src === silentUrl) audio.pause(); }).catch(() => {});
}
document.addEventListener('touchend', unlockAudio, true);
document.addEventListener('click', unlockAudio, true);

async function loadTrack(autoplay, startAt = 0) {
  const t = cur(); if (!t) return;
  const blob = await dbGet('blobs', t.id);
  if (!blob) { toast('Không tìm thấy dữ liệu bài hát'); return; }
  if (curUrl) URL.revokeObjectURL(curUrl);
  curUrl = URL.createObjectURL(blob); curLoadedId = t.id; retried = false; countedId = null;
  S.needsLoad = false; S.pendingPos = startAt;
  audio.src = curUrl;
  if (autoplay) { try { await audio.play(); } catch (e) { console.warn(e); } }
  updatePlayerUI(); updateMediaSession(); render(); saveState();
}

function startQueue(ids, i, opts = {}) {
  if (!ids.length) return;
  S.queue = ids.slice(); S.orig = null; S.qi = i < 0 ? 0 : i; S.from = opts.from || '';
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
  S.shuffle = on;
  if (S.queue.length) {
    if (on) applyShuffle();
    else if (S.orig) { const id = S.queue[S.qi]; S.queue = S.orig; S.orig = null; S.qi = Math.max(0, S.queue.indexOf(id)); }
  }
  toast(on ? 'Bật phát ngẫu nhiên' : 'Tắt phát ngẫu nhiên', 1200);
  updatePlayerUI(); saveState();
}
function cycleRepeat() {
  S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat];
  toast({ off: 'Tắt lặp lại', all: 'Lặp lại danh sách', one: 'Lặp lại bài này' }[S.repeat], 1200);
  updatePlayerUI(); saveState();
}
function togglePlay() {
  if (!cur()) { if (S.tracks.length) startQueue(S.tracks.slice().sort(byTitle).map(t => t.id), 0, { shuffle: true, from: 'Tất cả bài hát' }); return; }
  if (S.needsLoad) { loadTrack(true, S.pendingPos); return; }
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}
function next(auto) {
  if (!S.queue.length) return;
  if (auto && S.repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); return; }
  if (S.qi < S.queue.length - 1) S.qi++;
  else if (S.repeat === 'all' || !auto) S.qi = 0;
  else { audio.pause(); audio.currentTime = 0; updatePlayerUI(); return; }
  loadTrack(true);
}
function prev() {
  if (!S.queue.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  S.qi = S.qi > 0 ? S.qi - 1 : (S.repeat === 'all' ? S.queue.length - 1 : 0);
  loadTrack(true);
}
function playNext(id) {
  if (!cur()) { startQueue([id], 0); return; }
  S.queue.splice(S.qi + 1, 0, id);
  if (S.orig) S.orig.push(id);
  toast('Sẽ phát tiếp theo'); saveState();
}
function addToQueue(id) {
  if (!cur()) { startQueue([id], 0); return; }
  S.queue.push(id); if (S.orig) S.orig.push(id);
  toast('Đã thêm vào danh sách chờ'); saveState();
}

audio.addEventListener('loadedmetadata', () => {
  if (audio.src === silentUrl) return;
  if (S.pendingPos) { try { audio.currentTime = S.pendingPos; } catch (e) {} S.pendingPos = 0; }
  const t = cur();
  if (t && isFinite(audio.duration) && Math.abs((t.duration || 0) - audio.duration) > 2) { t.duration = audio.duration; saveTrack(t); }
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
  if (S.sleepEnd) { S.sleepEnd = false; updateTimerTxt(); audio.currentTime = 0; updatePlayerUI(); return; }
  next(true);
});
let lastSave = 0;
audio.addEventListener('timeupdate', () => {
  updateProgress();
  if (Date.now() - lastSave > 5000) { lastSave = Date.now(); saveState(); }
});
audio.addEventListener('error', async () => {
  if (!audio.getAttribute('src') || audio.src === silentUrl || !curLoadedId) return;
  // Thử tạo lại dữ liệu một lần (đôi khi iOS làm mất liên kết blob).
  if (!retried) {
    retried = true;
    try {
      const blob = await dbGet('blobs', curLoadedId);
      const copy = new Blob([await blob.arrayBuffer()], { type: blob.type });
      const pos = audio.currentTime; if (curUrl) URL.revokeObjectURL(curUrl);
      curUrl = URL.createObjectURL(copy); S.pendingPos = pos; audio.src = curUrl; audio.play().catch(() => {});
      return;
    } catch (e) {}
  }
  toast('Không phát được bài này, chuyển bài tiếp'); setTimeout(() => next(true), 800);
});

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const t = cur(); if (!t) return;
  const art = S.art.get(t.id);
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title, artist: t.artist, album: t.album || '',
      artwork: art ? [{ src: art, sizes: '512x512' }] : [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
  } catch (e) {}
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession, set = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
  set('play', () => togglePlay()); set('pause', () => audio.pause());
  set('previoustrack', () => prev()); set('nexttrack', () => next(false));
  set('seekto', d => { if (d.seekTime != null) audio.currentTime = d.seekTime; });
}

/* ---------------- giao diện trình phát ---------------- */
const seek = $('#seek');
let seeking = false;
seek.addEventListener('input', () => { seeking = true; const d = audio.duration || (cur() || {}).duration || 0;
  seek.style.setProperty('--p', seek.value / 10 + '%'); $('#tCur').textContent = fmt(seek.value / 1000 * d); });
seek.addEventListener('change', () => {
  seeking = false;
  if (S.needsLoad) { S.pendingPos = seek.value / 1000 * ((cur() || {}).duration || 0); updateProgress(); return; }
  const d = audio.duration || 0; if (d) audio.currentTime = seek.value / 1000 * d;
});

function updateProgress() {
  const t = cur();
  const real = !S.needsLoad && audio.src !== silentUrl && !!audio.getAttribute('src');
  const d = (real && isFinite(audio.duration) && audio.duration) || (t && t.duration) || 0;
  const c = real ? audio.currentTime : S.pendingPos;
  const p = d ? Math.min(1, c / d) : 0;
  $('#miniProg').style.width = p * 100 + '%';
  if (!seeking) { seek.value = Math.round(p * 1000); seek.style.setProperty('--p', p * 100 + '%'); $('#tCur').textContent = fmt(c); }
  $('#tDur').textContent = fmt(d);
  if (real && 'mediaSession' in navigator && navigator.mediaSession.setPositionState && d && isFinite(audio.duration)) {
    try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: 1 }); } catch (e) {}
  }
}
function updatePlayerUI() {
  const t = cur();
  $('#mini').classList.toggle('hidden', !t);
  if (!t) { closePlayer(); return; }
  const playing = !audio.paused && audio.src !== silentUrl;
  $('#miniArt').outerHTML = coverHTML(t, 'sm').replace('class="cover', 'id="miniArt" class="cover');
  $('#miniTitle').textContent = t.title; $('#miniArtist').textContent = t.artist;
  $('#miniPlay').innerHTML = ic(playing ? 'pause' : 'play');
  $('#miniLike').innerHTML = ic(t.liked ? 'heartf' : 'heart'); $('#miniLike').classList.toggle('on', !!t.liked);
  $('#plArt').outerHTML = coverHTML(t, 'xl').replace('class="cover', 'id="plArt" class="cover');
  $('#plTitle').textContent = t.title; $('#plArtist').textContent = t.artist;
  $('#plFrom').textContent = S.from || t.album || 'Thư viện';
  $('#plLike').innerHTML = ic(t.liked ? 'heartf' : 'heart'); $('#plLike').classList.toggle('on', !!t.liked);
  $('#bPlay').innerHTML = ic(playing ? 'pause' : 'play');
  $('#bShuf').classList.toggle('on', S.shuffle);
  $('#bRep').innerHTML = ic(S.repeat === 'one' ? 'repeat1' : 'repeat'); $('#bRep').classList.toggle('on', S.repeat !== 'off');
  const g = GRADS[hash(t.album || t.title) % GRADS.length];
  $('#player').style.setProperty('--pc', g[0] + '66');
  updateProgress();
  document.querySelectorAll('.row[data-id]').forEach(r => { const el = r.querySelector('.t'); if (el) el.classList.toggle('on', r.dataset.id === t.id); });
}
const player = $('#player');
function openPlayer() { if (!cur()) return; player.classList.add('open'); player.setAttribute('aria-hidden', 'false'); }
function closePlayer() { player.classList.remove('open'); player.setAttribute('aria-hidden', 'true'); }

$('#mini').addEventListener('click', e => {
  if (e.target.closest('#miniPlay')) return togglePlay();
  if (e.target.closest('#miniLike')) return toggleLike(cur().id);
  openPlayer();
});
$('#plClose').onclick = closePlayer;
$('#plMore').onclick = () => cur() && trackMenu(cur().id);
$('#plLike').onclick = () => cur() && toggleLike(cur().id);
$('#bPlay').onclick = togglePlay;
$('#bNext').onclick = () => next(false);
$('#bPrev').onclick = prev;
$('#bShuf').onclick = () => setShuffle(!S.shuffle);
$('#bRep').onclick = cycleRepeat;
$('#bQueue').onclick = showQueue;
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
  const rows = S.queue.map((id, i) => ({ id, i })).filter(x => x.i >= S.qi).slice(0, 150);
  const html = `<div class="sheet"><div class="grab"></div><div class="title">Danh sách chờ</div>` +
    rows.map(({ id, i }) => { const t = S.byId.get(id); if (!t) return '';
      return `<div class="qrow" data-qi="${i}">${coverHTML(t, 'sm')}<div class="meta"><div class="t ${i === S.qi ? 'on' : ''}">${esc(t.title)}</div><div class="s">${i === S.qi ? 'Đang phát · ' : ''}${esc(t.artist)}</div></div>${i === S.qi ? '' : `<button class="icbtn" data-rm="${i}">${ic('x')}</button>`}</div>`; }).join('') +
    (rows.length <= 1 ? '<p>Không còn bài nào tiếp theo.</p>' : '') + '</div>';
  openOverlay(html);
  overlay.querySelector('.sheet').addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { const i = +rm.dataset.rm; const id = S.queue[i]; S.queue.splice(i, 1);
      if (S.orig) { const k = S.orig.indexOf(id); if (k >= 0) S.orig.splice(k, 1); }
      saveState(); showQueue(); return; }
    const r = e.target.closest('[data-qi]');
    if (r && +r.dataset.qi !== S.qi) { S.qi = +r.dataset.qi; closeOverlay(); loadTrack(true); }
  });
}

function timerMenu() {
  const setT = min => {
    clearTimeout(S.sleepTimer); S.sleepEnd = false; S.sleepAt = 0;
    if (min === 'end') { S.sleepEnd = true; toast('Sẽ dừng khi hết bài này'); }
    else if (min) { S.sleepAt = Date.now() + min * 60000;
      S.sleepTimer = setTimeout(() => { audio.pause(); S.sleepAt = 0; updateTimerTxt(); }, min * 60000);
      toast(`Sẽ dừng phát sau ${min} phút`); }
    else toast('Đã tắt hẹn giờ');
    updateTimerTxt();
  };
  sheet([15, 30, 45, 60].map(m => ({ label: `${m} phút`, fn: () => setT(m) }))
    .concat([{ label: 'Khi hết bài này', fn: () => setT('end') }, { label: 'Tắt hẹn giờ', fn: () => setT(0) }]),
    '<div class="title">Hẹn giờ tắt nhạc</div>');
}
function updateTimerTxt() {
  const el = $('#timerTxt');
  if (S.sleepEnd) el.textContent = 'Dừng khi hết bài';
  else if (S.sleepAt > Date.now()) el.textContent = 'Dừng sau ' + Math.ceil((S.sleepAt - Date.now()) / 60000) + ' phút';
  else el.textContent = '';
  $('#bTimer').classList.toggle('on', !!el.textContent);
}
setInterval(updateTimerTxt, 20000);

/* ---------------- lưu / khôi phục trạng thái ---------------- */
function saveState() {
  try {
    localStorage.setItem('gd_state', JSON.stringify({ queue: S.queue, orig: S.orig, qi: S.qi, shuffle: S.shuffle,
      repeat: S.repeat, from: S.from, pos: S.needsLoad ? S.pendingPos : (audio.currentTime || 0), sort: S.sort }));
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
    if (S.qi >= 0) { S.needsLoad = true; S.pendingPos = st.pos || 0; }
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(); });
window.addEventListener('pagehide', saveState);

/* ---------------- điều hướng ---------------- */
function route() { return S.stack.length ? S.stack[S.stack.length - 1] : { v: S.tab }; }
function go(r) { S.stack.push(r); render(); $('#view').scrollTop = 0; }
function back() { S.stack.pop(); render(); }
function setTab(tab) {
  if (S.tab === tab && !S.stack.length) { $('#view').scrollTop = 0; return; }
  S.tab = tab; S.stack = [];
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  render(); $('#view').scrollTop = 0;
  if (tab === 'search') setTimeout(() => { const i = $('#q'); if (i && !S.q) i.focus(); }, 60);
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

/* ---------------- dựng giao diện ---------------- */
function listRef(ids, from) { S.lists.push({ ids, from }); return S.lists.length - 1; }
function rowHTML(t, l, i, sub) {
  const on = cur() && cur().id === t.id ? 'on' : '';
  return `<div class="row" data-id="${t.id}" data-l="${l}" data-i="${i}">${coverHTML(t, 'sm')}
    <div class="meta"><div class="t ${on}">${esc(t.title)}</div><div class="s">${t.liked ? '<span style="color:var(--acc)">♥</span> ' : ''}${esc(sub != null ? sub : t.artist)}</div></div>
    <button class="icbtn more" data-more="${t.id}" aria-label="Tùy chọn">${ic('more')}</button></div>`;
}
function rowsHTML(tracks, from, subFn) {
  const l = listRef(tracks.map(t => t.id), from);
  return tracks.map((t, i) => rowHTML(t, l, i, subFn ? subFn(t) : null)).join('');
}
function cardHTML(t, l, i) {
  return `<button class="card" data-l="${l}" data-i="${i}">${coverHTML(t, 'md')}<div class="t">${esc(t.title)}</div><div class="s">${esc(t.artist)}</div></button>`;
}
const liked = () => S.tracks.filter(t => t.liked);

function emptyHTML() {
  return `<div class="empty"><div class="big">${ic('note')}</div><h2>Thư viện đang trống</h2>
    <p>Thêm các file nhạc (MP3, M4A…) từ app Tệp trên iPhone để bắt đầu nghe.</p>
    <button class="btn acc" data-act="import">${ic('plus')} Thêm nhạc</button>
    <p style="margin-top:18px"><button class="btn" data-act="help">${ic('info')} Cách đưa nhạc vào iPhone</button></p></div>`;
}
function installBanner() {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
  if (standalone || !isIOS || localStorage.getItem('gd_hideInstall')) return '';
  return `<div class="banner"><div><b>Cài app trước khi thêm nhạc:</b> nhấn nút Chia sẻ <b>⬆︎</b> ở thanh Safari → <b>Thêm vào MH chính</b>. Nhạc thêm trong Safari sẽ không có trong app đã cài.</div>
    <button class="icbtn x" data-act="hideInstall">${ic('x')}</button></div>`;
}

function vHome() {
  const h = new Date().getHours();
  const greet = h < 11 ? 'Chào buổi sáng' : h < 13 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  let html = `<div class="top"><h1>${greet}</h1><div class="acts"><button class="icbtn" data-act="import" aria-label="Thêm nhạc">${ic('plus')}</button></div></div>` + installBanner();
  if (!S.tracks.length) return html + emptyHTML();
  const lk = liked();
  const tiles = [`<button class="tile" data-act="shuffleAll"><div class="cover" style="${grad('all')}">${ic('shuffle')}</div><span>Phát ngẫu nhiên tất cả</span></button>`,
    `<button class="tile" data-go="liked"><div class="cover" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div><span>Bài hát đã thích</span></button>`]
    .concat(S.playlists.slice(-4).reverse().map(p => `<button class="tile" data-go="playlist:${p.id}">${p.trackIds.length ? groupCover(p.trackIds, '', 'list', p.name) : `<div class="cover" style="${grad(p.name)}">${ic('list')}</div>`}<span>${esc(p.name)}</span></button>`));
  html += `<div class="tiles">${tiles.join('')}</div>`;
  const recent = S.tracks.filter(t => t.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 12);
  if (recent.length) { const l = listRef(recent.map(t => t.id), 'Nghe gần đây');
    html += `<h2>Nghe gần đây</h2><div class="hscroll">${recent.map((t, i) => cardHTML(t, l, i)).join('')}</div>`; }
  const top = S.tracks.filter(t => t.playCount > 1).sort((a, b) => b.playCount - a.playCount).slice(0, 10);
  if (top.length >= 3) { const l = listRef(top.map(t => t.id), 'Nghe nhiều nhất');
    html += `<h2>Nghe nhiều nhất</h2><div class="hscroll">${top.map((t, i) => cardHTML(t, l, i)).join('')}</div>`; }
  const added = S.tracks.slice().sort((a, b) => b.addedAt - a.addedAt).slice(0, 8);
  html += `<h2>Mới thêm</h2>` + rowsHTML(added, 'Mới thêm');
  return html;
}

function vSearch() {
  return `<div class="top"><h1>Tìm kiếm</h1></div>
    <div class="sbox">${ic('search')}<input id="q" type="search" placeholder="Bài hát, nghệ sĩ, album" value="${esc(S.q)}" autocomplete="off" autocorrect="off" spellcheck="false"></div>
    <div id="sres">${searchResults()}</div>`;
}
function searchResults() {
  const q = norm(S.q);
  if (!S.tracks.length) return emptyHTML();
  if (!q) {
    const arts = artistsList().slice(0, 8);
    return arts.length ? `<h2>Nghệ sĩ của bạn</h2><div class="grid">${arts.map(a => `<button class="card" data-go="artist:${esc(a.name)}">${groupCover(a.ids, 'md round', 'user', a.name)}<div class="t" style="text-align:center">${esc(a.name)}</div></button>`).join('')}</div>` : '';
  }
  const words = q.split(/\s+/);
  const match = s => { const n = norm(s); return words.every(w => n.includes(w)); };
  const tr = S.tracks.filter(t => match(t.title + ' ' + t.artist + ' ' + t.album)).sort(byTitle).slice(0, 60);
  const ar = artistsList().filter(a => match(a.name)).slice(0, 6);
  const al = albumsList().filter(a => match(a.name + ' ' + a.artist)).slice(0, 6);
  const pl = S.playlists.filter(p => match(p.name)).slice(0, 6);
  let h = '';
  if (ar.length) h += `<h2>Nghệ sĩ</h2>` + ar.map(a => `<div class="row" data-go="artist:${esc(a.name)}">${groupCover(a.ids, 'sm round', 'user', a.name)}<div class="meta"><div class="t">${esc(a.name)}</div><div class="s">Nghệ sĩ · ${a.ids.length} bài</div></div></div>`).join('');
  if (al.length) h += `<h2>Album</h2>` + al.map(a => `<div class="row" data-go="album:${esc(a.name)}">${groupCover(a.ids, 'sm', 'disc', a.name)}<div class="meta"><div class="t">${esc(a.name)}</div><div class="s">Album · ${esc(a.artist)}</div></div></div>`).join('');
  if (pl.length) h += `<h2>Playlist</h2>` + pl.map(p => `<div class="row" data-go="playlist:${p.id}">${p.trackIds.length ? groupCover(p.trackIds, 'sm', 'list', p.name) : `<div class="cover sm" style="${grad(p.name)}">${ic('list')}</div>`}<div class="meta"><div class="t">${esc(p.name)}</div><div class="s">Playlist · ${p.trackIds.length} bài</div></div></div>`).join('');
  if (tr.length) h += `<h2>Bài hát</h2>` + rowsHTML(tr, 'Kết quả tìm kiếm');
  return h || `<div class="empty"><h2>Không tìm thấy “${esc(S.q)}”</h2><p>Thử từ khóa khác, không cần gõ dấu.</p></div>`;
}

function artistsList() {
  const m = new Map();
  for (const t of S.tracks) { const k = t.artist; if (!m.has(k)) m.set(k, []); m.get(k).push(t.id); }
  return [...m].map(([name, ids]) => ({ name, ids })).sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
}
function albumsList() {
  const m = new Map();
  for (const t of S.tracks) { if (!t.album) continue; if (!m.has(t.album)) m.set(t.album, { name: t.album, artist: t.artist, ids: [] }); m.get(t.album).ids.push(t.id); }
  return [...m.values()].sort((a, b) => norm(a.name).localeCompare(norm(b.name)));
}

function vLibrary() {
  let h = `<div class="top"><h1>Thư viện</h1><div class="acts">
    <button class="icbtn" data-act="info" aria-label="Thông tin">${ic('info')}</button>
    <button class="icbtn" data-act="import" aria-label="Thêm nhạc">${ic('plus')}</button></div></div>`;
  h += `<div class="chips">` + [['songs', 'Bài hát'], ['playlists', 'Playlist'], ['artists', 'Nghệ sĩ'], ['albums', 'Album']]
    .map(([k, n]) => `<button class="chip ${S.lib === k ? 'on' : ''}" data-lib="${k}">${n}</button>`).join('') + `</div>`;
  if (!S.tracks.length && S.lib !== 'playlists') return h + emptyHTML();
  if (S.lib === 'songs') {
    const list = S.tracks.slice().sort(S.sort === 'added' ? (a, b) => b.addedAt - a.addedAt : byTitle);
    h += `<div class="dacts"><button class="btn" data-act="sort">${ic('sort')} ${S.sort === 'added' ? 'Mới thêm' : 'A–Z'}</button>
      <div class="l"><span class="muted" style="align-self:center;margin-right:8px;font-size:13px">${list.length} bài</span>
      <button class="playround" data-act="shuffleAll" aria-label="Phát ngẫu nhiên">${ic('shuffle')}</button></div></div>`;
    h += rowsHTML(list, 'Tất cả bài hát');
  } else if (S.lib === 'playlists') {
    h += `<div class="row" data-act="newPlaylist"><div class="cover sm" style="background:var(--bg3)">${ic('plus')}</div><div class="meta"><div class="t">Tạo playlist</div></div></div>`;
    h += `<div class="row" data-go="liked"><div class="cover sm" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div><div class="meta"><div class="t">Bài hát đã thích</div><div class="s">Playlist · ${liked().length} bài</div></div></div>`;
    h += S.playlists.slice().reverse().map(p => `<div class="row" data-go="playlist:${p.id}">${p.trackIds.length ? groupCover(p.trackIds, 'sm', 'list', p.name) : `<div class="cover sm" style="${grad(p.name)}">${ic('list')}</div>`}<div class="meta"><div class="t">${esc(p.name)}</div><div class="s">Playlist · ${p.trackIds.length} bài</div></div></div>`).join('');
  } else if (S.lib === 'artists') {
    h += artistsList().map(a => `<div class="row" data-go="artist:${esc(a.name)}">${groupCover(a.ids, 'sm round', 'user', a.name)}<div class="meta"><div class="t">${esc(a.name)}</div><div class="s">${a.ids.length} bài</div></div></div>`).join('');
  } else {
    const al = albumsList();
    h += al.length ? `<div class="grid">${al.map(a => `<button class="card" data-go="album:${esc(a.name)}">${groupCover(a.ids, 'md', 'disc', a.name)}<div class="t">${esc(a.name)}</div><div class="s">${esc(a.artist)}</div></button>`).join('')}</div>`
      : `<p class="muted">Chưa có album nào. Album được lấy từ thông tin trong file nhạc, hoặc bạn có thể tự điền qua “Sửa thông tin”.</p>`;
  }
  return h;
}

function detail(title, sub, coverH, tracks, opts = {}) {
  const l = listRef(tracks.map(t => t.id), title);
  let h = `<div class="subtop"><button class="icbtn" data-act="back" aria-label="Quay lại">${ic('back')}</button></div>
    <div class="dhead">${coverH}<h1>${esc(title)}</h1><div class="muted">${esc(sub)}</div></div>
    <div class="dacts"><div class="l">${opts.menu ? `<button class="icbtn" data-act="${opts.menu}" aria-label="Tùy chọn">${ic('more')}</button>` : ''}</div>
    <div class="l" style="gap:10px">${tracks.length ? `<button class="icbtn" data-playl="${l}" data-shuf="1" aria-label="Phát ngẫu nhiên">${ic('shuffle')}</button>
    <button class="playround" data-playl="${l}" aria-label="Phát">${ic('play')}</button>` : ''}</div></div>`;
  if (!tracks.length) h += `<p class="muted" style="text-align:center;padding:30px 10px">${opts.emptyMsg || 'Chưa có bài hát nào.'}</p>`;
  h += tracks.map((t, i) => rowHTML(t, l, i, opts.sub ? opts.sub(t) : null)).join('');
  return h;
}
function totalTime(tracks) {
  const s = tracks.reduce((a, t) => a + (t.duration || 0), 0);
  const hh = Math.floor(s / 3600), mm = Math.round((s % 3600) / 60);
  return hh ? `${hh} giờ ${mm} phút` : `${mm} phút`;
}

function vDetail(r) {
  if (r.v === 'liked') {
    const tr = liked().sort(byTitle);
    return detail('Bài hát đã thích', `${tr.length} bài · ${totalTime(tr)}`,
      `<div class="cover lg" style="background:linear-gradient(135deg,#5b3cff,#c5b8ff)">${ic('heartf')}</div>`, tr,
      { emptyMsg: 'Nhấn ♡ ở bài hát bạn thích để lưu vào đây.' });
  }
  if (r.v === 'playlist') {
    const p = S.playlists.find(x => x.id === r.a); if (!p) { S.stack.pop(); return vMain(); }
    const tr = p.trackIds.map(id => S.byId.get(id)).filter(Boolean);
    S.ctx = { playlist: p };
    return detail(p.name, `Playlist · ${tr.length} bài · ${totalTime(tr)}`,
      tr.length ? groupCover(p.trackIds, 'lg', 'list', p.name) : `<div class="cover lg" style="${grad(p.name)}">${ic('list')}</div>`, tr,
      { menu: 'plMenu', emptyMsg: 'Nhấn ⋯ ở một bài hát rồi chọn “Thêm vào playlist”.' });
  }
  if (r.v === 'artist') {
    const tr = S.tracks.filter(t => t.artist === r.a).sort(byTitle);
    return detail(r.a, `Nghệ sĩ · ${tr.length} bài`, groupCover(tr.map(t => t.id), 'lg round', 'user', r.a), tr,
      { sub: t => t.album || t.artist });
  }
  if (r.v === 'album') {
    const tr = S.tracks.filter(t => t.album === r.a).sort((a, b) => (a.track || 999) - (b.track || 999) || byTitle(a, b));
    return detail(r.a, `Album · ${tr[0] ? tr[0].artist : ''} · ${tr.length} bài`, groupCover(tr.map(t => t.id), 'lg', 'disc', r.a), tr);
  }
  return '';
}
function vMain() { return S.tab === 'home' ? vHome() : S.tab === 'search' ? vSearch() : vLibrary(); }

function render() {
  S.lists = []; S.ctx = null;
  const r = route();
  const view = $('#view');
  if (S.tab === 'search' && !S.stack.length && $('#q') && document.activeElement === $('#q')) {
    $('#sres').innerHTML = searchResults(); return; // giữ bàn phím khi đang gõ
  }
  view.innerHTML = S.stack.length ? vDetail(r) : vMain();
  const q = $('#q');
  if (q) q.addEventListener('input', () => { S.q = q.value; S.lists = []; $('#sres').innerHTML = searchResults(); });
}

/* ---------------- xử lý chạm trong nội dung ---------------- */
$('#view').addEventListener('click', e => {
  const more = e.target.closest('[data-more]');
  if (more) { trackMenu(more.dataset.more, S.ctx); return; }
  const act = e.target.closest('[data-act]');
  if (act) { doAct(act.dataset.act); return; }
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
  else if (a === 'shuffleAll') startQueue(S.tracks.map(t => t.id), 0, { shuffle: true, from: 'Tất cả bài hát' });
  else if (a === 'sort') { S.sort = S.sort === 'title' ? 'added' : 'title'; saveState(); render(); }
  else if (a === 'newPlaylist') createPlaylist();
  else if (a === 'plMenu') { const p = S.playlists.find(x => x.id === route().a); if (p) playlistMenu(p); }
  else if (a === 'hideInstall') { localStorage.setItem('gd_hideInstall', '1'); render(); }
  else if (a === 'help') showHelp();
  else if (a === 'info') showInfo();
}

function showHelp() {
  openOverlay(`<div class="sheet"><div class="grab"></div><div class="title">Cách đưa nhạc vào iPhone</div>
    <p><b>1. Chép nhạc từ máy tính Windows lên iCloud Drive:</b> vào icloud.com → iCloud Drive (hoặc dùng app iCloud cho Windows) và tải các file MP3/M4A lên một thư mục, ví dụ “Nhac”.</p>
    <p><b>Cách khác:</b> tải file nhạc trực tiếp bằng Safari trên iPhone (file sẽ nằm trong app Tệp → Tải về), hoặc cắm cáp và dùng iTunes → Chia sẻ tệp.</p>
    <p><b>2. Trong app này:</b> nhấn <b>+</b> → <b>Duyệt</b> → mở thư mục chứa nhạc → nhấn <b>Chọn</b> ở góc trên → chọn nhiều bài → <b>Mở</b>.</p>
    <p>Nhạc được sao chép vào app nên nghe được cả khi không có mạng. Hỗ trợ MP3, M4A/AAC, WAV, FLAC, AIFF. Nhạc mua trên Apple Music/iTunes có DRM sẽ không dùng được.</p></div>`);
}
async function showInfo() {
  let used = '';
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate();
    used = `<p>Dung lượng đang dùng: <b>${(e.usage / 1048576).toFixed(0)} MB</b>${e.quota ? ` / khoảng ${(e.quota / 1073741824).toFixed(1)} GB cho phép` : ''}.</p>`; } } catch (e) {}
  const bytes = S.tracks.reduce((a, t) => a + (t.size || 0), 0);
  openOverlay(`<div class="sheet"><div class="grab"></div><div class="title">Giai Điệu</div>
    <p><b>${S.tracks.length}</b> bài hát · <b>${(bytes / 1048576).toFixed(0)} MB</b> · <b>${S.playlists.length}</b> playlist · tổng ${totalTime(S.tracks)}</p>${used}
    <p>Nhạc chỉ lưu trên iPhone này, không gửi đi đâu. Nếu xóa app khỏi màn hình chính, nhạc trong app cũng bị xóa.</p>
    <button class="it" data-h>${ic('info')}<span>Cách đưa nhạc vào iPhone</span></button></div>`);
  overlay.querySelector('[data-h]').onclick = showHelp;
}

/* ---------------- icon tĩnh trong HTML ---------------- */
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ic(el.dataset.ic); });

/* ---------------- khởi động ---------------- */
(async function init() {
  try {
    db = await openDB();
    const [tracks, pls] = await Promise.all([dbAll('tracks'), dbAll('playlists')]);
    tracks.forEach(addTrackToState);
    S.playlists = pls.sort((a, b) => a.createdAt - b.createdAt);
    await dbCursorAll('art', (k, v) => S.art.set(k, URL.createObjectURL(v)));
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = `<div class="empty"><h2>Không mở được bộ nhớ</h2><p>Hãy tắt chế độ Duyệt web riêng tư rồi mở lại app.</p></div>`;
    return;
  }
  restoreState();
  render(); updatePlayerUI(); updateTimerTxt();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
