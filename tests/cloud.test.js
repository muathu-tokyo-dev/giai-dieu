/* Test tích hợp phần đồng bộ Supabase: app thật (iframe) + máy chủ Supabase GIẢ (tests/fake_supabase.py,
   do tests/run.py khởi động). Chạy sau app.test.js và dùng lại các hàm của nó (loadApp, w, S, appErrors…). */
'use strict';
const C = { email: 'ban@example.com', password: 'mat-khau-dung' };
let FAKE_CFG = null;
async function ctl(name, body = {}) {
  if (!FAKE_CFG) FAKE_CFG = await (await fetch('/supabase/config.json')).json();
  const r = await fetch(FAKE_CFG.url + '/__control/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); }
const fakeState = () => ctl('state');
const audioA = F.mp3Frames(200), audioA2 = F.mp3Frames(150), audioB = F.mp3Frames(120);
const ids = {};
const local = () => S().tracks.filter(t => !t.cloud).map(t => t.id).sort();
let localBefore;

async function fillLogin(email, password) {
  await until(() => w.document.querySelector('#overlay form input[name=password]'), 3000, 'không hiện form đăng nhập');
  const f = w.document.querySelector('#overlay form');
  f.elements.email.value = email; f.elements.password.value = password; f.requestSubmit();
}

test('[cloud] chưa đăng nhập: có nút ☁ trong Thư viện, không gọi Supabase', async () => {
  await ctl('reset'); await ctl('add_user', C);
  let r = await ctl('add_track', { email: C.email, row: { title: 'Lạc Trôi', artist: 'Sơn Tùng M-TP', album: 'Single', duration: 5.2, sha256: 'a1' }, audio: b64(audioA), cover: b64(F.PNG) });
  ids.A = r.id;
  r = await ctl('add_track', { email: C.email, row: { title: 'Bùa Yêu', artist: 'Bích Phương', duration: 3.1, sha256: 'b1' }, audio: b64(audioB) });
  ids.B = r.id;
  await loadApp(true);
  await until(() => w.eval('Cloud.ready'), 3000, 'không đọc được supabase/config.json');
  localBefore = local();
  w.setTab('library');
  const btn = await until(() => view().querySelector('[data-act="cloud"]'), 2000, 'thiếu nút ☁');
  ok(!btn.classList.contains('on'), 'nút ☁ không được sáng khi chưa đăng nhập');
  eq(w.eval('Cloud.loggedIn'), false);
  const st = await fakeState();
  ok(!st.log.some(l => l.includes('/rest/') || l.includes('/storage/')), 'chưa đăng nhập mà đã gọi dữ liệu: ' + st.log);
});

test('[cloud] sai mật khẩu: báo lỗi ngay trong form, không đăng nhập', async () => {
  const p = w.login();
  await fillLogin(C.email, 'sai-mat-khau');
  const err = await until(() => w.document.querySelector('#overlay .err'), 3000, 'không báo lỗi');
  eq(err.textContent, 'Sai email hoặc mật khẩu');
  w.document.querySelector('#overlay [data-x]').click();
  eq(await p, false);
  eq(w.eval('Cloud.loggedIn'), false);
  eq(w.localStorage.getItem('gd_session'), null);
});

test('[cloud] đăng nhập: lấy danh sách bài và ảnh bìa, chưa tải nhạc', async () => {
  const p = w.login();
  await fillLogin(C.email, C.password);
  eq(await p, true);
  ok(w.eval('Cloud.loggedIn') && w.localStorage.getItem('gd_session'), 'chưa lưu phiên đăng nhập');
  const a = S().byId.get(ids.A), b = S().byId.get(ids.B);
  ok(a && b, 'thiếu bài từ Supabase');
  eq(a.title, 'Lạc Trôi'); eq(a.artist, 'Sơn Tùng M-TP'); eq(a.cloud.sha, 'a1');
  eq(b.artist, 'Bích Phương');
  ok(S().artIds.has(ids.A), 'chưa tải ảnh bìa'); ok(!S().artIds.has(ids.B), 'bài B không có ảnh bìa');
  ok(!S().have.has(ids.A) && !S().have.has(ids.B), 'không được tải nhạc khi chỉ đồng bộ danh sách');
  eq(local().join(), localBefore.join(), 'nhạc nhập bằng + phải giữ nguyên');
  w.setTab('library'); w.render();
  await until(() => view().querySelector(`.row[data-id="${ids.A}"] .cover img`), 3000, 'ảnh bìa không hiện');
  ok(!view().querySelector(`.row[data-id="${ids.A}"] .cl`).classList.contains('hidden'), 'thiếu dấu ☁ cho bài chưa tải');
  ok(view().querySelector('[data-act="cloud"]').classList.contains('on'));
});

test('[cloud] phát bài chưa tải: phát NGAY bằng link trực tuyến, tải về máy ở chế độ nền, tải trước bài kế tiếp', async () => {
  const a = w.document.querySelector('#audio');
  w.startQueue([ids.A, ids.B], 0, { from: 'Test' });
  await until(() => a.src.includes('/object/sign/'), 3000, 'không phát bằng link trực tuyến');
  ok(w.eval('curStream'), 'phải đánh dấu đang phát trực tuyến');
  await until(() => S().have.has(ids.A), 4000, 'không tải bài A');
  const blob = await w.eval('dbGet')('blobs', ids.A);
  const got = new Uint8Array(await blob.arrayBuffer());
  ok(got.length === audioA.length && got.every((x, i) => x === audioA[i]), 'file tải về khác file trên Supabase');
  eq(blob.type, 'audio/mpeg');
  await until(() => !a.paused && w.eval('cur')().id === ids.A, 4000, 'không phát sau khi tải');
  await until(() => S().have.has(ids.B), 4000, 'không tải trước bài kế tiếp');
  ok(view().querySelector(`.row[data-id="${ids.A}"] .cl`).classList.contains('hidden'), 'dấu ☁ phải ẩn khi đã tải');
});

test('[cloud] nghe trực tuyến bị lỗi (mạng chập chờn, link hết hạn): chuyển sang bản tải về, giữ vị trí', async () => {
  const a = w.document.querySelector('#audio');
  a.pause();
  await w.eval('dbDel')('blobs', ids.A); S().have.delete(ids.A);
  w.startQueue([ids.A, ids.B], 0);
  await until(() => w.eval('curStream') && a.src.includes('/object/sign/'), 3000, 'không phát trực tuyến');
  a.dispatchEvent(new Event('error'));
  await until(() => a.src.startsWith('blob:') && !w.eval('curStream'), 4000, 'không chuyển sang bản tải về');
  eq(w.eval('curLoadedId'), ids.A, 'phải giữ nguyên bài');
  ok(S().have.has(ids.A));
  a.pause();
});

test('[cloud] không tạo được link trực tuyến: tải cả bài rồi phát như trước', async () => {
  const a = w.document.querySelector('#audio');
  a.pause();
  await w.eval('dbDel')('blobs', ids.B); S().have.delete(ids.B);
  await ctl('set', { fail_sign: true });
  try {
    w.startQueue([ids.B], 0);
    await until(() => S().have.has(ids.B) && a.src.startsWith('blob:') && w.eval('curLoadedId') === ids.B, 4000, 'không tải về để phát');
    ok(!w.eval('curStream'));
  } finally { await ctl('set', { fail_sign: false }); a.pause(); }
  w.startQueue([ids.A, ids.B], 0);   // cho các test [nền] phía sau
});

test('[nền] hết bài: chuyển NGAY sang bài kế tiếp đã chuẩn bị sẵn (không chờ IndexedDB / mạng)', async () => {
  // Khi khóa màn hình, iOS có thể dừng JavaScript ngay khi bài hết: mọi bước "chờ" đều làm mất bài kế tiếp.
  const a = w.document.querySelector('#audio');
  await until(() => { const p = w.eval('prep'); return p && p.id === ids.B; }, 4000, 'chưa chuẩn bị sẵn bài kế tiếp');
  const url = w.eval('prep').url;
  a.dispatchEvent(new Event('ended'));
  // Kiểm tra ngay, cùng một lượt chạy, không có await nào ở giữa:
  eq(w.eval('curLoadedId'), ids.B, 'chưa đổi bài ngay trong sự kiện ended');
  eq(a.src, url, 'nguồn phát chưa được đổi ngay');
  eq(S().qi, 1);
  await until(() => !a.paused, 3000, 'bài kế tiếp không phát');
  // Lặp lại danh sách: bài kế tiếp của bài cuối là bài đầu, cũng phải được chuẩn bị sẵn.
  w.cycleRepeat();   // off -> all
  await until(() => { const p = w.eval('prep'); return p && p.id === ids.A; }, 4000, 'chưa chuẩn bị bài đầu khi lặp danh sách');
  a.dispatchEvent(new Event('ended'));
  eq(w.eval('curLoadedId'), ids.A, 'lặp danh sách: chưa quay về bài đầu ngay');
  w.cycleRepeat(); w.cycleRepeat();   // all -> one -> off
  eq(S().repeat, 'off');
  a.pause();
});

test('[nền] nút "bài tiếp" trên màn hình khóa cũng chuyển ngay', async () => {
  const a = w.document.querySelector('#audio');
  w.startQueue([ids.A, ids.B], 0);
  await until(() => w.eval('curLoadedId') === ids.A && (w.eval('prep') || {}).id === ids.B, 4000, 'chưa sẵn sàng');
  w.next(false);   // màn hình khóa gọi next(false) qua Media Session
  eq(w.eval('curLoadedId'), ids.B, 'nút bài tiếp chưa chuyển ngay');
  a.pause();
});

test('[nền] iOS tự dừng nhạc lúc chạy nền: mở lại app thì phát tiếp; bạn tự dừng thì không', async () => {
  const a = w.document.querySelector('#audio');
  w.startQueue([ids.A, ids.B], 0);
  await until(() => !a.paused && w.eval('curLoadedId') === ids.A, 4000, 'không phát');
  const returnToApp = () => w.document.dispatchEvent(new Event('visibilitychange'));   // trong test, trang luôn "hiện"
  // 1) Đang phát thì rời app, iOS tự dừng nhạc -> quay lại app: phát tiếp.
  w.eval('resumeOnReturn = true'); a.pause();
  returnToApp();
  await until(() => !a.paused, 3000, 'không tự phát tiếp khi quay lại app');
  // 2) Hẹn giờ tắt đã dừng nhạc lúc chạy nền -> quay lại app: KHÔNG tự phát.
  w.eval('resumeOnReturn = true'); S().sleepAt = Date.now() - 1; w.checkSleep();
  ok(a.paused, 'hẹn giờ phải dừng nhạc');
  returnToApp(); await wait(300);
  ok(a.paused, 'không được tự phát lại sau khi hẹn giờ đã dừng');
  // 3) Không phát gì lúc rời app -> quay lại: giữ nguyên.
  returnToApp(); await wait(300);
  ok(a.paused, 'tự phát khi lúc rời app không phát gì');
});

test('[cloud] máy tính sửa file / sửa tên: đồng bộ cập nhật đúng', async () => {
  await ctl('update_track', { id: ids.A, row: { title: 'Lạc Trôi (Remix)', sha256: 'a2' }, audio: b64(audioA2) });
  await ctl('update_track', { id: ids.B, row: { title: 'Bùa Yêu (Live)' } });   // chỉ đổi tên, file không đổi
  const res = await w.syncCloud();
  eq(res && res.updated, 2, 'số bài cập nhật');
  eq(S().byId.get(ids.A).title, 'Lạc Trôi (Remix)');
  ok(!S().have.has(ids.A), 'file đã đổi thì phải bỏ bản cũ');
  eq(S().byId.get(ids.B).title, 'Bùa Yêu (Live)');
  ok(S().have.has(ids.B), 'chỉ đổi tên thì giữ bản đã tải');
  await w.downloadOne(ids.A);
  eq((await w.eval('dbGet')('blobs', ids.A)).size, audioA2.length, 'phải tải bản mới');
});

test('[cloud] đường dẫn file trên kho đổi (cùng nội dung): bỏ bản đã tải, tải lại từ đường dẫn mới', async () => {
  // Giống lúc tools/tai_len.py chuyển bài cũ sang đường dẫn có kèm mã băm (tránh CDN trả bản cũ).
  ok(S().have.has(ids.A), 'bài A phải đang có trên máy');
  const r = (await fakeState()).rows.find(x => x.id === ids.A);
  const fresh = F.mp3Frames(160);
  await ctl('update_track', { id: ids.A, row: { audio_path: r.audio_path.replace('.mp3', '-v2.mp3') }, audio: b64(fresh) });
  const res = await w.syncCloud();
  eq(res.updated, 1);
  ok(!S().have.has(ids.A), 'phải bỏ bản đã tải khi đường dẫn đổi');
  await w.downloadOne(ids.A);
  eq((await w.eval('dbGet')('blobs', ids.A)).size, fresh.length, 'phải tải file ở đường dẫn mới');
});

test('[cloud] không ghi đè thời lượng của bài từ máy tính bằng số iPhone đọc được', async () => {
  const r = await ctl('add_track', { email: C.email, row: { title: 'Thời lượng chuẩn', duration: 99, sha256: 'dur1' }, audio: b64(F.mp3Frames(50)) });
  await w.syncCloud();
  const a = w.document.querySelector('#audio');
  w.startQueue([r.id], 0);
  await until(() => w.eval('curLoadedId') === r.id && isFinite(a.duration) && a.duration > 0, 4000, 'không nạp được bài');
  await wait(100);
  eq(S().byId.get(r.id).duration, 99, 'thời lượng bị ghi đè');
  a.pause();
});

test('[cloud] sửa thông tin trên iPhone được lưu lên Supabase', async () => {
  const p = w.editTrack(ids.B);
  await until(() => w.document.querySelector('#overlay form input[name=title]'));
  const f = w.document.querySelector('#overlay form');
  ok(f.textContent.includes('Supabase'), 'thiếu ghi chú lưu lên Supabase');
  f.elements.title.value = 'Bùa Yêu (sửa trên iPhone)'; f.requestSubmit();
  await p;
  eq(S().byId.get(ids.B).title, 'Bùa Yêu (sửa trên iPhone)');
  const row = (await fakeState()).rows.find(r => r.id === ids.B);
  eq(row.title, 'Bùa Yêu (sửa trên iPhone)');
  const res = await w.syncCloud();
  eq(S().byId.get(ids.B).title, 'Bùa Yêu (sửa trên iPhone)', 'đồng bộ lại không được ghi đè');
  eq(res.updated, 0);
});

test('[cloud] máy tính xóa bài: gỡ khỏi iPhone, playlist và danh sách chờ', async () => {
  const pl = { id: 'pl-cloud', name: 'Có bài từ mây', trackIds: [ids.B, ids.A], createdAt: Date.now() };
  await w.eval('dbPut')('playlists', pl); S().playlists.push(pl);
  w.startQueue([ids.B, ids.A], 1);
  await ctl('delete_track', { id: ids.B });
  const res = await w.syncCloud();
  eq(res.removed, 1);
  ok(!S().byId.has(ids.B), 'bài vẫn còn');
  eq(await w.eval('dbGet')('blobs', ids.B), undefined, 'file nhạc đã tải vẫn còn');
  ok(!S().playlists.find(p => p.id === 'pl-cloud').trackIds.includes(ids.B), 'còn trong playlist');
  ok(!S().queue.includes(ids.B), 'còn trong danh sách chờ');
  eq(w.eval('cur')().id, ids.A, 'bài đang phát phải giữ nguyên');
});

test('[cloud] token hết hạn: tự xin token mới (REST và tải file)', async () => {
  const r = await ctl('add_track', { email: C.email, row: { title: 'Chúng Ta Của Hiện Tại', sha256: 'c1' }, audio: b64(F.mp3Frames(50)) });
  ids.C = r.id;
  await ctl('expire_tokens');
  const res = await w.syncCloud();
  ok(res && res.added === 1, 'đồng bộ thất bại khi token hết hạn');
  await ctl('expire_tokens');
  await w.downloadOne(ids.C);
  ok(S().have.has(ids.C), 'tải file thất bại khi token hết hạn');
  const log = (await fakeState()).log;
  ok(log.filter(l => l.includes('grant_type=refresh_token')).length >= 2, 'không xin token mới');
  ok(w.eval('Cloud.loggedIn'));
});

test('[cloud] tải tất cả để nghe offline', async () => {
  for (const n of [1, 2, 3]) await ctl('add_track', { email: C.email, row: { title: 'Bài thêm ' + n, sha256: 'd' + n }, audio: b64(F.mp3Frames(40 + n)) });
  await w.syncCloud();
  const cl = () => S().tracks.filter(t => t.cloud);
  ok(cl().some(t => !S().have.has(t.id)), 'phải còn bài chưa tải');
  await w.downloadAll();
  ok(cl().every(t => S().have.has(t.id)), 'còn bài chưa tải: ' + cl().filter(t => !S().have.has(t.id)).map(t => t.title));
});

test('[cloud] Supabase lỗi / mất mạng: giữ nguyên thư viện, vẫn nghe được bài đã tải', async () => {
  const before = S().tracks.length;
  await ctl('set', { fail_all: true });
  try {
    eq(await w.syncCloud({ quiet: true }), null);
    eq(S().tracks.length, before, 'mất bài khi Supabase lỗi');
    ok(w.eval('Cloud.loggedIn'), 'không được đăng xuất khi chỉ là lỗi máy chủ');
  } finally { await ctl('set', { fail_all: false }); }
});

test('[cloud] phiên bị thu hồi: yêu cầu đăng nhập lại, giữ bài đã tải', async () => {
  const have = S().have.size, n = S().tracks.length;
  await ctl('revoke_sessions');
  eq(await w.syncCloud({ quiet: true }), null);
  eq(w.eval('Cloud.loggedIn'), false, 'phải đăng xuất khi phiên bị thu hồi');
  eq(S().tracks.length, n); eq(S().have.size, have);
  ok(w.document.querySelector('#toast').textContent.includes('đăng nhập lại'));
  const p = w.login(); await fillLogin(C.email, C.password); eq(await p, true);
});

test('[cloud] mở lại app: vẫn đăng nhập, đồng bộ tự chạy', async () => {
  await ctl('add_track', { email: C.email, row: { title: 'Bài mới khi app đóng', sha256: 'e1' }, audio: b64(F.mp3Frames(30)) });
  await loadApp(true);
  ok(w.eval('Cloud.loggedIn'), 'mất đăng nhập sau khi mở lại');
  await until(() => S().tracks.some(t => t.title === 'Bài mới khi app đóng'), 4000, 'không tự đồng bộ khi mở app');
});

const b64url = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const artistPath = (name, v = 'aaaaaaaaaaaa') => `artists/${b64url(name)}.${v}.jpg`;

test('[cloud] ảnh nghệ sĩ: đồng bộ từ Supabase, tên ghép là một nhóm thì không tách', async () => {
  for (const [t, a] of [['Nhóm 1', 'Earth, Wind & Fire'], ['Nhóm 2', 'Earth, Wind & Fire'], ['Hợp tác 1', 'Sān-Z & Ca Sĩ Mây'], ['Hợp tác 2', 'Ca Sĩ Mây']]) {
    const r = await ctl('add_track', { email: C.email, row: { title: t, artist: a, sha256: 'ar-' + t }, audio: b64(F.mp3Frames(30)) });
    ids[t] = r.id;
  }
  await ctl('put_object', { email: C.email, path: artistPath('Ca Sĩ Mây'), data: b64(F.PNG) });
  await ctl('put_object', { email: C.email, path: artistPath('Earth, Wind & Fire'), data: b64(F.PNG) });
  await ctl('put_object', { email: C.email, path: 'artists/khong-phai-anh-nghe-si.txt', data: b64(F.PNG) });
  await w.syncCloud();
  const k = w.eval('akey')('Ca Sĩ Mây');
  ok(S().artistImg.has(k), 'chưa có ảnh nghệ sĩ: ' + [...S().artistImg.keys()]);
  eq(S().artistImg.size, 2, 'file không đúng dạng phải bị bỏ qua');
  ok(S().artIds.has('ar:' + k), 'chưa tải ảnh nghệ sĩ về máy');
  eq((await dbGet('art', 'ar:' + k)).size, F.PNG.length);
  eq(w.artistsOf(S().byId.get(ids['Nhóm 1'])).join('|'), 'Earth, Wind & Fire', 'nhóm có ảnh trên Supabase: không tách tên');
  eq(w.artistsOf(S().byId.get(ids['Hợp tác 1'])).join('|'), 'Sān-Z|Ca Sĩ Mây');
  const c = w.artistCover(w.findArtist('ca sĩ mây'));
  ok(c.includes('data-art="ar:' + k + '"') || c.includes('<img'), 'playlist nghệ sĩ phải dùng ảnh nghệ sĩ: ' + c);
  ok(w.eval('artistPlaylists')().some(a => a.name === 'Earth, Wind & Fire' && a.ids.length === 2), 'playlist của nhóm');

  // Mở lại app: vẫn nhớ ảnh, không tải lại
  const n = (await fakeState()).log.filter(l => l.includes('/artists/') && l.startsWith('GET')).length;
  await w.syncCloud();
  eq((await fakeState()).log.filter(l => l.includes('/artists/') && l.startsWith('GET')).length, n, 'không được tải lại ảnh không đổi');

  // Ảnh mới (đường dẫn mới) thay ảnh cũ; ảnh bị xóa trên Supabase thì xóa trên máy
  await ctl('put_object', { email: C.email, path: artistPath('Ca Sĩ Mây'), data: null });
  const big = new Uint8Array([...F.PNG, 0, 0, 0]);
  await ctl('put_object', { email: C.email, path: artistPath('Ca Sĩ Mây', 'bbbbbbbbbbbb'), data: b64(big) });
  await ctl('put_object', { email: C.email, path: artistPath('Earth, Wind & Fire'), data: null });
  await w.syncCloud();
  eq((await dbGet('art', 'ar:' + k)).size, big.length, 'chưa đổi sang ảnh mới');
  const e = w.eval('akey')('Earth, Wind & Fire');
  ok(!S().artistImg.has(e) && !S().artIds.has('ar:' + e) && (await dbGet('art', 'ar:' + e)) === undefined, 'còn ảnh đã bị xóa trên Supabase');
  eq(w.artistsOf(S().byId.get(ids['Nhóm 1'])).join('|'), 'Earth|Wind|Fire', 'không còn ảnh nhóm: tách như bình thường');
});

test('[cloud] xóa vĩnh viễn bài từ máy tính ngay trong app', async () => {
  const id = ids['Hợp tác 2'];
  await w.downloadOne(id);
  const t = S().byId.get(id), paths = [t.cloud.audio];
  ok((await fakeState()).objects.some(o => paths.some(p => o === p)), 'file chưa có trên kho');
  const p = w.deleteCloudTrack(id); await confirmNext(); await p;
  const st = await fakeState();
  ok(!st.rows.some(r => r.id === id), 'dòng trên Supabase chưa bị xóa');
  ok(!st.objects.some(o => paths.includes(o)), 'file nhạc trên kho chưa bị xóa');
  ok(!S().byId.has(id) && !S().have.has(id), 'bài vẫn còn trên iPhone');
  eq(await w.eval('dbGet')('blobs', id), undefined);
  eq((await w.syncCloud()).added, 0, 'đồng bộ lại không được thêm lại bài đã xóa');
});

test('[cloud] xóa bài từ máy tính bị lỗi mạng: giữ nguyên bài', async () => {
  const id = ids['Hợp tác 1'];
  await ctl('set', { fail_all: true });
  try { const p = w.deleteCloudTrack(id); await confirmNext(); await p; }
  finally { await ctl('set', { fail_all: false }); }
  ok(S().byId.has(id), 'bài bị xóa trên máy dù Supabase lỗi');
  ok((await fakeState()).rows.some(r => r.id === id));
  ok(w.document.querySelector('#toast').textContent.includes('Không xóa được'));
});

test('[cloud] hồ sơ: ảnh đại diện và tên lưu lên Supabase, máy khác cũng thấy', async () => {
  const png = await new Promise(res => { const c = document.createElement('canvas'); c.width = 500; c.height = 300;
    c.getContext('2d').fillRect(0, 0, 500, 300); c.toBlob(b => res(new File([b], 'me.png', { type: 'image/png' })), 'image/png'); });
  await w.changeAvatar(png);
  let st = await fakeState();
  const av = st.objects.filter(o => o.includes('/profile/avatar-'));
  eq(av.length, 1, 'chưa tải ảnh đại diện lên kho: ' + st.objects);
  eq(S().me.avatar, av[0]);
  const p = w.renameMe();
  await until(() => w.document.querySelector('#overlay form'));
  w.document.querySelector('#overlay input[name=name]').value = 'Tên Trên Mây';
  w.document.querySelector('#overlay form').requestSubmit(); await p;
  // Đổi ảnh lần nữa: ảnh cũ trên kho phải bị xóa
  await w.changeAvatar(png);
  await until(async () => (await fakeState()).objects.filter(o => o.includes('/profile/')).length === 1, 3000, 'ảnh đại diện cũ chưa bị xóa');
  // "Máy khác": xóa hồ sơ trên máy rồi đồng bộ lại
  w.localStorage.removeItem('gd_me'); await w.eval('dbDel')('art', 'me:avatar');
  await loadApp(true);
  await until(() => w.eval('Cloud.ready && Cloud.loggedIn'), 3000, 'app chưa sẵn sàng');   // chờ đọc xong cấu hình Supabase
  await w.syncCloud({ quiet: true });
  eq(S().me.name, 'Tên Trên Mây', 'máy khác không thấy tên');
  ok(S().artIds.has('me:avatar') && (await dbGet('art', 'me:avatar')), 'máy khác không thấy ảnh đại diện');
});

const fakeRow = async id => (await fakeState()).rows.find(r => r.id === id);
const fakePl = async id => (await fakeState()).playlists.find(p => p.id === id);
async function submitForm(values) {
  const f = await until(() => w.document.querySelector('#overlay form'), 3000, 'không hiện form');
  for (const [k, v] of Object.entries(values)) f.elements[k].value = v;
  f.requestSubmit();
}

test('[đồng bộ] bài đã thích: thích trên máy này lên Supabase; máy khác thích / bỏ thích thì máy này thấy', async () => {
  const a = S().byId.get(ids.A), c = S().byId.get(ids.C);
  ok(a && c && !a.liked && !c.liked, 'cần bài A, C chưa thích');
  await w.toggleLike(ids.A);
  ok(a.liked && a.likeDirty, 'phải đánh dấu chưa gửi');
  await until(async () => (await fakeRow(ids.A)).liked === true, 5000, 'chưa gửi lượt thích lên Supabase');
  ok((await fakeRow(ids.A)).liked_at, 'thiếu thời điểm thích');
  await until(() => !a.likeDirty, 2000, 'gửi xong mà vẫn đánh dấu chưa gửi');
  // "máy khác" thích bài C
  await ctl('update_track', { id: ids.C, row: { liked: true, liked_at: '2030-01-02T03:04:05+00:00' } });
  const res = await w.syncCloud({ quiet: true });
  ok(c.liked, 'không thấy bài máy khác đã thích'); eq(c.likedAt, Date.parse('2030-01-02T03:04:05Z'));
  eq(res.updated, 0, 'thích không phải là "bài cập nhật"');
  eq((await dbGet('tracks', ids.C)).liked, true, 'chưa lưu vào máy');
  // Bài đã thích: thích gần nhất lên đầu
  w.go({ v: 'liked' });
  eq([...view().querySelectorAll('.row[data-id]')].map(r => r.dataset.id).join(), [ids.C, ids.A].join(), 'thứ tự bài đã thích');
  w.back();
  // Mất mạng: bỏ thích A trên máy này; có mạng lại thì gửi lên, KHÔNG bị bản cũ trên Supabase ghi đè
  await ctl('set', { fail_all: true });
  try { await w.toggleLike(ids.A); await wait(1800); ok(a.likeDirty && !a.liked, 'phải giữ thay đổi chưa gửi'); }
  finally { await ctl('set', { fail_all: false }); }
  eq((await fakeRow(ids.A)).liked, true);
  await w.syncCloud({ quiet: true });
  ok(!a.liked, 'bản cũ trên Supabase đã ghi đè thay đổi làm lúc mất mạng');
  eq((await fakeRow(ids.A)).liked, false, 'chưa gửi thay đổi làm lúc mất mạng'); eq((await fakeRow(ids.A)).liked_at, null);
  ok(!a.likeDirty);
  // Máy khác bỏ thích C
  await ctl('update_track', { id: ids.C, row: { liked: false, liked_at: null } });
  await w.syncCloud({ quiet: true });
  ok(!c.liked && !c.likedAt, 'không thấy máy khác bỏ thích');
});

test('[đồng bộ] playlist: tạo, đổi tên, thêm bài, ảnh bìa lên Supabase; máy khác thêm / sửa / xóa thì máy này cập nhật', async () => {
  const me = w.eval('Cloud.user.id');
  const pp = w.createPlaylist([ids.A]); await submitForm({ name: 'Đi làm' });
  const pl = await pp;
  ok(pl && !pl.synced && pl.dirty, 'playlist mới phải chờ gửi');
  await until(async () => { const r = await fakePl(pl.id); return r && r.name === 'Đi làm' && r.track_ids.join() === ids.A; }, 5000, 'playlist chưa lên Supabase');
  await until(() => pl.synced && !pl.dirty, 2000, 'chưa đánh dấu đã đồng bộ');
  w.addToPlaylistSheet(ids.C);
  const it = [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent === 'Đi làm'); it.click();
  await until(async () => (await fakePl(pl.id)).track_ids.join() === [ids.A, ids.C].join(), 5000, 'chưa gửi bài vừa thêm');
  // ảnh bìa tự chọn: tải lên <tài khoản>/playlists/, đổi ảnh thì xóa ảnh cũ
  await w.setCover('cu:pl:' + pl.id, await pngFile(80, 80));
  await until(async () => ((await fakePl(pl.id)).cover_path || '').startsWith(me + '/playlists/' + pl.id + '-'), 5000, 'chưa tải ảnh bìa playlist lên');
  const cover1 = (await fakePl(pl.id)).cover_path;
  ok((await fakeState()).objects.includes(cover1), 'thiếu file ảnh bìa trên kho');
  await wait(5);
  await w.setCover('cu:pl:' + pl.id, await pngFile(90, 90));
  await until(async () => { const c = (await fakePl(pl.id)).cover_path; return c && c !== cover1; }, 5000, 'chưa đổi ảnh bìa trên Supabase');
  await until(async () => !(await fakeState()).objects.includes(cover1), 3000, 'ảnh bìa cũ chưa bị xóa trên kho');
  // "máy khác" tạo playlist (có một bài chỉ có trên máy đó) kèm ảnh bìa
  const obj = await ctl('put_object', { email: C.email, path: 'playlists/maykhac1-a.jpg', data: b64(F.PNG) });
  await ctl('put_playlist', { email: C.email, row: { id: 'maykhac1', name: 'Từ máy tính', track_ids: [ids.C, 'chiCoOMayKia'], cover_path: obj.path } });
  // dòng lạ: mã playlist chứa HTML, ảnh bìa của người khác → bỏ qua
  await ctl('put_playlist', { email: C.email, row: { id: '<img src=x>', name: 'x', track_ids: [] } });
  await ctl('put_playlist', { email: C.email, row: { id: 'anhla', name: 'Ảnh lạ', track_ids: [], cover_path: 'nguoi-khac/playlists/x.jpg' } });
  const before = (await fakeState()).log.length;
  let res = await w.syncCloud({ quiet: true });
  ok(res.playlists, 'không báo có thay đổi playlist');
  const mk = S().playlists.find(p => p.id === 'maykhac1');
  ok(mk && mk.synced && mk.name === 'Từ máy tính', 'không thấy playlist từ máy khác');
  eq(mk.trackIds.join(), [ids.C, 'chiCoOMayKia'].join(), 'phải giữ nguyên cả bài chỉ có trên máy kia');
  eq(w.eval('plTracks')(mk).length, 1);
  ok(S().artIds.has('cu:pl:maykhac1') && mk.coverGot === obj.path, 'chưa tải ảnh bìa playlist từ máy khác');
  ok(!S().playlists.some(p => p.id.includes('<')), 'nhận playlist có mã lạ');
  const la = S().playlists.find(p => p.id === 'anhla');
  ok(la && la.cover === null && !S().artIds.has('cu:pl:anhla'), 'không được nhận ảnh bìa ngoài thư mục của mình');
  ok(!(await fakeState()).log.slice(before).some(l => l.includes('nguoi-khac')), 'đã gọi tới file của người khác');
  S().lib = 'playlists'; w.setTab('library');
  const row = [...view().querySelectorAll('.row[data-go]')].find(r => r.dataset.go === 'playlist:maykhac1');
  ok(row && row.textContent.includes('1 bài'), 'chỉ đếm bài có trên máy này');
  // máy khác đổi tên, bỏ ảnh bìa; rồi xóa playlist
  await ctl('put_playlist', { email: C.email, row: { id: 'maykhac1', name: 'Đã đổi tên', track_ids: [ids.C], cover_path: null } });
  await w.syncCloud({ quiet: true });
  eq(mk.name, 'Đã đổi tên'); ok(!S().artIds.has('cu:pl:maykhac1'), 'còn ảnh bìa đã bỏ');
  await ctl('delete_playlist', { id: 'maykhac1' }); await ctl('delete_playlist', { id: 'anhla' }); await ctl('delete_playlist', { id: '<img src=x>' });
  await w.syncCloud({ quiet: true });
  ok(!S().playlists.some(p => p.id === 'maykhac1' || p.id === 'anhla'), 'playlist bị xóa trên máy khác vẫn còn');
  eq(await dbGet('playlists', 'maykhac1'), undefined);
  // Mất mạng: đổi tên trên máy này, có mạng lại thì gửi lên (không bị bản trên Supabase ghi đè)
  await ctl('set', { fail_all: true });
  try { pl.name = 'Sửa lúc mất mạng'; await w.touchPlaylist(pl); await wait(1800); ok(pl.dirty, 'phải giữ thay đổi chưa gửi'); }
  finally { await ctl('set', { fail_all: false }); }
  await w.syncCloud({ quiet: true });
  eq(pl.name, 'Sửa lúc mất mạng'); eq((await fakePl(pl.id)).name, 'Sửa lúc mất mạng');
  // Xóa playlist trên máy này: xóa cả trên Supabase và ảnh bìa trên kho
  const cover2 = (await fakePl(pl.id)).cover_path;
  w.go({ v: 'playlist', a: pl.id }); w.playlistMenu(pl);
  [...w.document.querySelectorAll('#overlay .it')].find(b => b.textContent === 'Xóa playlist').click();
  await confirmNext();
  await until(async () => !(await fakePl(pl.id)), 5000, 'playlist chưa bị xóa trên Supabase');
  await until(async () => !(await fakeState()).objects.includes(cover2), 3000, 'ảnh bìa playlist chưa bị xóa trên kho');
  eq(w.localStorage.getItem('gd_plDel'), null, 'còn ghi nhớ playlist cần xóa');
});

test('[đồng bộ] ảnh playlist nghệ sĩ tự chọn: lên Supabase, máy khác đổi / bỏ thì máy này cập nhật, đổi lúc mất mạng thì gửi bù', async () => {
  const me = w.eval('Cloud.user.id'), k = w.eval('akey')('Ca Sĩ Mây'), key = 'cu:ar:' + k;
  const mine = async () => (await fakeState()).objects.filter(p => p.startsWith(`${me}/artists/${b64url(k)}.`) && p.endsWith('.cu.jpg'));
  const deezer = (await fakeState()).objects.filter(p => p.includes('/artists/') && !p.endsWith('.cu.jpg')).sort();
  await w.setCover(key, await pngFile(80, 80));
  await until(async () => (await mine()).length === 1, 5000, 'chưa tải ảnh playlist nghệ sĩ lên');
  const first = (await mine())[0];
  ok(/\.\d+\.cu\.jpg$/.test(first), 'tên file sai dạng: ' + first);
  await until(() => !w.eval('ArCu').pend.size, 2000, 'còn thay đổi chưa gửi');
  await wait(5);
  await w.setCover(key, await pngFile(90, 90));
  await until(async () => { const m = await mine(); return m.length === 1 && m[0] !== first; }, 5000, 'đổi ảnh: ảnh cũ chưa được thay');
  await w.syncCloud({ quiet: true });
  eq((await fakeState()).objects.filter(p => p.includes('/artists/') && !p.endsWith('.cu.jpg')).sort().join(), deezer.join(), 'không được đụng ảnh nghệ sĩ Deezer');
  const real = deezer.filter(p => w.eval('Cloud.artistFromObject')(p.split('/').pop()));
  ok(S().artIds.has('ar:' + k) && S().artistImg.size === real.length, `ảnh tự chọn lẫn vào ảnh nghệ sĩ: ${S().artistImg.size} / ${real.length}`);
  // máy khác đổi ảnh (mới hơn)
  const big = new Uint8Array([...F.PNG, 1, 2, 3, 4]);
  for (const p of await mine()) await ctl('put_object', { email: C.email, path: p.slice(me.length + 1), data: null });
  await ctl('put_object', { email: C.email, path: `artists/${b64url(k)}.${Date.now() + 1000}.cu.jpg`, data: b64(big) });
  const res = await w.syncCloud({ quiet: true });
  ok(res.artistCovers, 'không báo có ảnh nghệ sĩ mới');
  eq((await dbGet('art', key)).size, big.length, 'chưa lấy ảnh từ máy khác');
  // máy khác bỏ ảnh tự chọn: máy này quay về ảnh nghệ sĩ
  for (const p of await mine()) await ctl('put_object', { email: C.email, path: p.slice(me.length + 1), data: null });
  await w.syncCloud({ quiet: true });
  ok(!S().artIds.has(key) && (await dbGet('art', key)) === undefined, 'còn ảnh đã bỏ trên máy khác');
  // đổi lúc mất mạng: giữ lại, có mạng thì gửi (máy chủ không ghi đè)
  await ctl('set', { fail_all: true });
  try { await w.setCover(key, await pngFile(70, 70)); await wait(1800); ok(w.eval('ArCu').pend.has(k), 'phải giữ thay đổi chưa gửi'); }
  finally { await ctl('set', { fail_all: false }); }
  await w.syncCloud({ quiet: true });
  eq((await mine()).length, 1, 'chưa gửi bù ảnh đổi lúc mất mạng'); ok(S().artIds.has(key));
  // bỏ ảnh trên máy này: xóa trên kho
  await w.eval('clearCover')(key);
  await until(async () => !(await mine()).length, 5000, 'chưa xóa ảnh trên kho');
  ok(!w.eval('ArCu').got.has(k) && !w.eval('ArCu').pend.size);
  // ảnh của tài khoản rời máy khi đăng xuất (kiểm tra ở test đăng xuất): đặt lại một ảnh
  await w.setCover(key, await pngFile(60, 60));
  await until(async () => (await mine()).length === 1 && !w.eval('ArCu').pend.size, 5000);
});

test('[tự động] đặc điểm âm thanh và thể loại từ Supabase: lưu trên máy, dữ liệu lạ thì bỏ qua; chưa có cột thì vẫn đồng bộ', async () => {
  const f = { v: 1, bpm: 128, beat: 0.6, db: -7, flux: 170, bright: 1500, dyn: 8 };
  const r1 = await ctl('add_track', { email: C.email, row: { title: 'Có Đặc Điểm', artist: 'DJ Mây', genre: 'Dance', features: f, sha256: 'ft-1' }, audio: b64(F.mp3Frames(30)) });
  const r2 = await ctl('add_track', { email: C.email, row: { title: 'Đặc Điểm Lạ', artist: 'DJ Mây', features: { v: 1, bpm: '<b>' }, sha256: 'ft-2' }, audio: b64(F.mp3Frames(30)) });
  await w.syncCloud({ quiet: true });
  const t1 = S().byId.get(r1.id), t2 = S().byId.get(r2.id);
  eq(t1.genre, 'Dance'); eq(t1.feat.bpm, 128); ok(!('v' in t1.feat), 'chỉ giữ các trường cần dùng');
  eq(t2.feat, null, 'đặc điểm lạ phải bị bỏ qua');
  eq((await dbGet('tracks', r1.id)).feat.bpm, 128, 'chưa lưu vào bộ nhớ máy');
  // máy tính phân tích bù: máy này nhận được, báo "phân loại"
  await ctl('update_track', { id: r2.id, row: { features: { ...f, bpm: 90 }, genre: 'R&B' } });
  const res = await w.syncCloud({ quiet: true });
  eq(res.analyzed, 1); eq(S().byId.get(r2.id).feat.bpm, 90); eq(S().byId.get(r2.id).genre, 'R&B');
  // chưa chạy lại setup.sql (chưa có cột genre / features): vẫn đồng bộ, giữ đặc điểm đã có
  await ctl('set', { has_mood_cols: false });
  try {
    const r = await w.syncCloud({ quiet: true });
    ok(r, 'không đồng bộ được khi thiếu cột mới'); eq(w.eval('Cloud.features.mood'), false); eq(w.eval('Cloud.features.likes'), true);
    eq(S().byId.get(r1.id).feat.bpm, 128, 'không được xóa đặc điểm đã có');
  } finally { await ctl('set', { has_mood_cols: true }); }
  await w.syncCloud({ quiet: true });
  eq(w.eval('Cloud.features.mood'), true);
});

test('[đồng bộ] Supabase chưa chạy lại setup.sql mới: vẫn đồng bộ bài hát, nhắc chạy lại, chạy xong thì gửi bù', async () => {
  await ctl('set', { has_like_cols: false, has_playlists: false });
  const a = S().byId.get(ids.A);
  try {
    const res = await w.syncCloud({ quiet: true });
    ok(res, 'đồng bộ bài hát phải vẫn chạy');
    ok(S().byId.has(ids.A), 'mất bài');
    ok(!w.eval('Cloud.features.likes') && !w.eval('Cloud.features.playlists'));
    await w.toggleLike(ids.A); await wait(1800);
    ok(a.liked && a.likeDirty, 'phải giữ lượt thích chưa gửi');
    const pp = w.createPlaylist([ids.A]); await submitForm({ name: 'Chờ cài đặt' }); const pl = await pp;
    await wait(1800);
    ok(pl.dirty && !pl.synced, 'phải giữ playlist chưa gửi');
    w.cloudMenu();
    ok(w.document.querySelector('#overlay .warn') && w.document.querySelector('#overlay .warn').textContent.includes('setup.sql'), 'không nhắc chạy lại setup.sql');
    w.closeOverlay();
    await ctl('set', { has_like_cols: true, has_playlists: true });
    await w.syncCloud({ quiet: true });
    ok(w.eval('Cloud.features.likes') && w.eval('Cloud.features.playlists'));
    eq((await fakeRow(ids.A)).liked, true, 'chưa gửi bù lượt thích');
    ok(await fakePl(pl.id), 'chưa gửi bù playlist');
    ok(!a.likeDirty && pl.synced && !pl.dirty);
  } finally { await ctl('set', { has_like_cols: true, has_playlists: true }); }
});

test('[đồng bộ] thời gian nghe: máy này gửi số của mình, biểu đồ cộng thêm số của các máy khác; dữ liệu lạ thì bỏ qua', async () => {
  const L = w.eval('Listen'), dev = w.eval('DEVICE'), ymd = w.eval('ymd'), today = ymd(new Date());
  const yest = ymd(new Date(Date.now() - 86400000));
  ok(/^[0-9a-z]{14}$/.test(dev), 'mã máy: ' + dev);
  L.log = { [today]: 600, [yest]: 120 }; L.pushedAt = Date.now(); w.eval('saveListen')();
  eq(w.localStorage.getItem('gd_listen_dirty'), '1');
  // máy khác (cùng tài khoản) đã gửi số của nó; thêm vài dòng lạ không được tính
  await ctl('put_listening', { email: C.email, device: 'maykhac12345', log: { [today]: 300, '2020-01-01': 50 } });
  await ctl('put_listening', { email: C.email, device: 'XSS<b>', log: { [today]: 99999 } });
  await ctl('put_listening', { email: C.email, device: 'maylo999999', log: { [today]: 'nhiều', 'hôm qua': 5, [yest]: 1e9 } });
  await ctl('put_listening', { email: C.email, device: dev, log: { [today]: 1 } });   // dòng cũ của chính máy này: không cộng 2 lần
  await w.syncCloud({ quiet: true });
  const mine = (await fakeState()).listening.find(r => r.device === dev);
  ok(mine, 'máy này chưa gửi thời gian nghe');
  eq(mine.log[today], 600); eq(mine.log[yest], 120);
  eq(w.localStorage.getItem('gd_listen_dirty'), '0', 'gửi xong phải bỏ cờ chưa gửi');
  eq(Object.keys(L.others).sort().join(), 'maykhac12345,maylo999999', 'các máy khác');
  eq(L.others.maylo999999[yest], 86400, 'số giây quá lớn phải bị chặn ở 1 ngày');
  ok(!('hôm qua' in L.others.maylo999999) && !(today in L.others.maylo999999), 'phải bỏ ngày / số lạ');
  const all = w.eval('listenAll')();
  eq(all[today], 900, 'hôm nay = máy này + máy khác'); eq(all['2020-01-01'], 50);
  ok(JSON.parse(w.localStorage.getItem('gd_listen_others')).maykhac12345, 'phải lưu để xem offline');
  // hồ sơ: biểu đồ cộng cả hai máy
  w.eval('LC').range = 'week'; w.go({ v: 'profile' });
  const note = await until(() => view().querySelector('.lchart'), 2000, 'thiếu biểu đồ');
  ok(note.textContent.includes('Cộng từ 3 máy'), 'chưa ghi chú số máy: ' + note.textContent);
  const wk = w.eval('LC').data.find(x => x.key === today);
  eq(wk.secs, 900, 'điểm hôm nay trên biểu đồ');
  w.back();
  // máy kia nghe thêm: lần đồng bộ sau máy này thấy
  await ctl('put_listening', { email: C.email, device: 'maykhac12345', log: { [today]: 900 } });
  await w.syncCloud({ quiet: true });
  eq(w.eval('listenAll')()[today], 1500);
});

test('[đồng bộ] thời gian nghe khi Supabase chưa có bảng listening: vẫn đồng bộ, nhắc chạy lại setup.sql, có bảng thì gửi bù', async () => {
  const L = w.eval('Listen'), dev = w.eval('DEVICE'), today = w.eval('ymd')(new Date());
  await ctl('set', { has_listening: false });
  try {
    L.log[today] = 700; L.pushedAt = Date.now(); w.eval('saveListen')();
    ok(await w.syncCloud({ quiet: true }), 'đồng bộ bài hát phải vẫn chạy');
    eq(w.eval('Cloud.features.listening'), false);
    eq(w.localStorage.getItem('gd_listen_dirty'), '1', 'phải giữ số chưa gửi');
    ok(Object.keys(L.others).length, 'không được xóa số của máy khác đã lưu');
    w.go({ v: 'profile' });
    ok(view().querySelector('.lchart').textContent.includes('setup.sql'), 'không nhắc chạy lại setup.sql');
    w.back();
    w.cloudMenu();
    ok([...w.document.querySelectorAll('#overlay .warn')].some(x => x.textContent.includes('setup.sql')), 'menu ☁ không nhắc chạy lại setup.sql');
    w.closeOverlay();
    await ctl('set', { has_listening: true });
    await w.syncCloud({ quiet: true });
    eq(w.eval('Cloud.features.listening'), true);
    eq((await fakeState()).listening.find(r => r.device === dev).log[today], 700, 'chưa gửi bù');
    eq(w.localStorage.getItem('gd_listen_dirty'), '0');
  } finally { await ctl('set', { has_listening: true }); }
});

test('[đồng bộ] đăng xuất: playlist của tài khoản rời máy (playlist chưa gửi được thì giữ); đăng nhập lại là có', async () => {
  await w.syncCloud({ quiet: true });
  // Một playlist sửa lúc mất mạng (chưa gửi được), có bài từ máy tính
  const pp = w.createPlaylist([ids.A, ids.C]); await submitForm({ name: 'Sửa trước khi đăng xuất' }); const kept = await pp;
  await until(async () => await fakePl(kept.id), 5000, 'playlist chưa lên Supabase');
  await until(() => kept.synced && !kept.dirty, 2000);
  const synced = S().playlists.filter(p => p.synced).map(p => p.id).sort();
  ok(synced.length >= 1, 'cần ít nhất một playlist đã đồng bộ');
  await ctl('set', { fail_all: true });
  try {
    kept.name = 'Đổi tên lúc mất mạng'; await w.touchPlaylist(kept);
    const lo = w.logout(); await confirmNext(); await lo;
  } finally { await ctl('set', { fail_all: false }); }
  eq(w.eval('Cloud.loggedIn'), false);
  eq(Object.keys(w.eval('Listen').others).length, 0, 'thời gian nghe của các máy khác phải rời máy khi đăng xuất');
  eq(w.localStorage.getItem('gd_listen_others'), null);
  ok(Object.keys(w.eval('Listen').log).length, 'giữ thời gian nghe của chính máy này');
  ok(S().playlists.includes(kept) && kept.dirty, 'playlist có thay đổi chưa gửi bị mất khi đăng xuất');
  eq(kept.trackIds.join(), [ids.A, ids.C].join(), 'playlist giữ lại bị mất bài từ máy tính');
  ok(!S().playlists.some(p => p !== kept && synced.includes(p.id)), 'còn playlist của tài khoản sau khi đăng xuất');
  for (const id of synced) if (id !== kept.id) eq(await dbGet('playlists', id), undefined, 'còn trong bộ nhớ máy');
  ok(S().playlists.every(p => !p.synced));
  const ak = 'cu:ar:' + w.eval('akey')('Ca Sĩ Mây');
  ok(!S().artIds.has(ak), 'ảnh playlist nghệ sĩ của tài khoản còn sau khi đăng xuất');
  const l2 = w.login(); await fillLogin(C.email, C.password); eq(await l2, true);
  await until(() => S().artIds.has(ak), 5000, 'đăng nhập lại không có lại ảnh playlist nghệ sĩ');
  eq(S().playlists.filter(p => p.synced).map(p => p.id).sort().join(), synced.join(), 'đăng nhập lại không có lại playlist');
  const r = await fakePl(kept.id);
  eq(r.name, 'Đổi tên lúc mất mạng', 'chưa gửi thay đổi làm trước khi đăng xuất');
  eq(r.track_ids.join(), [ids.A, ids.C].join(), 'playlist trên Supabase bị mất bài');
  eq(w.eval('plTracks')(kept).length, 2, 'bài từ máy tính phải hiện lại trong playlist');
});

const lyrBox = () => w.document.querySelector('#lyr');
const lyrLog = async () => (await fakeState()).log.filter(l => l.includes('/lrclib/'));
test('[lời] lời bài hát chạy theo nhạc: tìm trên LRCLIB, tô sáng dòng đang hát, chạm để tua, lưu để xem offline', async () => {
  w.eval('Lyrics').api = FAKE_CFG.url + '/lrclib/api';
  const lrc = '[00:00.00]Dòng một\n[00:01.00]Dòng <b onclick="window.__xss=9">hai</b>\n[00:02.00]Dòng ba\n[00:03.00]Dòng bốn';
  await ctl('set', { lyrics: [{ trackName: 'Lạc Trôi', artistName: 'Son Tung M-TP', duration: 5.2, syncedLyrics: lrc, plainLyrics: 'x' },
    { trackName: 'Lạc Trôi', artistName: 'Son Tung M-TP', duration: 60, syncedLyrics: '[00:00.00]Bản khác' }] });
  await w.eval('dbDel')('lyrics', ids.A);
  const a = w.document.querySelector('#audio');
  w.startQueue([ids.A], 0); w.openPlayer();
  await until(() => !a.paused && w.eval('cur')().id === ids.A && w.eval('S.needsLoad') === false, 5000, 'không phát');
  const n0 = (await lyrLog()).length;
  w.toggleLyrics(true);
  ok(w.document.querySelector('#player').classList.contains('lyr') && w.document.querySelector('#bLyr').classList.contains('on'));
  await until(() => lyrBox().querySelectorAll('.ln').length === 4, 4000, 'không hiện lời');
  const q = (await lyrLog()).slice(n0);
  eq(q.length, 1, 'chỉ cần một lần tìm');
  ok(q[0].includes('track_name=L%E1%BA%A1c+Tr%C3%B4i') && q[0].includes('artist_name=S%C6%A1n+T%C3%B9ng+M-TP'), 'gửi tên bài + nghệ sĩ: ' + q[0]);
  ok(!q[0].includes(encodeURIComponent(C.email)) && !q[0].includes(w.eval('Cloud.user.id')) && !q[0].includes(ids.A), 'không gửi thông tin khác');
  ok(!lyrBox().querySelector('b') && lyrBox().textContent.includes('<b onclick="window.__xss=9">hai</b>'), 'lời chứa HTML phải hiện như chữ');
  // chạm dòng 3: tua tới 2 giây, dòng 3 sáng lên
  lyrBox().querySelectorAll('.ln')[2].click();
  await until(() => a.currentTime >= 2 && a.currentTime < 3.2, 3000, 'không tua tới dòng đã chạm');
  await until(() => lyrBox().querySelectorAll('.ln')[2].classList.contains('on') || lyrBox().querySelectorAll('.ln')[3].classList.contains('on'), 2000, 'không tô sáng dòng đang hát');
  ok(lyrBox().querySelectorAll('.ln')[0].classList.contains('past'), 'dòng đã hát');
  const rec = await dbGet('lyrics', ids.A);
  ok(rec && rec.found && rec.synced.includes('Dòng bốn'), 'chưa lưu lời trên máy');
  // mở lại: dùng bản đã lưu, không gọi mạng
  w.toggleLyrics(false); w.toggleLyrics(true);
  await until(() => lyrBox().querySelectorAll('.ln').length === 4, 2000);
  eq((await lyrLog()).length, n0 + 1, 'không được tìm lại khi đã có lời trên máy');
  a.pause();
});

test('[lời] không tìm thấy / mất mạng / lời không có mốc: báo rõ, có nút Tìm lại', async () => {
  await ctl('set', { lyrics: [] });
  await w.eval('dbDel')('lyrics', ids.C);
  w.startQueue([ids.C], 0);
  await until(() => w.eval('cur')().id === ids.C && lyrBox().textContent.includes('Chưa tìm thấy lời'), 5000, 'không báo chưa có lời');
  const st = await lyrLog();
  ok(st[st.length - 1].includes('track_name=') && !st[st.length - 1].includes('artist_name='), 'không rõ nghệ sĩ thì chỉ tìm theo tên bài');
  ok(lyrBox().querySelector('[data-lyr="retry"]'), 'thiếu nút Tìm lại');
  await ctl('set', { lyrics_fail: true });
  try {
    lyrBox().querySelector('[data-lyr="retry"]').click();
    await until(() => lyrBox().textContent.includes('Không tải được lời'), 4000, 'không báo lỗi mạng');
  } finally { await ctl('set', { lyrics_fail: false }); }
  await ctl('set', { lyrics: [{ trackName: 'Chúng Ta Của Hiện Tại', artistName: 'x', plainLyrics: 'Câu một\nCâu hai' }] });
  lyrBox().querySelector('[data-lyr="retry"]').click();
  await until(() => lyrBox().querySelectorAll('.ln.plain').length === 2, 4000, 'không hiện lời không có mốc');
  ok(lyrBox().textContent.includes('chưa có mốc thời gian'));
  // trình phát đóng: chuyển bài không đi tìm lời; mở trình phát mới tìm
  w.closePlayer();
  await w.eval('dbDel')('lyrics', ids.A);                     // chưa có lời trên máy: nếu tìm là phải gọi mạng
  const n1 = (await lyrLog()).length;
  w.startQueue([ids.A], 0); await wait(400);
  eq((await lyrLog()).length, n1, 'trình phát đang đóng mà vẫn gửi yêu cầu tìm lời');
  w.startQueue([ids.C], 0); await wait(300);
  w.openPlayer();
  await until(() => lyrBox().querySelectorAll('.ln.plain').length === 2, 4000, 'mở trình phát không hiện lời của bài đang phát');
  // sửa tên bài: quên lời cũ, lần sau tìm lại theo tên mới
  ok(await dbGet('lyrics', ids.C));
  const pe = w.editTrack(ids.C); await submitForm({ title: 'Chúng Ta Của Hiện Tại (Live)' }); await pe;
  eq(await dbGet('lyrics', ids.C), undefined, 'còn lời của tên cũ');
  await until(() => lyrBox().textContent.includes('Chưa tìm thấy lời') || lyrBox().querySelector('.ln'), 4000, 'không tìm lại lời theo tên mới');
  w.toggleLyrics(false); w.document.querySelector('#audio').pause(); w.closePlayer();
});

test('[bảo mật] dòng trên Supabase trỏ tới file ngoài thư mục của tài khoản: bỏ qua, không tải', async () => {
  const r = await ctl('add_track', { email: C.email, row: { title: 'Bài lạ', sha256: 'evil1' }, audio: b64(F.mp3Frames(20)) });
  await ctl('update_track', { id: r.id, row: { audio_path: 'nguoi-khac/music/x.mp3', cover_path: '../../x.jpg' } });
  const before = (await fakeState()).log.length;
  await w.syncCloud({ quiet: true });
  ok(!S().byId.has(r.id), 'không được nhận bài trỏ ra ngoài thư mục của mình');
  const log = (await fakeState()).log.slice(before);
  ok(!log.some(l => l.includes('nguoi-khac') || l.includes('..')), 'không được gọi tới đường dẫn lạ: ' + log.join(' | '));
  await ctl('delete_track', { id: r.id });
});

test('[bảo mật] đăng xuất khỏi mọi thiết bị: máy khác mất phiên; lỗi mạng thì báo, không giả vờ đã xong', async () => {
  // "máy khác": một phiên đăng nhập riêng
  const other = await (await fetch(FAKE_CFG.url + '/auth/v1/token?grant_type=password', { method: 'POST',
    headers: { apikey: FAKE_CFG.publishableKey, 'Content-Type': 'application/json' }, body: JSON.stringify(C) })).json();
  const otherOk = async () => (await fetch(FAKE_CFG.url + '/rest/v1/tracks?select=id&limit=1',
    { headers: { apikey: FAKE_CFG.publishableKey, Authorization: 'Bearer ' + other.access_token } })).ok;
  ok(await otherOk(), 'máy khác phải đang đăng nhập');
  await ctl('set', { fail_all: true });
  try { const p = w.logout(true); await confirmNext(); await p; }
  finally { await ctl('set', { fail_all: false }); }
  ok(w.eval('Cloud.loggedIn'), 'lỗi mạng: không được đăng xuất nửa vời');
  ok(w.document.querySelector('#toast').textContent.includes('Chưa đăng xuất được'));
  ok(await otherOk(), 'máy khác vẫn còn phiên khi lệnh lỗi');
  const p = w.logout(true); await confirmNext(); await p;
  eq(w.eval('Cloud.loggedIn'), false);
  ok(!(await otherOk()), 'máy khác vẫn còn đăng nhập sau khi đăng xuất mọi thiết bị');
  const l2 = w.login(); await fillLogin(C.email, C.password); eq(await l2, true);
});

test('[cloud] đăng xuất: gỡ bài từ máy tính, giữ nhạc nhập bằng +', async () => {
  const p = w.logout();
  await confirmNext(); await p;
  eq(w.eval('Cloud.loggedIn'), false);
  eq(w.localStorage.getItem('gd_session'), null);
  eq(S().tracks.filter(t => t.cloud).length, 0, 'còn bài từ máy tính');
  eq(local().join(), localBefore.join(), 'nhạc nhập bằng + bị mất');
  const keys = await w.eval('dbKeys')('blobs');
  ok(keys.every(k => localBefore.includes(k)), 'còn file nhạc của bài từ máy tính');
  eq(S().artistImg.size, 0, 'còn danh sách ảnh nghệ sĩ');
  ok((await w.eval('dbKeys')('art')).every(k => !String(k).startsWith('ar:')), 'còn ảnh nghệ sĩ trên máy');
  eq(w.localStorage.getItem('gd_artists'), null);
  ok(!S().artIds.has('me:avatar') && (await w.eval('dbGet')('art', 'me:avatar')) === undefined, 'còn ảnh đại diện của tài khoản');
  eq(S().me.name, '', 'còn tên của tài khoản');
});

test('[cloud] không có lỗi JavaScript nào', () => {
  eq(appErrors.length, 0, appErrors.join('\n'));
});
