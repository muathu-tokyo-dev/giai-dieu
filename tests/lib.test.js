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

test('parseLRC: mốc thời gian, nhiều mốc một dòng, offset, mốc theo chữ, bỏ dòng thông tin', () => {
  const l = parseLRC('[ar:Sơn Tùng]\n[ti:Lạc Trôi]\n[00:01.50]Dòng một\r\n[00:10.00][01:20.5]Điệp khúc\n[00:05]  <00:05.20>Từng <00:05.80>chữ  \n[00:07:25]\nkhông có mốc\n[00:03.123]Ba');
  eq(l.map(x => x.t).join(), [1.5, 3.123, 5, 7.25, 10, 80.5].join());
  eq(l.map(x => x.l).join('|'), 'Dòng một|Ba|Từng chữ||Điệp khúc|Điệp khúc');
  const o = parseLRC('[offset:+500]\n[00:01.00]A\n[00:00.20]B');
  eq(o.map(x => x.t).join(), '0,0.5', 'offset dương: lời hiện sớm hơn, không âm');
  eq(parseLRC('[offset:-1000]\n[00:01.00]A')[0].t, 2);
  eq(parseLRC('').length, 0); eq(parseLRC(null).length, 0); eq(parseLRC('chỉ có chữ\nkhông mốc').length, 0);
});

test('lyricIndex: dòng đang hát', () => {
  const L = [{ t: 1 }, { t: 2 }, { t: 5 }];
  eq(lyricIndex(L, 0), -1); eq(lyricIndex(L, 0.9), 0, 'hiện sớm 0,15 giây'); eq(lyricIndex(L, 1.5), 0);
  eq(lyricIndex(L, 2), 1); eq(lyricIndex(L, 4.9), 2); eq(lyricIndex(L, 999), 2); eq(lyricIndex([], 3), -1);
});

test('bestLyrics: chỉ nhận bản khớp tên bài, nghệ sĩ, thời lượng; ưu tiên lời có mốc thời gian', () => {
  const want = { title: 'Lạc Trôi', artists: ['Sơn Tùng M-TP'], duration: 272 };
  const plain = { trackName: 'Lạc Trôi', artistName: 'Sơn Tùng M-TP', duration: 272, plainLyrics: 'a' };
  const synced = { trackName: 'Lac Troi', artistName: 'Son Tung M-TP', duration: 274, syncedLyrics: '[00:01.00]a' };
  const remix = { trackName: 'Lạc Trôi (Triple D Remix)', artistName: 'Sơn Tùng M-TP', duration: 310, syncedLyrics: '[00:01.00]b' };
  const other = { trackName: 'Nơi Này Có Anh', artistName: 'Sơn Tùng M-TP', duration: 272, syncedLyrics: '[00:01.00]c' };
  const wrongArtist = { trackName: 'Lạc Trôi', artistName: 'Ai Đó', duration: 272, syncedLyrics: '[00:01.00]d' };
  eq(bestLyrics([plain, synced, remix, other], want), synced, 'ưu tiên lời có mốc, không dấu vẫn khớp');
  eq(bestLyrics([remix, other], want), null, 'thời lượng lệch nhiều hoặc khác tên bài: không lấy');
  eq(bestLyrics([wrongArtist, plain], want), plain, 'đúng nghệ sĩ hơn sai nghệ sĩ');
  eq(bestLyrics([{ trackName: 'Lạc Trôi', artistName: 'Sơn Tùng M-TP', instrumental: true }], want).instrumental, true);
  eq(bestLyrics([{ trackName: 'Lạc Trôi', artistName: 'Sơn Tùng M-TP' }], want), null, 'không có lời');
  eq(bestLyrics(null, want), null); eq(bestLyrics([null, 1, 'x'], want), null);
  eq(bestLyrics([wrongArtist], want), null, 'chỉ khớp tên bài mà sai nghệ sĩ: không đủ chắc');
  eq(bestLyrics([wrongArtist], { title: 'Lạc Trôi', artists: [], duration: 0 }), wrongArtist, 'không biết nghệ sĩ: khớp tên là đủ');
});

test('pickColor / uiColor: màu chủ đạo của ảnh bìa, hợp nền tối', () => {
  const img = (parts) => { const a = []; for (const [n, c] of parts) for (let i = 0; i < n; i++) a.push(...c, 255); return Uint8ClampedArray.from(a); };
  const near3 = (a, b, m) => ok(a && a.every((v, i) => Math.abs(v - b[i]) <= 10), `${m}: ${a} ≠ ${b}`);
  near3(pickColor(img([[100, [220, 30, 30]]])), [220, 30, 30], 'toàn đỏ');
  near3(pickColor(img([[85, [10, 10, 12]], [15, [40, 90, 230]]])), [40, 90, 230], 'nền đen, 15% xanh: chọn xanh');
  near3(pickColor(img([[60, [128, 128, 128]], [40, [250, 250, 250]]])), [128, 128, 128], 'ảnh xám: vẫn ra màu xám');
  near3(pickColor(img([[97, [120, 120, 120]], [3, [255, 0, 0]]])), [120, 120, 120], 'chấm đỏ nhỏ không thắng cả ảnh');
  eq(pickColor(Uint8ClampedArray.from([255, 0, 0, 0, 0, 255, 0, 10])), null, 'ảnh trong suốt');
  eq(pickColor(new Uint8ClampedArray(0)), null);
  const hex = uiColor([255, 0, 0], 0.3);
  ok(/^#[0-9a-f]{6}$/.test(hex), hex);
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  ok(rgb[0] > rgb[1] && rgb[0] > rgb[2], 'vẫn là màu đỏ: ' + hex);
  near((Math.max(...rgb) + Math.min(...rgb)) / 510, 0.3, 0.01, 'độ sáng');
  eq(uiColor([128, 128, 128], 0.3), '#4d4d4d', 'màu xám giữ là xám');
  eq(uiColor([300, -5, 0], 0.5).length, 7, 'giá trị ngoài khoảng');
});

/* ---------- playlist tự động ---------- */
const FT = (bpm, beat, db, flux, bright, dyn) => ({ bpm, beat, db, flux, bright, dyn });
const LOUD = FT(128, 0.7, -6, 185, 1600, 6), SOFT = FT(80, 0.2, -16, 120, 900, 16);
test('cleanFeatures: chỉ nhận số hợp lệ; thiếu / lạ thì coi như chưa phân tích', () => {
  eq(JSON.stringify(cleanFeatures({ v: 1, ...LOUD, extra: 'x' })), JSON.stringify(LOUD), 'bỏ trường thừa');
  eq(cleanFeatures({ v: 1 }), null, 'bài không phân tích được');
  eq(cleanFeatures({ ...LOUD, bpm: '128' }), null); eq(cleanFeatures({ ...LOUD, bpm: Infinity }), null);
  eq(cleanFeatures({ ...LOUD, beat: 7 }), null); eq(cleanFeatures(null), null); eq(cleanFeatures('x'), null);
});
test('moodVectors + MOODS: bài sôi động vào Động lực / Tiệc, bài nhẹ vào Chill / Đêm khuya; chạy bộ theo nhịp', () => {
  const tracks = [];
  for (let i = 0; i < 10; i++) tracks.push({ id: 'to' + i, feat: { ...LOUD, db: -6 - i * 0.1 }, genre: 'Dance' });
  for (let i = 0; i < 10; i++) tracks.push({ id: 'nhe' + i, feat: { ...SOFT, db: -16 - i * 0.1 }, genre: 'R&B/Soul' });
  for (let i = 0; i < 6; i++) tracks.push({ id: 'chay' + i, feat: FT(84 + i, 0.6, -7, 175, 1400, 8), genre: 'Electronic' });   // nửa nhịp ~170
  tracks.push({ id: 'chua', feat: null });
  const V = moodVectors(tracks);
  eq(V.size, 26, 'bài chưa phân tích không có vector'); ok(!V.has('chua'));
  const v = V.get('to0'); ok(v.E > 0.7 && v.B > 0.6, JSON.stringify(v)); ok(V.get('nhe0').E < 0.3);
  eq(V.get('nhe0').genre, 'r&b/soul');
  const M = id => MOODS.find(m => m.id === id);
  const chill = buildMood(M('chill'), V, 'd1'), mot = buildMood(M('motivation'), V, 'd1'), run = buildMood(M('running'), V, 'd1');
  ok(chill.every(id => id.startsWith('nhe')), 'Chill: ' + chill);
  ok(mot.length >= 8 && !mot.some(id => id.startsWith('nhe')), 'Động lực: ' + mot);
  ok(run.length && run.every(id => id.startsWith('chay')), 'Chạy bộ (nhịp đôi 168–178): ' + run);
  eq(buildMood(M('chill'), V, 'd1').join(), chill.join(), 'cùng ngày: cùng danh sách');
  ok(buildMood(M('motivation'), V, 'd2').join() !== mot.join() || mot.length < 3, 'sang ngày khác: đổi thứ tự');
  eq(buildMood(M('chill'), new Map([...V].slice(0, 3)), 'd1').length, 0, 'không đủ 5 bài thì không tạo');
  for (const m of MOODS) ok(m.name && m.desc && m.icon && m.c.length === 2, m.id);
});
test('featSim / centroid / clusterTracks / seededRng / moodForHour', () => {
  const a = { E: 0.8, B: 0.7, Br: 0.6, D: 0.2, bpm: 128 };
  eq(featSim(a, a), 1);
  ok(featSim(a, { ...a, bpm: 64 }) > 0.95, 'nửa nhịp coi như cùng nhịp');
  ok(featSim(a, { E: 0.1, B: 0.1, Br: 0.2, D: 0.9, bpm: 80 }) < 0.2);
  eq(featSim(a, undefined), 0.5, 'chưa phân tích: trung tính');
  const c = centroid([[a, 1], [{ ...a, E: 0.4, bpm: 64 }, 1]]);
  near(c.E, 0.6, 1e-9); near(c.bpm, 90.5, 0.1, 'trung bình nhân của nhịp');
  eq(centroid([]), null);
  const pts = [];
  for (let i = 0; i < 8; i++) pts.push(['to' + i, { E: 0.85 + i * 0.01, B: 0.8, Br: 0.7, D: 0.2, bpm: 128 }]);
  for (let i = 0; i < 6; i++) pts.push(['nhe' + i, { E: 0.15 + i * 0.01, B: 0.2, Br: 0.2, D: 0.8, bpm: 80 }]);
  const g = clusterTracks(pts, 2, seededRng('x'));
  eq(g.length, 2); ok(g[0].every(id => id.startsWith('to')) && g[1].every(id => id.startsWith('nhe')), JSON.stringify(g));
  eq(JSON.stringify(clusterTracks(pts, 2, seededRng('x'))), JSON.stringify(g), 'cùng hạt giống: cùng nhóm');
  const r1 = seededRng('a'), r2 = seededRng('a'), r3 = seededRng('b');
  const s1 = [r1(), r1(), r1()], s2 = [r2(), r2(), r2()];
  eq(s1.join(), s2.join()); ok(s1.every(x => x >= 0 && x < 1)); ok(r3() !== s1[0]);
  eq(seededShuffle([1, 2, 3, 4, 5], seededRng('k')).sort().join(), '1,2,3,4,5');
  eq(moodForHour(7).id, 'motivation'); eq(moodForHour(15).id, 'focus'); eq(moodForHour(20).id, 'chill'); eq(moodForHour(2).id, 'night');
  eq(dayKey(new Date(2026, 11, 8, 23, 59)), '2026-12-8');
});

test('greetings / typeStep: gõ hết câu, giữ, xóa rồi sang thứ tiếng khác; không cắt đôi chữ', () => {
  eq(greetings(7)[0][1], 'Chào buổi sáng'); eq(greetings(12)[0][1], 'Chào buổi trưa');
  eq(greetings(15)[0][1], 'Chào buổi chiều'); eq(greetings(22)[0][1], 'Chào buổi tối');
  for (const h of [7, 12, 15, 22]) { const langs = greetings(h).map(x => x[0]); ok(['vi', 'en', 'ja', 'zh', 'de', 'fr'].every(l => langs.includes(l)), 'thiếu thứ tiếng: ' + langs); }
  const list = [['vi', 'Ab'], ['ja', 'おは']];
  let st = { i: 0, n: 2, del: false }; const seen = [];
  for (let k = 0; k < 12; k++) { const r = typeStep(list, st); st = r.st; seen.push(r.text); ok(r.wait > 0); }
  eq(seen.slice(0, 7).join('|'), 'A||お|おは|お||A', 'trình tự gõ / xóa');
  const hold = typeStep(list, { i: 1, n: 1, del: false });
  eq(hold.text, 'おは'); ok(hold.wait >= 2000, 'gõ xong phải dừng lại cho đọc');
  eq(typeStep([['x', '😀b']], { i: 0, n: 0, del: false }).text, '😀', 'đếm theo ký tự thật');
});

test('listenSeries / fmtListen / niceAxis: thời gian nghe theo tuần, tháng, năm', () => {
  const now = new Date(2026, 11, 9, 15);                   // thứ Tư 9/12/2026
  const log = { '2026-12-09': 600, '2026-12-03': 3600, '2026-12-02': 120, '2026-11-15': 7200, '2026-01-20': 60, '2025-12-31': 999, '2026-12-08': -5 };
  const w = listenSeries(log, 'week', now);
  eq(w.length, 7); eq(w[6].key, '2026-12-09'); eq(w[6].label, 'T4'); eq(w[6].full, 'Thứ Tư, 9/12'); eq(w[6].secs, 600);
  eq(w[0].key, '2026-12-03'); eq(w[0].secs, 3600); eq(w[5].secs, 0, 'số âm coi như 0');
  const m = listenSeries(log, 'month', now);
  eq(m.length, 30); eq(m[0].key, '2026-11-10'); eq(m.find(x => x.key === '2026-11-15').secs, 7200); eq(m[29].label, '9/12');
  const y = listenSeries(log, 'year', now);
  eq(y.length, 12); eq(y[0].key, '2026-01'); eq(y[11].key, '2026-12'); eq(y[11].label, 'T12');
  eq(y[11].secs, 600 + 3600 + 120, 'cộng cả tháng'); eq(y[10].secs, 7200); eq(y[0].secs, 60, 'không lẫn năm trước');
  eq(listenSeries({}, 'week', new Date(2026, 2, 1))[0].key, '2026-02-23', 'qua tháng');
  eq(fmtListen(0), '0 phút'); eq(fmtListen(20), 'dưới 1 phút'); eq(fmtListen(600), '10 phút');
  eq(fmtListen(3600), '1 giờ'); eq(fmtListen(3900), '1 giờ 5 phút');
  const a = niceAxis(25 * 60); eq(a.unit, 'phút'); ok(a.top * 60 >= 25 * 60 && a.top <= 40, 'trục phút: ' + JSON.stringify(a));
  const b = niceAxis(5.5 * 3600); eq(b.unit, 'giờ'); ok(b.top >= 5.5 && b.top <= 8, 'trục giờ: ' + JSON.stringify(b));
  ok(niceAxis(0).top > 0, 'không có dữ liệu vẫn có trục');
});
