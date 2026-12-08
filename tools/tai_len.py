"""Tải nhạc (MP3 / M4A) và ảnh bìa từ music-library lên Supabase để app Giai Điệu đồng bộ về iPhone.

Quy trình:
    1. py tools/gan_anh_bia.py      # music\\  ->  music-library\\  (gắn ảnh bìa, tên bài, nghệ sĩ)
    2. py tools/tai_len.py          # music-library\\  ->  Supabase

Với mỗi file nhạc, script đọc tên bài / nghệ sĩ / album / thời lượng / ảnh bìa ngay trong file, rồi:
  - bài mới: tải file nhạc và ảnh bìa (thu nhỏ còn 600x600, JPEG) lên kho riêng tư, ghi một dòng vào bảng tracks;
  - bài đã có và file không đổi: bỏ qua (so bằng mã băm SHA-256, nên chạy lại bao nhiêu lần cũng được);
  - bài đã có nhưng file đã sửa (ví dụ gắn ảnh mới): tải bản mới lên một đường dẫn MỚI rồi cập nhật,
    giữ nguyên mã bài, xóa bản cũ (không ghi đè, để CDN của Supabase không trả về bản cũ);
  - bài có trên Supabase nhưng không có trong thư mục: chỉ báo lại (bạn có thể xóa nhạc trên máy sau khi tải lên);
    thêm --prune để xóa luôn trên Supabase (script sẽ hỏi lại trước khi xóa).
  - phân tích âm thanh (tools/phan_tich.py: nhịp, độ sôi động, độ sáng…) và thể loại (gan_anh_bia.py ghi vào file):
    lưu vào cột features / genre để app tự xếp bài vào các playlist theo tâm trạng, Radio, Mix hằng ngày.
    Bài đã tải lên từ trước mà chưa phân tích thì được phân tích bù (không tải lại file nhạc).
  - ảnh nghệ sĩ: với mỗi nghệ sĩ trong thư viện, tìm ảnh đại diện trên Deezer (chỉ gửi đi TÊN nghệ sĩ) và tải lên
    <mã tài khoản>/artists/… để app làm ảnh cho playlist của nghệ sĩ. Tắt bằng TRA_CUU=khong trong .env.
    Muốn tự chọn ảnh: đặt ảnh đặt tên đúng bằng tên nghệ sĩ vào thư mục nhạc, ví dụ "music\Kirara Magic.jpg";
    ảnh này luôn được dùng thay ảnh Deezer (đổi ảnh thì lần chạy sau tự thay trên Supabase).

Đăng nhập bằng TÀI KHOẢN CỦA BẠN (email + mật khẩu), không dùng khóa bí mật, nên script chỉ đọc / ghi được
nhạc của chính bạn. Email và mật khẩu đặt trong file .env (đã nằm trong .gitignore):
    SUPABASE_EMAIL=ban@example.com
    SUPABASE_PASSWORD=...           # bỏ trống thì script sẽ hỏi khi chạy

Cần thư viện:   py -m pip install mutagen pillow
Cách dùng:
    py tools/tai_len.py               # tải lên
    py tools/tai_len.py --dry-run     # chỉ xem sẽ làm gì, không thay đổi gì trên Supabase
    py tools/tai_len.py --prune       # xóa trên Supabase những bài không còn trong thư mục (hỏi lại trước khi xóa)
"""
import argparse, base64, getpass, hashlib, io, json, os, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request, uuid
from pathlib import Path

try:
    from mutagen.id3 import ID3, ID3NoHeaderError
    from mutagen.mp3 import MP3
    from mutagen.mp4 import MP4
    from PIL import Image
except ImportError:
    sys.exit('Thiếu thư viện. Cài bằng lệnh:  py -m pip install mutagen pillow')

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gan_anh_bia import is_fragmented, parse_name  # noqa: E402  (cùng cách đọc tên file "Nghệ sĩ - Tên bài")
import cau_hinh  # noqa: E402
from cau_hinh import ENV_FILE, library_dir, load_env, lookup_enabled  # noqa: E402,F401  (load_env: kiem_tra_supabase.py dùng)
import tra_cuu  # noqa: E402
import phan_tich  # noqa: E402

HERE = Path(__file__).resolve().parent.parent           # thư mục giai-dieu
CONFIG = HERE / 'supabase' / 'config.json'
MIME = {'.mp3': 'audio/mpeg', '.m4a': 'audio/mp4'}
MAX_FILE = 50 * 1024 * 1024                             # giới hạn mỗi file của gói Free (khớp supabase/setup.sql)
FREE_QUOTA = 1024 * 1024 * 1024                         # dung lượng kho của gói Free
COVER_SIZE = 600
Image.MAX_IMAGE_PIXELS = 40_000_000                     # ảnh lớn bất thường (ảnh "bom giải nén"): từ chối thay vì làm treo máy


class ApiError(Exception):
    def __init__(self, status, message, code=''):
        super().__init__(f'{status}: {message}')
        self.status, self.message, self.code = status, message, code


class Supabase:
    """Gọi REST API của Supabase bằng thư viện chuẩn (không cần cài supabase-py)."""

    def __init__(self, url, key, bucket):
        self.url, self.key, self.bucket = url.rstrip('/'), key, bucket
        self.token = self.refresh_token = None
        self.expires_at = 0
        self.uid = None
        self.writes = 0                                  # số lần ghi (để kiểm thử --dry-run)

    def _req(self, method, path, body=None, headers=None, auth=True):
        h = {'apikey': self.key}
        if auth:
            self._ensure_token()
            h['Authorization'] = f'Bearer {self.token}'
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
            h['Content-Type'] = 'application/json'
        h.update(headers or {})
        if method != 'GET' and auth:
            self.writes += 1
        req = urllib.request.Request(self.url + path, data=body, method=method, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                data = r.read()
        except urllib.error.HTTPError as e:
            raw = e.read().decode('utf-8', 'replace')
            try:
                j = json.loads(raw)
                msg = j.get('msg') or j.get('message') or j.get('error_description') or j.get('error') or raw
                code = str(j.get('code') or j.get('error_code') or j.get('statusCode') or '')
            except ValueError:
                msg, code = raw, ''
            raise ApiError(e.code, msg, code) from None
        except urllib.error.URLError as e:
            raise ApiError(0, f'không kết nối được tới Supabase ({e.reason})') from None
        return json.loads(data) if data[:1] in (b'{', b'[') else data

    # ---- đăng nhập ----
    def _set_session(self, s):
        self.token, self.refresh_token = s['access_token'], s['refresh_token']
        self.expires_at = time.time() + int(s.get('expires_in', 3600))
        self.uid = s['user']['id']

    def login(self, email, password):
        s = self._req('POST', '/auth/v1/token?grant_type=password', {'email': email, 'password': password}, auth=False)
        self._set_session(s)

    def _ensure_token(self):
        if self.refresh_token and time.time() > self.expires_at - 60:   # token sắp hết hạn: xin token mới
            s = self._req('POST', '/auth/v1/token?grant_type=refresh_token', {'refresh_token': self.refresh_token}, auth=False)
            self._set_session(s)

    # ---- bảng tracks ----
    has_mood = True      # False: Supabase chưa chạy lại setup.sql mới (chưa có cột genre / features)

    def list_tracks(self):
        rows, page = [], 1000
        cols = 'id,source_name,sha256,size,artist,audio_path,cover_path'
        while True:
            q = f'/rest/v1/tracks?select={cols}{",genre,features" if self.has_mood else ""}&order=created_at&limit={page}&offset={len(rows)}'
            try:
                batch = self._req('GET', q)
            except ApiError as e:
                if self.has_mood and (e.code in ('42703', 'PGRST204') or 'genre' in e.message or 'features' in e.message):
                    self.has_mood, rows = False, []     # chưa có cột mới: đọc như bản cũ, không phân tích
                    continue
                raise
            rows += batch
            if len(batch) < page:
                return rows

    def insert_track(self, row):
        return self._req('POST', '/rest/v1/tracks', row, {'Prefer': 'return=representation'})[0]

    def update_track(self, tid, row):
        self._req('PATCH', f'/rest/v1/tracks?id=eq.{tid}', row, {'Prefer': 'return=minimal'})

    def delete_track(self, tid):
        self._req('DELETE', f'/rest/v1/tracks?id=eq.{tid}', headers={'Prefer': 'return=minimal'})

    # ---- kho file ----
    def upload(self, path, data, mime):
        self._req('POST', f'/storage/v1/object/{self.bucket}/{urllib.parse.quote(path)}', data,
                  {'Content-Type': mime, 'x-upsert': 'true', 'cache-control': '31536000'})

    def list_objects(self, folder):
        """Tên các file trong một thư mục trên kho (chỉ thư mục của chính tài khoản)."""
        out, page = [], 1000
        while True:
            batch = self._req('POST', f'/storage/v1/object/list/{self.bucket}',
                              {'prefix': folder, 'limit': page, 'offset': len(out)})
            out += [o['name'] for o in batch if o.get('name')]
            if len(batch) < page:
                return out

    def remove(self, paths):
        paths = [p for p in paths if p]
        if paths:
            self._req('DELETE', f'/storage/v1/object/{self.bucket}', {'prefixes': paths})


def object_paths(uid, tid, ext, digest, has_cover):
    """Đường dẫn file nhạc / ảnh bìa trên kho, có kèm 12 ký tự đầu mã băm nội dung.
    Mỗi phiên bản file nằm ở một đường dẫn MỚI: không bao giờ ghi đè, vì CDN của Supabase (gói Free)
    có thể tiếp tục trả về bản cũ nếu ghi đè lên đường dẫn cũ."""
    v = digest[:12]
    return f'{uid}/music/{tid}-{v}{ext}', (f'{uid}/covers/{tid}-{v}.jpg' if has_cover else None)


def artist_object(uid, name, digest):
    """Đường dẫn ảnh nghệ sĩ: tên nghệ sĩ mã hóa base64url (tên có dấu, chữ Nhật… không hợp lệ trong đường dẫn kho)
    + mã băm ảnh (không ghi đè, như file nhạc). app.js giải mã lại để biết ảnh của ai."""
    b = base64.urlsafe_b64encode(name.encode('utf-8')).decode().rstrip('=')
    return f'{uid}/artists/{b}.{digest[:12]}.jpg'


def artist_from_object(fname):
    parts = fname.split('.')
    if len(parts) != 3 or parts[2] != 'jpg':
        return None
    try:
        return base64.urlsafe_b64decode(parts[0] + '=' * (-len(parts[0]) % 4)).decode('utf-8') or None
    except ValueError:
        return None


ARTIST_IMAGE_EXTS = ('.jpg', '.jpeg', '.png')


def local_artist_images(folders, artists):
    """Ảnh nghệ sĩ bạn tự đặt: file ảnh tên đúng bằng tên nghệ sĩ (không phân biệt hoa thường), ví dụ
    "Kirara Magic.jpg", nằm trong thư mục nhạc hoặc thư mục đã xử lý. Trả về {tên viết thường: đường dẫn}."""
    names = set()
    for a in artists:
        names.add(a.lower())
        names.update(p.lower() for p in tra_cuu.split_artists(a))
    found = {}
    for folder in folders:
        if not folder or not Path(folder).is_dir():
            continue
        for p in sorted(Path(folder).rglob('*')):
            k = unicodedata.normalize('NFC', p.stem).strip().lower()
            if p.is_file() and p.suffix.lower() in ARTIST_IMAGE_EXTS and k in names:
                found.setdefault(k, p)
    return found


def sync_artist_images(sb, artists, lookup, dry_run, local=None):
    """Bảo đảm mỗi nghệ sĩ trong thư viện có ảnh trên kho (nếu tìm được), xóa ảnh của nghệ sĩ không còn bài nào.
    local: ảnh bạn tự đặt (local_artist_images), luôn được ưu tiên hơn ảnh Deezer.
    artists: tên nghệ sĩ của từng bài, ví dụ 'Sān-Z & HOYO-MiX'. Tên ghép được tách thành từng người, TRỪ KHI chính
    tên ghép là một nghệ sĩ (ví dụ nhóm 'Earth, Wind & Fire'): app.js tách theo đúng quy tắc này.
    Trả về (đã thêm, không tìm thấy, lỗi, số chưa có ảnh khi chạy thử, ảnh tự đặt đã dùng)."""
    local = local or {}
    folder = f'{sb.uid}/artists/'
    existing = {}
    for f in sb.list_objects(folder):
        n = artist_from_object(f)
        if n:
            existing.setdefault(n.lower(), []).append(folder + f)
    keep, tried, added, missing, errors, pending, own = set(), {}, [], [], [], set(), []

    def ensure(name, report=True):
        k = name.lower()
        if k in local and k not in tried:
            tried[k] = True
            try:
                img = make_cover(local[k].read_bytes())
                path = artist_object(sb.uid, name, hashlib.sha256(img).hexdigest())
                if path not in existing.get(k, []):
                    if not dry_run:
                        sb.upload(path, img, 'image/jpeg')
                    own.append(f'{name}  ({local[k].name})')
                existing[k] = [path] + [x for x in existing.get(k, []) if x != path]
                keep.add(k)
                return True
            except (OSError, ValueError) as e:
                errors.append((name, f'không đọc được ảnh {local[k].name}: {e}'))
                tried.pop(k)
            except ApiError as e:
                errors.append((name, f'không tải lên được: {e}'))
                return False
        if k in existing:
            keep.add(k); return True
        if k in tried:
            return tried[k]
        tried[k] = False
        if dry_run or not lookup:
            if report:
                pending.add(name)
            return False
        try:
            url = lookup.artist_image(name)
            if url:
                img = make_cover(lookup.download_art(url))
                path = artist_object(sb.uid, name, hashlib.sha256(img).hexdigest())
                sb.upload(path, img, 'image/jpeg')
                existing[k] = [path]; keep.add(k); tried[k] = True
                added.append(name)
            elif report:
                missing.append(name)
        except tra_cuu.LookupFailed as e:
            if report:
                errors.append((name, str(e)))
        except ApiError as e:
            errors.append((name, f'không tải lên được: {e}'))
        return tried[k]

    for a in sorted(set(artists)):
        parts = tra_cuu.split_artists(a)
        if len(parts) > 1 and ensure(a, report=False):
            continue                                       # cả tên ghép là MỘT nghệ sĩ
        for p in parts:
            ensure(p)
    stale = [p for k, ps in existing.items() if k not in keep for p in ps]
    stale += [p for k, ps in existing.items() if k in keep for p in ps[1:]]   # ảnh cũ bị trùng
    if stale and not dry_run:
        sb.remove(stale)
    return added, sorted(set(missing)), errors, len(pending), own


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def read_track(path):
    """Đọc thông tin bài hát trong file. Trả về dict (title, artist, album, track_no, duration) và ảnh bìa (bytes | None)."""
    ext = path.suffix.lower()
    info = {'title': '', 'artist': '', 'album': '', 'track_no': 0, 'duration': 0.0, 'genre': ''}
    art = None
    first = lambda v: str(v[0]).strip() if v else ''
    if ext == '.mp3':
        info['duration'] = float(MP3(path).info.length or 0)
        try:
            t = ID3(path)
        except ID3NoHeaderError:
            t = {}
        info['title'] = first(t.get('TIT2'))
        info['artist'] = first(t.get('TPE1')) or first(t.get('TPE2'))
        info['album'] = first(t.get('TALB'))
        info['genre'] = first(t.get('TCON'))[:100]
        trck = first(t.get('TRCK')).split('/')[0]
        info['track_no'] = int(trck) if trck.isdigit() else 0
        apics = t.getall('APIC') if hasattr(t, 'getall') else []
        front = [a for a in apics if a.type == 3] or apics
        art = front[0].data if front else None
    else:
        f = MP4(path)
        info['duration'] = float(f.info.length or 0)
        t = f.tags or {}
        info['title'] = first(t.get('\xa9nam'))
        info['artist'] = first(t.get('\xa9ART')) or first(t.get('aART'))
        info['album'] = first(t.get('\xa9alb'))
        info['genre'] = first(t.get('\xa9gen'))[:100]
        trkn = t.get('trkn')
        info['track_no'] = int(trkn[0][0]) if trkn and trkn[0] and trkn[0][0] else 0
        art = bytes(t['covr'][0]) if t.get('covr') else None
    if not info['title']:                                # file không có thông tin: lấy từ tên file
        artist, title = parse_name(path.stem)
        info['title'] = title
        info['artist'] = info['artist'] or artist or ''
    return info, art


def make_cover(data):
    """Thu nhỏ ảnh bìa còn tối đa 600x600, lưu JPEG (nhẹ, iPhone hiển thị nhanh)."""
    img = Image.open(io.BytesIO(data))
    img.thumbnail((COVER_SIZE, COVER_SIZE), Image.LANCZOS)
    if img.mode != 'RGB':                                # PNG trong suốt, ảnh xám, …: đặt lên nền đen
        bg = Image.new('RGB', img.size, (0, 0, 0))
        rgba = img.convert('RGBA')
        bg.paste(rgba, mask=rgba.getchannel('A'))
        img = bg
    out = io.BytesIO()
    img.save(out, 'JPEG', quality=85, optimize=True, progressive=True)
    return out.getvalue()


def save_library_artists(env_file, artists):
    try:
        p = cau_hinh.library_file(env_file)
        p.parent.mkdir(exist_ok=True)
        p.write_text(json.dumps({'artists': artists}, ensure_ascii=False), encoding='utf-8')
    except OSError:
        pass


def mb(n):
    return f'{n / 1048576:.1f} MB'


def main(argv=None, lookup=None):
    """lookup: đối tượng tra_cuu.Lookup (để kiểm thử mà không cần internet)."""
    ap = argparse.ArgumentParser(description='Tải nhạc trong music-library lên Supabase.')
    ap.add_argument('--dir', type=Path, help='thư mục nhạc đã xử lý (mặc định: LIBRARY_DIR trong .env, hoặc giai-dieu/music-library)')
    ap.add_argument('--dry-run', action='store_true', help='chỉ xem sẽ làm gì, không thay đổi gì trên Supabase')
    ap.add_argument('--prune', action='store_true', help='xóa trên Supabase những bài không còn trong thư mục')
    ap.add_argument('--yes', action='store_true', help='không hỏi lại trước khi xóa (dùng với --prune)')
    ap.add_argument('--config', type=Path, default=CONFIG, help=argparse.SUPPRESS)
    ap.add_argument('--env-file', type=Path, default=ENV_FILE, help=argparse.SUPPRESS)
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')

    cfg = json.loads(args.config.read_text(encoding='utf-8'))
    env = {**load_env(args.env_file), **{k: v for k, v in os.environ.items() if k.startswith('SUPABASE_')}}
    folder = (args.dir or library_dir(args.env_file)).resolve()
    if not folder.is_dir():
        print(f'Không tìm thấy thư mục {folder}. Hãy chạy  py tools/gan_anh_bia.py  trước.')
        return 2

    problem = cau_hinh.supabase_problem(env.get('SUPABASE_URL') or cfg.get('url'), env.get('SUPABASE_KEY') or cfg.get('publishableKey'))
    if problem:                                          # kiểm tra TRƯỚC khi hỏi mật khẩu
        print(f'Không dùng cấu hình Supabase này: {problem}')
        return 2
    email = env.get('SUPABASE_EMAIL') or input('Email tài khoản Supabase: ').strip()
    password = env.get('SUPABASE_PASSWORD') or getpass.getpass('Mật khẩu: ')
    sb = Supabase(env.get('SUPABASE_URL') or cfg['url'], env.get('SUPABASE_KEY') or cfg['publishableKey'], cfg.get('bucket', 'library'))
    try:
        sb.login(email, password)
    except ApiError as e:
        if e.status in (400, 401):
            print(f'Đăng nhập thất bại: sai email hoặc mật khẩu, hoặc email chưa được xác nhận ({e.message}).')
        else:
            print(f'Lỗi khi đăng nhập Supabase: {e}')
        return 2
    try:
        remote = sb.list_tracks()
    except ApiError as e:
        if e.code in ('PGRST205', '42P01') or e.status == 404:
            print('Chưa có bảng "tracks". Hãy chạy file supabase/setup.sql trong SQL Editor của Supabase trước.')
        else:
            print(f'Lỗi khi đọc danh sách bài trên Supabase: {e}')
        return 2

    by_source = {r['source_name']: r for r in remote}
    artist_of = {r['source_name']: r.get('artist') or '' for r in remote}   # nghệ sĩ của mọi bài sau lần chạy này
    by_sha = {r['sha256']: r for r in remote}
    local = sorted(p for p in folder.rglob('*') if p.is_file() and p.suffix.lower() in MIME)

    added, updated, same, dup, too_big, no_cover, errors, dash = [], [], [], [], [], [], [], []
    analyzed, analyze_errors = [], []
    can_analyze = sb.has_mood and phan_tich.available()

    def features_of(path):
        """Đặc điểm âm thanh của bài. Không phân tích được (bài im lặng, quá ngắn, định dạng lạ): ghi nhớ
        {'v': phiên bản} để lần sau không thử lại, chỉ báo lỗi, vẫn tải nhạc bình thường. None: không phân tích."""
        if not can_analyze:
            return None
        try:
            f = phan_tich.analyze(path)
        except Exception as e:
            analyze_errors.append((src, f'{type(e).__name__}: {e}'))
            f = None
        if f:
            analyzed.append(src)
        return f or {'v': phan_tich.VERSION}

    sent = 0
    seen = set()
    for i, path in enumerate(local, 1):
        src = unicodedata.normalize('NFC', path.relative_to(folder).as_posix())
        seen.add(src)
        size = path.stat().st_size
        old = by_source.get(src)
        try:
            digest = sha256(path)
            ext = path.suffix.lower()
            if old and old['sha256'] == digest and old['audio_path'] == object_paths(sb.uid, old['id'], ext, digest, False)[0]:
                same.append(src)
                # Bài đã có: phân tích bù nếu chưa phân tích (hoặc phân tích bằng bản cũ), cập nhật thể loại nếu đổi.
                if sb.has_mood:
                    f, genre = old.get('features'), read_track(path)[0]['genre']
                    fresh = isinstance(f, dict) and f.get('v') == phan_tich.VERSION
                    if (not fresh and can_analyze) or (old.get('genre') or '') != genre:
                        if not fresh:
                            print(f'[{i}/{len(local)}] Phân tích: {src}', flush=True)
                        feats = f if fresh else features_of(path)
                        patch = {'genre': genre, **({'features': feats} if feats else {})}
                        if not args.dry_run:
                            sb.update_track(old['id'], patch)
                continue
            if not old and digest in by_sha:
                dup.append((src, by_sha[digest]['source_name'])); continue
            if path.suffix.lower() == '.m4a' and is_fragmented(path):
                dash.append(src); continue               # iPhone không phát được: phải đóng gói lại trước
            if size > MAX_FILE:
                too_big.append((src, size)); continue
            info, art = read_track(path)
            cover = None
            if art:
                try:
                    cover = make_cover(art)
                except Exception:
                    cover = None
            if not cover:
                no_cover.append(src)
            print(f'[{i}/{len(local)}] {"Cập nhật" if old else "Tải lên"}: {src} ({mb(size)})', flush=True)
            artist_of[src] = info['artist']
            if args.dry_run:
                (updated if old else added).append(src); continue

            tid = old['id'] if old else str(uuid.uuid4())
            audio_path, cover_path = object_paths(sb.uid, tid, ext, digest, bool(cover))
            # Gửi kèm mã bài (id) để dòng trong bảng khớp với đường dẫn file trên kho.
            row = {**info, 'id': tid, 'size': size, 'mime': MIME[ext], 'audio_path': audio_path,
                   'cover_path': cover_path, 'source_name': src, 'sha256': digest}
            if sb.has_mood:
                feats = features_of(path)
                if feats:
                    row['features'] = feats
            else:
                row.pop('genre')
            # Tải file trước, ghi vào bảng sau: app không bao giờ thấy một bài chưa có file.
            sb.upload(audio_path, path.read_bytes(), MIME[ext]); sent += size
            if cover:
                sb.upload(cover_path, cover, 'image/jpeg'); sent += len(cover)
            if old:
                sb.update_track(tid, row)
                stale = [p for p in (old['audio_path'], old['cover_path']) if p and p not in (audio_path, cover_path)]
                sb.remove(stale)
                updated.append(src)
            else:
                try:
                    sb.insert_track(row)
                except ApiError:
                    sb.remove([audio_path, cover_path])  # dọn file vừa tải lên
                    raise
                added.append(src)
            by_sha[digest] = {'source_name': src}        # để phát hiện file trùng ngay trong lần chạy này
        except ApiError as e:
            errors.append((src, str(e)))
        except Exception as e:                           # file hỏng, không đọc được, …
            errors.append((src, f'{type(e).__name__}: {e}'))

    gone = [r for r in remote if r['source_name'] not in seen]
    pruned = []
    do_prune = args.prune and not args.dry_run and bool(gone)
    if do_prune and not args.yes:
        # --prune xóa cả nhạc trên Supabase: hỏi lại, nhất là khi bạn đã xóa nhạc trên máy sau khi tải lên.
        print(f'\nSắp XÓA HẲN {len(gone)} bài trên Supabase (cả file nhạc) vì không có trong thư mục {folder}:')
        for r in gone[:10]:
            print(f'  - {r["source_name"]}')
        if len(gone) > 10:
            print(f'  … và {len(gone) - 10} bài khác')
        try:
            ans = input('Gõ  xoa  rồi Enter để xác nhận (chỉ Enter để KHÔNG xóa): ')
        except EOFError:
            ans = ''
        if tra_cuu.norm(ans) != 'xoa':
            print('Không xóa bài nào.')
            do_prune = False
    if do_prune:
        for r in gone:
            try:
                sb.remove([r['audio_path'], r['cover_path']])
                sb.delete_track(r['id'])
                pruned.append(r['source_name'])
                artist_of.pop(r['source_name'], None)
            except ApiError as e:
                errors.append((r['source_name'], f'không xóa được: {e}'))

    # Ảnh nghệ sĩ cho playlist nghệ sĩ trong app
    online = lookup_enabled(args.env_file)
    lookup = lookup or (tra_cuu.Lookup() if online else None)
    try:
        names = [a for a in artist_of.values() if a]
        own = local_artist_images([cau_hinh.music_dir(args.env_file), folder], names)
        art_added, art_missing, art_errors, art_pending, art_own = sync_artist_images(
            sb, names, lookup if online else None, args.dry_run, own)
    except ApiError as e:
        art_added, art_missing, art_errors, art_pending, art_own = [], [], [('(danh sách ảnh nghệ sĩ)', str(e))], 0, []
    if not args.dry_run:
        save_library_artists(args.env_file, list(artist_of.values()))

    used = sum(r.get('size') or 0 for r in remote if r['source_name'] not in pruned)
    used += sum(path.stat().st_size for path in local
                if unicodedata.normalize('NFC', path.relative_to(folder).as_posix()) in added)
    lines = ['', f'Thư mục: {folder}' + ('  (chạy thử, không thay đổi gì trên Supabase)' if args.dry_run else ''),
             f'Tải lên mới: {len(added)}  ·  Cập nhật: {len(updated)}  ·  Không đổi: {len(same)}  ·  Lỗi: {len(errors)}',
             f'Đã gửi {mb(sent)}. Nhạc trên Supabase khoảng {mb(used)} / {mb(FREE_QUOTA)} của gói Free.']
    if used > FREE_QUOTA * 0.8:
        lines.append('⚠ Sắp đầy dung lượng gói Free: nên tính tới việc chuyển kho nhạc sang Cloudflare R2.')

    def section(title, items, fmt=str):
        if items:
            lines.extend(['', f'{title} ({len(items)}):'] + [f'  - {fmt(x)}' for x in items])

    if analyzed:
        lines.extend(['', f'Đã phân tích âm thanh {len(analyzed)} bài' + (' (chạy thử: chưa lưu)' if args.dry_run else '') +
                      ' cho playlist theo tâm trạng, Radio, Mix hằng ngày trong app.'])
    if not sb.has_mood:
        lines.extend(['', '⚠ Supabase chưa có cột genre / features: chạy lại TOÀN BỘ supabase/setup.sql trong SQL Editor '
                      'rồi chạy lại file này để app tự xếp bài theo tâm trạng.'])
    elif not phan_tich.available():
        lines.extend(['', '⚠ Chưa phân tích âm thanh vì thiếu thư viện numpy. Cài bằng:  py -m pip install numpy av'])
    section('Không phân tích được (vẫn tải nhạc bình thường)', analyze_errors, lambda x: f'{x[0]}: {x[1]}')
    section('Bài không có ảnh bìa', no_cover)
    section('Trùng nội dung với bài đã có (bỏ qua)', dup, lambda x: f'{x[0]}  = {x[1]}')
    section('M4A dạng DASH, iPhone không phát được (bỏ qua). Chạy them_nhac.bat hoặc py tools/gan_anh_bia.py '
            'để đóng gói lại thành M4A thường rồi tải lên', dash)
    section('File lớn hơn 50 MB, gói Free không nhận (bỏ qua)', too_big, lambda x: f'{x[0]}  ({mb(x[1])})')
    section('Ảnh nghệ sĩ bạn tự đặt' + (' (sẽ tải lên)' if args.dry_run else ' (đã tải lên)'), art_own)
    section('Đã thêm ảnh nghệ sĩ (lấy từ Deezer)', art_added)
    section('Không tìm thấy ảnh nghệ sĩ (app sẽ dùng ảnh bìa các bài của họ)', art_missing)
    section('Không lấy được ảnh nghệ sĩ (mất mạng?), lần chạy sau sẽ thử lại', art_errors, lambda x: f'{x[0]}: {x[1]}')
    if art_pending:
        lines.extend(['', f'{art_pending} nghệ sĩ chưa có ảnh' + (' (chạy thật để tìm ảnh)' if args.dry_run else
                                                             ' (đã tắt tra cứu bằng TRA_CUU=khong)')])
    if pruned or (args.prune and args.dry_run):
        section('Đã xóa trên Supabase vì không còn trong thư mục' if not args.dry_run else 'Sẽ xóa trên Supabase (--prune)',
                pruned if not args.dry_run else [r['source_name'] for r in gone])
    elif gone:
        lines.extend(['', f'{len(gone)} bài có trên Supabase nhưng không có trong thư mục này. Không sao nếu bạn đã xóa nhạc '
                          'trên máy sau khi tải lên: bài vẫn nằm trên Supabase. Muốn xóa bài thì xóa ngay trong app.'])
        lines.extend(f'  - {r["source_name"]}' for r in gone[:5])
        if len(gone) > 5:
            lines.append(f'  … và {len(gone) - 5} bài khác')
    section('Lỗi', errors, lambda x: f'{x[0]}: {x[1]}')
    print('\n'.join(lines))
    return 1 if errors or dash else 0


if __name__ == '__main__':
    sys.exit(main())
