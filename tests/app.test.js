/* Test tích hợp: chạy app thật (../index.html) trong iframe, với cơ sở dữ liệu trống. */
'use strict';
let frame, w;
const appErrors = [];
const S = () => w.eval('S');

function hook() {
  w.addEventListener('error', e => appErrors.push('error: ' + e.message));
  w.addEventListener('unhandledrejection', e => appErrors.push('promise: ' + (e.reason && e.reason.message || e.reason)));
  const ce = w.console.error.bind(w.console);
  w.console.error = (...a) => { appErrors.push('console.error: ' + a.map(String).join(' ')); ce(...a); };
}
async function loadApp(reload) {
  if (!frame) {
    frame = document.createElement('iframe');
    frame.style.cssText = 'width:390px;height:844px;border:1px solid #888';
    document.body.append(frame);
  }
  const loaded = new Promise(r => frame.onload = r);
  if (reload) frame.contentWindow.location.reload(); else frame.src = '../index.html';
  await loaded;
  w = frame.contentWindow; hook();
  await until(() => w.eval('typeof db !== "undefined" && !!db') && w.document.querySelector('#view').innerHTML, 5000, 'app không khởi động');
}
const dbGet = (s, k) => w.eval('dbGet')(s, k);
const view = () => w.document.querySelector('#view');
async function confirmNext() { // nhấn nút xác nhận trong hộp thoại kế tiếp
  await until(() => w.document.querySelector('#overlay [data-ok]'));
  w.document.querySelector('#overlay [data-ok]').click();
}

const files = {};
test('[app] xóa dữ liệu cũ và khởi động với thư viện trống', async () => {
  await new Promise(r => { const q = indexedDB.deleteDatabase('giaidieu'); q.onsuccess = q.onerror = q.onblocked = r; });
  localStorage.clear();
  await loadApp();
  ok(view().textContent.includes('Thư viện đang trống'), 'phải hiện màn hình trống');
});

test('[app] nhập nhạc: đọc thẻ, bỏ file trùng và file không phải nhạc', async () => {
  files.a = F.file(F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text('Lạc Trôi', 1)), F.frame(3, 'TPE1', F.text('Sơn Tùng M-TP', 1)),
    F.frame(3, 'TALB', F.text('m-tp M-TP', 1)), F.frame(3, 'APIC', F.apic(F.PNG))]), F.mp3Frames(400, 400)), 'lac-troi.mp3', 'audio/mpeg');
  files.b = F.file(F.mp3Frames(100), 'Đen Vâu - Bài Này Chill Phết.mp3', 'audio/mpeg');
  files.c = F.file(F.m4a({ title: 'Hãy Trao Cho Anh', artist: 'Sơn Tùng M-TP', album: 'Single', art: F.PNG }), 'htca.m4a', 'audio/mp4');
  const txt = F.file(F.enc8('xin chào'), 'ghi-chu.txt', 'text/plain');
  const dup = F.file(files.a, 'lac-troi (1).mp3', 'audio/mpeg');
  await w.importFiles([files.a, txt, files.b, files.c, dup]);
  const tr = S().tracks;
  eq(tr.length, 3, 'số bài');
  const by = Object.fromEntries(tr.map(t => [t.title, t]));
  ok(by['Lạc Trôi'] && by['Bài Này Chill Phết'] && by['Hãy Trao Cho Anh'], 'tên bài: ' + tr.map(t => t.title));
  eq(by['Lạc Trôi'].artist, 'Sơn Tùng M-TP'); eq(by['Lạc Trôi'].album, 'm-tp M-TP');
  near(by['Lạc Trôi'].duration, 400 * 1152 / 44100, 0.01, 'thời lượng VBR');
  eq(by['Bài Này Chill Phết'].artist, 'Đen Vâu');
  near(by['Hãy Trao Cho Anh'].duration, 2.5, 0.01);
  eq(S().artIds.size, 2, 'số bài có ảnh bìa');
  ok(w.document.querySelector('#toast').textContent.includes('bỏ qua 2'), 'thông báo: ' + w.document.querySelector('#toast').textContent);
  files.ids = by;
});

test('[app] nhập M4A dạng DASH: bỏ qua và báo rõ lý do', async () => {
  const n = S().tracks.length;
  await w.importFiles([F.file(F.m4a({ title: 'Bài DASH', artist: 'A', album: 'B', dash: true }), 'dash.m4a', 'audio/mp4')]);
  eq(S().tracks.length, n, 'không được thêm file DASH');
  ok(w.document.querySelector('#toast').textContent.includes('DASH'), 'thông báo: ' + w.document.querySelector('#toast').textContent);
});

test('[app] file nhạc được lưu đủ và đúng loại trong IndexedDB', async () => {
  for (const [t, f] of [['Lạc Trôi', files.a], ['Bài Này Chill Phết', files.b], ['Hãy Trao Cho Anh', files.c]]) {
    const b = await dbGet('blobs', files.ids[t].id);
    ok(b, 'thiếu dữ liệu: ' + t); eq(b.size, f.size, 'kích thước ' + t); eq(b.type, f.type, 'loại ' + t);
    const same = new Uint8Array(await b.arrayBuffer()), orig = new Uint8Array(await f.arrayBuffer());
    ok(same.every((x, i) => x === orig[i]), 'nội dung khác bản gốc: ' + t);
  }
});

test('[app] mở lại app: ảnh bìa không nạp sẵn, chỉ nạp khi hiện trên màn hình', async () => {
  await loadApp(true);
  eq(S().tracks.length, 3, 'thư viện còn sau khi mở lại');
  eq(S().artIds.size, 2);
  ok(S().art.size <= 2, 'không được nạp nhiều hơn số ảnh đang hiển thị');
  w.setTab('library');
  await until(() => view().querySelectorAll('.cover img').length === 2, 3000, 'ảnh bìa không hiện trong Thư viện');
  const img = view().querySelector('.cover img');
  await until(() => img.complete && img.naturalWidth === 1, 3000, 'ảnh bìa không tải được');
  eq(view().querySelectorAll('[data-art]').length, 0, 'còn ô bìa chưa nạp');
});

test('[app] bộ nhớ ảnh bìa giới hạn ở ART_MAX', async () => {
  const max = w.eval('ART_MAX'), n = max + 30, keys = [];
  for (let i = 0; i < n; i++) { const k = 'fake' + i; keys.push(k); await w.eval('dbPut')('art', new Blob([F.PNG], { type: 'image/png' }), k); S().artIds.add(k); }
  for (const k of keys) ok(await w.artUrl(k), 'không tạo được ảnh ' + k);
  ok(S().art.size <= max, `giữ ${S().art.size} ảnh, tối đa ${max}`);
  ok(await w.artUrl('fake0'), 'ảnh đã bị bỏ khỏi bộ nhớ phải nạp lại được');
  for (const k of keys) { await w.eval('dbDel')('art', k); S().artIds.delete(k); const u = S().art.get(k); if (u) { URL.revokeObjectURL(u); S().art.delete(k); } }
});

test('[app] tìm kiếm không dấu', () => {
  w.setTab('search');
  S().q = 'den vau'; let h = w.searchResults();
  ok(h.includes('Bài Này Chill Phết'), 'tìm "den vau"');
  S().q = 'son tung trao'; h = w.searchResults();
  ok(h.includes('Hãy Trao Cho Anh') && !h.includes('Lạc Trôi'), 'tìm nhiều từ');
  S().q = 'khongcobainay'; ok(w.searchResults().includes('Không tìm thấy'));
  S().q = ''; w.setTab('home');
});

test('[app] trang chủ, playlist, thích bài', async () => {
  const id = files.ids['Lạc Trôi'].id;
  w.toggleLike(id); await until(() => S().byId.get(id).liked);
  ok((await dbGet('tracks', id)).liked, 'chưa lưu trạng thái thích');
  const p = w.createPlaylist(id);
  await until(() => w.document.querySelector('#overlay form'));
  w.document.querySelector('#overlay form').requestSubmit();
  const pl = await p;
  ok(pl && pl.trackIds[0] === id, 'playlist mới phải chứa bài');
  eq((await dbGet('playlists', pl.id)).trackIds.length, 1);
  w.render();
  ok(view().textContent.includes(pl.name), 'trang chủ hiện playlist');
});

test('[app] phát nhạc, chuyển bài, hẹn giờ tắt', async () => {
  const a = w.document.querySelector('#audio');
  const ids = ['Lạc Trôi', 'Bài Này Chill Phết'].map(t => files.ids[t].id);
  w.startQueue(ids, 0, { from: 'Test' });
  const playing = await until(() => !a.paused && a.currentTime > 0.05, 4000).catch(() => false);
  if (!playing) {
    // Trình duyệt chạy test không phát được file MP3 giả: chỉ kiểm tra logic hẹn giờ.
    S().sleepAt = Date.now() - 1; w.checkSleep();
    eq(S().sleepAt, 0, 'hẹn giờ phải được xóa');
    skip('trình duyệt không phát được file giả; đã kiểm tra riêng logic hẹn giờ');
  }
  eq(w.eval('cur')().id, ids[0]);
  ok(S().byId.get(ids[0]).playCount >= 1, 'chưa đếm lượt nghe');
  w.next(false); await until(() => w.eval('cur')().id === ids[1] && !a.paused, 3000, 'không chuyển bài');
  // Hẹn giờ đã quá hạn (giống khi iOS hoãn setTimeout lúc chạy nền): timeupdate phải dừng nhạc.
  S().sleepAt = Date.now() - 1; S().sleepTimer = null;
  await until(() => a.paused, 3000, 'hẹn giờ quá hạn không dừng nhạc');
  eq(S().sleepAt, 0);
  eq(w.document.querySelector('#timerTxt').textContent, '');
});

test('[app] xóa bài: xóa luôn dữ liệu nhạc và ảnh bìa', async () => {
  const id = files.ids['Lạc Trôi'].id;
  const p = w.deleteTrack(id); await confirmNext(); await p;
  eq(S().tracks.length, 2); ok(!S().byId.has(id)); ok(!S().artIds.has(id));
  eq(await dbGet('blobs', id), undefined, 'còn file nhạc'); eq(await dbGet('art', id), undefined, 'còn ảnh bìa');
  eq(await dbGet('tracks', id), undefined, 'còn thông tin bài');
  ok(S().playlists.every(pl => !pl.trackIds.includes(id)), 'còn trong playlist');
  ok(!S().queue.includes(id), 'còn trong danh sách chờ');
});

test('[app] mở lại app: giữ thư viện và danh sách chờ', async () => {
  w.saveState();
  await loadApp(true);
  eq(S().tracks.length, 2);
  ok(S().queue.length >= 1 && w.eval('cur')(), 'mất danh sách chờ');
  ok(!w.document.querySelector('#mini').classList.contains('hidden'), 'mini player phải hiện');
});

test('[app] tách tên nhiều nghệ sĩ giống hệt tools/tra_cuu.py', () => {
  const sp = a => w.splitArtists(a).join('|');
  eq(sp('Sān-Z, HOYO-MiX & Jane Huang'), 'Sān-Z|HOYO-MiX|Jane Huang');
  eq(sp('HOYO-MiX & Sān-Z'), 'HOYO-MiX|Sān-Z');
  eq(sp('Đen feat. MIN x Vũ'), 'Đen|MIN|Vũ');
  eq(sp('Sơn Tùng M-TP và Snoop Dogg'), 'Sơn Tùng M-TP|Snoop Dogg');
  eq(sp('AC/DC'), 'AC/DC'); eq(sp('Lil Nas X'), 'Lil Nas X');
  eq(sp('A / B; a'), 'A|B', 'bỏ trùng không phân biệt hoa thường');
  eq(sp(''), '');
});

const pngFile = (wd, ht, name = 'anh.png') => new Promise(res => {
  const c = document.createElement('canvas'); c.width = wd; c.height = ht;
  const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, wd, ht);
  c.toBlob(b => res(new File([b], name, { type: 'image/png' })), 'image/png');
});
const decodeSize = blob => new Promise((res, rej) => {
  const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = rej; i.src = URL.createObjectURL(blob);
});
const pl4 = { id: 'pl-anh', name: 'Playlist ảnh ghép', trackIds: [], createdAt: Date.now() };

test('[app] playlist nghệ sĩ: tách tên ghép, gom bài từng nghệ sĩ', async () => {
  const mk = (title, artist, album) => F.file(F.m4a({ title, artist, album, art: F.PNG }), title + '.m4a', 'audio/mp4');
  await w.importFiles([mk('Bài 1', 'Sān-Z & HOYO-MiX', 'A1'), mk('Bài 2', 'HOYO-MiX & Sān-Z', 'A2'),
    mk('Bài 3', 'Sān-Z, HOYO-MiX & Jane Huang', 'A3'), mk('Bài 4', 'HOYO-MiX', 'A4'), mk('Bài 5', 'hoyo-mix', 'A4')]);
  const by = Object.fromEntries(S().tracks.map(t => [t.title, t.id]));
  ok(['Bài 1', 'Bài 2', 'Bài 3', 'Bài 4', 'Bài 5'].every(t => by[t]), 'thiếu bài đã nhập');
  const ap = w.eval('artistPlaylists')().map(a => `${a.name}:${a.ids.length}`);
  eq(ap.join(), 'HOYO-MiX:5,Sān-Z:3', 'playlist nghệ sĩ (từ 2 bài, nhiều bài trước, gộp hoa thường)');
  ok(w.artistsList().some(a => a.name === 'Jane Huang' && a.ids.length === 1), 'nghệ sĩ 1 bài vẫn có trong danh sách Nghệ sĩ');
  eq(w.findArtist('hoyo-mix').ids.length, 5, 'mở playlist nghệ sĩ không phân biệt hoa thường');
  S().lib = 'playlists'; w.setTab('library');
  ok(view().textContent.includes('Playlist nghệ sĩ') && view().textContent.includes('HOYO-MiX'), 'Thư viện → Playlist phải có playlist nghệ sĩ');
  w.go({ v: 'artist', a: 'Sān-Z' });
  eq(view().querySelectorAll('.row[data-id]').length, 3, 'playlist Sān-Z');
  ok(view().querySelector('[data-act="arMenu"]'), 'thiếu menu đổi ảnh playlist nghệ sĩ');
  w.setTab('home');
  ok(view().textContent.includes('Playlist nghệ sĩ'), 'trang chủ phải có playlist nghệ sĩ');
  pl4.trackIds = ['Bài 1', 'Bài 2', 'Bài 3', 'Bài 4', 'Bài 5'].map(t => by[t]);
});

test('[app] ảnh bìa mặc định: ghép 4 bài gần nhất (mỗi album một ảnh)', async () => {
  const el = html => { const d = w.document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  const p = { ...pl4, trackIds: pl4.trackIds.slice(0, 3) };
  ok(!el(w.playlistCover(p)).classList.contains('mosaic'), 'chưa đủ 4 ảnh thì không ghép');
  p.trackIds = pl4.trackIds.slice(1);           // 4 bài nhưng Bài 4 và Bài 5 cùng album: chỉ 3 ảnh khác nhau
  ok(!el(w.playlistCover(p)).classList.contains('mosaic'), 'hai bài cùng album không được tính hai ảnh');
  p.trackIds = pl4.trackIds.slice();
  let c = el(w.playlistCover(p, 'lg'));
  ok(c.classList.contains('mosaic') && c.classList.contains('lg'), 'phải ghép ảnh');
  eq(c.children.length, 4, 'ảnh ghép phải có 4 ô');
  c = el(w.artistCover(w.findArtist('Sān-Z')));
  ok(!c.classList.contains('mosaic') && c.classList.contains('round'), 'nghệ sĩ 3 bài: một ảnh tròn');
  ok(el(w.artistCover(w.findArtist('HOYO-MiX'))).classList.contains('mosaic'), 'nghệ sĩ 5 bài (4 album): ảnh ghép');
  await w.eval('dbPut')('playlists', pl4); S().playlists.push(pl4);
  w.go({ v: 'playlist', a: pl4.id });
  await until(() => view().querySelector('.dhead .cover.mosaic img'), 3000, 'trang playlist phải hiện ảnh ghép');
});

test('[app] đổi ảnh bìa playlist và playlist nghệ sĩ, quay lại ảnh mặc định', async () => {
  const key = 'cu:pl:' + pl4.id;
  await w.setCover(key, await pngFile(300, 120));
  ok(S().artIds.has(key), 'chưa lưu ảnh');
  const b = await dbGet('art', key);
  eq(b.type, 'image/jpeg');
  eq((await decodeSize(b)).join('x'), '120x120', 'ảnh phải được cắt vuông');
  ok(!w.playlistCover(pl4).includes('mosaic'), 'ảnh tự chọn phải thay ảnh ghép');
  await w.setCover(key, await pngFile(1500, 1500));
  eq((await decodeSize(await dbGet('art', key))).join('x'), '600x600', 'ảnh lớn phải thu nhỏ còn 600x600');
  await w.setCover(key, new File([F.enc8('không phải ảnh')], 'x.png', { type: 'image/png' }));
  ok(w.document.querySelector('#toast').textContent.includes('Không đọc được ảnh'), 'ảnh hỏng phải báo lỗi');
  ok(S().artIds.has(key), 'ảnh hỏng không được xóa ảnh đang dùng');
  await w.clearCover(key);
  ok(!S().artIds.has(key) && (await dbGet('art', key)) === undefined, 'chưa xóa ảnh tự chọn');
  ok(w.playlistCover(pl4).includes('mosaic'), 'phải quay lại ảnh ghép');

  const ar = 'cu:ar:' + w.findArtist('HOYO-MiX').key;
  await w.setCover(ar, await pngFile(50, 50));
  ok(!w.artistCover(w.findArtist('HOYO-MiX')).includes('mosaic'), 'ảnh tự chọn cho playlist nghệ sĩ');
  await w.clearCover(ar, true);
});

test('[app] xóa playlist: xóa luôn ảnh bìa tự chọn', async () => {
  const key = 'cu:pl:' + pl4.id;
  await w.setCover(key, await pngFile(40, 40));
  w.go({ v: 'playlist', a: pl4.id });
  w.playlistMenu(pl4);
  const del = [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent.includes('Xóa playlist'));
  ok(del, 'thiếu nút xóa playlist'); del.click();
  await confirmNext();
  await until(() => !S().playlists.includes(pl4));
  await until(async () => (await dbGet('art', key)) === undefined, 2000, 'còn ảnh bìa của playlist đã xóa');
  ok(!S().artIds.has(key));
});

test('[app] không có lỗi JavaScript nào trong suốt quá trình', () => {
  eq(appErrors.length, 0, appErrors.join('\n'));
});
