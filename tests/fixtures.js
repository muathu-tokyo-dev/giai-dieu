/* Tạo file nhạc giả (MP3 có thẻ ID3, M4A) ngay trong trình duyệt để kiểm thử. */
'use strict';
const F = (() => {
  const enc8 = s => new TextEncoder().encode(s);
  const latin1 = s => new Uint8Array([...s].map(c => c.charCodeAt(0) & 255));
  function cat(...parts) {
    const o = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let p = 0;
    for (const x of parts) { o.set(x, p); p += x.length; } return o;
  }
  const be32 = n => new Uint8Array([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
  const ss32 = n => new Uint8Array([n >>> 21 & 127, n >>> 14 & 127, n >>> 7 & 127, n & 127]);
  function utf16le(s) {
    const o = new Uint8Array(2 + s.length * 2); o[0] = 0xFF; o[1] = 0xFE;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o[2 + i * 2] = c & 255; o[3 + i * 2] = c >> 8; }
    return o;
  }
  // enc: 0 = latin1, 1 = UTF-16 có BOM, 3 = UTF-8
  const text = (str, enc = 3) => cat(new Uint8Array([enc]), enc === 3 ? enc8(str) : enc === 1 ? utf16le(str) : latin1(str));
  function frame(ver, id, body) {
    if (ver === 2) return cat(latin1(id), new Uint8Array([body.length >> 16 & 255, body.length >> 8 & 255, body.length & 255]), body);
    return cat(latin1(id), ver === 4 ? ss32(body.length) : be32(body.length), new Uint8Array([0, 0]), body);
  }
  const id3 = (ver, frames, padding = 0) => {
    const body = cat(...frames, new Uint8Array(padding));
    return cat(latin1('ID3'), new Uint8Array([ver, 0, 0]), ss32(body.length), body);
  };
  const apic = (img, mime = 'image/png') => cat(new Uint8Array([0]), latin1(mime), new Uint8Array([0, 3]), latin1('cover'), new Uint8Array([0]), img);
  // Ảnh PNG 1x1 thật (để thẻ <img> hiển thị được).
  const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));

  // Khung MPEG-1 Layer III, 128 kbps, 44.1 kHz, stereo: mỗi khung 417 byte, 1152 mẫu.
  const FRAME_LEN = 417;
  function mp3Frames(n, xingFrames) {
    const o = new Uint8Array(FRAME_LEN * n);
    for (let i = 0; i < n; i++) o.set([0xFF, 0xFB, 0x90, 0x00], i * FRAME_LEN);
    if (xingFrames) { const x = 4 + 32; o.set(latin1('Xing'), x); o.set(be32(1), x + 4); o.set(be32(xingFrames), x + 8); }
    return o;
  }

  const atom = (type, ...kids) => { const body = cat(...kids); return cat(be32(8 + body.length), latin1(type), body); };
  const dataAtom = (kind, payload) => atom('data', be32(kind), be32(0), payload);
  const mvhd = (ts, dur) => atom('mvhd', new Uint8Array(4), be32(0), be32(0), be32(ts), be32(dur), new Uint8Array(80));
  const hdlr = () => atom('hdlr', new Uint8Array(4), be32(0), latin1('mdir'), new Uint8Array(13));
  // dash: true -> M4A dạng DASH (nhãn "dash", sau moov là sidx / moof), như file tải từ YouTube / Google.
  function m4a({ title, artist, album, track = 1, art, moovLast = true, mdatSize = 50000, ts = 1000, dur = 2500, dash = false, moofAfterMoov = false }) {
    const ilst = atom('ilst',
      atom('\xa9nam', dataAtom(1, enc8(title))), atom('\xa9ART', dataAtom(1, enc8(artist))),
      atom('\xa9alb', dataAtom(1, enc8(album))), atom('trkn', dataAtom(0, new Uint8Array([0, 0, 0, track, 0, 10, 0, 0]))),
      ...(art ? [atom('covr', dataAtom(14, art))] : []));
    const moov = atom('moov', mvhd(ts, dur), atom('udta', atom('meta', new Uint8Array(4), hdlr(), ilst)));
    const ftyp = atom('ftyp', latin1(dash ? 'dash' : 'M4A '), be32(0), latin1(dash ? 'iso6mp41' : 'M4A isom'));
    const mdat = atom('mdat', new Uint8Array(mdatSize));
    if (dash) return cat(ftyp, moov, atom('sidx', new Uint8Array(24)), atom('moof', new Uint8Array(16)), mdat);
    if (moofAfterMoov) return cat(ftyp, moov, atom('moof', new Uint8Array(16)), mdat);
    return moovLast ? cat(ftyp, mdat, moov) : cat(ftyp, moov, mdat);
  }
  const file = (bytes, name, type) => new File([bytes], name, { type });
  return { enc8, latin1, cat, be32, text, frame, id3, apic, PNG, mp3Frames, FRAME_LEN, m4a, file };
})();
