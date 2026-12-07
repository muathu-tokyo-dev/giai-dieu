/* Unit test cho các hàm trong lib.js. */
'use strict';

test('norm: bỏ dấu tiếng Việt, chữ đ, chữ hoa', () => {
  eq(norm('Đen Vâu'), 'den vau');
  eq(norm('  Sơn Tùng M-TP '), 'son tung m-tp');
  eq(norm('Hà Anh Tuấn – Tháng Tư Là Lời Nói Dối Của Em'), 'ha anh tuan – thang tu la loi noi doi cua em');
  eq(norm(null), '');
});

test('fmt: định dạng thời gian', () => {
  eq(fmt(0), '0:00'); eq(fmt(65.9), '1:05'); eq(fmt(3600), '60:00');
  eq(fmt(NaN), '0:00'); eq(fmt(-5), '0:00'); eq(fmt(Infinity), '0:00');
});

test('esc: chống chèn HTML', () => {
  eq(esc('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  eq(esc(undefined), '');
});

test('guessType: đoán loại file theo đuôi', () => {
  eq(guessType('a.MP3'), 'audio/mpeg'); eq(guessType('a.m4a'), 'audio/mp4');
  eq(guessType('a.flac'), 'audio/flac'); eq(guessType('khong-duoi'), 'audio/mpeg');
});

test('ID3 v2.3: tiêu đề UTF-16, ảnh bìa, số thứ tự bài', async () => {
  const tag = F.id3(3, [
    F.frame(3, 'TIT2', F.text('Lạc Trôi', 1)), F.frame(3, 'TPE1', F.text('Sơn Tùng M-TP', 1)),
    F.frame(3, 'TALB', F.text('m-tp M-TP', 1)), F.frame(3, 'TRCK', F.text('3/12', 0)),
    F.frame(3, 'APIC', F.apic(F.PNG))], 64);
  const t = parseTags(F.cat(tag, F.mp3Frames(10)), 'x.mp3');
  eq(t.title, 'Lạc Trôi'); eq(t.artist, 'Sơn Tùng M-TP'); eq(t.album, 'm-tp M-TP'); eq(t.track, 3);
  ok(t.art instanceof Blob, 'phải có ảnh bìa'); eq(t.art.type, 'image/png'); eq(t.art.size, F.PNG.length, 'kích thước ảnh');
  eq(t.tagEnd, tag.length, 'vị trí hết thẻ');
});

test('ID3 v2.4 (UTF-8) và v2.2 (khung 3 ký tự)', () => {
  const v4 = parseTags(F.cat(F.id3(4, [F.frame(4, 'TIT2', F.text('Nơi này có anh')), F.frame(4, 'TPE2', F.text('Sơn Tùng'))]), F.mp3Frames(5)), 'x.mp3');
  eq(v4.title, 'Nơi này có anh'); eq(v4.artist, 'Sơn Tùng', 'lấy nghệ sĩ album khi thiếu TPE1');
  const v2 = parseTags(F.cat(F.id3(2, [F.frame(2, 'TT2', F.text('Old', 0)), F.frame(2, 'TP1', F.text('Café', 0))]), F.mp3Frames(5)), 'x.mp3');
  eq(v2.title, 'Old'); eq(v2.artist, 'Café', 'Latin-1');
});

test('Thời lượng MP3: có khung Xing (VBR) và bitrate cố định (CBR)', () => {
  const vbr = parseTags(F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text('a'))]), F.mp3Frames(20, 1000)), 'a.mp3');
  near(vbr.duration, 1000 * 1152 / 44100, 0.001, 'VBR');
  const cbr = parseTags(F.mp3Frames(100), 'b.mp3');
  near(cbr.duration, 100 * F.FRAME_LEN * 8 / 128000, 0.001, 'CBR');
  eq(mp3Duration(F.mp3Frames(10), 0, 10 * F.FRAME_LEN * 3), 10 * F.FRAME_LEN * 3 * 8 / 128000, 'dùng kích thước cả file');
  eq(mp3Duration(new Uint8Array(500), 0), 0, 'không có khung MP3');
});

test('M4A: đọc tên, nghệ sĩ, album, số bài, ảnh, thời lượng', () => {
  const t = parseTags(F.m4a({ title: 'Chúng ta của hiện tại', artist: 'Sơn Tùng M-TP', album: 'Single', track: 7, art: F.PNG }), 'x.m4a');
  eq(t.title, 'Chúng ta của hiện tại'); eq(t.artist, 'Sơn Tùng M-TP'); eq(t.album, 'Single'); eq(t.track, 7);
  near(t.duration, 2.5, 1e-9); ok(t.art && t.art.type === 'image/png' && t.art.size === F.PNG.length, 'ảnh bìa M4A');
});

test('Tên bài lấy từ tên file khi không có thẻ', () => {
  const t = s => { const r = parseTags(new Uint8Array(100), s); return r.artist + ' | ' + r.title; };
  eq(t('Đen Vâu - Bài Này Chill Phết.mp3'), 'Đen Vâu | Bài Này Chill Phết');
  eq(t('Den_Vau_-_Mang_Tien_Ve_Cho_Me.mp3'), 'Den Vau | Mang Tien Ve Cho Me', 'gạch dưới');
  eq(t('05 Ngày Đầu Tiên.mp3'), 'Nghệ sĩ không rõ | Ngày Đầu Tiên', 'bỏ số thứ tự');
  eq(t('03. Hà Nội - Mùa Thu.mp3'), 'Hà Nội | Mùa Thu');
  eq(t('01 - Vũ - Lạ Lùng.mp3'), 'Vũ | Lạ Lùng', 'số thứ tự + nghệ sĩ + tên bài');
  eq(t('50 Cent - In Da Club.mp3'), '50 Cent | In Da Club', 'tên nghệ sĩ bắt đầu bằng số');
  eq(t('1975 - Somebody Else.mp3'), '1975 | Somebody Else', 'tên nghệ sĩ là một con số');
});

test('Thẻ hỏng không làm lỗi app', () => {
  const broken = F.cat(F.latin1('ID3'), new Uint8Array([3, 0, 0, 0x7f, 0x7f, 0x7f, 0x7f]), F.latin1('TIT2'), new Uint8Array([0xff, 0xff, 0xff, 0xff]));
  const t = parseTags(broken, 'Hỏng - Bài.mp3');
  eq(t.title, 'Bài'); eq(t.artist, 'Hỏng');
  const m = parseTags(F.cat(F.latin1('\0\0\0\x08ftyp'), new Uint8Array([0, 0, 0, 3])), 'x.m4a');
  eq(m.title, 'x');
});

test('readTags (đọc theo từng phần) cho kết quả giống parseTags', async () => {
  const cases = [
    ['a.mp3', F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text('Một')), F.frame(3, 'APIC', F.apic(F.PNG))]), F.mp3Frames(300, 3000))],
    ['b.mp3', F.mp3Frames(400)],
    ['c.m4a', F.m4a({ title: 'Hai', artist: 'B', album: 'C', art: F.PNG, mdatSize: 300000 })],
    ['d.m4a', F.m4a({ title: 'Ba', artist: 'B', album: 'C', moovLast: false })],
    ['Nghệ sĩ - Bốn.wav', new Uint8Array(1000)],
  ];
  for (const [name, bytes] of cases) {
    const a = parseTags(bytes, name), b = await readTags(F.file(bytes, name, 'audio/mpeg'));
    for (const k of ['title', 'artist', 'album', 'track']) eq(b[k], a[k], `${name}.${k}`);
    near(b.duration || 0, a.duration || 0, 1e-6, `${name}.duration`);
    eq(!!b.art, !!a.art, `${name}.art`);
  }
});

test('readTags với thẻ ID3 lớn hơn 64 KB (ảnh bìa lớn)', async () => {
  const bigArt = F.cat(F.PNG, new Uint8Array(200000));
  const bytes = F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text('Lớn')), F.frame(3, 'APIC', F.apic(bigArt))]), F.mp3Frames(50, 500));
  const t = await readTags(F.file(bytes, 'x.mp3', 'audio/mpeg'));
  eq(t.title, 'Lớn'); eq(t.art.size, bigArt.length); near(t.duration, 500 * 1152 / 44100, 0.001);
});

test('readTags chỉ đọc một phần nhỏ của file lớn', async () => {
  const bytes = F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text('Dài'))]), F.mp3Frames(24000)); // ~10 MB
  let read = 0;
  const f = F.file(bytes, 'x.mp3', 'audio/mpeg');
  const spy = { size: f.size, name: f.name, slice: (a, b) => { read += Math.min(b, f.size) - a; return f.slice(a, b); } };
  const t = await readTags(spy);
  eq(t.title, 'Dài'); near(t.duration, 24000 * F.FRAME_LEN * 8 / 128000, 0.1);
  ok(read < 300000, `đọc quá nhiều: ${read} byte trên ${f.size}`);
  read = 0;
  const m = F.m4a({ title: 'M', artist: 'A', album: 'B', mdatSize: 10000000 });
  const fm = F.file(m, 'm.m4a', 'audio/mp4');
  eq((await readTags({ size: fm.size, name: fm.name, slice: (a, b) => { read += Math.min(b, fm.size) - a; return fm.slice(a, b); } })).title, 'M');
  ok(read < 100000, `M4A đọc quá nhiều: ${read} byte`);
});

test('readTags nhận ra M4A dạng DASH (iPhone không phát được)', async () => {
  const dash = await readTags(F.file(F.m4a({ title: 'Bài DASH', artist: 'A', album: 'B', dash: true }), 'd.m4a', 'audio/mp4'));
  eq(dash.title, 'Bài DASH', 'vẫn đọc được tên bài'); eq(dash.fragmented, true, 'nhãn dash');
  const moof = await readTags(F.file(F.m4a({ title: 'X', artist: 'A', album: 'B', moofAfterMoov: true }), 'm.m4a', 'audio/mp4'));
  eq(moof.fragmented, true, 'có khối moof sau moov');
  for (const opts of [{ moovLast: true }, { moovLast: false }]) {
    const ok_ = await readTags(F.file(F.m4a({ title: 'Y', artist: 'A', album: 'B', ...opts }), 'n.m4a', 'audio/mp4'));
    eq(ok_.fragmented, undefined, 'M4A thường không bị coi là DASH: ' + JSON.stringify(opts));
  }
});
