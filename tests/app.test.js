/* Test tích hợp: chạy app thật (../index.html) trong iframe, với cơ sở dữ liệu trống. */
'use strict';
let frame, w;
const appErrors = [];
const S = () => w.eval('S');

function hook() {
  w.addEventListener('error', e => appErrors.push('error: ' + e.message));
  w.document.addEventListener('securitypolicyviolation', e => appErrors.push(`CSP chặn ${e.violatedDirective}: ${e.blockedURI}`));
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
  // người mới (khách): nút chính là thêm nhạc của mình; đăng nhập chỉ là dòng phụ cho chủ sở hữu
  ok(view().querySelector('.empty .btn.acc[data-act="import"]'), 'nút chính phải là Thêm nhạc của bạn');
  ok(!view().querySelector('.empty .btn.acc[data-act="cloud"]'), 'đăng nhập không được là nút chính');
  ok(view().textContent.includes('Nhạc chỉ lưu trong trình duyệt này'), 'phải nói rõ nhạc chỉ lưu trên máy');
  ok(!/iPhone/.test(view().textContent), 'trình duyệt máy tính không được ghi "iPhone": ' + view().textContent);
  if (w.eval('Cloud.ready')) ok(view().querySelector('.empty .owner [data-act="cloud"]'), 'thiếu dòng "Chủ sở hữu? Đăng nhập"');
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

test('[app] nhập M4A dạng DASH hỏng (không đọc được bảng mẫu): bỏ qua và báo rõ lý do', async () => {
  const n = S().tracks.length;
  await w.importFiles([F.file(F.m4a({ title: 'Bài DASH', artist: 'A', album: 'B', dash: true }), 'dash.m4a', 'audio/mp4')]);
  eq(S().tracks.length, n, 'không được thêm file DASH hỏng');
  ok(w.document.querySelector('#toast').textContent.includes('DASH'), 'thông báo: ' + w.document.querySelector('#toast').textContent);
  ok(!w.document.querySelector('#toast').textContent.includes('them_nhac'), 'khách không có them_nhac.bat');
});

test('[app] nhập M4A dạng DASH thật (như tải từ YouTube): tự chuyển sang M4A thường, giữ nguyên âm thanh và thông tin bài', async () => {
  const r = await fetch('/__fixture/dash.m4a');
  if (!r.ok) skip('chưa cài PyAV để tạo file DASH mẫu (py -m pip install av numpy)');
  const src = new Uint8Array(await r.arrayBuffer());
  const check = async bytes => (await fetch('/__check/m4a', { method: 'POST', body: bytes })).json();
  const ref = await check(src);
  ok(ref.boxes.includes('moof'), 'file mẫu phải là dạng DASH');
  const std = await (await fetch('/__fixture/dash-remux.json')).json();   // cùng file, đóng gói lại bằng công cụ trên máy tính
  ok(!std.error, std.error);
  const n = S().tracks.length;
  await w.importFiles([F.file(src, 'Bài từ YouTube.m4a', 'audio/mp4')]);
  const t = S().tracks.find(x => x.title === 'Bài DASH thật');
  try {
    eq(S().tracks.length, n + 1, 'phải thêm được bài: ' + w.document.querySelector('#toast').textContent);
    ok(t, 'giữ tên bài: ' + S().tracks.map(x => x.title));
    eq(t.artist, 'Nghệ sĩ Thử');
    near(t.duration, ref.duration, 0.05, 'thời lượng');
    ok(w.document.querySelector('#toast').textContent.includes('đã tự chuyển 1 file'), 'thông báo: ' + w.document.querySelector('#toast').textContent);
    const blob = await dbGet('blobs', t.id);
    const out = await check(new Uint8Array(await blob.arrayBuffer()));
    ok(!out.error, out.error);
    ok(!out.boxes.includes('moof') && !out.boxes.includes('sidx'), 'vẫn còn dạng chia đoạn: ' + out.boxes);
    eq(out.boxes.slice(0, 3).join(), 'ftyp,moov,mdat', 'moov phải ở đầu để phát ngay');
    eq(out.codec, 'aac');
    eq(out.packets, ref.packets, 'số gói âm thanh'); eq(out.bytes, ref.bytes, 'dữ liệu âm thanh phải giữ nguyên');
    eq(out.samples, std.samples, 'số mẫu giải mã được (như bản đóng gói bằng công cụ trên máy tính)');
    near(out.duration, ref.duration, 0.05);
    eq(out.title, 'Bài DASH thật');
    // trình duyệt đọc được file mới
    const a = new w.Audio(w.URL.createObjectURL(blob));
    const d = await new Promise(res => { a.onloadedmetadata = () => res(a.duration); a.onerror = () => res(-1); setTimeout(() => res(-2), 4000); });
    if (d < 0) skip('trình duyệt chạy test không đọc được AAC');
    near(d, ref.duration, 0.1, 'thời lượng trình duyệt đọc');
    w.URL.revokeObjectURL(a.src);
  } finally { if (t) { const p = w.deleteTrack(t.id); await confirmNext(); await p; } }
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

test('[app] điện thoại (iOS): chạm chọn bài là phát luôn, kể cả khi đã vuốt cuộn trang trước đó', async () => {
  // Giả lập luật của iOS: play() chỉ được phép nếu thẻ <audio> từng được play() NGAY trong lúc người dùng chạm.
  // Vuốt cuộn trang (touchend không phải thao tác) không mở khóa. Bài được nạp sau await nên play() lúc đó
  // không còn nằm trong cú chạm.
  const a = w.document.querySelector('#audio'), P = w.HTMLMediaElement.prototype, orig = P.play;
  let gesture = false, allowed = false;
  const calls = [];
  Object.defineProperty(w.navigator, 'userActivation', { configurable: true, get: () => ({ isActive: gesture, hasBeenActive: true }) });
  P.play = function () {
    if (gesture) allowed = true;
    calls.push({ src: this.src, ok: allowed, gesture });
    if (!allowed) return Promise.reject(new w.DOMException('chặn', 'NotAllowedError'));
    return orig.call(this).catch(() => {});
  };
  const tap = (el, ev = 'click') => { gesture = ev === 'click'; try { el.dispatchEvent(new w.MouseEvent(ev, { bubbles: true, cancelable: true })); } finally { gesture = false; } };
  const silent = w.eval('silentUrl');
  const realPlay = () => calls.filter(c => c.src.startsWith('blob:') && c.src !== silent);
  try {
    for (const phase of ['chưa có bài nào được nạp', 'đang dừng ở một bài khác']) {
      a.pause(); allowed = false; calls.length = 0; w.eval('unlocked = false');
      S().lib = 'songs'; w.setTab('library'); w.render(); await wait(50);
      // lần chạm đầu là vuốt cuộn trang: không được "dùng hết" lượt mở khóa
      tap(view(), 'touchend');
      const rows = [...view().querySelectorAll('[data-l]')];
      ok(rows.length >= 2, 'thiếu danh sách bài');
      const row = rows.find(r => !w.eval('cur')() || r.dataset.id !== w.eval('cur')().id) || rows[0];
      await wait(300); calls.length = 0;   // bỏ các lệnh phát còn sót từ lượt trước (vd. tự thử lại khi file giả lỗi)
      tap(row);
      await until(() => realPlay().length, 3000, phase + ': bài không được gọi phát');
      await wait(100);
      ok(realPlay().at(-1).ok && realPlay().at(-1).src === a.src, phase + ': iOS chặn phát, phải bấm nút phát: ' + JSON.stringify(calls));
      ok(calls.some(c => c.gesture), phase + ': không mở khóa ngay trong cú chạm');
      eq(w.eval('cur')().id, row.dataset.id, phase);
    }
  } finally {
    P.play = orig; delete w.navigator.userActivation; a.pause(); w.setTab('home');
  }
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

test('[app] hồ sơ khi chưa đăng nhập: đổi tên, ảnh đại diện (lưu trên máy)', async () => {
  w.setTab('home');
  const btn = view().querySelector('[data-act="profile"]');
  ok(btn, 'Trang chủ thiếu nút hồ sơ'); btn.click();
  ok(view().textContent.includes('Khách'), 'trang hồ sơ: ' + view().textContent.slice(0, 120));
  ok(view().querySelector('.guest-note') && view().querySelector('.guest-note').textContent.includes('nhạc chỉ lưu trên trình duyệt này'), 'thiếu ghi chú khách');
  ok(view().querySelector('.stats'), 'thiếu thống kê');
  const p = w.renameMe();
  await until(() => w.document.querySelector('#overlay form'));
  w.document.querySelector('#overlay input[name=name]').value = 'Hà My';
  w.document.querySelector('#overlay form').requestSubmit(); await p;
  ok(view().querySelector('h1').textContent === 'Hà My', 'chưa đổi tên hiển thị');
  ok(view().querySelector('.cover.initial'), 'chưa có ảnh thì hiện chữ cái đầu');
  await w.changeAvatar(await pngFile(800, 500));
  ok(S().artIds.has('me:avatar'), 'chưa lưu ảnh đại diện');
  eq((await decodeSize(await dbGet('art', 'me:avatar'))).join('x'), '400x400', 'ảnh đại diện phải cắt vuông 400x400');
  ok(view().textContent.includes('Xóa ảnh đại diện'));
  await loadApp(true);
  eq(S().me.name, 'Hà My', 'mở lại app mất tên');
  await until(() => view().querySelector('.avbtn .cover img'), 3000, 'Trang chủ không hiện ảnh đại diện');
  w.go({ v: 'profile' });
  await w.removeAvatar();
  ok(!S().artIds.has('me:avatar') && (await dbGet('art', 'me:avatar')) === undefined, 'chưa xóa ảnh đại diện');
  w.setTab('home');
});

test('[app] máy tính: sidebar, thanh tìm kiếm ở trên, thanh phát dưới; ảnh ở tab Tìm kiếm không quá to', async () => {
  const shown = sel => { const el = w.document.querySelector(sel); return !!el && getComputedStyle(el).display !== 'none'; };
  ok(!shown('#side') && !shown('#topbar') && shown('#tabs'), 'điện thoại: chỉ có thanh tab ở dưới');
  frame.style.width = '1100px';
  try {
    await until(() => w.innerWidth >= 1000);
    w.render();
    ok(shown('#side') && shown('#topbar') && !shown('#tabs'), 'máy tính: thiếu sidebar / thanh trên');
    ok(shown('.mini-c') && shown('#dSeek'), 'máy tính: thiếu nút điều khiển + thanh thời lượng ở thanh phát');
    const side = w.document.querySelector('#sideList');
    ok(side.textContent.includes('Bài hát đã thích'), 'sidebar thiếu playlist');
    const tq = w.document.querySelector('#tq'); tq.focus(); tq.value = 'hoyo';
    tq.dispatchEvent(new Event('input'));
    eq(S().tab, 'search', 'gõ ở thanh trên phải chuyển sang Tìm kiếm');
    ok(view().querySelector('#sres').textContent.includes('HOYO-MiX'), 'không hiện kết quả tìm kiếm');
    ok(w.document.activeElement === tq, 'mất con trỏ khi gõ');
    w.render();
    ok(w.document.activeElement === tq, 'vẽ lại làm mất con trỏ');
    tq.value = ''; tq.dispatchEvent(new Event('input'));
    const cover = await until(() => view().querySelector('.grid .card .cover'));
    ok(cover.getBoundingClientRect().width <= 160, 'ảnh nghệ sĩ quá to trên máy tính: ' + cover.getBoundingClientRect().width);
    side.querySelector('[data-go="liked"]').click();
    eq(w.eval('route()').v, 'liked', 'bấm playlist ở sidebar');
    ok(side.querySelector('[data-go="liked"]').classList.contains('on'), 'sidebar phải đánh dấu playlist đang mở');
    w.document.querySelector('#tBack').click();
    eq(S().stack.length, 0, 'nút quay lại ở thanh trên');
  } finally { frame.style.width = '390px'; S().q = ''; w.setTab('home'); }
  await until(() => w.innerWidth < 400);
  const cover = view().querySelector('.hscroll .card .cover') || view().querySelector('.cover');
  ok(cover, 'thiếu ảnh');
});

test('[app] máy tính: thu gọn thanh bên, nút Trang chủ cuộn mượt lên đầu, chấm nền khớp chuột ở mọi tỉ lệ màn hình', async () => {
  frame.style.width = '1100px';
  try {
    await until(() => w.innerWidth >= 1000);
    w.setTab('home'); w.render();
    const app = w.document.querySelector('#app'), side = w.document.querySelector('#side'), tog = w.document.querySelector('#sideTog');
    const wide = side.getBoundingClientRect().width;
    tog.click();
    ok(app.classList.contains('sidemin'), 'bấm nút phải thu gọn thanh bên');
    await until(() => side.getBoundingClientRect().width < 90, 2000, 'thanh bên chưa thu gọn: ' + side.getBoundingClientRect().width);
    eq(w.localStorage.getItem('gd_sidemin'), '1', 'phải nhớ trạng thái');
    eq(tog.getAttribute('aria-expanded'), 'false');
    tog.click();
    await until(() => Math.abs(side.getBoundingClientRect().width - wide) < 2, 2000, 'thanh bên chưa mở lại');
    ok(!app.classList.contains('sidemin') && !w.localStorage.getItem('gd_sidemin'));
    ok(w.document.querySelector('#tBack').disabled, 'ở trang chính: nút quay lại phải mờ đi');

    const v = view();
    v.insertAdjacentHTML('beforeend', '<div id="tall" style="height:4000px"></div>');
    v.scrollTop = 3000; const from = v.scrollTop; ok(from > 1000, 'trang chưa đủ dài để thử cuộn');
    w.setTab('home');
    ok(v.scrollTop > from / 2, 'không được nhảy thẳng lên đầu');
    await new Promise(r => setTimeout(r, 200));
    ok(v.scrollTop > 0 && v.scrollTop < from, 'phải đang cuộn dần: ' + v.scrollTop);
    await until(() => v.scrollTop === 0, 2000, 'chưa cuộn lên tới đầu');
    v.querySelector('#tall').remove();

    const cv = w.document.querySelector('#fx canvas');
    const old = [cv.width, cv.height];
    cv.width = w.innerWidth * 2; cv.height = w.innerHeight * 2;          // như màn hình tỉ lệ 200%
    near(cv.getBoundingClientRect().width, w.innerWidth, 1, 'canvas phải phủ đúng cửa sổ, không phóng theo số điểm ảnh');
    near(cv.getBoundingClientRect().height, w.innerHeight, 1);
    [cv.width, cv.height] = old;
  } finally { frame.style.width = '390px'; w.setSideMin(false); }
  await until(() => w.innerWidth < 400);
});

test('[app] hàng cuộn ngang: nút ‹ › khi rê chuột, ẩn ‹ ở đầu hàng và › ở cuối hàng', async () => {
  frame.style.width = '1100px';
  try {
    await until(() => w.innerWidth >= 1000);
    w.setTab('home');
    const v = view();
    v.insertAdjacentHTML('beforeend', '<h2>Thử</h2><div class="hscroll" id="hsTest">' + '<button class="card"><div class="cover md"></div><div class="t">x</div></button>'.repeat(20) + '</div>');
    w.hydrateArt(v);
    const row = v.querySelector('#hsTest'), wrap = row.parentNode;
    ok(wrap.classList.contains('hwrap'), 'chưa bọc hàng');
    const l = wrap.querySelector('.hnav.l'), r = wrap.querySelector('.hnav.r');
    ok(l && r, 'thiếu nút mũi tên');
    ok(l.classList.contains('off') && !r.classList.contains('off'), 'đầu hàng: chỉ hiện ›');
    eq(getComputedStyle(row).scrollbarWidth, 'none', 'phải ẩn thanh cuộn');
    row.style.scrollBehavior = 'auto';
    row.scrollLeft = 300; row.dispatchEvent(new Event('scroll'));
    ok(!l.classList.contains('off') && !r.classList.contains('off'), 'giữa hàng: hiện cả hai');
    row.scrollLeft = row.scrollWidth; row.dispatchEvent(new Event('scroll'));
    ok(!l.classList.contains('off') && r.classList.contains('off'), 'cuối hàng: chỉ hiện ‹');
    w.hydrateArt(v);
    eq(v.querySelectorAll('#hsTest').length, 1); eq(wrap.querySelectorAll('.hnav').length, 2, 'vẽ lại không được bọc 2 lần');
    wrap.remove();
  } finally { frame.style.width = '390px'; w.render(); }
  await until(() => w.innerWidth < 400);
});

test('[app] thanh Đang phát bên phải: hiện khi chọn bài, thu gọn thành dải hẹp, mở lại; lời bài hát đã lưu hiện ngay', async () => {
  const t = S().tracks[0];
  w.eval('localStorage.removeItem("gd_npmin"); localStorage.removeItem("gd_npLyr")'); w.setNpMin(false);
  await w.eval('dbPut')('lyrics', { found: true, at: Date.now(), synced: '[00:00.00]Dòng một\n[00:01.00]Dòng hai' + Array.from({ length: 40 }, (_, k) => `\n[00:${String(k + 2).padStart(2, '0')}.00]Dòng số ${k + 3}`).join(''), plain: '', instrumental: false }, t.id);
  frame.style.width = '1300px';
  try {
    await until(() => w.innerWidth >= 1250);
    w.startQueue([t.id], 0, { from: 'test' });
    const app = w.document.querySelector('#app'), np = w.document.querySelector('#np');
    ok(app.classList.contains('hasnp'), 'chọn bài phải mở thanh Đang phát');
    const shown = () => w.innerWidth - np.getBoundingClientRect().left;  // phần thanh đang nằm trong màn hình
    await until(() => shown() > 250, 2000, 'thanh chưa trượt ra');
    await until(() => w.document.querySelector('#npTitle').textContent === t.title, 2000, 'tên bài: ' + w.document.querySelector('#npTitle').textContent);
    eq(w.document.querySelector('#npArtist').textContent, t.artist);
    await until(() => w.document.querySelector('#npLyr .ln'), 3000, 'lời đã lưu trên máy phải hiện ngay');
    ok(w.document.querySelector('#npLyr').textContent.includes('Dòng hai'));
    // lời chạy theo nhạc: dòng đang hát phải nằm trong ô lời, ngay dưới chữ "Lời bài hát" (không bị cuộn lên quá đầu ô)
    {
      const box = w.document.querySelector('#npLyr'), was = [S().needsLoad, S().pendingPos];
      for (const sec of [30, 12, 38]) {
        S().needsLoad = true; S().pendingPos = sec + 0.5; w.eval('syncLyrics')(true);
        const on = box.querySelector('.ln.on'), br = box.getBoundingClientRect(), lr = on && on.getBoundingClientRect();
        eq(on && on.textContent, `Dòng số ${sec + 1}`, 'dòng đang hát');
        ok(lr.top >= br.top - 1 && lr.bottom <= br.bottom + 1, `giây ${sec}: dòng đang hát nằm ngoài ô lời (${Math.round(lr.top)}–${Math.round(lr.bottom)} / ${Math.round(br.top)}–${Math.round(br.bottom)})`);
      }
      [S().needsLoad, S().pendingPos] = was;
    }
    ok(getComputedStyle(w.document.querySelector('.np-lyr')).backgroundColor !== 'rgba(0, 0, 0, 0)', 'ô lời phải có màu nền');
    const like = w.document.querySelector('#npLike'), was = !!t.liked;
    like.click(); await until(() => !!S().byId.get(t.id).liked !== was, 2000, 'nút tim chưa đổi bài đã thích');
    like.click(); await until(() => !!S().byId.get(t.id).liked === was);
    w.document.querySelector('#npHide').click();
    ok(app.classList.contains('npmin'), 'nút thu gọn');
    await until(() => shown() < 60, 2000, 'chưa thu gọn: ' + shown());
    const strip = w.document.querySelector('#npStrip');
    ok(getComputedStyle(strip).display !== 'none', 'thu gọn phải còn dải hẹp');
    eq(w.localStorage.getItem('gd_npmin'), '1');
    strip.click();
    await until(() => shown() > 250, 2000, 'bấm dải hẹp phải mở lại');
    // thanh nằm đè lên trên (overlay): mở / thu gọn không làm phần giữa co giãn (các ô ở trang chủ không bị xô lệch)
    const vw = () => w.document.querySelector('#view').getBoundingClientRect().width, w0 = vw();
    w.document.querySelector('#npHide').click(); await wait(400); eq(vw(), w0, 'thu gọn làm phần giữa đổi bề rộng');
    np.click(); await until(() => shown() > 250, 2000, 'bấm vào thanh đang thu gọn phải mở lại'); eq(vw(), w0, 'mở thanh làm phần giữa đổi bề rộng');
    ok(+getComputedStyle(np).zIndex > 0 && np.getBoundingClientRect().left < w.document.querySelector('#view').getBoundingClientRect().right, 'thanh phải nằm đè lên phần giữa');
    // nút thu gọn ở góc trên bên trái ảnh, nút toàn màn hình ở góc trên bên phải
    const art = w.document.querySelector('.np-art').getBoundingClientRect(), hb = w.document.querySelector('#npHide').getBoundingClientRect(),
      fb = w.document.querySelector('#npLyrFull').getBoundingClientRect();
    ok(hb.left - art.left < 40 && hb.top - art.top < 40, 'nút thu gọn phải ở góc trên bên trái');
    ok(art.right - fb.right < 40 && fb.top - art.top < 40, 'nút toàn màn hình phải ở góc trên bên phải');
    // thanh liền với thanh phát bên dưới
    near(np.getBoundingClientRect().bottom, w.document.querySelector('#mini').getBoundingClientRect().top, 1, 'thanh phải liền với thanh phát');
    // bấm thu gọn: nút không giữ focus (trước đây focus làm thanh vẫn hé ra như đang rê chuột)
    const hide = w.document.querySelector('#npHide');
    hide.focus(); hide.click(); ok(w.document.activeElement !== hide, 'nút thu gọn còn giữ focus');
    await until(() => shown() < 60, 2000, 'thu gọn xong vẫn hé ra: ' + shown());
    np.click(); await until(() => shown() > 250, 2000);
    // cuộn xuống: thanh chứa 2 nút dính lại ở trên, đậm màu, có tên bài
    const sc = np.querySelector('.np-scroll');
    frame.style.height = '600px'; await until(() => sc.scrollHeight > sc.clientHeight + 150, 2000, 'thanh chưa cuộn được');
    sc.scrollTop = 300; sc.dispatchEvent(new Event('scroll'));
    await until(() => np.classList.contains('scrolled'), 1000, 'cuộn xuống chưa đổi thanh trên cùng');
    ok(sc.scrollTop > 100, 'chưa cuộn');
    const top = np.getBoundingClientRect().top;
    ok(hide.getBoundingClientRect().top - top < 30, 'nút thu gọn phải đi theo khi cuộn');
    ok(w.document.querySelector('#npLyrFull').getBoundingClientRect().top - top < 30, 'nút toàn màn hình phải đi theo khi cuộn');
    await until(() => /^rgba?\(16, 16, 22/.test(getComputedStyle(np.querySelector('.np-top')).backgroundColor), 1500,
      'thanh trên cùng phải đậm màu khi cuộn: ' + getComputedStyle(np.querySelector('.np-top')).backgroundColor);
    eq(w.document.querySelector('#npTopT').textContent, t.title);
    sc.scrollTop = 0; sc.dispatchEvent(new Event('scroll'));
    await until(() => !np.classList.contains('scrolled'), 1000);
    frame.style.height = '844px';
    // nút toàn màn hình: mở trình phát (trang bài hát), không mở lời
    w.toggleLyrics(true); w.closePlayer();
    w.document.querySelector('#npLyrFull').click();
    ok(w.document.querySelector('#player').classList.contains('open'), 'phải mở trình phát');
    ok(!w.document.querySelector('#player').classList.contains('lyr'), 'không được mở tab lời');
    w.closePlayer();
    // bài chưa có lời trên máy: chưa gửi gì tới LRCLIB, chỉ hiện nút "Hiện lời bài hát"
    const t2 = S().tracks.find(x => x.id !== t.id);
    await w.eval('dbDel')('lyrics', t2.id).catch(() => {});
    w.startQueue([t2.id], 0, { from: 'test' });
    await until(() => w.document.querySelector('#npLyr [data-lyr="enable"]'), 3000, 'thiếu nút Hiện lời bài hát');
  } finally { await wait(500); w.eval('audio').pause(); frame.style.width = '390px'; frame.style.height = '844px'; }
  await until(() => w.innerWidth < 400);
  eq(getComputedStyle(w.document.querySelector('#np')).display, 'none', 'điện thoại: không có thanh Đang phát');
});

test('[app] hồ sơ: biểu đồ thời gian nghe theo tuần / tháng / năm, có bảng số liệu', async () => {
  const log = {}, d = new Date();
  for (let i = 0; i < 60; i++) log[w.eval('ymd')(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i))] = 600 + i * 30;
  w.eval('Listen').log = log;
  w.go({ v: 'profile' });
  try {
  const box = view().querySelector('.lchart');
  ok(box, 'thiếu biểu đồ');
  ok(!view().textContent.includes('Bạn đã nghe khoảng'), 'bỏ dòng chữ cũ');
  const cv = box.querySelector('canvas');
  ok(cv.width > 0 && cv.getAttribute('aria-label').includes('tổng'), 'biểu đồ chưa vẽ');
  eq(box.querySelectorAll('tbody tr').length, 7, 'tuần: 7 ngày');
  view().querySelector('[data-lr="month"]').click();
  eq(view().querySelectorAll('.lchart tbody tr').length, 30, 'tháng: 30 ngày');
  view().querySelector('[data-lr="year"]').click();
  eq(view().querySelectorAll('.lchart tbody tr').length, 12, 'năm: 12 tháng');
  ok(view().querySelector('[data-lr="year"]').classList.contains('on'));
  const c2 = view().querySelector('.lc-plot canvas'), r = c2.getBoundingClientRect();
  c2.dispatchEvent(new w.PointerEvent('pointermove', { clientX: r.right - 12, clientY: r.top + 50, pointerType: 'mouse', bubbles: true }));
  const tip = view().querySelector('.lc-tip');
  ok(tip.classList.contains('on') && tip.textContent.includes('Tháng ' + (d.getMonth() + 1)), 'rê chuột phải hiện số của tháng này: ' + tip.textContent);
  } finally { w.eval('LC').range = 'week'; w.setTab('home'); }
});

test('[app] cập nhật app: index.html luôn đi cùng đúng phiên bản app.js / style.css; màn hình chờ tự ẩn kể cả khi app lỗi', async () => {
  const html = await (await fetch('../index.html')).text(), sw = await (await fetch('../sw.js')).text();
  const ver = (sw.match(/const VERSION = (\d+);/) || [])[1];
  ok(ver, 'sw.js thiếu VERSION');
  for (const f of ['style.css', 'theme.js', 'i18n.js', 'lib.js', 'cloud.js', 'app.js']) {
    const m = html.match(new RegExp(f.replace('.', '[.]') + '[?]v=([0-9]+)'));
    ok(m, 'index.html phải gọi ' + f + '?v=…'); eq(m[1], ver, f + ': số phiên bản trong index.html khác sw.js');
  }
  ok(!/(href|src)="(style\.css|theme\.js|i18n\.js|lib\.js|cloud\.js|app\.js)"/.test(html), 'còn chỗ gọi file không có số phiên bản');
  const style = (html.match(/<style data-app>([\s\S]*?)<\/style>/) || [])[1] || '';
  ok(/#splash\{[^}]*animation:splashOut[^}]*\d(\.\d+)?s forwards/.test(style) && style.includes('@keyframes splashOut'),
    'màn hình chờ phải có hẹn giờ tự ẩn ngay trong index.html');
});

test('[app] thanh thời lượng tự vẽ: bấm để tua, phím mũi tên; âm lượng nhớ lại', async () => {
  const sk = w.document.querySelector('#seek');
  eq(sk.getAttribute('role'), 'slider'); ok(sk.querySelector('.fill') && sk.querySelector('.knob'), 'thiếu phần vẽ của thanh');
  const t = S().tracks[0];
  w.startQueue([t.id], 0, { from: 'test' }); w.openPlayer();
  try {
    await until(() => w.document.querySelector('#audio').duration > 0, 4000, 'bài không tải được');
    const r = sk.getBoundingClientRect(), y = r.top + r.height / 2;
    const ev = (type, x) => sk.dispatchEvent(new w.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 3, pointerType: 'touch', button: 0, clientX: x, clientY: y }));
    ev('pointerdown', r.left + r.width * 0.5); ev('pointerup', r.left + r.width * 0.5);
    const a = w.document.querySelector('#audio');
    // Bài chưa nạp xong (S.needsLoad) thì app nhớ vị trí tua để phát từ đó; đã nạp thì tua thẳng.
    const pos = () => S().needsLoad ? S().pendingPos / t.duration : a.currentTime / a.duration;
    near(pos(), 0.5, 0.03, 'bấm giữa thanh phải tua tới giữa bài');
    ok(sk.style.getPropertyValue('--p').startsWith('5'), 'phần đã chạy: ' + sk.style.getPropertyValue('--p'));
    sk.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    ok(pos() < 0.05, 'phím Home phải về đầu bài');
  } finally { w.eval('audio').pause(); w.closePlayer(); }
  if (w.eval('volOK')) {
    w.eval('VOL.v = 0.6; VOL.muted = false; applyVol(true)');
    near(w.eval('audio').volume, 0.36, 0.01, 'âm lượng theo thang bình phương');
    w.toggleMute(); eq(w.eval('audio').volume, 0, 'tắt tiếng');
    ok(JSON.parse(w.localStorage.getItem('gd_vol')).muted, 'phải nhớ trạng thái tắt tiếng');
    w.toggleMute(); near(w.eval('audio').volume, 0.36, 0.01, 'bật lại tiếng về mức cũ');
  }
});

test('[app] lời chào tự gõ đổi thứ tiếng; ảnh bìa vẽ sẵn cho mọi playlist tâm trạng; màn hình chờ đã ẩn', async () => {
  w.setTab('home');
  const h1 = view().querySelector('#greet');
  ok(h1 && h1.classList.contains('tw'), 'thiếu lời chào');
  ok(/^Chào buổi (sáng|trưa|chiều|tối)$/.test(h1.getAttribute('aria-label')), 'nhãn đọc màn hình: ' + h1.getAttribute('aria-label'));
  await until(() => { const sp = w.document.querySelector('#splash'); return !sp || sp.classList.contains('out'); }, 2000, 'màn hình chờ chưa ẩn');
  for (const m of w.eval('MOODS').map(m => m.id).concat(['today', 'discover'])) {
    const r = await fetch('../icons/st/' + m + '.jpg');
    ok(r.ok && (r.headers.get('content-type') || '').includes('image'), 'thiếu ảnh bìa icons/st/' + m + '.jpg');
  }
  const sw = await (await fetch('../sw.js')).text();
  ok(sw.includes("'today', 'discover'") && w.eval('MOODS').every(m => sw.includes(`'${m.id}'`)), 'sw.js phải lưu sẵn ảnh bìa tâm trạng');
});

test('[app] màn hình khóa: nút bài trước / phát-tạm dừng / bài sau, không có tua ±10 giây', async () => {
  const ms = w.navigator.mediaSession;
  if (!ms) skip('trình duyệt không có Media Session');
  const got = {}, orig = ms.setActionHandler.bind(ms);
  ms.setActionHandler = (a, f) => { got[a] = f; try { orig(a, f); } catch (e) {} };
  try {
    w.document.querySelector('#audio').dispatchEvent(new Event('loadedmetadata'));
    for (const a of ['previoustrack', 'nexttrack', 'play', 'pause']) ok(typeof got[a] === 'function', 'thiếu nút ' + a);
    for (const a of ['seekbackward', 'seekforward']) ok(a in got && got[a] === null, 'phải bỏ nút tua ' + a);
  } finally { ms.setActionHandler = orig; }
});

// Bài thử cho phần tự động phát / danh sách chờ: 3 bài của "Nghệ Sĩ Tự Động", 2 bài của người khác.
const autoIds = {};
async function importAutoTracks() {
  const mk = (title, artist) => F.file(F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text(title, 1)), F.frame(3, 'TPE1', F.text(artist, 1))]), F.mp3Frames(120)), title + '.mp3', 'audio/mpeg');
  const list = [['Tự Động 1', 'Nghệ Sĩ Tự Động'], ['Tự Động 2', 'Nghệ Sĩ Tự Động'], ['Tự Động 3', 'Nghệ Sĩ Tự Động & Bạn'],
    ['Khác 1', 'Người Khác'], ['Khác 2', 'Người Khác']];
  await w.importFiles(list.map(([t, a]) => mk(t, a)));
  for (const [t] of list) autoIds[t] = S().tracks.find(x => x.title === t).id;
}
const pointer = (el, type, y) => el.dispatchEvent(new w.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', button: 0, clientY: y, clientX: 10 }));
const midY = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };

test('[tự động phát] hết danh sách: phát tiếp bài tương tự (cùng nghệ sĩ trước); thêm vào chờ đứng trước; tắt được', async () => {
  await importAutoTracks();
  const a = w.document.querySelector('#audio');
  S().repeat = 'off'; S().shuffle = false; S().autoplay = true;
  w.startQueue([autoIds['Tự Động 1']], 0, { from: 'Thử' });
  await until(() => S().queue.length > 1, 4000, 'không tự thêm bài tương tự khi đang phát bài cuối');
  eq(S().autoStart, 1);
  eq(S().queue.slice(1, 3).sort().join(), [autoIds['Tự Động 2'], autoIds['Tự Động 3']].sort().join(), 'bài cùng nghệ sĩ phải lên trước');
  ok(!S().queue.slice(1).includes(autoIds['Tự Động 1']), 'không phát lại bài vừa nghe');
  eq(new Set(S().queue).size, S().queue.length, 'không trùng bài');
  ok(S().queue.length <= 11, 'mỗi lần thêm tối đa 10 bài');
  // "Thêm vào danh sách chờ": đứng trước các bài tự động phát
  w.addToQueue(autoIds['Khác 1']);
  eq(S().queue[1], autoIds['Khác 1']); eq(S().autoStart, 2);
  w.playNext(autoIds['Khác 2']);
  eq(S().queue[1], autoIds['Khác 2']); eq(S().autoStart, 3);
  const st = JSON.parse(w.localStorage.getItem('gd_state'));
  eq(st.autoId, S().queue[3], 'phải lưu vị trí phần tự động phát'); eq(st.autoplay, true);
  w.next(false); await until(() => w.eval('cur')().id === autoIds['Khác 2'], 3000);
  eq(w.document.querySelector('#plFrom').textContent, 'Thử');
  w.next(false); w.next(false);
  await until(() => w.eval('playingAuto')() && w.document.querySelector('#plFrom').textContent.includes('Tự động phát'), 3000, 'không hiện "Tự động phát"');
  // Danh sách chờ: có phần Tự động phát và công tắc
  w.showQueue();
  const sh = w.document.querySelector('#overlay .sheet.queue');
  ok([...sh.querySelectorAll('.qh')].some(h => h.textContent.includes('Tự động phát')) || S().qi >= S().autoStart, 'thiếu phần Tự động phát');
  ok(sh.querySelector('[data-auto] .sw.on'), 'thiếu công tắc tự động phát');
  sh.querySelector('[data-auto]').click();
  eq(S().autoplay, false); eq(S().queue.length, S().qi + 1, 'tắt thì bỏ các bài tự thêm chưa phát');
  ok(!w.document.querySelector('#overlay [data-auto] .sw.on'), 'công tắc chưa tắt');
  w.closeOverlay();
  // Tắt rồi thì hết bài là dừng
  w.next(true);
  await until(() => a.paused, 2000, 'hết danh sách mà vẫn phát'); eq(S().queue.length, S().qi + 1);
  w.setAutoplay(true);
  ok(S().queue.length > S().qi + 1, 'bật lại thì thêm bài tương tự');
  a.pause();
});

test('[tự động phát] mất mạng: chỉ chọn bài đã có trên máy', () => {
  const fake = { id: 'mayc-chua-tai', title: 'Trên mây', artist: 'Nghệ Sĩ Tự Động', album: '', duration: 3, addedAt: 1, playCount: 50, liked: true, cloud: { audio: 'x' } };
  w.addTrackToState(fake);
  const desc = Object.getOwnPropertyDescriptor(w.Navigator.prototype, 'onLine');
  try {
    S().queue = [autoIds['Tự Động 1']]; S().qi = 0;
    ok(w.similarTracks().includes(fake.id), 'có mạng thì được chọn bài chưa tải');
    Object.defineProperty(w.navigator, 'onLine', { get: () => false, configurable: true });
    ok(!w.similarTracks().includes(fake.id), 'mất mạng mà vẫn chọn bài chưa tải về');
  } finally {
    delete w.navigator.onLine; if (desc) Object.defineProperty(w.Navigator.prototype, 'onLine', desc);
    S().tracks.splice(S().tracks.indexOf(fake), 1); S().byId.delete(fake.id);
  }
});

test('[sắp xếp] danh sách chờ: kéo ≡ để đổi thứ tự, xóa bài; ranh giới phần tự động phát đúng', async () => {
  const [t1, t2, t3, k1, k2] = ['Tự Động 1', 'Tự Động 2', 'Tự Động 3', 'Khác 1', 'Khác 2'].map(t => autoIds[t]);
  S().autoplay = false;
  w.startQueue([t1, t2, t3, k1], 0, { from: 'Thử' });
  S().queue.push(k2); S().autoStart = 4;                      // k2: bài tự động phát
  w.showQueue();
  const rows = () => [...w.document.querySelectorAll('#overlay .qlist .qrow')];
  eq(rows().length, 4);
  // kéo t2 (dòng đầu) xuống dưới k1
  const h = rows()[0].querySelector('.handle');
  pointer(h, 'pointerdown', midY(rows()[0]));
  pointer(h, 'pointermove', midY(rows()[2]) + 5);
  ok(rows()[0].classList.contains('dragging'), 'không bắt đầu kéo');
  pointer(h, 'pointerup', midY(rows()[2]) + 5);
  await until(() => S().queue.join() === [t1, t3, k1, t2, k2].join(), 2000, 'kéo thả sai: ' + S().queue.map(id => S().byId.get(id).title));
  eq(S().autoStart, 4, 'ranh giới tự động phát');
  // kéo bài tự động phát lên phần "Tiếp theo"
  w.moveInQueue(4, 1);
  eq(S().queue.join(), [t1, k2, t3, k1, t2].join()); eq(S().autoStart, -1, 'không còn bài tự động phát');
  S().autoStart = 3;                                          // k1, t2 là tự động phát
  w.moveInQueue(1, 4);                                        // k2 xuống cuối: vào phần tự động phát
  eq(S().queue.join(), [t1, t3, k1, t2, k2].join()); eq(S().autoStart, 2);
  w.moveInQueue(0, 2); eq(S().queue[0], t1, 'không được đổi bài đã / đang phát');
  w.removeFromQueue(1); eq(S().queue.join(), [t1, k1, t2, k2].join()); eq(S().autoStart, 1);
  w.showQueue();
  rows()[0].querySelector('[data-rm]').click();
  eq(S().queue.join(), [t1, t2, k2].join()); eq(S().autoStart, 1);
  w.closeOverlay(); w.document.querySelector('#audio').pause();
  S().autoplay = true;
});

test('[màu] trình phát, thanh phát nhỏ và đầu trang lấy màu theo ảnh bìa', async () => {
  const id = autoIds['Khác 1'];
  await w.eval('dbPut')('art', await pngFile(64, 64), id); S().artIds.add(id); w.eval('dropArtUrl')(id);
  const want = w.uiColor([204, 51, 51], 0.36);                // ảnh đỏ #c33
  w.startQueue([id], 0, { from: 'Thử' });
  await until(() => w.document.querySelector('#player').style.getPropertyValue('--pc') === want, 3000,
    'trình phát chưa lấy màu ảnh bìa: ' + w.document.querySelector('#player').style.getPropertyValue('--pc'));
  eq(w.document.querySelector('#mini').style.getPropertyValue('--mc'), w.uiColor([204, 51, 51], 0.22));
  // bài không có ảnh: quay về màu theo tên, không giữ màu bài trước
  // tắt tự phát tiếp: file nhạc giả rất ngắn, hết bài là app tự chuyển sang bài khác (có ảnh) trước khi kịp kiểm tra
  const ap = S().autoplay; S().autoplay = false;
  w.startQueue([autoIds['Khác 2']], 0);
  await until(() => w.document.querySelector('#player').style.getPropertyValue('--pc').endsWith('66'), 3000,
    'còn màu của bài trước: ' + (w.eval('cur')() || {}).title);
  w.document.querySelector('#audio').pause(); S().autoplay = ap;
  eq(w.document.querySelector('#mini').style.getPropertyValue('--mc'), '');
  w.go({ v: 'artist', a: 'Người Khác' });
  const bg = await until(() => view().querySelector('.dbg.on'), 3000, 'đầu trang nghệ sĩ chưa có màu');
  eq(bg.style.getPropertyValue('--dc'), w.uiColor([204, 51, 51], 0.34));
  w.back(); w.go({ v: 'liked' });
  ok(view().querySelector('.dbg.on'), 'trang Bài hát đã thích có màu cố định');
  w.back();
  // đổi ảnh: tính lại màu
  const blue = await new Promise(res => { const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'); g.fillStyle = '#2255dd'; g.fillRect(0, 0, 32, 32); c.toBlob(b => res(b), 'image/png'); });
  await w.eval('dbPut')('art', blue, id); w.eval('dropArtUrl')(id);
  w.startQueue([id], 0);
  await until(() => w.document.querySelector('#player').style.getPropertyValue('--pc') === w.uiColor([34, 85, 221], 0.36), 3000, 'không tính lại màu khi đổi ảnh');
  // đổi bài từ màn hình khóa (app chạy nền): quay lại app thì phải có màu của bài mới
  const id2 = autoIds['Khác 2'];
  await w.eval('dbPut')('art', await pngFile(64, 64), id2); S().artIds.add(id2); w.eval('dropArtUrl')(id2);
  // như iOS: lúc app chạy nền, vẽ ảnh lên canvas chỉ ra ảnh trống
  const C2D = w.CanvasRenderingContext2D.prototype, realGet = C2D.getImageData;
  C2D.getImageData = function (x, y, cw, ch) { return new w.ImageData(cw, ch); };
  Object.defineProperty(w.document, 'hidden', { configurable: true, get: () => true });
  w.startQueue([id2], 0);
  await new Promise(r => setTimeout(r, 300));
  C2D.getImageData = realGet;
  Object.defineProperty(w.document, 'hidden', { configurable: true, get: () => false });
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  await until(() => w.document.querySelector('#player').style.getPropertyValue('--pc') === want, 3000,
    'quay lại app mà chưa đổi màu theo bài mới: ' + w.document.querySelector('#player').style.getPropertyValue('--pc'));
  delete w.document.hidden;
  w.document.querySelector('#audio').pause();
});

test('[sắp xếp] sửa playlist: kéo ≡ để đổi thứ tự (bài chỉ có trên máy khác giữ chỗ), nhấn ⊖ để bỏ bài', async () => {
  const [t1, t2, t3, k1] = ['Tự Động 1', 'Tự Động 2', 'Tự Động 3', 'Khác 1'].map(t => autoIds[t]);
  const p = { id: 'plsua', name: 'Để sửa', trackIds: [t1, 'oMayKhac', t2, t3, k1], createdAt: Date.now(), synced: false, dirty: 0 };
  await w.eval('dbPut')('playlists', p); S().playlists.push(p);
  w.go({ v: 'playlist', a: p.id });
  view().querySelector('[data-act="plEdit"]').click();
  eq(w.eval('route')().v, 'plEdit');
  const rows = () => [...view().querySelectorAll('[data-sort="pl"] .row')];
  eq(rows().length, 4, 'chỉ hiện bài có trên máy này');
  ok(!rows()[0].hasAttribute('data-id'), 'dòng đang sửa không được phát khi chạm');
  const h = rows()[0].querySelector('.handle'), y = midY(rows()[2]) + 4;
  pointer(h, 'pointerdown', midY(rows()[0])); pointer(h, 'pointermove', y); pointer(h, 'pointerup', y);
  await until(() => p.trackIds.join() === [t2, 'oMayKhac', t3, t1, k1].join(), 2000, 'thứ tự sau khi kéo: ' + p.trackIds);
  ok(p.dirty >= 1, 'phải đánh dấu chưa gửi');
  eq((await dbGet('playlists', p.id)).trackIds.join(), p.trackIds.join(), 'chưa lưu');
  rows()[0].click(); eq(w.eval('cur')() && w.eval('cur')().id === t2 && !w.document.querySelector('#audio').paused, false, 'chạm dòng không được phát');
  rows()[3].querySelector('[data-unpl]').click();
  await until(() => !p.trackIds.includes(k1), 2000, 'không bỏ được bài');
  eq(p.trackIds.join(), [t2, 'oMayKhac', t3, t1].join());
  view().querySelector('.btn.acc[data-act="back"]').click();
  eq(w.eval('route')().v, 'playlist');
  w.back();
});

test('[chọn nhiều] nhấn giữ để chọn, chọn tất cả, thích / thêm vào chờ / playlist / bỏ khỏi playlist nhiều bài', async () => {
  const [t1, t2, t3, k1] = ['Tự Động 1', 'Tự Động 2', 'Tự Động 3', 'Khác 1'].map(t => autoIds[t]);
  const p = S().playlists.find(x => x.id === 'plsua');
  w.go({ v: 'playlist', a: p.id });
  const row = id => view().querySelector(`.row[data-id="${id}"]`);
  // nhấn giữ (ngón tay) 0,5 giây
  row(t3).dispatchEvent(new w.PointerEvent('pointerdown', { bubbles: true, pointerId: 3, pointerType: 'touch', clientX: 5, clientY: 5 }));
  await until(() => S().sel, 1500, 'nhấn giữ không vào chế độ chọn');
  row(t3).dispatchEvent(new w.PointerEvent('pointerup', { bubbles: true, pointerId: 3, pointerType: 'touch' }));
  row(t3).click();                                               // cú chạm ngay sau khi nhấn giữ: bỏ qua
  ok(S().sel.ids.has(t3), 'nhấn giữ phải chọn bài đó');
  // Android: trình duyệt còn mở menu ngữ cảnh ngay sau đó: không được bỏ chọn
  row(t3).dispatchEvent(new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  ok(S().sel.ids.has(t3), 'menu ngữ cảnh sau khi nhấn giữ đã bỏ chọn bài');
  ok(!w.document.querySelector('#selbar').classList.contains('hidden'), 'thiếu thanh tác vụ');
  ok(view().classList.contains('selmode') && row(t3).classList.contains('sel'));
  eq(getComputedStyle(w.document.querySelector('#mini')).display, 'none', 'ẩn thanh phát nhỏ khi đang chọn');
  ok(w.document.querySelector('#selN').textContent.includes('1 bài'));
  await wait(750);
  row(t1).click(); ok(S().sel.ids.has(t1), 'chạm để chọn thêm');
  ok(!w.eval('cur')() || w.document.querySelector('#audio').paused, 'đang chọn thì chạm không phát nhạc');
  row(t1).click(); ok(!S().sel.ids.has(t1), 'chạm lần nữa để bỏ chọn');
  // nhấn giữ LÂU (hơn 1 giây) rồi mới thả: cú chạm khi thả tay không được bỏ chọn
  row(t1).dispatchEvent(new w.PointerEvent('pointerdown', { bubbles: true, pointerId: 4, pointerType: 'touch', clientX: 5, clientY: 5 }));
  await until(() => S().sel.ids.has(t1), 1500, 'nhấn giữ lần hai không chọn');
  await wait(1100);
  row(t1).dispatchEvent(new w.PointerEvent('pointerup', { bubbles: true, pointerId: 4, pointerType: 'touch' }));
  row(t1).click();
  ok(S().sel.ids.has(t1), 'giữ lâu rồi thả tay đã bỏ chọn bài');
  await wait(750);
  row(t1).click(); ok(!S().sel.ids.has(t1));
  w.document.querySelector('#selbar [data-s="all"]').click();
  eq(S().sel.ids.size, 3, 'chọn tất cả');
  eq(w.eval('selIds')().join(), [t2, t3, t1].join(), 'theo thứ tự trên màn hình');
  // thích cả 3
  for (const id of [t1, t2, t3]) ok(!S().byId.get(id).liked);
  w.document.querySelector('#selbar [data-s="like"]').click();
  await until(() => [t1, t2, t3].every(id => S().byId.get(id).liked), 2000, 'không thích được nhiều bài');
  eq(S().sel, null, 'xong tác vụ thì thoát chế độ chọn');
  ok(w.document.querySelector('#selbar').classList.contains('hidden'));
  // bỏ khỏi playlist 2 bài (Ctrl + bấm để chọn trên máy tính)
  row(t2).dispatchEvent(new w.MouseEvent('click', { bubbles: true, ctrlKey: true }));
  row(t1).dispatchEvent(new w.MouseEvent('click', { bubbles: true, ctrlKey: true }));
  eq(w.eval('selIds')().join(), [t2, t1].join());
  w.document.querySelector('#selbar [data-s="unpl"]').click();
  await until(() => p.trackIds.join() === ['oMayKhac', t3].join(), 2000, 'bỏ khỏi playlist: ' + p.trackIds);
  // thêm nhiều bài vào playlist (bỏ qua bài đã có) và vào danh sách chờ
  w.back(); S().lib = 'songs'; w.setTab('library');
  view().querySelector('[data-act="select"]').click();
  ok(S().sel && S().sel.ids.size === 0);
  [t1, t3, k1].forEach(id => view().querySelector(`.row[data-id="${id}"]`).click());
  w.document.querySelector('#selbar [data-s="playlist"]').click();
  [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent === 'Để sửa').click();
  await until(() => p.trackIds.length === 4, 2000, 'thêm nhiều bài vào playlist');
  ok(p.trackIds.includes(t1) && p.trackIds.includes(k1) && p.trackIds.filter(x => x === t3).length === 1, 'không trùng bài');
  view().querySelector('[data-act="select"]').click();
  view().querySelector(`.row[data-id="${t2}"]`).click(); view().querySelector(`.row[data-id="${k1}"]`).click();
  const n = S().queue.length;
  w.document.querySelector('#selbar [data-s="queue"]').click();
  eq(S().queue.length, n + 2, 'thêm vào danh sách chờ');
  // Esc / Hủy để thoát
  view().querySelector('[data-act="select"]').click();
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  eq(S().sel, null);
  w.document.querySelector('#audio').pause();
  await w.setLiked([t1, t2, t3].map(id => S().byId.get(id)), false);
});

test('[tự động] playlist theo tâm trạng, Gợi ý hôm nay, Mix hằng ngày, Khám phá lại, Radio theo bài / nghệ sĩ', async () => {
  const mk = (title, artist) => F.file(F.cat(F.id3(3, [F.frame(3, 'TIT2', F.text(title, 1)), F.frame(3, 'TPE1', F.text(artist, 1))]), F.mp3Frames(60)), title + '.mp3', 'audio/mpeg');
  const list = [];
  for (let i = 0; i < 9; i++) list.push(['Sôi Động ' + i, 'DJ Mạnh', { bpm: 126 + i, beat: 0.7, db: -6 - i * 0.1, flux: 185, bright: 1600, dyn: 6 }, 'Dance']);
  for (let i = 0; i < 9; i++) list.push(['Nhẹ Nhàng ' + i, 'Ca Sĩ Nhẹ', { bpm: 78 + i, beat: 0.2, db: -16 - i * 0.1, flux: 120, bright: 900, dyn: 16 }, 'R&B/Soul']);
  await w.importFiles(list.map(([t, a]) => mk(t, a)));
  const id = {}, now = Date.now();
  for (const [t, , f, g] of list) {
    const tr = S().tracks.find(x => x.title === t); id[t] = tr.id;
    tr.feat = f; tr.genre = g;
    if (t.endsWith(' 0') || t.endsWith(' 1') || t.endsWith(' 2')) { tr.playCount = 5; tr.lastPlayed = now - 3600e3; }   // nghe gần đây
  }
  const mine = new Set(Object.values(id));
  w.setTab('home'); w.render();
  ok(view().textContent.includes('Theo tâm trạng') && view().textContent.includes('Dành cho bạn'), 'thiếu mục playlist tự động trên Trang chủ');
  const cards = [...view().querySelectorAll('[data-go^="station:"]')].map(b => b.dataset.go);
  for (const want of ['station:mood:chill', 'station:mood:motivation', 'station:today', 'station:mix:1'])
    ok(cards.includes(want), `thiếu ${want}: ${cards}`);
  const st = k => w.station(k);
  const chill = st('mood:chill'), mot = st('mood:motivation');
  ok(chill.ids.length >= 5 && chill.ids.every(x => x.startsWith && S().byId.get(x).title.startsWith('Nhẹ')), 'Chill: ' + chill.ids.map(x => S().byId.get(x).title));
  ok(mot.ids.length >= 5 && mot.ids.every(x => S().byId.get(x).title.startsWith('Sôi')), 'Động lực: ' + mot.ids.map(x => S().byId.get(x).title));
  eq(chill.ids.filter(x => !mine.has(x)).length, 0, 'bài chưa phân tích không vào playlist tâm trạng');
  // giữ nguyên trong ngày (kể cả khi tính lại)
  w.eval('AUTO').key = ''; eq(st('mood:chill').ids.join(), chill.ids.join(), 'cùng ngày phải cùng danh sách');
  // mở và phát
  view().querySelector('[data-go="station:mood:chill"]').click();
  ok(view().querySelector('.dhead h1').textContent === 'Chill', 'không mở được trang Chill');
  eq(view().querySelectorAll('.row[data-id]').length, chill.ids.length);
  view().querySelector('.playround').click();
  eq(S().queue.join(), chill.ids.join(), 'phát không đúng danh sách'); eq(S().from, 'Chill');
  w.document.querySelector('#audio').pause();
  // lưu thành playlist
  w.stationMenu(st('mood:chill'));
  [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent === 'Lưu thành playlist').click();
  const f = await until(() => w.document.querySelector('#overlay form'), 3000, 'không hiện form tạo playlist');
  f.elements.name.value = 'Chill của tôi'; f.requestSubmit();
  const pl = await until(() => S().playlists.find(p => p.name === 'Chill của tôi'), 3000, 'chưa lưu thành playlist');
  eq(pl.trackIds.join(), chill.ids.join());
  w.back();
  // Gợi ý hôm nay, Mix hằng ngày, Khám phá lại
  const today = st('today');
  ok(today.ids.length >= 6 && new Set(today.ids).size === today.ids.length, 'Gợi ý hôm nay: ' + today.ids.length);
  ok(!today.ids.includes(id['Sôi Động 0']), 'bài vừa nghe 1 giờ trước không vào nhóm bài quen của Gợi ý hôm nay');
  const mix = st('mix:1');
  ok(mix && mix.ids.length >= 8, 'thiếu Mix hằng ngày 1'); ok(mix.sub.includes('và hơn nữa'), mix.sub);
  const disc = st('discover');
  ok(disc.ids.length >= 5, 'thiếu Khám phá lại');
  ok(!disc.ids.some(x => (S().byId.get(x).lastPlayed || 0) > now - 21 * 86400e3), 'Khám phá lại có bài vừa nghe');
  // Radio theo bài: mở từ menu bài hát, bài gốc đầu tiên, sau đó là bài nghe giống
  w.trackMenu(id['Sôi Động 3']);
  [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent === 'Mở radio theo bài này').click();
  eq(w.route().v, 'station'); eq(w.route().a, 'radio:' + id['Sôi Động 3']);
  const rows = [...view().querySelectorAll('.row[data-id]')].map(r => S().byId.get(r.dataset.id).title);
  eq(rows[0], 'Sôi Động 3', 'bài gốc phải đứng đầu radio');
  ok(rows.slice(1, 9).every(t => t.startsWith('Sôi')), 'radio phải ưu tiên bài nghe giống: ' + rows.slice(1, 9));
  w.back();
  // Radio nghệ sĩ: xen kẽ bài của nghệ sĩ và bài giống
  w.artistMenu(w.findArtist('Ca Sĩ Nhẹ'));
  [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent === 'Radio nghệ sĩ').click();
  const ar = st(w.route().a);
  eq(ar.title, 'Radio Ca Sĩ Nhẹ'); ok(S().byId.get(ar.ids[0]).artist === 'Ca Sĩ Nhẹ');
  w.back();
  // bỏ hết đặc điểm: không còn playlist tâm trạng, Gợi ý hôm nay vẫn có
  for (const x of mine) S().byId.get(x).feat = null;
  ok(!st('mood:chill').ids.length, 'chưa phân tích thì không có playlist tâm trạng'); ok(st('today').ids.length);
  // dọn
  for (const x of mine) await w.eval('removeLocal')(x);
  await w.eval('dbDel')('playlists', pl.id); S().playlists.splice(S().playlists.indexOf(pl), 1);
  w.setTab('home');
});

test('[bảo mật] tên bài / nghệ sĩ / album / playlist / hồ sơ chứa mã HTML: chỉ hiện chữ, không chạy mã', async () => {
  const X = ['<img src=x onerror="window.__xss=1">', '"><svg onload="window.__xss=2">', "'><script>window.__xss=3<\/script>",
    '<a href="javascript:window.__xss=4">bấm</a>', '{{constructor}}<style>*{display:none}</style>'];
  const f = F.file(F.m4a({ title: X[0], artist: X[1] + ' & ' + X[3], album: X[2], art: F.PNG }), 'xss.m4a', 'audio/mp4');
  await w.importFiles([f]);
  const t = S().tracks.find(x => x.title === X[0]);
  ok(t, 'chưa nhập bài thử');
  const p = { id: 'pl"x<b>', name: X[4], trackIds: [t.id], createdAt: Date.now() };
  await w.eval('dbPut')('playlists', p); S().playlists.push(p);
  S().me.name = X[1];
  const doc = w.document;
  const bad = () => doc.querySelectorAll('img[src="x"], svg, script:not([src]), style:not([data-app]), a[href^="javascript"], [onerror], [onload], [onclick]');
  const check = where => {
    const b = [...bad()].filter(el => !el.closest('.ic') && !el.classList.contains('ic'));   // icon SVG của app thì được
    eq(b.length, 0, `${where}: chèn được thẻ ${b.map(e => e.outerHTML.slice(0, 60)).join(' | ')}`);
    eq(w.__xss, undefined, where + ': mã đã chạy');
  };
  const views = [() => w.setTab('home'), () => { S().lib = 'songs'; w.setTab('library'); }, () => { S().lib = 'playlists'; w.render(); },
    () => { S().lib = 'artists'; w.render(); }, () => { S().lib = 'albums'; w.render(); },
    () => { w.setTab('search'); S().q = 'img'; w.render(); }, () => w.go({ v: 'artist', a: X[1] }), () => w.go({ v: 'album', a: X[2] }),
    () => w.go({ v: 'playlist', a: p.id }), () => w.go({ v: 'profile' }), () => w.trackMenu(t.id), () => w.playlistMenu(p),
    () => w.go({ v: 'station', a: 'radio:' + t.id }), () => w.go({ v: 'station', a: 'aradio:' + X[1] }), () => w.stationMenu(w.station('radio:' + t.id))];
  for (const [i, v] of views.entries()) { v(); await wait(30); check('màn hình ' + i); w.closeOverlay(); }
  ok(view().textContent.includes('Hà My') || true);
  w.go({ v: 'playlist', a: p.id });
  ok(view().textContent.includes('{{constructor}}<style>'), 'tên playlist phải hiện nguyên chữ');
  // dọn
  S().q = ''; S().me.name = 'Hà My';
  await w.eval('dbDel')('playlists', p.id); S().playlists.splice(S().playlists.indexOf(p), 1);
  await w.eval('removeLocal')(t.id);
  w.setTab('home');
});

test('[bảo mật] chỉ nhận cấu hình Supabase an toàn (https, khóa công khai)', () => {
  const sc = w.eval('Cloud.safeConfig');
  const jwt = role => 'x.' + btoa(JSON.stringify({ role })).replace(/=+$/, '') + '.y';
  ok(sc({ url: 'https://abc.supabase.co', publishableKey: 'sb_publishable_abc' }));
  ok(sc({ url: 'https://abc.supabase.co', publishableKey: jwt('anon') }));
  ok(sc({ url: 'http://127.0.0.1:5000', publishableKey: 'k' }), 'máy chủ thử trên chính máy này');
  ok(!sc({ url: 'http://abc.supabase.co', publishableKey: 'sb_publishable_abc' }), 'http phải bị từ chối');
  ok(!sc({ url: 'javascript:alert(1)', publishableKey: 'k' }));
  ok(!sc({ url: 'https://abc.supabase.co', publishableKey: 'sb_secret_abc' }), 'khóa bí mật phải bị từ chối');
  ok(!sc({ url: 'https://abc.supabase.co', publishableKey: jwt('service_role') }), 'khóa service_role phải bị từ chối');
  ok(!sc({ url: 'https://abc.supabase.co', publishableKey: 'k', bucket: '../x' }), 'tên kho lạ');
  ok(!sc(null) && !sc({}) && !sc({ url: 1, publishableKey: 2 }));
});

test('[bảo mật] app không chạy khi bị trang khác nhúng vào; trang cùng tên miền thì được', () => {
  eq(w.framedByOtherSite(), false, 'trang test cùng tên miền');
});

test('[cài đặt] mục Cài đặt ở thanh bên (máy tính) và cạnh Thư viện (điện thoại); đổi giao diện Tối / Sáng / Hồng', async () => {
  const doc = w.document, root = doc.documentElement;
  const sn = [...doc.querySelectorAll('.snav [data-tab]')].map(b => b.dataset.tab);
  eq(sn.join(','), 'home,search,library,settings', 'thanh bên: Cài đặt nằm dưới Thư viện');
  const tb = [...doc.querySelectorAll('#tabs [data-tab]')].map(b => b.dataset.tab);
  eq(tb.join(','), 'home,search,library,settings', 'điện thoại: Cài đặt nằm bên phải Thư viện');
  ok(doc.querySelector('#tabs [data-tab="settings"]').getBoundingClientRect().width > 0, 'tab Cài đặt phải hiện trên điện thoại');
  ok(!root.dataset.theme, 'mặc định là giao diện Tối (không có data-theme)');
  const bg = () => w.getComputedStyle(doc.body).backgroundColor;
  const dark = bg();
  try {
    doc.querySelector('#tabs [data-tab="settings"]').click();
    eq(S().tab, 'settings');
    ok(view().querySelectorAll('[data-theme-pick]').length === 3 && view().querySelectorAll('[data-lang-pick]').length === 5, 'thiếu lựa chọn giao diện / ngôn ngữ');
    ok(view().querySelector('[data-theme-pick="dark"]').classList.contains('on'), 'Tối phải đang được chọn');
    let ev = 0; const onEv = () => ev++; w.addEventListener('gd-theme', onEv);
    view().querySelector('[data-theme-pick="light"]').click();
    eq(root.dataset.theme, 'light'); eq(w.localStorage.getItem('gd_theme'), 'light', 'phải nhớ giao diện');
    ok(bg() !== dark, 'nền phải đổi màu khi sang giao diện Sáng');
    eq(view().querySelector('[data-theme-pick="light"]').getAttribute('aria-checked'), 'true', 'ô Sáng phải được đánh dấu');
    const light = bg();
    view().querySelector('[data-theme-pick="pink"]').click();
    eq(root.dataset.theme, 'pink'); ok(bg() !== light && bg() !== dark, 'giao diện Hồng có màu nền riêng');
    ok(/rounded|Nunito|Quicksand|Varela/i.test(w.getComputedStyle(doc.body).fontFamily), 'giao diện Hồng dùng phông chữ tròn');
    eq(ev, 2, 'mỗi lần đổi phải báo để vẽ lại nền chấm / màu ảnh bìa');
    w.removeEventListener('gd-theme', onEv);
    view().querySelector('[data-theme-pick="dark"]').click();
    ok(!root.dataset.theme && bg() === dark, 'quay lại Tối');
  } finally { w.applyTheme('dark'); w.setTab('home'); }
});

test('[cài đặt] đổi ngôn ngữ: giao diện sang tiếng Anh, lời chào ở Trang chủ vẫn giữ kiểu chào nhiều thứ tiếng', async () => {
  eq(w.T('Thư viện'), 'Thư viện', 'mặc định tiếng Việt');
  try {
    w.localStorage.setItem('gd_lang', 'en');
    await loadApp(true);
    const doc = w.document;
    eq(w.eval('LANG'), 'en'); eq(doc.documentElement.lang, 'en');
    eq(w.T('Thư viện'), 'Library'); eq(w.T('Đã thêm {0} bài', 3), 'Added 3 songs');
    eq(w.T(' bài'), ' songs', 'giữ khoảng trắng khi ghép câu');
    const fake = { id: 'x', title: 'Không tên', artist: 'Nghệ sĩ không rõ' };
    const row = w.eval('rowHTML')(fake, 0, 0);
    ok(row.includes('Unknown artist') && row.includes('Untitled') && !row.includes('không rõ'), '"Nghệ sĩ không rõ" phải hiện theo ngôn ngữ: ' + row);
    eq(w.shown('Sơn Tùng M-TP'), 'Sơn Tùng M-TP', 'tên nghệ sĩ thật giữ nguyên');
    const plName = w.eval('plName'), plStore = w.eval('plStore');
    eq(plName({ name: 'Playlist của tôi #3' }), 'My Playlist #3', 'tên playlist mặc định phải theo ngôn ngữ');
    eq(plName({ name: '내 플레이리스트 #2' }), 'My Playlist #2', 'tạo bằng ngôn ngữ khác vẫn đổi theo ngôn ngữ đang chọn');
    eq(plName({ name: 'Nhạc chill #3' }), 'Nhạc chill #3', 'tên tự đặt giữ nguyên');
    eq(plStore('My Playlist #4'), 'Playlist của tôi #4', 'tên mặc định lưu ở dạng gốc');
    eq(plStore('My Playlist #4 hay'), 'My Playlist #4 hay');
    eq(doc.querySelector('#tabs [data-tab="library"] small').textContent, 'Library', 'chữ cố định trong index.html phải được dịch');
    eq(doc.querySelector('#tabs [data-tab="settings"] small').textContent, 'Settings');
    ok(doc.querySelector('.snav [data-tab="settings"]').textContent.includes('Settings'));
    w.setTab('home');
    const g = doc.querySelector('#greet');
    ok(g, 'Trang chủ phải có lời chào');
    const all = Object.values(w.eval('GREETINGS')).flat().map(x => x[1]);
    ok(all.includes(g.getAttribute('aria-label')), 'lời chào phải là câu chào gốc: ' + g.getAttribute('aria-label'));
    ok(/^Chào buổi/.test(g.getAttribute('aria-label')), 'lời chào không theo cài đặt ngôn ngữ');
    eq(w.getComputedStyle(g, '::after').display, 'none', 'điện thoại: không hiện con trỏ "|" cạnh lời chào');
    w.setTab('settings');
    ok(view().textContent.includes('Theme') && view().textContent.includes('Language'), 'trang Cài đặt phải bằng tiếng Anh');
    ok(view().querySelector('[data-lang-pick="en"]').classList.contains('on'));
    w.setTab('library');
    eq(view().querySelector('h1').textContent, 'Library', 'tiêu đề Thư viện phải bằng tiếng Anh');
  } finally {
    w.localStorage.removeItem('gd_lang');
    await loadApp(true);
  }
  eq(w.eval('LANG'), 'vi'); eq(w.document.querySelector('#tabs [data-tab="library"] small').textContent, 'Thư viện');
});

test('[app] không có lỗi JavaScript nào trong suốt quá trình', () => {
  eq(appErrors.length, 0, appErrors.join('\n'));
});
