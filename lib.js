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

/* M4A dạng DASH (tải từ YouTube / Google: âm thanh chia thành nhiều đoạn "moof" + "mdat") → M4A thường mà Safari trên
   iPhone phát được. Chỉ sắp xếp lại: chép nguyên các gói âm thanh vào một khối "mdat", lập lại bảng mẫu (stts / stsc /
   stsz / stco) trong "moov", giữ nguyên thông tin bài (udta). KHÔNG mã hóa lại nên chất lượng giữ nguyên.
   Trả về Uint8Array, hoặc null nếu không phải dạng hỗ trợ (vd. nhiều luồng). */
function defragMP4(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const u64 = p => dv.getUint32(p) * 4294967296 + dv.getUint32(p + 4);
  function boxes(s, e) {
    const out = [];
    for (let p = s; p + 8 <= e;) {
      let size = dv.getUint32(p), hl = 8; const type = bstr(u8, p + 4, 4);
      if (size === 1) { size = u64(p + 8); hl = 16; } else if (size === 0) size = e - p;
      if (size < hl || p + size > e) throw new Error('khối MP4 hỏng: ' + type);
      out.push({ type, s: p, cs: p + hl, e: p + size });
      p += size;
    }
    return out;
  }
  const find = (list, type) => list.find(b => b.type === type);
  const kids = b => boxes(b.cs, b.e);
  const top = boxes(0, u8.length), moov = find(top, 'moov');
  if (!moov) return null;
  const mk = kids(moov), traks = mk.filter(b => b.type === 'trak');
  if (traks.length !== 1) return null;
  const trak = traks[0], tkhd = find(kids(trak), 'tkhd'), mdia = find(kids(trak), 'mdia');
  const mdhd = mdia && find(kids(mdia), 'mdhd'), minf = mdia && find(kids(mdia), 'minf'), stbl = minf && find(kids(minf), 'stbl');
  if (!tkhd || !mdhd || !stbl || !find(kids(stbl), 'stsd')) return null;
  const trackId = dv.getUint32(tkhd.cs + (u8[tkhd.cs] === 1 ? 20 : 12));
  const mvex = find(mk, 'mvex'), trex = mvex && kids(mvex).find(b => b.type === 'trex' && dv.getUint32(b.cs + 4) === trackId);
  const defDur0 = trex ? dv.getUint32(trex.cs + 12) : 0, defSize0 = trex ? dv.getUint32(trex.cs + 16) : 0;

  // Gom các gói âm thanh theo đúng thứ tự trong file.
  const sizes = [], durs = [], pieces = [];
  for (const moof of top.filter(b => b.type === 'moof')) {
    for (const traf of kids(moof).filter(b => b.type === 'traf')) {
      const tk = kids(traf), tfhd = find(tk, 'tfhd');
      if (!tfhd) continue;
      const tf = dv.getUint32(tfhd.cs) & 0xFFFFFF;
      if (dv.getUint32(tfhd.cs + 4) !== trackId) continue;
      let p = tfhd.cs + 8, base = moof.s, defDur = defDur0, defSize = defSize0;
      if (tf & 1) { base = u64(p); p += 8; }
      if (tf & 2) p += 4;
      if (tf & 8) { defDur = dv.getUint32(p); p += 4; }
      if (tf & 0x10) { defSize = dv.getUint32(p); p += 4; }
      let ptr = base;
      for (const trun of tk.filter(b => b.type === 'trun')) {
        const rf = dv.getUint32(trun.cs) & 0xFFFFFF, n = dv.getUint32(trun.cs + 4);
        let q = trun.cs + 8;
        if (rf & 1) { ptr = base + dv.getInt32(q); q += 4; }
        if (rf & 4) q += 4;
        for (let i = 0; i < n; i++) {
          let d = defDur, sz = defSize;
          if (rf & 0x100) { d = dv.getUint32(q); q += 4; }
          if (rf & 0x200) { sz = dv.getUint32(q); q += 4; }
          if (rf & 0x400) q += 4;
          if (rf & 0x800) q += 4;
          if (q > trun.e || ptr + sz > u8.length) throw new Error('bảng mẫu hỏng');
          sizes.push(sz); durs.push(d);
          const last = pieces[pieces.length - 1];
          if (last && last[1] === ptr) last[1] += sz; else pieces.push([ptr, ptr + sz]);
          ptr += sz;
        }
      }
    }
  }
  if (!sizes.length) return null;
  const dataLen = pieces.reduce((a, [s, e]) => a + e - s, 0);

  // Ghi khối MP4: phần đầu 8 byte (kích thước + tên) rồi nội dung.
  const be = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const box = (type, ...parts) => {
    const len = 8 + parts.reduce((a, x) => a + x.length, 0), o = new Uint8Array(len);
    o.set(be(len)); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i);
    let p = 8; for (const x of parts) { o.set(x, p); p += x.length; }
    return o;
  };
  const words = arr => { const o = new Uint8Array(arr.length * 4); arr.forEach((n, i) => o.set(be(n), i * 4)); return o; };
  const raw = b => u8.slice(b.s, b.e);
  const setDur = (b, off0, off1, val) => {                // vá thời lượng (bản 0: 32 bit, bản 1: 64 bit)
    const o = raw(b), d = new DataView(o.buffer), h = b.cs - b.s;
    if (o[h] === 1) { d.setUint32(h + off1, Math.floor(val / 4294967296)); d.setUint32(h + off1 + 4, val >>> 0); }
    else d.setUint32(h + off0, Math.min(val, 0xFFFFFFFF));
    return o;
  };
  const mdts = dv.getUint32(mdhd.cs + (u8[mdhd.cs] === 1 ? 20 : 12)) || 1;
  const mvhd = find(mk, 'mvhd'), mvts = (mvhd && dv.getUint32(mvhd.cs + (u8[mvhd.cs] === 1 ? 20 : 12))) || mdts;
  const mediaDur = durs.reduce((a, x) => a + x, 0), movieDur = Math.round(mediaDur * mvts / mdts);

  const stts = [];
  for (const d of durs) { const l = stts[stts.length - 1]; if (l && l[1] === d) l[0]++; else stts.push([1, d]); }
  const sampleTables = [
    box('stts', words([0, stts.length, ...stts.flat()])),
    box('stsc', words([0, 1, 1, sizes.length, 1])),        // cả bài là một đoạn liền
    box('stsz', words([0, 0, sizes.length, ...sizes]))
  ];
  function rebuild(b) {
    switch (b.type) {
      case 'mvex': return null;                             // dấu hiệu của dạng chia đoạn
      case 'mvhd': return setDur(b, 16, 24, movieDur);
      case 'tkhd': return setDur(b, 20, 28, movieDur);
      case 'mdhd': return setDur(b, 16, 24, mediaDur);
      case 'elst': {                                        // đoạn có thời lượng 0 ("chưa biết") → cả bài
        const o = raw(b), d = new DataView(o.buffer), h = b.cs - b.s, v1 = o[h] === 1, n = d.getUint32(h + 4);
        for (let i = 0, p = h + 8; i < n; i++, p += v1 ? 20 : 12) {
          if (v1 ? d.getUint32(p) === 0 && d.getUint32(p + 4) === 0 : d.getUint32(p) === 0) {
            if (v1) { d.setUint32(p, Math.floor(movieDur / 4294967296)); d.setUint32(p + 4, movieDur >>> 0); } else d.setUint32(p, movieDur);
          }
        }
        return o;
      }
      case 'stbl': {
        const keep = kids(b).filter(k => !['stts', 'stsc', 'stsz', 'stz2', 'stco', 'co64', 'stss', 'sbgp', 'ctts'].includes(k.type)).map(raw);
        return box('stbl', ...keep, ...sampleTables, box('stco', words([0, 1, 0])));
      }
      case 'moov': case 'trak': case 'mdia': case 'minf': case 'edts':
        return box(b.type, ...kids(b).map(rebuild).filter(Boolean));
      default: return raw(b);
    }
  }
  const newMoov = rebuild(moov);
  const ftyp = box('ftyp', new Uint8Array([77, 52, 65, 32]), words([0]), new Uint8Array([77, 52, 65, 32, 105, 115, 111, 109, 109, 112, 52, 50]));
  const big = dataLen + 8 > 0xFFFFFFFF;
  const mdatHead = big ? new Uint8Array([0, 0, 0, 1, 109, 100, 97, 116, ...words([Math.floor((dataLen + 16) / 4294967296), (dataLen + 16) >>> 0])])
    : new Uint8Array([...be(dataLen + 8), 109, 100, 97, 116]);
  const dataAt = ftyp.length + newMoov.length + mdatHead.length;
  if (dataAt + dataLen > 0xFFFFFFFF) return null;          // quá 4 GB: không hỗ trợ
  // vá vị trí dữ liệu trong stco (khối 20 byte ở cuối stbl)
  const at = (() => { for (let i = newMoov.length - 20; i >= 0; i--) if (bstr(newMoov, i + 4, 4) === 'stco' && u32(newMoov, i) === 20) return i; return -1; })();
  if (at < 0) return null;
  new DataView(newMoov.buffer).setUint32(at + 16, dataAt);
  const out = new Uint8Array(dataAt + dataLen);
  out.set(ftyp); out.set(newMoov, ftyp.length); out.set(mdatHead, ftyp.length + newMoov.length);
  let p = dataAt; for (const [s, e] of pieces) { out.set(u8.subarray(s, e), p); p += e - s; }
  return out;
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

/* ---------------- lời bài hát ---------------- */
/* Đọc lời dạng LRC: "[01:02.34]Lời hát" → [{ t: 62.34, l: 'Lời hát' }], sắp theo thời gian.
   Hỗ trợ nhiều mốc trên một dòng ("[00:10.00][01:20.00]Điệp khúc"), [offset:±ms], mốc theo từng chữ "<00:01.20>"
   (bỏ đi, chỉ giữ mốc của dòng), bỏ qua các dòng thông tin như [ar:…], [ti:…]. */
function parseLRC(text) {
  const out = [];
  let offset = 0;
  const tag = /^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const off = raw.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) { offset = +off[1] / 1000; continue; }
    const ts = [];
    let rest = raw, m;
    while ((m = rest.match(tag))) { ts.push(+m[1] * 60 + parseFloat(m[2].replace(':', '.'))); rest = rest.slice(m[0].length); }
    if (!ts.length) continue;
    const l = rest.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
    for (const t of ts) if (isFinite(t)) out.push({ t, l });
  }
  // offset dương: lời hiện SỚM hơn (theo chuẩn LRC)
  return out.map(x => ({ t: Math.max(0, x.t - offset), l: x.l })).sort((a, b) => a.t - b.t);
}
// Dòng đang hát tại thời điểm time (giây): dòng cuối cùng đã bắt đầu; -1 nếu chưa tới dòng đầu.
// lead: hiện sớm một chút cho khớp với lúc nghe thấy.
function lyricIndex(lines, time, lead = 0.15) {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (lines[mid].t <= time + lead) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}
/* Chọn kết quả khớp nhất trong danh sách LRCLIB trả về. Không lấy bừa: tên bài phải khớp, và nếu biết thời lượng
   thì bản lời phải dài gần bằng bài (lệch nhiều là bản khác: remix, live…). Ưu tiên lời có mốc thời gian. */
function bestLyrics(list, want) {
  const title = norm(want.title).replace(/\s*[([].*?[)\]]\s*/g, ' ').trim();
  const flat = s => norm(s).replace(/[^a-z0-9]/g, '');          // "Sơn Tùng M-TP" = "Son Tung MTP" = "sontungmtp"
  const arts = (want.artists || []).map(flat).filter(a => a.length >= 2);
  let best = null, bestScore = -1;
  for (const c of Array.isArray(list) ? list : []) {
    if (!c || typeof c !== 'object') continue;
    const synced = typeof c.syncedLyrics === 'string' && c.syncedLyrics.trim() ? c.syncedLyrics : '';
    const plain = typeof c.plainLyrics === 'string' && c.plainLyrics.trim() ? c.plainLyrics : '';
    if (!synced && !plain && !c.instrumental) continue;
    const ct = norm(c.trackName || c.name || '').replace(/\s*[([].*?[)\]]\s*/g, ' ').trim();
    if (!ct || !title) continue;
    let score;
    if (ct === title) score = 4;
    else if ((ct.includes(title) || title.includes(ct)) && arts.length) score = 2;   // gần đúng tên: phải biết nghệ sĩ
    else continue;
    const ca = flat(c.artistName || '');
    if (arts.length) {                                            // biết nghệ sĩ: phải đúng nghệ sĩ
      if (!arts.some(a => ca.includes(a) || (ca.length >= 2 && a.includes(ca)))) continue;
      score += 3;
    }
    if (want.duration > 0 && c.duration > 0) {
      const d = Math.abs(want.duration - c.duration);
      if (d > 8) continue;
      score += 2 - d / 4;
    }
    if (synced) score += 2;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return bestScore >= 3 ? best : null;
}

/* ---------------- màu chủ đạo của ảnh bìa (như Spotify) ---------------- */
/* data: các điểm ảnh RGBA của ảnh bìa đã thu nhỏ. Gom các điểm có màu gần nhau, mỗi điểm được tính trọng số theo độ
   rực: màu nổi bật thắng nền xám / đen / trắng nếu chiếm từ khoảng 1/10 ảnh. Trả về [r, g, b], hoặc null. */
function pickColor(data) {
  const groups = new Map();
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510;
    const sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
    const wt = l < 0.08 || l > 0.94 ? 0.05 : 0.3 + sat * sat * 3;
    const k = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
    let e = groups.get(k);
    if (!e) groups.set(k, e = [0, 0, 0, 0]);
    e[0] += r * wt; e[1] += g * wt; e[2] += b * wt; e[3] += wt;
  }
  let best = null;
  for (const e of groups.values()) if (!best || e[3] > best[3]) best = e;
  return best ? [0, 1, 2].map(j => Math.round(best[j] / best[3])) : null;
}
// Đổi màu cho hợp nền tối của app: giữ sắc màu, đặt độ sáng = light, giảm độ rực quá gắt. Trả về "#rrggbb".
function uiColor(rgb, light = 0.34) {
  let [r, g, b] = rgb.map(v => Math.min(255, Math.max(0, v)) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const l0 = (mx + mn) / 2, s = Math.min(0.72, d ? d / (1 - Math.abs(2 * l0 - 1)) : 0);
  const c = (1 - Math.abs(2 * light - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = light - c / 2;
  [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

/* ---------------- playlist tự động: theo tâm trạng, Radio, Mix hằng ngày ----------------
   Mỗi bài từ máy tính có đặc điểm âm thanh do tools/phan_tich.py đo (bpm, beat, db, flux, bright, dyn) và thể loại
   (iTunes). App đổi các số thô thành thang 0–1, vừa so với các bài khác trong thư viện của bạn (bài nào sôi động
   HƠN), vừa theo mốc cố định (để thư viện nhỏ hoặc toàn một kiểu nhạc vẫn hợp lý). */
const FEAT_KEYS = ['bpm', 'beat', 'db', 'flux', 'bright', 'dyn'];
// Chỉ nhận số hợp lệ trong khoảng hợp lý (dữ liệu từ Supabase); thiếu / lạ thì coi như chưa phân tích.
function cleanFeatures(f) {
  if (!f || typeof f !== 'object') return null;
  const lim = { bpm: [30, 300], beat: [0, 1], db: [-80, 6], flux: [0, 5000], bright: [0, 6000], dyn: [0, 100] }, out = {};
  for (const k of FEAT_KEYS) {
    const v = f[k];
    if (typeof v !== 'number' || !isFinite(v) || v < lim[k][0] || v > lim[k][1]) return null;
    out[k] = v;
  }
  return out;
}
const clamp01 = x => Math.max(0, Math.min(1, x));
// Mốc cố định: [giá trị ứng với 0, giá trị ứng với 1]
const FEAT_ABS = { beat: [0.15, 0.75], db: [-20, -5], flux: [110, 190], bright: [800, 1800], dyn: [4, 18] };
/* tracks: [{id, feat, genre}] → Map id -> {E (sôi động), B (nhịp rõ), Br (sáng), D (cao trào), bpm, genre}.
   Bài chưa phân tích không có trong kết quả. */
function moodVectors(tracks) {
  const list = tracks.filter(t => t.feat);
  const rank = {};
  if (list.length >= 12) for (const k of Object.keys(FEAT_ABS)) {
    const vals = list.map(t => t.feat[k]).sort((a, b) => a - b);
    rank[k] = v => { let lo = 0, hi = vals.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vals[m] < v) lo = m + 1; else hi = m; }
      let e = lo; while (e < vals.length && vals[e] === v) e++; return ((lo + e - 1) / 2) / (vals.length - 1); };
  }
  const val = (t, k) => { const [a, b] = FEAT_ABS[k], abs = clamp01((t.feat[k] - a) / (b - a));
    return rank[k] ? 0.5 * rank[k](t.feat[k]) + 0.5 * abs : abs; };
  const out = new Map();
  for (const t of list) out.set(t.id, {
    E: (val(t, 'db') + val(t, 'flux')) / 2, B: val(t, 'beat'), Br: val(t, 'bright'), D: val(t, 'dyn'),
    bpm: t.feat.bpm, genre: norm(t.genre || ''),
  });
  return out;
}
const hasGenre = (v, list) => v.genre && list.some(g => v.genre.includes(g)) ? 1 : 0;
const MOOD_GENRES = {
  chill: ['lo-fi', 'lofi', 'chill', 'ambient', 'acoustic', 'r&b', 'soul', 'jazz', 'singer/songwriter', 'new age', 'easy listening', 'bossa'],
  workout: ['hip-hop', 'rap', 'rock', 'metal', 'edm', 'electronic', 'dance', 'phonk', 'drum', 'dubstep', 'hardstyle'],
  gameStrong: ['video game', 'game', 'soundtrack', 'anime'],
  gameMed: ['electronic', 'dance', 'edm', 'dubstep', 'drum', 'house', 'trance', 'techno', 'hardstyle', 'phonk', 'metal', 'rock'],
  focus: ['soundtrack', 'classical', 'ambient', 'instrumental', 'lo-fi', 'lofi', 'piano', 'new age', 'post-rock', 'video game'],
  party: ['dance', 'pop', 'hip-hop', 'rap', 'edm', 'house', 'electronic', 'latin', 'k-pop', 'v-pop', 'j-pop'],
  night: ['ballad', 'acoustic', 'r&b', 'soul', 'jazz', 'singer/songwriter', 'indie', 'lo-fi', 'lofi'],
};
// Nhịp chậm: 1 khi ≤ 100 BPM, 0 khi ≥ 130.
const slowness = bpm => clamp01((130 - bpm) / 30);
// Nhịp chạy bộ 150–180 (bài đo ra nửa nhịp, 75–95, cũng chạy được theo nhịp đôi).
const runBpm = bpm => bpm < 100 ? bpm * 2 : bpm;
const MOODS = [
  { id: 'chill', name: 'Chill', desc: 'Nhẹ nhàng, thư giãn', icon: 'leaf', c: ['#2f7d6d', '#9be7c4'],
    score: v => v.E > 0.62 ? null : (1 - v.E) * 0.45 + (1 - v.B) * 0.1 + slowness(v.bpm) * 0.15 + (1 - v.Br) * 0.1 + hasGenre(v, MOOD_GENRES.chill) * 0.2 },
  { id: 'motivation', name: 'Động lực', desc: 'Sôi động, tiếp thêm năng lượng', icon: 'bolt', c: ['#d9480f', '#ffc078'],
    score: v => v.E < 0.5 ? null : v.E * 0.55 + v.B * 0.25 + v.Br * 0.05 + hasGenre(v, MOOD_GENRES.workout) * 0.15 },
  { id: 'running', name: 'Chạy bộ', desc: 'Nhịp 150–180 BPM, giữ sải chân đều', icon: 'run', c: ['#1971c2', '#74c0fc'],
    score: v => { const b = runBpm(v.bpm); if (b < 140 || b > 192 || v.E < 0.35) return null;
      return clamp01(1 - Math.abs(b - 166) / 30) * 0.45 + v.E * 0.3 + v.B * 0.25; } },
  { id: 'gaming', name: 'Chơi game', desc: 'Dồn dập, kịch tính, giữ nhịp khi chiến', icon: 'game', c: ['#5f3dc4', '#e599f7'],
    score: v => { const s = hasGenre(v, MOOD_GENRES.gameStrong); if (v.E < 0.4 && !s) return null;
      return v.E * 0.4 + v.B * 0.15 + v.Br * 0.1 + s * 0.35 + hasGenre(v, MOOD_GENRES.gameMed) * 0.15; } },
  { id: 'focus', name: 'Tập trung', desc: 'Đều đặn, ít xao nhãng khi học và làm việc', icon: 'target', c: ['#364fc7', '#91a7ff'],
    score: v => v.E > 0.78 ? null : (1 - v.D) * 0.25 + (1 - Math.abs(v.E - 0.4)) * 0.25 + v.B * 0.15 + hasGenre(v, MOOD_GENRES.focus) * 0.35 },
  { id: 'party', name: 'Tiệc tùng', desc: 'Nhịp nhảy, quẩy hết mình', icon: 'party', c: ['#c2255c', '#ffa8a8'],
    score: v => { if (v.E < 0.5 || v.B < 0.35) return null;
      const dance = v.bpm >= 108 && v.bpm <= 135 ? 1 : clamp01(1 - Math.min(Math.abs(v.bpm - 108), Math.abs(v.bpm - 135)) / 20);
      return v.B * 0.35 + v.E * 0.3 + dance * 0.2 + hasGenre(v, MOOD_GENRES.party) * 0.15; } },
  { id: 'night', name: 'Đêm khuya', desc: 'Trầm, chậm, dịu dàng', icon: 'moon', c: ['#1c2a4a', '#748ffc'],
    score: v => v.E > 0.52 ? null : (1 - v.E) * 0.35 + (1 - v.Br) * 0.35 + slowness(v.bpm) * 0.15 + hasGenre(v, MOOD_GENRES.night) * 0.15 },
];
// Gợi ý theo giờ trong ngày (id tâm trạng + lời chào).
function moodForHour(h) {
  if (h >= 5 && h < 10) return { id: 'motivation', title: 'Buổi sáng tràn năng lượng' };
  if (h >= 10 && h < 12) return { id: 'focus', title: 'Tập trung buổi sáng' };
  if (h >= 12 && h < 14) return { id: 'chill', title: 'Thư giãn giờ nghỉ trưa' };
  if (h >= 14 && h < 18) return { id: 'focus', title: 'Tập trung buổi chiều' };
  if (h >= 18 && h < 22) return { id: 'chill', title: 'Chill buổi tối' };
  return { id: 'night', title: 'Đêm khuya' };
}

// Số ngẫu nhiên có hạt giống (cùng hạt giống → cùng dãy số): danh sách "hằng ngày" giữ nguyên trong ngày.
function seededRng(seed) {
  let a = (typeof seed === 'number' ? seed : hash(String(seed))) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function seededShuffle(arr, rng) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* Danh sách theo tâm trạng: chấm điểm mọi bài đã phân tích, lấy phần điểm cao (khoảng 1/3 thư viện, 8–40 bài),
   xáo theo ngày. Trả về [] nếu không đủ 5 bài hợp. */
function buildMood(mood, vecs, seed) {
  const scored = [];
  for (const [id, v] of vecs) { const s = mood.score(v); if (s != null) scored.push([s, id]); }
  if (scored.length < 5) return [];
  scored.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
  const n = Math.max(8, Math.min(40, Math.ceil(vecs.size * 0.35)));
  return seededShuffle(scored.slice(0, n).map(x => x[1]), seededRng(seed + ':' + mood.id));
}

// Độ giống nhau về âm thanh giữa hai bài (0–1). Nhịp so theo tỉ lệ, coi nhịp đôi / nửa nhịp là gần nhau.
function featSim(a, b) {
  if (!a || !b) return 0.5;
  let r = Math.abs(Math.log2(a.bpm / b.bpm)); r = Math.min(r, Math.abs(r - 1));
  const d = [[a.E - b.E, 2], [a.B - b.B, 1], [a.Br - b.Br, 1], [a.D - b.D, 0.7], [r / 0.5, 1]];
  let s = 0, w = 0; for (const [x, k] of d) { s += k * x * x; w += k; }
  return clamp01(1 - Math.sqrt(s / w) * 1.6);
}
// Trung bình (có trọng số) của nhiều bài: "gu" của bạn.
function centroid(items) {
  let w = 0; const c = { E: 0, B: 0, Br: 0, D: 0, lb: 0 };
  for (const [v, k] of items) { w += k; c.E += v.E * k; c.B += v.B * k; c.Br += v.Br * k; c.D += v.D * k; c.lb += Math.log2(v.bpm) * k; }
  if (!w) return null;
  return { E: c.E / w, B: c.B / w, Br: c.Br / w, D: c.D / w, bpm: 2 ** (c.lb / w), genre: '' };
}
/* Chia các bài thành k nhóm nghe giống nhau (k-means). points: [[id, vec]]. Trả về mảng nhóm, mỗi nhóm là mảng id,
   nhóm đông nhất trước. Kết quả chỉ phụ thuộc rng (hạt giống cố định → cùng nhóm). */
function clusterTracks(points, k, rng) {
  if (points.length <= k) return points.map(p => [p[0]]);
  const vec = v => [v.E * 1.4, v.B, v.Br, v.D * 0.8, (Math.log2(v.bpm) - 6.9) * 1.2];
  const X = points.map(p => vec(p[1]));
  const dist = (a, b) => a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0);
  const cents = [X[Math.floor(rng() * X.length)]];
  while (cents.length < k) {                                // k-means++: tâm mới ở xa các tâm cũ
    const d = X.map(x => Math.min(...cents.map(c => dist(x, c))));
    const tot = d.reduce((a, b) => a + b, 0);
    let r = rng() * tot, i = 0; while (i < d.length - 1 && (r -= d[i]) > 0) i++;
    cents.push(X[i]);
  }
  let asg = [];
  for (let it = 0; it < 25; it++) {
    const na = X.map(x => { let b = 0; for (let j = 1; j < k; j++) if (dist(x, cents[j]) < dist(x, cents[b])) b = j; return b; });
    if (na.join() === asg.join()) break;
    asg = na;
    for (let j = 0; j < k; j++) { const m = X.filter((_, i) => asg[i] === j); if (m.length) cents[j] = m[0].map((_, d) => m.reduce((s, x) => s + x[d], 0) / m.length); }
  }
  const groups = Array.from({ length: k }, () => []);
  asg.forEach((j, i) => groups[j].push(points[i][0]));
  return groups.filter(g => g.length).sort((a, b) => b.length - a.length);
}

/* ---------------- lời chào trên Trang chủ: chữ tự gõ, xóa rồi gõ lại bằng nhiều thứ tiếng ----------------
   Buổi: sáng (< 11 giờ), trưa (< 13), chiều (< 18), tối. Tiếng Việt luôn đứng đầu. */
const GREETINGS = {
  morning: [['vi', 'Chào buổi sáng'], ['en', 'Good morning'], ['ja', 'おはようございます'], ['zh', '早上好'], ['ko', '좋은 아침이에요'],
    ['fr', 'Bonjour'], ['de', 'Guten Morgen'], ['es', 'Buenos días']],
  noon: [['vi', 'Chào buổi trưa'], ['en', 'Good afternoon'], ['ja', 'こんにちは'], ['zh', '中午好'], ['ko', '좋은 점심이에요'],
    ['fr', 'Bon appétit'], ['de', 'Mahlzeit'], ['es', 'Buenas tardes']],
  afternoon: [['vi', 'Chào buổi chiều'], ['en', 'Good afternoon'], ['ja', 'こんにちは'], ['zh', '下午好'], ['ko', '좋은 오후예요'],
    ['fr', 'Bon après-midi'], ['de', 'Guten Tag'], ['es', 'Buenas tardes']],
  evening: [['vi', 'Chào buổi tối'], ['en', 'Good evening'], ['ja', 'こんばんは'], ['zh', '晚上好'], ['ko', '좋은 저녁이에요'],
    ['fr', 'Bonsoir'], ['de', 'Guten Abend'], ['es', 'Buenas noches']],
};
const dayPart = h => h < 11 ? 'morning' : h < 13 ? 'noon' : h < 18 ? 'afternoon' : 'evening';
const greetings = h => GREETINGS[dayPart(h)];
/* Bước tiếp theo của hiệu ứng gõ chữ. st = { i: thứ tự câu, n: số ký tự đang hiện, del: đang xóa }.
   Trả về { st, text, wait (ms tới bước sau) }. Đếm theo ký tự thật (Array.from) để không cắt đôi chữ Nhật/Hàn/emoji. */
function typeStep(list, st) {
  const full = Array.from(list[st.i % list.length][1]);
  let { i, n, del } = st, wait;
  if (!del) {
    if (n < full.length) { n++; wait = n === full.length ? 2800 : (full[n - 1].charCodeAt(0) > 0x2e80 ? 150 : 75) + (n % 3 ? 0 : 20); }
    else { del = true; n--; wait = 38; }
  } else if (n > 0) { n--; wait = n ? 38 : 420; }
  else { del = false; i = (i + 1) % list.length; n = 1; wait = 90; }
  const cur = Array.from(list[i % list.length][1]);
  return { st: { i, n, del }, text: cur.slice(0, n).join(''), wait };
}

/* ---------------- thời gian nghe theo ngày (biểu đồ ở Hồ sơ) ----------------
   log: { 'YYYY-MM-DD': số giây đã nghe } theo giờ trên máy. */
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map(d => T(d));
const WEEKDAYS_FULL = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'].map(d => T(d));
/* range: 'week' (7 ngày gần nhất), 'month' (30 ngày), 'year' (12 tháng, tính cả tháng này).
   Trả về [{ key, label (nhãn trục ngắn), full (nhãn đầy đủ), secs }] theo thứ tự thời gian. */
function listenSeries(log, range, now = new Date()) {
  const out = [];
  if (range === 'year') {
    const sums = {};
    for (const [k, v] of Object.entries(log || {})) if (+v > 0) sums[k.slice(0, 7)] = (sums[k.slice(0, 7)] || 0) + +v;
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1), key = ymd(d).slice(0, 7);
      out.push({ key, label: T('T{0}', d.getMonth() + 1), full: T('Tháng {0}/{1}', d.getMonth() + 1, d.getFullYear()), secs: sums[key] || 0 });
    }
    return out;
  }
  const n = range === 'month' ? 30 : 7;
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), key = ymd(d);
    out.push({ key, label: range === 'week' ? WEEKDAYS[d.getDay()] : `${d.getDate()}/${d.getMonth() + 1}`,
      full: `${WEEKDAYS_FULL[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`, secs: Math.max(0, +(log || {})[key] || 0) });
  }
  return out;
}
// "1 giờ 5 phút", "12 phút", "dưới 1 phút"
function fmtListen(s) {
  const m = Math.round(s / 60), h = Math.floor(m / 60);
  return m < 1 ? (s > 0 ? T('dưới 1 phút') : T('{0} phút', 0)) : h ? (m % 60 ? T('{0} giờ {1} phút', h, m % 60) : T('{0} giờ', h)) : T('{0} phút', m);
}
// Vạch chia trục dọc "tròn" (phút hoặc giờ) cho giá trị lớn nhất max giây: { step, top, unit, div }
function niceAxis(maxSecs) {
  const hours = maxSecs >= 2 * 3600, div = hours ? 3600 : 60, v = Math.max(maxSecs / div, hours ? 1 : 5);
  const raw = v / 3, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  return { step, top: Math.ceil(v / step) * step, unit: hours ? T('giờ') : T('phút'), div };
}
