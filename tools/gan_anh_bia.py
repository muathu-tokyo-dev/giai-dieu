"""Chuẩn bị nhạc (MP3 / M4A) trước khi đưa vào Giai Điệu: tên bài, nghệ sĩ, album, ảnh bìa.

Với mỗi file MP3 / M4A trong thư mục nhạc:
  - Tên bài / nghệ sĩ lấy từ tên file dạng "Nghệ sĩ - Tên bài". Tên file chỉ có tên bài thì dùng nghệ sĩ có sẵn
    trong file; nếu file cũng không có, TỰ TRA trên iTunes (Apple) / Deezer theo tên bài. Chỉ gán khi chắc chắn;
    không chắc (nhiều bài trùng tên) thì liệt kê các lựa chọn trong báo cáo để bạn quyết định.
  - Ảnh bìa, theo thứ tự ưu tiên:
      1. ảnh cùng tên với bài (.jpg / .jpeg / .png) đặt cạnh file nhạc; tên lệch chút ký hiệu vẫn khớp,
         ví dụ "1% Battery Girl.m4a" và "1_ Battery Girl.jpg";
      2. ảnh dùng chung cho cả thư mục: cover.jpg / folder.jpg / album.jpg / front.jpg (tiện cho một album);
      3. ảnh có sẵn bên trong file nhạc;
      4. tự tải ảnh 1000x1000 từ iTunes / Deezer, LƯU THÀNH "<tên bài>.jpg" cạnh file nhạc để bạn xem / thay.
    Ảnh đặt tên đúng bằng tên nghệ sĩ (ví dụ "Kirara Magic.jpg") là ảnh cho playlist của nghệ sĩ đó (tai_len.py tải lên).
  - Kết quả tra cứu được ghi nhớ trong "tra-cuu.json" ở thư mục nhạc: lần sau không tra lại. Muốn sửa nghệ sĩ:
    đổi tên file thành "Nghệ sĩ - Tên bài" (luôn được ưu tiên), hoặc sửa trực tiếp trong tra-cuu.json.
  - M4A dạng phát trực tuyến (DASH, thường gặp khi tải từ YouTube / Google) được đóng gói lại thành M4A thường
    vì iPhone (Safari) không phát được dạng DASH. Dữ liệu âm thanh giữ nguyên, không giảm chất lượng.
  - Bản đã sửa ghi sang thư mục kết quả, giữ nguyên cấu trúc thư mục con. File nhạc gốc KHÔNG bị sửa
    (chỉ có thể THÊM ảnh bìa tải về và file tra-cuu.json vào thư mục nhạc).
Cuối cùng in báo cáo và lưu vào bao-cao.txt trong thư mục kết quả.

Thư mục nhạc / kết quả mặc định: giai-dieu\\music và giai-dieu\\music-library; đổi bằng MUSIC_DIR / LIBRARY_DIR
trong file .env. Tắt tra cứu trên mạng: TRA_CUU=khong trong .env, hoặc thêm --khong-tra-cuu.

Cần thư viện:   py -m pip install mutagen av     (av = PyAV, chỉ cần khi có file M4A dạng DASH)
Cách dùng (từ thư mục giai-dieu):
    py tools/gan_anh_bia.py
    py tools/gan_anh_bia.py --input D:\\Nhac --output D:\\Nhac-da-xu-ly
    py tools/gan_anh_bia.py --dry-run          # chỉ báo cáo, không ghi file nào
"""
import argparse, json, os, re, shutil, struct, sys, unicodedata
from pathlib import Path

try:
    from mutagen.id3 import ID3, ID3NoHeaderError, TIT2, TPE1, TALB, TCON, APIC
    from mutagen.mp4 import MP4, MP4Cover
except ImportError:
    sys.exit('Thiếu thư viện mutagen. Cài bằng lệnh:  py -m pip install mutagen')

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cau_hinh, tra_cuu  # noqa: E402

MUSIC_EXTS = ('.mp3', '.m4a')
IMAGE_EXTS = ('.jpg', '.jpeg', '.png')                 # thứ tự ưu tiên khi có nhiều ảnh cùng tên
FOLDER_COVERS = ('cover', 'folder', 'album', 'front')  # ảnh dùng chung cho cả thư mục
OTHER_AUDIO = {'.aac', '.wav', '.flac', '.aif', '.aiff', '.ogg', '.opus', '.wma'}
BIG_IMAGE = 1024 * 1024                                # ảnh lớn hơn 1 MB làm file nặng và tốn bộ nhớ iPhone
CACHE_NAME = 'tra-cuu.json'

# Giống cách app Giai Điệu đọc tên file (lib.js): bỏ số thứ tự bài ở đầu ("01 ", "3. ", "12 - "),
# nhưng không bỏ số thuộc tên nghệ sĩ ("50 Cent - …", "1975 - …").
TRACK_NO = re.compile(r'^(\d{1,3}\s*[.\-)]\s*|0\d\s+)')
SEP = re.compile(r'^(.+?)\s+[-–—]\s+(.+)$')            # chấp nhận cả gạch ngang dài "–", "—"


def nfc(s):
    return unicodedata.normalize('NFC', s)


def key(s):
    """Khóa so khớp chính xác: không phân biệt hoa thường, cùng một kiểu mã hóa dấu tiếng Việt."""
    return nfc(s).casefold()


def loose_key(s):
    """Khóa so khớp lỏng: bỏ mọi ký hiệu (% _ . ( ) …), chỉ giữ chữ và số.
    Trình duyệt / Windows hay đổi ký hiệu khi lưu file, ví dụ '%' thành '_'."""
    return ' '.join(re.sub(r'[\W_]+', ' ', key(s)).split())


def parse_name(stem):
    """'01 - Sơn Tùng M-TP - Lạc Trôi' -> ('Sơn Tùng M-TP', 'Lạc Trôi'). Không đúng dạng -> (None, tên)."""
    base = nfc(stem).replace('_', ' ').strip()
    base = TRACK_NO.sub('', base).strip() or base
    m = SEP.match(base)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    return None, base


def image_mime(data):
    if data[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    return None


def read_existing(path):
    """Thông tin có sẵn trong file: {'title', 'artist', 'album', 'genre', 'art': có ảnh bìa bên trong không}."""
    first = lambda v: str(v[0]).strip() if v else ''
    if path.suffix.lower() == '.m4a':
        t = MP4(path).tags or {}
        return {'title': first(t.get('\xa9nam')), 'artist': first(t.get('\xa9ART')) or first(t.get('aART')),
                'album': first(t.get('\xa9alb')), 'genre': first(t.get('\xa9gen')), 'art': bool(t.get('covr'))}
    try:
        t = ID3(path)
    except ID3NoHeaderError:
        return {'title': '', 'artist': '', 'album': '', 'genre': '', 'art': False}
    return {'title': first(t.get('TIT2')), 'artist': first(t.get('TPE1')) or first(t.get('TPE2')),
            'album': first(t.get('TALB')), 'genre': first(t.get('TCON')), 'art': bool(t.getall('APIC'))}


def tag_mp3(path, artist, title, keep_existing, img_data, img_mime, album=None, genre=None):
    try:
        tags = ID3(path)
    except ID3NoHeaderError:
        tags = ID3()
    if not (keep_existing and tags.get('TIT2')):
        tags.setall('TIT2', [TIT2(encoding=3, text=title)])
    if artist:
        tags.setall('TPE1', [TPE1(encoding=3, text=artist)])
    if album and not tags.get('TALB'):
        tags.setall('TALB', [TALB(encoding=3, text=album)])
    if genre and not tags.get('TCON'):
        tags.setall('TCON', [TCON(encoding=3, text=genre)])
    if img_data:
        tags.delall('APIC')
        tags.add(APIC(encoding=3, mime=img_mime, type=3, desc='Cover', data=img_data))
    # ID3 v2.3: tương thích rộng nhất (iPhone, Windows Explorer, app Giai Điệu).
    tags.save(path, v2_version=3)


def tag_m4a(path, artist, title, keep_existing, img_data, img_mime, album=None, genre=None):
    f = MP4(path)
    if f.tags is None:
        f.add_tags()
    t = f.tags
    if not (keep_existing and t.get('\xa9nam')):
        t['\xa9nam'] = [title]
    if artist:
        t['\xa9ART'] = [artist]
    if album and not t.get('\xa9alb'):
        t['\xa9alb'] = [album]
    if genre and not t.get('\xa9gen'):
        t['\xa9gen'] = [genre]
    if img_data:
        fmt = MP4Cover.FORMAT_PNG if img_mime == 'image/png' else MP4Cover.FORMAT_JPEG
        t['covr'] = [MP4Cover(img_data, imageformat=fmt)]
    f.save()


def mp4_layout(path):
    """(nhãn chính trong ftyp, tập tên các khối cấp cao nhất) của file MP4 / M4A. Chỉ đọc phần đầu mỗi khối."""
    brand, names = '', set()
    with open(path, 'rb') as f:
        size, pos = os.fstat(f.fileno()).st_size, 0
        while pos + 8 <= size and len(names) < 1000:
            f.seek(pos)
            h = f.read(16)
            n, t = struct.unpack('>I4s', h[:8])
            t = t.decode('latin1')
            if n == 1 and len(h) >= 16:
                n = struct.unpack('>Q', h[8:16])[0]
            elif n == 0:
                n = size - pos
            if pos == 0 and t == 'ftyp':
                brand = h[8:12].decode('latin1').strip()
            names.add(t)
            if n < 8:
                break
            pos += n
    return brand, names


def is_fragmented(path):
    """M4A dạng DASH / phát trực tuyến (có các khối 'moof'): Safari trên iPhone thường không phát được."""
    brand, names = mp4_layout(path)
    return brand == 'dash' or 'moof' in names


def remux_m4a(src, dst):
    """Đóng gói lại M4A dạng DASH thành M4A thường. Chép nguyên các gói âm thanh, KHÔNG mã hóa lại."""
    try:
        import av
    except ImportError:
        raise RuntimeError('file M4A dạng DASH (tải từ YouTube / Google), cần thư viện PyAV để chuyển sang '
                           'M4A thường cho iPhone phát được. Cài bằng lệnh:  py -m pip install av') from None
    with av.open(str(src)) as i, av.open(str(dst), 'w', format='ipod', options={'movflags': 'faststart'}) as o:
        s_in = i.streams.audio[0]
        s_out = o.add_stream_from_template(s_in)
        for pkt in i.demux(s_in):
            if pkt.dts is None:                          # gói rỗng báo hết luồng
                continue
            pkt.stream = s_out
            o.mux(pkt)
    old = MP4(src).tags                                  # giữ lại thông tin bài có sẵn trong file gốc
    if old:
        f = MP4(dst)
        if f.tags is None:
            f.add_tags()
        for k, v in old.items():
            f.tags[k] = v
        f.save()


def scan(src):
    """Tìm file nhạc và ảnh. Trả về (nhạc, ảnh theo khóa chính xác, ảnh theo khóa lỏng, ảnh chung theo thư mục,
    số file nhạc định dạng khác)."""
    music, exact, loose, folder, other = [], {}, {}, {}, 0
    for p in sorted(src.rglob('*')):
        if not p.is_file():
            continue
        ext = p.suffix.lower()
        if ext in MUSIC_EXTS:
            music.append(p)
        elif ext in IMAGE_EXTS:
            if key(p.stem) in FOLDER_COVERS:
                folder.setdefault(p.parent, []).append(p)
                continue
            exact.setdefault((p.parent, key(p.stem)), []).append(p)
            loose.setdefault((p.parent, loose_key(p.stem)), []).append(p)
        elif ext in OTHER_AUDIO:
            other += 1
    order = lambda p: (FOLDER_COVERS.index(key(p.stem)), IMAGE_EXTS.index(p.suffix.lower()))
    folder = {d: sorted(ps, key=order) for d, ps in folder.items()}
    return music, exact, loose, folder, other


def find_images(song, exact, loose, music):
    """Ảnh khớp chính xác trước; nếu không có thì khớp lỏng, nhưng chỉ khi không bài nào khác cũng khớp lỏng."""
    order = lambda p: IMAGE_EXTS.index(p.suffix.lower())
    cands = exact.get((song.parent, key(song.stem)))
    if cands:
        return sorted(cands, key=order)
    lk = loose_key(song.stem)
    cands = loose.get((song.parent, lk))
    if cands and sum(1 for m in music if m.parent == song.parent and loose_key(m.stem) == lk) == 1:
        return sorted(cands, key=order)
    return []


def load_cache(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def main(argv=None, lookup=None):
    """lookup: đối tượng tra_cuu.Lookup (để kiểm thử mà không cần internet)."""
    ap = argparse.ArgumentParser(description='Chuẩn bị nhạc MP3 / M4A: tên bài, nghệ sĩ, ảnh bìa.')
    ap.add_argument('--input', type=Path, help='thư mục nhạc gốc (mặc định: MUSIC_DIR trong .env, hoặc giai-dieu\\music)')
    ap.add_argument('--output', type=Path, help='thư mục kết quả (mặc định: LIBRARY_DIR trong .env, hoặc giai-dieu\\music-library)')
    ap.add_argument('--dry-run', action='store_true', help='chỉ báo cáo, không ghi file')
    ap.add_argument('--khong-tra-cuu', action='store_true', help='không tự tra nghệ sĩ / ảnh bìa trên mạng')
    ap.add_argument('--env-file', type=Path, default=cau_hinh.ENV_FILE, help=argparse.SUPPRESS)
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')

    src = (args.input or cau_hinh.music_dir(args.env_file)).resolve()
    dst = (args.output or cau_hinh.library_dir(args.env_file)).resolve()
    if not src.is_dir():
        sys.exit(f'Không tìm thấy thư mục nhạc: {src}\n(Đổi thư mục bằng MUSIC_DIR trong file .env)')
    if dst == src or src in dst.parents or dst in src.parents:
        sys.exit('Thư mục kết quả phải nằm ngoài thư mục nhạc gốc (và ngược lại).')
    online = not args.khong_tra_cuu and cau_hinh.lookup_enabled(args.env_file)
    lookup = lookup or (tra_cuu.Lookup() if online else None)
    cache_path = src / CACHE_NAME
    cache = load_cache(cache_path)
    cache_dirty = False

    music, exact, loose, folder, other_audio = scan(src)
    done, no_art, no_artist, bad_img, big_img, errors, remuxed = [], [], [], [], [], [], []
    found, ambiguous, not_found, art_saved, lookup_errors = [], [], [], [], []
    used_images = set()
    artist_keys = set()                                  # ảnh tên đúng bằng tên nghệ sĩ = ảnh nghệ sĩ (tai_len.py dùng)

    # ---- Bước 1: đọc thông tin, tìm ảnh, tra cứu (chưa ghi file nào) ----
    plan = []
    for i, song in enumerate(music, 1):
        rel = song.relative_to(src)
        relkey = nfc(rel.as_posix())
        artist, title = parse_name(song.stem)
        try:
            existing = read_existing(song)
        except Exception:
            existing = {'title': '', 'artist': '', 'album': '', 'genre': '', 'art': False}   # file hỏng: bước gắn thẻ sẽ báo lỗi

        # ảnh bìa: ảnh cùng tên > ảnh chung của thư mục > ảnh có sẵn trong file > tải từ mạng (bước 3)
        img_data = img_mime = None
        cands = find_images(song, exact, loose, music) or folder.get(song.parent, [])
        if cands:
            img = cands[0]
            used_images.update(cands)
            img_data = img.read_bytes()
            img_mime = image_mime(img_data)
            if not img_mime:
                bad_img.append(img.relative_to(src))
                img_data = None
            elif len(img_data) > BIG_IMAGE:
                big_img.append((img.relative_to(src), len(img_data)))

        # nghệ sĩ: tên file > thông tin trong file > tra cứu (ghi nhớ trong tra-cuu.json)
        known_artist = artist or existing['artist']
        has_art = bool(img_data) or existing['art']
        hit = None
        # Tra cứu cả khi chỉ thiếu thể loại (dùng cho playlist theo tâm trạng trong app).
        if not known_artist or not has_art or not existing['genre']:
            query = {'title': title, 'artist': known_artist or ''}
            hit = cache.get(relkey)
            if hit and hit.get('query') != query:
                hit = None                               # tên file / nghệ sĩ đã đổi: kết quả cũ không còn đúng
            if hit and hit.get('status') == 'ambiguous' and 'choices' not in hit and online:
                hit = None                               # ghi nhớ từ bản cũ, thiếu danh sách lựa chọn: tra lại
            if hit and hit.get('status') == 'ok' and 'genre' not in hit and online:
                # ghi nhớ từ bản cũ, chưa có thể loại: tra lại, chỉ lấy thể loại nếu vẫn ra đúng nghệ sĩ đó
                try:
                    print(f'[{i}/{len(music)}] Tra thể loại: {title}', flush=True)
                    new = lookup.find(title, known_artist or None)
                    same = new.get('status') == 'ok' and tra_cuu.artist_key(new.get('artist', '')) == tra_cuu.artist_key(hit.get('artist', ''))
                    hit = {**hit, 'genre': new.get('genre', '') if same else ''}
                    cache[relkey] = hit; cache_dirty = True
                except tra_cuu.LookupFailed as e:
                    lookup_errors.append((rel, str(e)))
            if not hit and online:
                try:
                    print(f'[{i}/{len(music)}] Tra cứu: {title}' + (f' ({known_artist})' if known_artist else ''), flush=True)
                    hit = {'query': query, **lookup.find(title, known_artist or None)}
                    cache[relkey] = hit; cache_dirty = True
                except tra_cuu.LookupFailed as e:
                    lookup_errors.append((rel, str(e)))
        plan.append({'song': song, 'rel': rel, 'relkey': relkey, 'artist': artist, 'title': title, 'existing': existing,
                     'img_data': img_data, 'img_mime': img_mime, 'has_art': has_art, 'known': known_artist, 'hit': hit})

    # ---- Bước 2: bài "không chắc" -> dùng ngữ cảnh thư mục ----
    # Nếu phần lớn các bài trong CÙNG thư mục thuộc một nghệ sĩ (ví dụ một album / một nhóm), và trong các
    # lựa chọn của bài không chắc có đúng một lựa chọn của nghệ sĩ đó, thì chọn lựa chọn đó.
    by_dir = {}
    library_sets = [tra_cuu.artist_names(a) for a in cau_hinh.library_artists(args.env_file)]
    for p in plan:
        h = p['hit']
        name = p['known'] or (h.get('artist') if h and h.get('status') == 'ok' else '')
        if name:
            by_dir.setdefault(p['song'].parent, []).append(tra_cuu.artist_names(name))
    for p in plan:
        h = p['hit']
        if p['known'] or not h or h.get('status') != 'ambiguous':
            continue
        # 1) các bài cùng thư mục; 2) nếu không đủ: nghệ sĩ trong thư viện trên Supabase (bạn đã xóa nhạc cũ trên máy)
        for how, sets, share in (('thư mục', by_dir.get(p['song'].parent, []), 0.5), ('thư viện', library_sets, 0)):
            counts = {}
            for names in sets:
                for n in names:
                    counts[n] = counts.get(n, 0) + 1
            dominant = {n for n, c in counts.items() if c >= 3 and c >= share * len(sets)}
            picks = [c for c in h.get('choices', []) if tra_cuu.artist_names(c['artist']) & dominant]
            if dominant and len({tra_cuu.norm(c['artist']) for c in picks}) == 1:
                c = picks[0]
                p['hit'] = {'query': h['query'], 'status': 'ok', 'artist': c['artist'], 'album': c.get('album', ''),
                            'art': c.get('art'), 'src': c.get('src', '?'), 'matched': c.get('title', ''), 'how': how,
                            'genre': c.get('genre', ''),
                            'choices': h.get('choices', [])}
                cache[p['relkey']] = p['hit']; cache_dirty = True
                break

    # ---- Bước 3: gắn thẻ, tải ảnh bìa còn thiếu, ghi file kết quả ----
    for p in plan:
        song, rel, artist, title, existing = p['song'], p['rel'], p['artist'], p['title'], p['existing']
        img_data, img_mime, has_art, hit, album, genre = p['img_data'], p['img_mime'], p['has_art'], p['hit'], None, None
        if hit and hit.get('status') == 'ok':
            if not p['known'] and hit.get('artist'):
                artist = hit['artist']
                how = {'thư mục': 'đoán theo các bài cùng thư mục', 'thư viện': 'đoán theo nghệ sĩ trong thư viện của bạn'}.get(
                    hit.get('how'), f"nguồn: {hit.get('src', '?')}")
                found.append((rel, f"{hit['artist']} ({how})"))
            if not existing['album'] and hit.get('album'):
                album = hit['album']
            if not existing['genre'] and hit.get('genre'):
                genre = hit['genre']
            if not has_art and hit.get('art') and lookup and not args.dry_run:
                try:
                    data = lookup.download_art(hit['art'])
                    ext = '.png' if image_mime(data) == 'image/png' else '.jpg'
                    saved = song.with_suffix(ext)        # lưu cạnh file nhạc, cùng tên với bài
                    if not saved.exists():
                        saved.write_bytes(data)
                        art_saved.append(saved.relative_to(src))
                        used_images.add(saved)
                    img_data, img_mime, has_art = data, image_mime(data), True
                except tra_cuu.LookupFailed as e:
                    lookup_errors.append((rel, f'tải ảnh bìa: {e}'))
        elif hit and hit.get('status') == 'ambiguous' and not p['known']:
            ambiguous.append((rel, hit.get('options', [])))
        elif hit and hit.get('status') == 'none' and not p['known']:
            not_found.append(rel)

        try:
            dash = song.suffix.lower() == '.m4a' and is_fragmented(song)
        except (OSError, struct.error):
            dash = False                                 # file hỏng: để bước gắn thẻ báo lỗi
        if not args.dry_run:
            out = dst / rel
            tmp = out.with_name(out.name + '.tmp')
            try:
                out.parent.mkdir(parents=True, exist_ok=True)
                if dash:
                    remux_m4a(song, tmp)                 # DASH -> M4A thường, ghi thẳng ra bản sao
                else:
                    shutil.copy2(song, tmp)              # chỉ sửa bản sao, không đụng file gốc
                tagger = tag_m4a if song.suffix.lower() == '.m4a' else tag_mp3
                # Tên file không ghi nghệ sĩ thì giữ tên bài có sẵn trong file (nếu có).
                tagger(tmp, artist, title, not parse_name(song.stem)[0], img_data, img_mime, album, genre)
                os.replace(tmp, out)
            except Exception as e:                       # file hỏng, thẻ lỗi, ổ đĩa đầy, …
                errors.append((rel, str(e).strip() or 'không đọc được thông tin trong file, file có thể bị hỏng'))
                tmp.unlink(missing_ok=True)
                continue
        if dash:
            remuxed.append(rel)
        done.append(rel)
        for n in [artist or existing['artist']] + tra_cuu.split_artists(artist or existing['artist'] or ''):
            if n:
                artist_keys.add(key(n))
        if not (artist or existing['artist']):
            no_artist.append(rel)
        if not has_art:
            no_art.append(rel)

    if cache_dirty and not args.dry_run:
        cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=1, sort_keys=True), encoding='utf-8')

    folder_imgs = {p for ps in folder.values() for p in ps}
    unused, artist_imgs = [], []
    for ps in exact.values():
        for p in ps:
            if p not in used_images and p not in folder_imgs:
                (artist_imgs if key(p.stem) in artist_keys else unused).append(p.relative_to(src))
    unused.sort(); artist_imgs.sort()

    lines = [f'Thư mục nhạc: {src}', f'Thư mục kết quả: {dst}' + ('  (chạy thử, không ghi file)' if args.dry_run else ''), '',
             f'Đã xử lý {len(done)}/{len(music)} file nhạc (MP3, M4A), {len(done) - len(no_art)} bài có ảnh bìa.']
    if other_audio:
        lines.append(f'Bỏ qua {other_audio} file nhạc định dạng khác (FLAC, WAV, …): script chỉ xử lý MP3 và M4A.')
    if not online:
        lines.append('Không tra cứu trên mạng (đã tắt). Chỉ dùng kết quả đã ghi nhớ trong tra-cuu.json.')

    def section(title, items, fmt=str):
        if items:
            lines.extend(['', f'{title} ({len(items)}):'] + [f'  - {fmt(x)}' for x in items])

    section('Đã tự tìm nghệ sĩ (sai thì đổi tên file thành "Nghệ sĩ - Tên bài" rồi chạy lại)', found,
            lambda x: f'{x[0]}  →  {x[1]}')
    section('Đã tải ảnh bìa về thư mục nhạc (muốn thay thì ghi đè file ảnh này)', art_saved)
    section('Không chắc nghệ sĩ, CHƯA gán (nhiều bài trùng tên). Đổi tên file thành "Nghệ sĩ - Tên bài" để chọn',
            ambiguous, lambda x: f'{x[0]}: ' + ' | '.join(x[1]))
    section('Không tìm thấy trên iTunes / Deezer (đổi tên file thành "Nghệ sĩ - Tên bài" để tự ghi)', not_found)
    section('Không tra cứu được (mất mạng?), lần chạy sau sẽ thử lại', lookup_errors, lambda x: f'{x[0]}: {x[1]}')
    section('M4A dạng DASH đã đóng gói lại thành M4A thường để iPhone phát được (giữ nguyên chất lượng)', remuxed)
    section('Bài thiếu ảnh bìa', no_art)
    section('Bài chưa có nghệ sĩ', no_artist)
    section('Ảnh hỏng hoặc không phải JPG/PNG thật (đã bỏ qua)', bad_img)
    section('Ảnh lớn hơn 1 MB (nên thu nhỏ còn khoảng 600x600 cho nhẹ)', big_img, lambda x: f'{x[0]}  ({x[1] / 1048576:.1f} MB)')
    section('Ảnh nghệ sĩ (tai_len.py dùng làm ảnh playlist nghệ sĩ, thay ảnh trên Deezer)', artist_imgs)
    section('Ảnh không khớp tên bài nào (có thể gõ sai tên?)', unused)
    section('Lỗi, KHÔNG tạo được file kết quả', errors, lambda x: f'{x[0]}: {x[1]}')
    if not music:
        lines.append('Không tìm thấy file MP3 hoặc M4A nào.')

    report = '\n'.join(lines)
    print(report)
    if not args.dry_run and music:
        dst.mkdir(parents=True, exist_ok=True)
        (dst / 'bao-cao.txt').write_text(report + '\n', encoding='utf-8-sig')
        print(f'\nĐã lưu báo cáo vào {dst / "bao-cao.txt"}')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
