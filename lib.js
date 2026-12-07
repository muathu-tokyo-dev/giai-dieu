/* Giai Điệu — các hàm tiện ích thuần (không đụng tới giao diện hay cơ sở dữ liệu).
   Tách riêng để kiểm thử được (xem thư mục tests/). Nạp trước app.js. */
'use strict';

/* ---------------- tiện ích chung ---------------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
const fmt = t => { if (!isFinite(t) || t < 0) t = 0; t = Math.floor(t);
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
function guessType(n) {
  const e = (n.split('.').pop() || '').toLowerCase();
  return { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', ogg: 'audio/ogg', opus: 'audio/ogg' }[e] || 'audio/mpeg';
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

// Tổng độ dài thẻ ID3 (kể cả phần đầu 10 byte và phần chân nếu có).
const id3Len = u8 => 10 + syncsafe(u8, 6) + (u8[5] & 0x10 ? 10 : 0);

function parseID3(u8) {
  const ver = u8[3], flags = u8[5], size = syncsafe(u8, 6);
  const end = Math.min(10 + size, u8.length), out = { tagEnd: id3Len(u8) };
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

// u8: một đoạn đầu của file; total: kích thước cả file (để tính thời lượng với MP3 bitrate cố định).
function mp3Duration(u8, start, total = u8.length) {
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
  return br ? (total - p) * 8 / br : 0;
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

/* Số thứ tự bài ở đầu tên file: "01 ", "3. ", "12 - ", "4) ".
   Không bỏ số khi nó thuộc tên nghệ sĩ, ví dụ "50 Cent - …" hay "1975 - …". */
const TRACK_NO = /^(\d{1,3}\s*[.\-)]\s*|0\d\s+)/;

// Bổ sung tên bài / nghệ sĩ từ tên file khi file không có thông tin.
function finishTags(t, filename) {
  const base = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  if (!t.title) {
    const b = base.replace(TRACK_NO, '').trim() || base;
    const m = b.match(/^(.+?)\s+-\s+(.+)$/);
    if (m && !t.artist) { t.artist = m[1]; t.title = m[2]; }
    else t.title = b;
  }
  t.artist = t.artist || t.albumArtist || 'Nghệ sĩ không rõ';
  return t;
}

// Đọc thông tin từ toàn bộ nội dung file đã có sẵn trong bộ nhớ.
function parseTags(buf, filename) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let t = {};
  try {
    if (bstr(u8, 0, 3) === 'ID3') { t = parseID3(u8); t.duration = mp3Duration(u8, t.tagEnd); }
    else if (bstr(u8, 4, 4) === 'ftyp') t = parseMP4(u8);
    else if (u8[0] === 0xFF && (u8[1] & 0xE0) === 0xE0) t.duration = mp3Duration(u8, 0);
  } catch (e) { console.warn('tag', e); }
  return finishTags(t, filename);
}

/* Đọc thông tin trực tiếp từ File/Blob mà KHÔNG nạp cả file vào RAM:
   chỉ đọc thẻ ID3 ở đầu file, hoặc riêng khối "moov" của file M4A. */
const readSlice = async (f, a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer());
const MAX_TAG = 32 * 1048576; // bỏ qua thẻ lớn bất thường

async function readMP4(file) {
  const size = file.size;
  let p = 0, dash = false;
  for (let n = 0; n < 1000 && p + 8 <= size; n++) {
    const h = await readSlice(file, p, Math.min(size, p + 16));
    let len = u32(h, 0); const type = bstr(h, 4, 4);
    if (len === 1) len = u32(h, 8) * 4294967296 + u32(h, 12);
    else if (len === 0) len = size - p;
    if (len < 8) break;
    if (p === 0 && type === 'ftyp') dash = bstr(h, 8, 4) === 'dash';
    if (type === 'moov') {
      const t = len > MAX_TAG ? {} : parseMP4(await readSlice(file, p, Math.min(size, p + len)));
      // M4A dạng DASH (thường gặp khi tải từ YouTube / Google): sau "moov" là các khối "sidx" / "moof".
      // Safari trên iPhone không phát được dạng này.
      const next = p + len + 8 <= size ? bstr(await readSlice(file, p + len + 4, p + len + 8), 0, 4) : '';
      if (dash || next === 'moof' || next === 'sidx') t.fragmented = true;
      return t;
    }
    p += len;
  }
  return {};
}

async function readTags(file) {
  const size = file.size;
  let t = {};
  try {
    const head = await readSlice(file, 0, Math.min(size, 65536));
    if (bstr(head, 0, 3) === 'ID3' && head.length >= 10) {
      const need = id3Len(head) + 131072; // thẻ + đủ dữ liệu để tìm khung MP3 đầu tiên
      const u8 = need <= head.length || size <= head.length ? head
        : need > MAX_TAG ? null : await readSlice(file, 0, Math.min(size, need));
      if (u8) { t = parseID3(u8); t.duration = mp3Duration(u8, t.tagEnd, size); }
    } else if (bstr(head, 4, 4) === 'ftyp') t = await readMP4(file);
    else if (head[0] === 0xFF && (head[1] & 0xE0) === 0xE0) t.duration = mp3Duration(head, 0, size);
  } catch (e) { console.warn('tag', e); }
  return finishTags(t, file.name || '');
}
