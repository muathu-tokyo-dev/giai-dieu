"""Gắn ảnh bìa và tên bài / nghệ sĩ cho file MP3 và M4A, chuẩn bị nhạc trước khi đưa vào Giai Điệu.

Với mỗi file MP3 / M4A trong thư mục nhạc:
  - tìm ảnh cùng tên (.jpg, .jpeg hoặc .png) nằm cùng thư mục, rồi gắn làm ảnh bìa
    (MP3: khung ID3 APIC; M4A: thẻ "covr"). Tên ảnh khác chút ít về ký hiệu vẫn khớp,
    ví dụ "1% Battery Girl.m4a" và "1_ Battery Girl.jpg";
  - lấy nghệ sĩ và tên bài từ tên file dạng "Nghệ sĩ - Tên bài". Nếu tên file không đúng dạng
    thì giữ tên bài / nghệ sĩ đã có sẵn trong file (nếu có), và báo lại;
  - M4A dạng phát trực tuyến (DASH, thường gặp khi tải từ YouTube / Google) được đóng gói lại thành
    M4A thường vì iPhone (Safari) không phát được dạng DASH. Dữ liệu âm thanh giữ nguyên, không giảm chất lượng;
  - ghi bản đã sửa sang thư mục kết quả, giữ nguyên cấu trúc thư mục con. File gốc không bị sửa.
Các thông tin khác đã có sẵn trong file (album, năm, thể loại, …) được giữ nguyên.
Cuối cùng in báo cáo và lưu vào bao-cao.txt trong thư mục kết quả.

Cần thư viện:   py -m pip install mutagen av     (av = PyAV, chỉ cần khi có file M4A dạng DASH)
Cách dùng (từ thư mục giai-dieu):
    py tools/gan_anh_bia.py                    # đọc music\\, ghi ra music-library\\
    py tools/gan_anh_bia.py --input D:\\Nhac --output D:\\Nhac-da-gan-anh
    py tools/gan_anh_bia.py --dry-run          # chỉ báo cáo, không ghi file nào
"""
import argparse, os, re, shutil, struct, sys, unicodedata
from pathlib import Path

try:
    from mutagen.id3 import ID3, ID3NoHeaderError, TIT2, TPE1, APIC
    from mutagen.mp4 import MP4, MP4Cover
except ImportError:
    sys.exit('Thiếu thư viện mutagen. Cài bằng lệnh:  py -m pip install mutagen')

HERE = Path(__file__).resolve().parent.parent          # thư mục giai-dieu
DEFAULT_IN = HERE / 'music'                            # cả hai thư mục đều nằm trong .gitignore
DEFAULT_OUT = HERE / 'music-library'
MUSIC_EXTS = ('.mp3', '.m4a')
IMAGE_EXTS = ('.jpg', '.jpeg', '.png')                 # thứ tự ưu tiên khi có nhiều ảnh cùng tên
OTHER_AUDIO = {'.aac', '.wav', '.flac', '.aif', '.aiff', '.ogg', '.opus', '.wma'}
BIG_IMAGE = 1024 * 1024                                # ảnh lớn hơn 1 MB làm file nặng và tốn bộ nhớ iPhone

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


def tag_mp3(path, artist, title, keep_existing, img_data, img_mime):
    try:
        tags = ID3(path)
    except ID3NoHeaderError:
        tags = ID3()
    if not (keep_existing and tags.get('TIT2')):
        tags.setall('TIT2', [TIT2(encoding=3, text=title)])
    if artist:
        tags.setall('TPE1', [TPE1(encoding=3, text=artist)])
    if img_data:
        tags.delall('APIC')
        tags.add(APIC(encoding=3, mime=img_mime, type=3, desc='Cover', data=img_data))
    # ID3 v2.3: tương thích rộng nhất (iPhone, Windows Explorer, app Giai Điệu).
    tags.save(path, v2_version=3)


def tag_m4a(path, artist, title, keep_existing, img_data, img_mime):
    f = MP4(path)
    if f.tags is None:
        f.add_tags()
    t = f.tags
    if not (keep_existing and t.get('\xa9nam')):
        t['\xa9nam'] = [title]
    if artist:
        t['\xa9ART'] = [artist]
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
    """Tìm file nhạc và ảnh. Trả về (danh sách nhạc, ảnh theo khóa chính xác, ảnh theo khóa lỏng, số file nhạc khác)."""
    music, exact, loose, other = [], {}, {}, 0
    for p in sorted(src.rglob('*')):
        if not p.is_file():
            continue
        ext = p.suffix.lower()
        if ext in MUSIC_EXTS:
            music.append(p)
        elif ext in IMAGE_EXTS:
            exact.setdefault((p.parent, key(p.stem)), []).append(p)
            loose.setdefault((p.parent, loose_key(p.stem)), []).append(p)
        elif ext in OTHER_AUDIO:
            other += 1
    return music, exact, loose, other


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


def main(argv=None):
    ap = argparse.ArgumentParser(description='Gắn ảnh bìa và tên bài cho file MP3 / M4A.')
    ap.add_argument('--input', type=Path, default=DEFAULT_IN, help=f'thư mục nhạc gốc (mặc định {DEFAULT_IN})')
    ap.add_argument('--output', type=Path, default=DEFAULT_OUT, help=f'thư mục kết quả (mặc định {DEFAULT_OUT})')
    ap.add_argument('--dry-run', action='store_true', help='chỉ báo cáo, không ghi file')
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')

    src, dst = args.input.resolve(), args.output.resolve()
    if not src.is_dir():
        sys.exit(f'Không tìm thấy thư mục nhạc: {src}')
    if dst == src or src in dst.parents or dst in src.parents:
        sys.exit('Thư mục kết quả phải nằm ngoài thư mục nhạc gốc (và ngược lại).')

    music, exact, loose, other_audio = scan(src)
    done, no_art, bad_name, bad_img, big_img, errors, remuxed = [], [], [], [], [], [], []
    used_images = set()
    for song in music:
        rel = song.relative_to(src)
        artist, title = parse_name(song.stem)

        img_data = img_mime = None
        cands = find_images(song, exact, loose, music)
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
                tagger(tmp, artist, title, not artist, img_data, img_mime)
                os.replace(tmp, out)
            except Exception as e:                       # file hỏng, thẻ lỗi, ổ đĩa đầy, …
                errors.append((rel, str(e).strip() or 'không đọc được thông tin trong file, file có thể bị hỏng'))
                tmp.unlink(missing_ok=True)
                continue
        if dash:
            remuxed.append(rel)
        done.append(rel)
        if not artist:
            bad_name.append(rel)
        if not img_data:
            no_art.append(rel)

    unused = sorted(p.relative_to(src) for ps in exact.values() for p in ps if p not in used_images)

    lines = [f'Thư mục nhạc: {src}', f'Thư mục kết quả: {dst}' + ('  (chạy thử, không ghi file)' if args.dry_run else ''), '',
             f'Đã xử lý {len(done)}/{len(music)} file nhạc (MP3, M4A), {len(done) - len(no_art)} bài có ảnh bìa.']
    if other_audio:
        lines.append(f'Bỏ qua {other_audio} file nhạc định dạng khác (FLAC, WAV, …): script chỉ xử lý MP3 và M4A.')

    def section(title, items, fmt=str):
        if items:
            lines.extend(['', f'{title} ({len(items)}):'] + [f'  - {fmt(x)}' for x in items])

    section('M4A dạng DASH đã đóng gói lại thành M4A thường để iPhone phát được (giữ nguyên chất lượng)', remuxed)
    section('Bài thiếu ảnh bìa', no_art)
    section('Ảnh hỏng hoặc không phải JPG/PNG thật (đã bỏ qua)', bad_img)
    section('Tên file không đúng dạng "Nghệ sĩ - Tên bài" (giữ tên bài / nghệ sĩ có sẵn trong file, nếu có)', bad_name)
    section('Ảnh lớn hơn 1 MB (nên thu nhỏ còn khoảng 600x600 cho nhẹ)', big_img, lambda x: f'{x[0]}  ({x[1] / 1048576:.1f} MB)')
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
