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

test('[cloud] phát bài chưa tải: tự tải về rồi phát, tải trước bài kế tiếp', async () => {
  const a = w.document.querySelector('#audio');
  w.startQueue([ids.A, ids.B], 0, { from: 'Test' });
  await until(() => S().have.has(ids.A), 4000, 'không tải bài A');
  const blob = await w.eval('dbGet')('blobs', ids.A);
  const got = new Uint8Array(await blob.arrayBuffer());
  ok(got.length === audioA.length && got.every((x, i) => x === audioA[i]), 'file tải về khác file trên Supabase');
  eq(blob.type, 'audio/mpeg');
  await until(() => !a.paused && w.eval('cur')().id === ids.A, 4000, 'không phát sau khi tải');
  await until(() => S().have.has(ids.B), 4000, 'không tải trước bài kế tiếp');
  ok(view().querySelector(`.row[data-id="${ids.A}"] .cl`).classList.contains('hidden'), 'dấu ☁ phải ẩn khi đã tải');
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
});

test('[cloud] không có lỗi JavaScript nào', () => {
  eq(appErrors.length, 0, appErrors.join('\n'));
});
