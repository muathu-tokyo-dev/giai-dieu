"""Test cho tools/gan_anh_bia.py và tools/tai_len.py.   Chạy:  py -m unittest discover -s tests -v"""
import contextlib, hashlib, urllib.error, urllib.parse, urllib.request, io, json, os, shutil, struct, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'tests'))

from PIL import Image                                          # noqa: E402
from mutagen.id3 import ID3, TIT2, TPE1, TALB                  # noqa: E402
from mutagen.mp4 import MP4, MP4Cover                          # noqa: E402
import cau_hinh, gan_anh_bia, kiem_tra_supabase, phan_tich, tai_len, tao_anh_tram, tra_cuu  # noqa: E402
from fake_supabase import FakeSupabase, KEY                    # noqa: E402

FRAME = b'\xff\xfb\x90\x00' + bytes(413)                       # khung MP3 128 kbps, 44.1 kHz


def mp3_bytes(frames=200):
    return FRAME * frames


def m4a_bytes(seconds=3):
    def atom(t, *kids):
        b = b''.join(kids)
        return struct.pack('>I', 8 + len(b)) + t + b
    mvhd = atom(b'mvhd', bytes(12), struct.pack('>II', 1000, seconds * 1000), bytes(80))
    mdhd = atom(b'mdhd', bytes(12), struct.pack('>II', 44100, 44100 * seconds), bytes(4))
    hdlr = atom(b'hdlr', bytes(8), b'soun', bytes(13))
    moov = atom(b'moov', mvhd, atom(b'trak', atom(b'mdia', mdhd, hdlr)))
    return atom(b'ftyp', b'M4A ', bytes(4), b'M4A isom') + atom(b'mdat', bytes(5000)) + moov


def dash_m4a(path, seconds=2, title=None):
    """M4A dạng DASH thật (AAC, có các khối moof) như file tải từ YouTube / Google. Cần PyAV."""
    import av, math
    opts = {'movflags': 'frag_keyframe+empty_moov+default_base_moof', 'brand': 'dash', 'frag_duration': '500000'}
    with av.open(str(path), 'w', format='mp4', options=opts) as o:
        s = o.add_stream('aac', rate=44100, layout='stereo')
        n, t = 1024, 0
        for _ in range(int(seconds * 44100 / n)):
            f = av.AudioFrame(format='fltp', layout='stereo', samples=n)
            data = struct.pack(f'<{n}f', *[0.2 * math.sin(2 * math.pi * 440 * (t + k) / 44100) for k in range(n)])
            for pl in f.planes:
                pl.update(data + bytes(pl.buffer_size - len(data)))
            f.sample_rate, f.pts = 44100, t
            t += n
            for pkt in s.encode(f):
                o.mux(pkt)
        for pkt in s.encode(None):
            o.mux(pkt)
    if title:
        m = MP4(path); m.add_tags() if m.tags is None else None; m.tags['©nam'] = [title]; m.save()


def click_m4a(path, bpm, seconds=12, loud=0.6):
    """M4A thật (AAC) có tiếng "tách" đều theo nhịp bpm, để kiểm tra phân tích âm thanh. Cần PyAV + numpy."""
    import av, numpy as np
    sr = 44100
    x = np.zeros(int(seconds * sr), np.float32)
    rng = np.random.default_rng(1)
    n = int(0.04 * sr)
    env = np.exp(-np.arange(n) / (0.008 * sr)).astype(np.float32)
    for k in range(int(seconds * bpm / 60)):
        s = int(k * 60 / bpm * sr)
        seg = x[s:s + n]
        seg += (env * rng.normal(0, 1, n).astype(np.float32))[:len(seg)]
    x = x / max(1e-9, float(np.abs(x).max())) * loud
    with av.open(str(path), 'w', format='mp4') as o:
        st = o.add_stream('aac', rate=sr, layout='mono')
        f = av.AudioFrame.from_ndarray(x.reshape(1, -1), format='flt', layout='mono'); f.sample_rate = sr
        for pkt in st.encode(f):
            o.mux(pkt)
        for pkt in st.encode(None):
            o.mux(pkt)


def audio_packets(path):
    """(số gói âm thanh, mã băm nội dung các gói): để kiểm tra đóng gói lại không làm đổi âm thanh."""
    import av
    with av.open(str(path)) as c:
        s = c.streams.audio[0]
        h, n = hashlib.sha256(), 0
        for pkt in c.demux(s):
            if pkt.size:
                h.update(bytes(pkt)); n += 1
        return n, h.hexdigest()


def image(fmt='JPEG', size=(1200, 1200), mode='RGB', color=(200, 30, 60)):
    out = io.BytesIO()
    Image.new(mode, size, color if mode == 'RGB' else color + (128,)).save(out, fmt)
    return out.getvalue()


def md5_tree(folder):
    return {p.relative_to(folder).as_posix(): hashlib.md5(p.read_bytes()).hexdigest()
            for p in sorted(folder.rglob('*')) if p.is_file()}


def run(main, argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = main(argv)
    return code, out.getvalue()


class TempDir(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='giaidieu-'))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        # Test không bao giờ gọi mạng thật, không dùng cấu hình .env thật của máy.
        env = {k: v for k, v in os.environ.items() if not k.startswith(('SUPABASE_', 'MUSIC_DIR', 'LIBRARY_DIR', 'TRA_CUU'))}
        patcher = mock.patch.dict(os.environ, {**env, 'TRA_CUU': 'khong'}, clear=True)
        patcher.start(); self.addCleanup(patcher.stop)


# ======================================================================
class GanAnhBiaTest(TempDir):
    def make_music(self):
        m = self.tmp / 'music'
        (m / 'Album X').mkdir(parents=True)
        (m / 'Sơn Tùng M-TP - Lạc Trôi.mp3').write_bytes(mp3_bytes())
        (m / 'Sơn Tùng M-TP - Lạc Trôi.jpg').write_bytes(image())
        # M4A tên không đúng dạng, đã có tên bài trong file; ảnh bị đổi "%" thành "_" khi lưu
        p = m / '1% Battery Girl (feat. ChiliChill).m4a'
        p.write_bytes(m4a_bytes())
        f = MP4(p); f.add_tags(); f.tags['\xa9nam'] = ['Battery Girl']; f.save()
        (m / '1_ Battery Girl (feat. ChiliChill).jpg').write_bytes(image())
        (m / 'Vũ - Lạ Lùng.m4a').write_bytes(m4a_bytes())                     # thiếu ảnh
        (m / 'Album X' / '01 - Đen Vâu - Bài Này Chill Phết.mp3').write_bytes(mp3_bytes())
        (m / 'Album X' / '01 - Đen Vâu - Bài Này Chill Phết.PNG').write_bytes(image('PNG', (300, 300), 'RGBA'))
        return m

    def test_gan_anh_mp3_va_m4a(self):
        m = self.make_music(); before = md5_tree(m)
        code, out = run(gan_anh_bia.main, ['--input', str(m), '--output', str(self.tmp / 'lib')])
        self.assertEqual(code, 0, out)
        self.assertEqual(md5_tree(m), before, 'file gốc bị sửa')
        lib = self.tmp / 'lib'

        t = ID3(lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3')
        self.assertEqual((str(t['TPE1']), str(t['TIT2'])), ('Sơn Tùng M-TP', 'Lạc Trôi'))
        self.assertEqual(t.getall('APIC')[0].mime, 'image/jpeg')
        self.assertEqual(t.version[:2], (2, 3))

        t = ID3(lib / 'Album X' / '01 - Đen Vâu - Bài Này Chill Phết.mp3')
        self.assertEqual((str(t['TPE1']), str(t['TIT2'])), ('Đen Vâu', 'Bài Này Chill Phết'))
        self.assertEqual(t.getall('APIC')[0].mime, 'image/png')

        f = MP4(lib / '1% Battery Girl (feat. ChiliChill).m4a')
        self.assertEqual(f.tags['\xa9nam'], ['Battery Girl'], 'phải giữ tên bài có sẵn khi tên file sai dạng')
        self.assertNotIn('\xa9ART', f.tags)
        self.assertEqual(f.tags['covr'][0].imageformat, MP4Cover.FORMAT_JPEG, 'ảnh "1_" phải khớp với bài "1%"')

        f = MP4(lib / 'Vũ - Lạ Lùng.m4a')
        self.assertEqual((f.tags['\xa9ART'], f.tags['\xa9nam']), (['Vũ'], ['Lạ Lùng']))
        self.assertNotIn('covr', f.tags)

        self.assertIn('Đã xử lý 4/4 file nhạc', out)
        self.assertIn('Bài thiếu ảnh bìa (1):\n  - Vũ - Lạ Lùng.m4a', out)
        self.assertIn('1% Battery Girl (feat. ChiliChill).m4a', out.split('Bài chưa có nghệ sĩ')[1])
        self.assertNotIn('Ảnh không khớp', out)
        self.assertTrue((lib / 'bao-cao.txt').is_file())

    def test_chay_lai_cho_cung_ket_qua(self):
        m = self.make_music(); args = ['--input', str(m), '--output', str(self.tmp / 'lib')]
        run(gan_anh_bia.main, args); first = md5_tree(self.tmp / 'lib')
        run(gan_anh_bia.main, args)
        self.assertEqual(md5_tree(self.tmp / 'lib'), first)

    def test_khop_long_bi_mo_ho_thi_khong_gan(self):
        m = self.tmp / 'music'; m.mkdir()
        (m / 'Bai%1.mp3').write_bytes(mp3_bytes()); (m / 'Bai_1.mp3').write_bytes(mp3_bytes())
        (m / 'Bai 1.jpg').write_bytes(image())
        code, out = run(gan_anh_bia.main, ['--input', str(m), '--output', str(self.tmp / 'lib')])
        self.assertIn('Bài thiếu ảnh bìa (2)', out)
        self.assertIn('Ảnh không khớp tên bài nào (có thể gõ sai tên?) (1):\n  - Bai 1.jpg', out)

    def test_anh_ten_nghe_si_la_anh_nghe_si(self):
        m = self.tmp / 'music'; m.mkdir()
        (m / 'Kirara Magic - Fly.mp3').write_bytes(mp3_bytes())
        (m / 'Kirara Magic & Yirokos - Artemis.mp3').write_bytes(mp3_bytes())
        (m / 'kirara magic.jpg').write_bytes(image()); (m / 'Yirokos.jpg').write_bytes(image())
        code, out = run(gan_anh_bia.main, ['--input', str(m), '--output', str(self.tmp / 'lib'), '--khong-tra-cuu'])
        self.assertIn('Ảnh nghệ sĩ (tai_len.py dùng làm ảnh playlist nghệ sĩ, thay ảnh trên Deezer) (2)', out)
        self.assertNotIn('Ảnh không khớp tên bài nào', out)
        self.assertIn('Bài thiếu ảnh bìa (2)', out, 'ảnh nghệ sĩ không phải ảnh bìa của bài')

    def test_m4a_dash_duoc_dong_goi_lai_giu_nguyen_am_thanh(self):
        m = self.tmp / 'music'; m.mkdir()
        dash_m4a(m / 'Tải từ YouTube.m4a', title='Bài DASH')
        (m / 'Tải từ YouTube.jpg').write_bytes(image())
        self.assertTrue(gan_anh_bia.is_fragmented(m / 'Tải từ YouTube.m4a'))
        before = md5_tree(m)
        code, out = run(gan_anh_bia.main, ['--input', str(m), '--output', str(self.tmp / 'lib')])
        self.assertEqual(code, 0, out)
        self.assertEqual(md5_tree(m), before, 'file gốc bị sửa')
        res = self.tmp / 'lib' / 'Tải từ YouTube.m4a'
        self.assertFalse(gan_anh_bia.is_fragmented(res), 'kết quả vẫn là DASH')
        brand, names = gan_anh_bia.mp4_layout(res)
        self.assertEqual(brand, 'M4A'); self.assertNotIn('moof', names)
        self.assertEqual(audio_packets(res), audio_packets(m / 'Tải từ YouTube.m4a'), 'dữ liệu âm thanh bị thay đổi')
        f = MP4(res)
        self.assertEqual(f.tags['©nam'], ['Bài DASH'], 'mất tên bài có sẵn trong file')
        self.assertEqual(f.tags['covr'][0].imageformat, MP4Cover.FORMAT_JPEG)
        self.assertAlmostEqual(f.info.length, 2, delta=0.2)
        self.assertIn('M4A dạng DASH đã đóng gói lại thành M4A thường', out)
        first = md5_tree(self.tmp / 'lib')
        run(gan_anh_bia.main, ['--input', str(m), '--output', str(self.tmp / 'lib')])
        self.assertEqual(md5_tree(self.tmp / 'lib'), first, 'chạy lại phải ra đúng file cũ (để không tải lên lại)')

    def test_dry_run_khong_ghi_gi(self):
        m = self.make_music()
        code, out = run(gan_anh_bia.main, ['--input', str(m), '--output', str(self.tmp / 'lib'), '--dry-run'])
        self.assertFalse((self.tmp / 'lib').exists())
        self.assertIn('chạy thử', out)


# ======================================================================
class TaiLenBase(TempDir):
    EMAIL, PASSWORD = 'ban@example.com', 'mat-khau-dai-123'

    def setUp(self):
        super().setUp()
        self.fake = FakeSupabase(); self.addCleanup(self.fake.close)
        self.uid = self.fake.add_user(self.EMAIL, self.PASSWORD)
        self.cfg = self.tmp / 'config.json'
        self.cfg.write_text(json.dumps({'url': self.fake.url, 'publishableKey': KEY, 'bucket': 'library'}), encoding='utf-8')
        self.env = self.tmp / '.env'
        self.src = self.tmp / 'music'                                  # thư mục nhạc gốc (ảnh nghệ sĩ tự đặt)
        self.src.mkdir(exist_ok=True)
        self.env.write_text(f'SUPABASE_EMAIL={self.EMAIL}\nSUPABASE_PASSWORD="{self.PASSWORD}"\nMUSIC_DIR={self.src}\n', encoding='utf-8')
        patcher = mock.patch.dict(os.environ, {k: v for k, v in os.environ.items() if not k.startswith('SUPABASE_')}, clear=True)
        patcher.start(); self.addCleanup(patcher.stop)

        self.lib = self.tmp / 'lib'; (self.lib / 'Album').mkdir(parents=True)
        a = self.lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3'; a.write_bytes(mp3_bytes(400))
        t = ID3(); t.add(TIT2(encoding=3, text='Lạc Trôi')); t.add(TPE1(encoding=3, text='Sơn Tùng M-TP'))
        t.add(TALB(encoding=3, text='m-tp M-TP'))
        from mutagen.id3 import APIC, TRCK
        t.add(TRCK(encoding=3, text='3/12')); t.add(APIC(encoding=3, mime='image/jpeg', type=3, desc='', data=image()))
        t.save(a, v2_version=3)
        b = self.lib / 'Album' / 'Battery Girl.m4a'; b.write_bytes(m4a_bytes(3))
        f = MP4(b); f.add_tags(); f.tags['\xa9nam'] = ['Battery Girl']; f.tags['trkn'] = [(1, 10)]
        f.tags['covr'] = [MP4Cover(image('PNG', (800, 400), 'RGBA'), MP4Cover.FORMAT_PNG)]; f.save()
        (self.lib / 'Đen Vâu - Bài Này Chill Phết.mp3').write_bytes(mp3_bytes(100))   # không thẻ, không ảnh
        (self.lib / 'bao-cao.txt').write_text('không phải nhạc', encoding='utf-8')

    def upload(self, *extra):
        return run(tai_len.main, ['--dir', str(self.lib), '--config', str(self.cfg), '--env-file', str(self.env), *extra])

    def rows(self):
        return {r['source_name']: r for r in self.fake.rows}

    def storage_posts(self):
        return [p for m, p in self.fake.log if m == 'POST' and p.startswith('/storage/') and '/object/list/' not in p]



class TaiLenTest(TaiLenBase):
    def test_tai_len_lan_dau(self):
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        rows = self.rows()
        self.assertEqual(sorted(rows), ['Album/Battery Girl.m4a', 'Sơn Tùng M-TP - Lạc Trôi.mp3', 'Đen Vâu - Bài Này Chill Phết.mp3'])

        r = rows['Sơn Tùng M-TP - Lạc Trôi.mp3']
        self.assertEqual((r['title'], r['artist'], r['album'], r['track_no'], r['mime']), ('Lạc Trôi', 'Sơn Tùng M-TP', 'm-tp M-TP', 3, 'audio/mpeg'))
        self.assertAlmostEqual(r['duration'], 400 * 1152 / 44100, places=1)
        src = (self.lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3').read_bytes()
        self.assertEqual(r['sha256'], hashlib.sha256(src).hexdigest())
        self.assertEqual(r['audio_path'], f'{self.uid}/music/{r["id"]}-{r["sha256"][:12]}.mp3', 'đường dẫn phải kèm mã băm')
        self.assertEqual(self.fake.objects[('library', r['audio_path'])], (src, 'audio/mpeg'), 'file nhạc trên kho khác bản gốc')
        cover, mime = self.fake.objects[('library', r['cover_path'])]
        img = Image.open(io.BytesIO(cover))
        self.assertEqual((mime, img.format, img.size), ('image/jpeg', 'JPEG', (600, 600)), 'ảnh bìa phải thu nhỏ còn 600x600')

        r = rows['Album/Battery Girl.m4a']
        self.assertEqual((r['title'], r['artist'], r['track_no'], r['mime']), ('Battery Girl', '', 1, 'audio/mp4'))
        self.assertAlmostEqual(r['duration'], 3, places=2)
        img = Image.open(io.BytesIO(self.fake.objects[('library', r['cover_path'])][0]))
        self.assertEqual((img.mode, img.size), ('RGB', (600, 300)), 'ảnh PNG trong suốt phải đổi sang JPEG, giữ tỉ lệ')

        r = rows['Đen Vâu - Bài Này Chill Phết.mp3']
        self.assertEqual((r['title'], r['artist'], r['cover_path']), ('Bài Này Chill Phết', 'Đen Vâu', None))
        self.assertIn('Bài không có ảnh bìa (1):\n  - Đen Vâu - Bài Này Chill Phết.mp3', out)
        self.assertIn('Tải lên mới: 3', out)
        self.assertTrue(all(k[1].startswith(self.uid + '/') for k in self.fake.objects), 'file phải nằm trong thư mục của tài khoản')

    def test_chay_lai_khong_tai_lai(self):
        self.upload(); n = len(self.storage_posts())
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.storage_posts()), n, 'không được tải lại file không đổi')
        self.assertIn('Tải lên mới: 0  ·  Cập nhật: 0  ·  Không đổi: 3', out)

    def test_file_doi_thi_cap_nhat_giu_ma_bai(self):
        self.upload(); old = dict(self.rows()['Sơn Tùng M-TP - Lạc Trôi.mp3'])
        p = self.lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3'
        t = ID3(p); t.setall('TIT2', [TIT2(encoding=3, text='Lạc Trôi (Remix)')]); t.delall('APIC'); t.save(p, v2_version=3)
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        new = self.rows()['Sơn Tùng M-TP - Lạc Trôi.mp3']
        self.assertEqual(new['id'], old['id'])
        self.assertEqual(new['title'], 'Lạc Trôi (Remix)')
        self.assertNotEqual(new['sha256'], old['sha256'])
        self.assertIsNone(new['cover_path'])
        self.assertNotIn(('library', old['cover_path']), self.fake.objects, 'ảnh bìa cũ phải bị xóa')
        self.assertNotEqual(new['audio_path'], old['audio_path'], 'bản mới phải nằm ở đường dẫn mới (không ghi đè)')
        self.assertNotIn(('library', old['audio_path']), self.fake.objects, 'file nhạc cũ phải bị xóa')
        self.assertEqual(self.fake.objects[('library', new['audio_path'])][0], p.read_bytes())
        self.assertIn('Cập nhật: 1', out)

    def test_khong_bao_gio_ghi_de_file_tren_kho(self):
        self.upload()
        p = self.lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3'
        t = ID3(p); t.setall('TIT2', [TIT2(encoding=3, text='Lạc Trôi 2')]); t.save(p, v2_version=3)
        before = set(k[1] for k in self.fake.objects)
        n = len(self.fake.log)
        self.upload()
        posts = [urllib.parse.unquote(q.split('/storage/v1/object/library/', 1)[1]) for m, q in self.fake.log[n:]
                 if m == 'POST' and '/storage/v1/object/library/' in q]
        self.assertTrue(posts, 'phải tải bản mới lên')
        self.assertFalse(set(posts) & before, 'không được ghi đè lên file đã có (CDN sẽ trả bản cũ)')

    def test_bai_cu_o_duong_dan_kieu_cu_duoc_chuyen_sang_duong_dan_moi(self):
        # Bài tải lên bằng bản script cũ: đường dẫn không kèm mã băm, có thể bị CDN trả về bản cũ.
        self.upload()
        r = self.rows()['Album/Battery Girl.m4a']
        legacy = f'{self.uid}/music/{r["id"]}.m4a'
        self.fake.objects[('library', legacy)] = self.fake.objects.pop(('library', r['audio_path']))
        r['audio_path'] = legacy
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        r = self.rows()['Album/Battery Girl.m4a']
        self.assertEqual(r['audio_path'], f'{self.uid}/music/{r["id"]}-{r["sha256"][:12]}.m4a')
        self.assertNotIn(('library', legacy), self.fake.objects, 'file ở đường dẫn cũ phải bị xóa')
        self.assertIn('Cập nhật: 1  ·  Không đổi: 2', out)
        code, out = self.upload()
        self.assertIn('Không đổi: 3', out, 'lần chạy sau không được tải lại')

    def test_bai_bi_xoa_chi_bao_tru_khi_prune(self):
        self.upload(); r = self.rows()['Đen Vâu - Bài Này Chill Phết.mp3']
        (self.lib / 'Đen Vâu - Bài Này Chill Phết.mp3').unlink()
        code, out = self.upload()
        self.assertIn('1 bài có trên Supabase nhưng không có trong thư mục này', out)
        self.assertIn('  - Đen Vâu - Bài Này Chill Phết.mp3', out)
        self.assertEqual(len(self.fake.rows), 3)
        # --prune hỏi lại trước khi xóa: không gõ "xoa" thì không xóa gì
        for ans in ('', 'khong', EOFError()):
            with mock.patch('builtins.input', side_effect=[ans]) as ask:
                code, out = self.upload('--prune')
            ask.assert_called_once()
            self.assertEqual(len(self.fake.rows), 3, f'trả lời {ans!r} mà vẫn xóa')
            self.assertIn('Không xóa bài nào', out)
        with mock.patch('builtins.input', return_value='Xóa') as ask:
            code, out = self.upload('--prune')
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.fake.rows), 2)
        self.assertNotIn(('library', r['audio_path']), self.fake.objects)
        self.assertIn('Đã xóa trên Supabase', out)

    def test_prune_yes_khong_hoi(self):
        self.upload(); (self.lib / 'Đen Vâu - Bài Này Chill Phết.mp3').unlink()
        with mock.patch('builtins.input', side_effect=AssertionError('không được hỏi')):
            code, out = self.upload('--prune', '--yes')
        self.assertEqual((code, len(self.fake.rows)), (0, 2), out)

    def test_dry_run_khong_thay_doi_gi(self):
        code, out = self.upload('--dry-run', '--prune')
        self.assertEqual(code, 0, out)
        self.assertEqual((self.fake.rows, self.fake.objects), ([], {}))
        self.assertEqual([m for m, p in self.fake.log if m != 'GET' and not p.startswith(('/auth/', '/storage/v1/object/list/'))], [])
        self.assertIn('Tải lên mới: 3', out)

    def test_sai_mat_khau(self):
        self.env.write_text(f'SUPABASE_EMAIL={self.EMAIL}\nSUPABASE_PASSWORD=sai\n', encoding='utf-8')
        code, out = self.upload()
        self.assertEqual(code, 2)
        self.assertIn('Đăng nhập thất bại', out)

    def test_trung_noi_dung_thi_bo_qua(self):
        self.upload()
        shutil.copy(self.lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3', self.lib / 'ban-sao.mp3')
        code, out = self.upload()
        self.assertEqual(len(self.fake.rows), 3)
        self.assertIn('Trùng nội dung với bài đã có (bỏ qua) (1):\n  - ban-sao.mp3  = Sơn Tùng M-TP - Lạc Trôi.mp3', out)

    def test_hai_file_trung_trong_cung_lan_chay(self):
        shutil.copy(self.lib / 'Đen Vâu - Bài Này Chill Phết.mp3', self.lib / 'zz-ban-sao.mp3')
        code, out = self.upload()
        self.assertEqual(len(self.fake.rows), 3, 'chỉ một trong hai bản giống nhau được tải lên')
        uploaded = {'zz-ban-sao.mp3', 'Đen Vâu - Bài Này Chill Phết.mp3'} & set(self.rows())
        self.assertEqual(len(uploaded), 1)
        self.assertIn('Trùng nội dung với bài đã có (bỏ qua) (1)', out)

    def test_tu_choi_m4a_dash(self):
        dash_m4a(self.lib / 'chua-dong-goi.m4a')
        code, out = self.upload()
        self.assertEqual(code, 1, 'phải báo lỗi')
        self.assertIn('M4A dạng DASH, iPhone không phát được (bỏ qua)', out)
        self.assertNotIn('chua-dong-goi.m4a', self.rows())
        self.assertEqual(len(self.fake.rows), 3, 'các bài khác vẫn phải được tải lên')

    def test_file_qua_lon(self):
        with mock.patch.object(tai_len, 'MAX_FILE', 30000):
            code, out = self.upload()
        self.assertIn('File lớn hơn 50 MB, gói Free không nhận (bỏ qua) (2)', out)
        self.assertEqual(list(self.rows()), ['Album/Battery Girl.m4a'], 'bài nhỏ vẫn phải được tải lên')

    def test_token_het_han_thi_tu_xin_lai(self):
        self.fake.token_ttl = 30                                   # luôn "sắp hết hạn" (< 60 giây)
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.fake.rows), 3)
        self.assertGreater(sum(1 for m, p in self.fake.log if 'refresh_token' in p), 3)

    def test_moi_tai_khoan_chi_thay_nhac_cua_minh(self):
        self.upload()
        self.fake.add_user('nguoi-khac@example.com', 'khac-123456')
        env2 = self.tmp / '.env2'; env2.write_text('SUPABASE_EMAIL=nguoi-khac@example.com\nSUPABASE_PASSWORD=khac-123456\n', encoding='utf-8')
        lib2 = self.tmp / 'lib2'; lib2.mkdir(); shutil.copy(self.lib / 'Đen Vâu - Bài Này Chill Phết.mp3', lib2)
        code, out = run(tai_len.main, ['--dir', str(lib2), '--config', str(self.cfg), '--env-file', str(env2), '--prune'])
        self.assertEqual(code, 0, out)
        self.assertIn('Tải lên mới: 1', out, 'người khác không được thấy bài của bạn là "trùng"')
        self.assertEqual(sum(r['owner'] == self.uid for r in self.fake.rows), 3, '--prune của người khác không được xóa bài của bạn')
        self.assertEqual(len(self.fake.rows), 4)


# ======================================================================
class AnhNgheSiTest(TaiLenBase):
    """tai_len.py tìm ảnh nghệ sĩ trên Deezer, tải lên <uid>/artists/<base64url(tên)>.<mã băm>.jpg cho app."""

    def setUp(self):
        super().setUp()
        b = self.lib / 'Album' / 'Battery Girl.m4a'                   # bài của nhiều nghệ sĩ, tên ghép
        f = MP4(b); f.tags['\xa9ART'] = ['Sān-Z & HOYO-MiX']; f.save()
        self.web = FakeWeb()
        self.web.add_artist('Sơn Tùng M-TP', fans=100)
        self.web.add_artist('Sān-Z', fans=50)
        self.web.add_artist('HOYO-MiX', fans=900)
        self.web.add_artist('HOYO-MiX', fans=3)                       # trùng tên nhưng ít người theo dõi hơn hẳn
        # 'Đen Vâu': Deezer không có

    def upload(self, *extra, web=None):
        web = web or self.web
        with mock.patch.dict(os.environ, {'TRA_CUU': 'co'}):
            return run(lambda argv: tai_len.main(argv, lookup=web.lookup()),
                       ['--dir', str(self.lib), '--config', str(self.cfg), '--env-file', str(self.env), *extra])

    def artist_objects(self):
        out = {}
        for (_, path), (data, mime) in self.fake.objects.items():
            if '/artists/' in path:
                out[tai_len.artist_from_object(path.rsplit('/', 1)[1])] = (path, data, mime)
        return out

    def test_tai_anh_tung_nghe_si(self):
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        objs = self.artist_objects()
        self.assertEqual(sorted(objs), ['HOYO-MiX', 'Sān-Z', 'Sơn Tùng M-TP'], 'tên ghép phải tách thành từng nghệ sĩ')
        path, data, mime = objs['Sān-Z']
        self.assertTrue(path.startswith(f'{self.uid}/artists/'), path)
        self.assertRegex(path.rsplit('/', 1)[1], r'^[A-Za-z0-9_-]+\.[0-9a-f]{12}\.jpg$', 'tên file phải an toàn cho kho')
        self.assertEqual((mime, Image.open(io.BytesIO(data)).size), ('image/jpeg', (600, 600)))
        self.assertIn('Đã thêm ảnh nghệ sĩ (lấy từ Deezer) (3)', out)
        self.assertIn('Không tìm thấy ảnh nghệ sĩ (app sẽ dùng ảnh bìa các bài của họ) (1):\n  - Đen Vâu', out)
        lib = json.loads((self.tmp / '.cache' / 'thu-vien.json').read_text(encoding='utf-8'))
        self.assertEqual(sorted(lib['artists']), ['Sān-Z & HOYO-MiX', 'Sơn Tùng M-TP', 'Đen Vâu'])

        n = len(self.storage_posts()); calls = len(self.web.calls)
        code, out = self.upload()
        self.assertEqual(len(self.storage_posts()), n, 'không được tải lại ảnh nghệ sĩ đã có')
        self.assertNotIn('Đã thêm ảnh nghệ sĩ', out)
        self.assertFalse(any('Sơn' in urllib.parse.unquote(c) for c in self.web.calls[calls:]), 'nghệ sĩ đã có ảnh thì không tra lại')

    def test_anh_nghe_si_tu_dat_trong_thu_muc_nhac(self):
        own = Image.new('RGB', (800, 800), (200, 30, 30)); buf = io.BytesIO(); own.save(buf, 'JPEG')
        (self.src / 'hoyo-mix.jpg').write_bytes(buf.getvalue())            # không phân biệt hoa thường
        (self.src / 'Người Lạ.jpg').write_bytes(buf.getvalue())            # không phải nghệ sĩ trong thư viện: bỏ qua
        code, out = self.upload('--dry-run')
        self.assertEqual(self.artist_objects(), {}, 'chạy thử không được tải gì lên')
        self.assertIn('Ảnh nghệ sĩ bạn tự đặt (sẽ tải lên) (1):\n  - HOYO-MiX  (hoyo-mix.jpg)', out)
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        objs = self.artist_objects()
        self.assertNotIn('Người Lạ', objs)
        px = Image.open(io.BytesIO(objs['HOYO-MiX'][1])).convert('RGB').getpixel((300, 300))
        self.assertTrue(px[0] > 150 and px[1] < 80, f'phải dùng ảnh tự đặt, không dùng ảnh Deezer: {px}')
        solo = [c for c in self.web.calls if 'HOYO' in urllib.parse.unquote(c) and 'Sān' not in urllib.parse.unquote(c)]
        self.assertEqual(solo, [], 'có ảnh tự đặt thì không tra Deezer')
        self.assertIn('Ảnh nghệ sĩ bạn tự đặt (đã tải lên) (1)', out)
        self.assertIn('Sān-Z', objs, 'nghệ sĩ khác vẫn lấy ảnh Deezer')
        # chạy lại: không tải lại; đổi ảnh: thay ảnh cũ trên kho
        n = len(self.storage_posts())
        code, out = self.upload()
        self.assertEqual(len(self.storage_posts()), n); self.assertNotIn('bạn tự đặt', out)
        Image.new('RGB', (800, 800), (20, 30, 220)).save(self.src / 'hoyo-mix.jpg', 'JPEG')
        self.upload()
        hoyo = [p for (_, p) in self.fake.objects if '/artists/' in p and tai_len.artist_from_object(p.rsplit('/', 1)[1]) == 'HOYO-MiX']
        self.assertEqual(len(hoyo), 1, f'ảnh cũ phải bị xóa: {hoyo}')
        px = Image.open(io.BytesIO(self.artist_objects()['HOYO-MiX'][1])).convert('RGB').getpixel((300, 300))
        self.assertTrue(px[2] > 150, f'chưa thay bằng ảnh mới: {px}')

    def test_ten_ghep_la_mot_nhom_thi_khong_tach(self):
        f = MP4(self.lib / 'Album' / 'Battery Girl.m4a'); f.tags['\xa9ART'] = ['Earth, Wind & Fire']; f.save()
        self.web.add_artist('Earth, Wind & Fire', fans=10)
        self.web.add_artist('Earth', fans=10)
        self.upload()
        names = sorted(self.artist_objects())
        self.assertIn('Earth, Wind & Fire', names)
        self.assertNotIn('Earth', names, 'cả tên ghép là một nhóm thì không tách')

    def test_xoa_anh_nghe_si_khong_con_bai_nao(self):
        self.upload()
        (self.lib / 'Sơn Tùng M-TP - Lạc Trôi.mp3').unlink()
        self.upload('--prune', '--yes')
        self.assertNotIn('Sơn Tùng M-TP', self.artist_objects(), 'ảnh của nghệ sĩ không còn bài nào phải bị xóa')
        self.assertIn('HOYO-MiX', self.artist_objects())

    def test_chay_thu_va_tat_tra_cuu_thi_khong_goi_mang(self):
        code, out = self.upload('--dry-run')
        self.assertEqual((self.web.calls, self.artist_objects()), ([], {}))
        self.assertIn('nghệ sĩ chưa có ảnh (chạy thật để tìm ảnh)', out)
        with mock.patch.dict(os.environ, {'TRA_CUU': 'khong'}):
            code, out = run(tai_len.main, ['--dir', str(self.lib), '--config', str(self.cfg), '--env-file', str(self.env)])
        self.assertEqual((code, self.artist_objects()), (0, {}), out)
        self.assertIn('đã tắt tra cứu', out)

    def test_mat_mang_khi_tim_anh_van_tai_nhac_binh_thuong(self):
        self.web.offline = True
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.fake.rows), 3)
        self.assertIn('Không lấy được ảnh nghệ sĩ (mất mạng?)', out)


@unittest.skipUnless(phan_tich.available(), 'chưa cài numpy / av')
class PhanTichTest(TempDir):
    def test_do_nhip_va_dac_diem(self):
        for bpm in (90, 128, 170):
            p = self.tmp / f'{bpm}.m4a'; click_m4a(p, bpm)
            f = phan_tich.analyze(p)
            self.assertEqual(set(f), {'v', 'bpm', 'beat', 'db', 'flux', 'bright', 'dyn'})
            self.assertAlmostEqual(f['bpm'], bpm, delta=2, msg=f)
            self.assertGreater(f['beat'], 0.5, 'nhịp đều phải rõ')
            self.assertEqual(f['v'], phan_tich.VERSION)
            json.dumps(f)                                               # lưu được vào cột jsonb
        quiet = phan_tich.analyze(self.tmp / '128.m4a')
        p = self.tmp / 'nho.m4a'; click_m4a(p, 128, loud=0.05)
        self.assertLess(phan_tich.analyze(p)['db'], quiet['db'] - 15, 'bài nhỏ hơn phải đo ra nhỏ hơn')

    def test_qua_ngan_hoac_im_lang(self):
        p = self.tmp / 'ngan.m4a'; click_m4a(p, 120, seconds=3)
        self.assertIsNone(phan_tich.analyze(p))
        p = self.tmp / 'im.mp3'; p.write_bytes(mp3_bytes(800))           # ~20 giây im lặng
        self.assertIsNone(phan_tich.analyze(p))


@unittest.skipUnless(phan_tich.available(), 'chưa cài numpy / av')
class PhanLoaiTest(TaiLenBase):
    """tai_len.py phân tích âm thanh + gửi thể loại cho playlist theo tâm trạng trong app."""
    def setUp(self):
        super().setUp()
        click_m4a(self.lib / 'Nhịp Nhanh.m4a', 170)
        m = MP4(self.lib / 'Nhịp Nhanh.m4a'); m.add_tags() if m.tags is None else None
        m.tags['\xa9nam'] = ['Nhịp Nhanh']; m.tags['\xa9ART'] = ['DJ Test']; m.tags['\xa9gen'] = ['Electronic']; m.save()

    def test_bai_moi_duoc_phan_tich(self):
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        r = self.rows()['Nhịp Nhanh.m4a']
        self.assertEqual(r['genre'], 'Electronic')
        self.assertAlmostEqual(r['features']['bpm'], 170, delta=2)
        self.assertIn('Đã phân tích âm thanh', out)
        self.assertEqual(self.rows()['Sơn Tùng M-TP - Lạc Trôi.mp3']['features'], {'v': phan_tich.VERSION},
                         'file im lặng: không có đặc điểm (ghi nhớ để không thử lại)')
        self.assertEqual(len(self.fake.rows), 4, 'không phân tích được vẫn tải nhạc bình thường')

    def test_bai_da_tai_len_truoc_day_duoc_phan_tich_bu(self):
        self.fake.has_mood_cols = False
        code, out = self.upload()
        self.assertEqual(code, 0, out)
        self.assertIn('chưa có cột genre / features', out)
        self.assertTrue(all(r['features'] is None for r in self.fake.rows))
        self.assertNotIn('Không phân tích được', out)
        self.fake.has_mood_cols = True                                    # bạn chạy lại setup.sql
        n = len(self.storage_posts())
        code, out = self.upload()
        self.assertEqual(len(self.storage_posts()), n, 'phân tích bù không được tải lại file nhạc')
        r = self.rows()['Nhịp Nhanh.m4a']
        self.assertEqual(r['genre'], 'Electronic'); self.assertAlmostEqual(r['features']['bpm'], 170, delta=2)
        self.assertIn('Đã phân tích âm thanh 1 bài', out)
        code, out = self.upload()
        self.assertNotIn('Phân tích:', out, 'đã phân tích thì không phân tích lại')
        # đổi cách đo (phiên bản mới): phân tích lại
        with mock.patch.object(phan_tich, 'VERSION', phan_tich.VERSION + 1):
            code, out = self.upload()
        self.assertIn('Phân tích: Nhịp Nhanh.m4a', out)

    def test_chay_thu_khong_ghi_gi(self):
        self.upload()
        for r in self.fake.rows:
            r['features'] = None
        self.upload('--dry-run')
        self.assertTrue(all(r['features'] is None for r in self.fake.rows))


class KiemTraSupabaseTest(TempDir):
    def setUp(self):
        super().setUp()
        self.fake = FakeSupabase(); self.addCleanup(self.fake.close)
        self.fake.add_user('ban@example.com', 'mat-khau-123')
        self.cfg = self.tmp / 'config.json'
        self.cfg.write_text(json.dumps({'url': self.fake.url, 'publishableKey': KEY, 'bucket': 'library'}), encoding='utf-8')
        self.env = self.tmp / '.env'
        self.env.write_text('SUPABASE_EMAIL=ban@example.com\nSUPABASE_PASSWORD=mat-khau-123\n', encoding='utf-8')
        patcher = mock.patch.dict(os.environ, {k: v for k, v in os.environ.items() if not k.startswith('SUPABASE_')}, clear=True)
        patcher.start(); self.addCleanup(patcher.stop)

    def check(self, env=True):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = kiem_tra_supabase.main(config=self.cfg, env_file=self.env if env else self.tmp / 'khong-co')
        return code, out.getvalue()

    def test_cai_dat_dung_thi_dat_het(self):
        code, out = self.check()
        self.assertEqual(code, 0, out)
        self.assertNotIn('✗', out)
        self.assertIn('Project đã sẵn sàng', out)
        self.assertIn('Đọc được danh sách bài của bạn (0 bài)', out)
        self.assertIn('✓ Đã có bảng playlists', out)
        self.assertIn('✓ Người chưa đăng nhập KHÔNG đọc được bảng playlists', out)
        self.assertIn('✓ Đã có bảng listening', out)
        self.assertIn('✓ Người chưa đăng nhập KHÔNG đọc được bảng listening', out)
        self.assertIn('✓ Bảng tracks có cột liked', out)
        self.assertIn('✓ Bảng tracks có cột genre, features', out)

    def test_chua_chay_lai_setup_sql_moi(self):
        self.fake.has_playlists = False; self.fake.has_like_cols = False; self.fake.has_mood_cols = False
        self.fake.has_listening = False
        code, out = self.check()
        self.assertEqual(code, 1)
        self.assertIn('✗ Đã có bảng playlists', out)
        self.assertIn('✗ Đã có bảng listening', out)
        self.assertIn('✗ Bảng tracks có cột liked', out)
        self.assertIn('✗ Bảng tracks có cột genre, features', out)
        self.assertIn('✓ Đọc được danh sách bài của bạn', out, 'bảng tracks cũ vẫn dùng được')

    def test_project_moi_chua_cai_dat(self):
        self.fake.disable_signup = False; self.fake.has_table = False; self.fake.has_bucket = False
        code, out = self.check()
        self.assertEqual(code, 1)
        self.assertIn('✗ Đã tắt đăng ký tài khoản mới', out)
        self.assertIn('✗ Đã có bảng tracks', out)
        self.assertIn('✗ Đã có kho "library"', out)
        self.assertIn('✓ Người chưa đăng nhập KHÔNG xem được file', out, 'kho chưa tồn tại thì cũng không lộ')

    def test_phat_hien_bang_va_kho_bi_lo(self):
        self.fake.anon_can_read = True; self.fake.bucket_public = True
        self.fake.objects[('library', 'u/music/a.mp3')] = (b'x', 'audio/mpeg')
        self.fake.rows.append({'id': '1', 'owner': 'u', 'created_at': 0})
        self.fake.playlists.append({'id': 'p', 'owner': 'u', 'name': 'x', 'track_ids': [], 'cover_path': None, 'created_at': 0, 'updated_at': 0})
        self.fake.listening.append({'owner': 'u', 'device': 'abcdefgh', 'log': {}, 'updated_at': 0})
        code, out = self.check()
        self.assertEqual(code, 1)
        self.assertIn('✗ Người chưa đăng nhập KHÔNG đọc được bảng tracks', out)
        self.assertIn('✗ Người chưa đăng nhập KHÔNG đọc được bảng playlists', out)
        self.assertIn('✗ Người chưa đăng nhập KHÔNG đọc được bảng listening', out)
        self.assertIn('✗ Người chưa đăng nhập KHÔNG xem được file', out)

    def test_sai_mat_khau_va_khong_co_env(self):
        self.env.write_text('SUPABASE_EMAIL=ban@example.com\nSUPABASE_PASSWORD=sai\n', encoding='utf-8')
        code, out = self.check()
        self.assertEqual(code, 1)
        self.assertIn('✗ Đăng nhập bằng ban@example.com', out)
        code, out = self.check(env=False)
        self.assertEqual(code, 0, out)
        self.assertIn('Bỏ qua kiểm tra đăng nhập', out)


# ======================================================================
def jpeg(color=(10, 120, 200), size=(1000, 1000)):
    return image('JPEG', size, 'RGB', color)


class FakeWeb:
    """Giả lập iTunes / Deezer: trả kết quả theo từ khóa tìm kiếm, đếm số lần gọi, có thể giả lập mất mạng."""
    def __init__(self):
        self.itunes, self.deezer, self.artists, self.calls, self.offline = {}, {}, {}, [], False

    def add(self, term, itunes=(), deezer=()):
        self.itunes[tra_cuu.norm(term)] = [{'kind': 'song', 'trackName': t, 'artistName': a, 'collectionName': al,
                                            'artworkUrl100': f'https://art.example/{tra_cuu.norm(a)}/100x100bb.jpg'}
                                           for t, a, al in itunes]
        self.deezer[tra_cuu.norm(term)] = [{'title': t, 'artist': {'name': a}, 'album': {'title': al, 'cover_xl': f'https://dz.example/{tra_cuu.norm(a)}.jpg'}}
                                           for t, a, al in deezer]

    def get_json(self, url):
        self.calls.append(url)
        if self.offline:
            raise tra_cuu.LookupFailed('không có mạng')
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
        term = tra_cuu.norm((q.get('term') or q.get('q'))[0])
        if 'itunes' in url:
            return {'results': self.itunes.get(term, []) if q['country'][0] == 'VN' else []}
        if '/search/artist' in url:                    # Deezer tìm gần đúng: trả cả nghệ sĩ có tên chứa từ khóa
            return {'data': [a for k, v in self.artists.items() if term in k or k in term for a in v]}
        return {'data': self.deezer.get(term, [])}

    def get_bytes(self, url):
        self.calls.append(url)
        if self.offline:
            raise tra_cuu.LookupFailed('không có mạng')
        return jpeg()

    def add_artist(self, name, fans=1, picture=True):
        k = tra_cuu.norm(name)
        self.artists.setdefault(k, []).append({'name': name, 'nb_fan': fans, 'picture_xl':
            f'https://dz.example/images/artist/{len(self.calls)}{k.replace(" ", "")}/1000' if picture else 'https://dz.example/images/artist//1000'})

    def lookup(self):
        return tra_cuu.Lookup(self.get_json, self.get_bytes, throttle=False)


def web_with_songs():
    w = FakeWeb()
    w.add('Lạc Trôi',
          itunes=[('Lạc Trôi', 'Sơn Tùng M-TP', 'Lạc Trôi - Single'), ('Lạc Trôi (Triple D Remix)', 'Sơn Tùng M-TP', 'x'),
                  ('Lạc Trôi', 'Tung Acoustic', 'Tuyển Tập'), ('Lạc Trôi', 'Phuong Vy Idol', 'y')],
          deezer=[('Lạc Trôi', 'Son Tung M-TP', 'Lạc Trôi'), ('Lạc Trôi', 'Silence', 'z')])
    w.add('Hello', itunes=[('Hello', 'Lionel Richie', 'Definitive'), ('Hello', 'Adele', '25')],
          deezer=[('Hello (Remix)', 'Martin Solveig', 'Smash'), ('Hello', 'Adele', '25'), ('Hello', 'Lionel Richie', 'D')])
    w.add('Sơn Tùng M-TP Chạy Ngay Đi', itunes=[('Chạy Ngay Đi', 'Sơn Tùng M-TP', 'Chạy Ngay Đi - Single')])
    return w


class TraCuuTest(TempDir):
    def test_ban_goc_dung_dau_ca_hai_nguon_thi_chac_chan(self):
        r = web_with_songs().lookup().find('Lạc Trôi')
        self.assertEqual(r['status'], 'ok')
        self.assertEqual(r['artist'], 'Sơn Tùng M-TP', 'phải giữ tên có dấu của iTunes, không lấy bản mất dấu của Deezer')
        self.assertEqual(r['album'], 'Lạc Trôi', 'phải bỏ đuôi " - Single"')
        self.assertTrue(r['art'].endswith('1000x1000bb.jpg'), 'phải lấy ảnh cỡ lớn')

    def test_nhieu_bai_goc_trung_ten_thi_khong_doan(self):
        r = web_with_songs().lookup().find('Hello')
        self.assertEqual(r['status'], 'ambiguous')
        self.assertTrue(any('Adele' in o for o in r['options']) and any('Lionel Richie' in o for o in r['options']))

    def test_bo_qua_ban_remix_tru_khi_ten_bai_co_chu_remix(self):
        w = FakeWeb()
        w.add('Bài A', itunes=[('Bài A (Remix)', 'DJ X', 'r'), ('Bài A', 'Ca Sĩ Gốc', 'g')], deezer=[('Bài A', 'Ca Si Goc', 'g')])
        w.add('Bài A (Remix)', itunes=[('Bài A (Remix)', 'DJ X', 'r')], deezer=[('Bài A (Remix)', 'DJ X', 'r')])
        L = w.lookup()
        self.assertEqual(L.find('Bài A')['artist'], 'Ca Sĩ Gốc')
        self.assertEqual(L.find('Bài A (Remix)')['artist'], 'DJ X')

    def test_khong_tim_thay(self):
        self.assertEqual(FakeWeb().lookup().find('Không có bài này')['status'], 'none')

    def test_biet_nghe_si_thi_chi_lay_bai_cua_nghe_si_do(self):
        w = FakeWeb()
        w.add('Đen Hello', itunes=[('Hello', 'Adele', '25'), ('Hello', 'Đen', 'Single')])
        r = w.lookup().find('Hello', 'Đen')
        self.assertEqual((r['status'], r['artist']), ('ok', 'Đen'))

    # ---------- tích hợp với gan_anh_bia.py ----------
    def make_music(self):
        m = self.tmp / 'music'
        (m / 'Album X').mkdir(parents=True)
        (m / 'Lạc Trôi.m4a').write_bytes(m4a_bytes())                               # chỉ có tên bài, không ảnh
        (m / 'Hello.mp3').write_bytes(mp3_bytes())                                  # trùng tên nhiều bài gốc
        (m / 'Vũ - Lạ Lùng.mp3').write_bytes(mp3_bytes())                           # có nghệ sĩ + ảnh: không tra
        (m / 'Vũ - Lạ Lùng.jpg').write_bytes(jpeg())
        (m / 'Album X' / 'Bài 1.mp3').write_bytes(mp3_bytes())                       # ảnh chung cả thư mục
        (m / 'Album X' / 'Bài 2.mp3').write_bytes(mp3_bytes())
        (m / 'Album X' / 'cover.jpg').write_bytes(jpeg((200, 10, 10)))
        p = m / 'Có sẵn ảnh.mp3'; p.write_bytes(mp3_bytes())                         # ảnh + nghệ sĩ có sẵn trong file
        from mutagen.id3 import APIC
        t = ID3(); t.add(TPE1(encoding=3, text='Ca Sĩ Có Sẵn')); t.add(APIC(encoding=3, mime='image/jpeg', type=3, desc='', data=jpeg())); t.save(p)
        return m

    def run_tool(self, m, web, *extra):
        with mock.patch.dict(os.environ, {'TRA_CUU': 'co'}):
            return run(lambda argv: gan_anh_bia.main(argv, lookup=web.lookup()),
                       ['--input', str(m), '--output', str(self.tmp / 'lib'), *extra])

    def test_ghi_the_loai_va_tra_bu_cho_ket_qua_cu(self):
        m = self.make_music(); web = web_with_songs()
        for r in web.itunes[tra_cuu.norm('Lạc Trôi')]:
            r['primaryGenreName'] = 'V-Pop'
        cache = m / 'tra-cuu.json'
        q = {'title': 'Lạc Trôi', 'artist': ''}
        cache.write_text(json.dumps({'Lạc Trôi.m4a': {'query': q, 'status': 'ok', 'artist': 'Sơn Tùng M-TP', 'album': 'Lạc Trôi',
                                                       'art': None, 'src': 'iTunes', 'matched': 'Lạc Trôi'}}), encoding='utf-8')
        code, out = self.run_tool(m, web)
        self.assertEqual(code, 0, out)
        self.assertIn('Tra thể loại: Lạc Trôi', out)
        self.assertEqual(MP4(self.tmp / 'lib' / 'Lạc Trôi.m4a').tags['©gen'], ['V-Pop'])
        self.assertEqual(json.loads(cache.read_text(encoding='utf-8'))['Lạc Trôi.m4a']['genre'], 'V-Pop')
        n = len(web.calls)
        self.run_tool(m, web)
        self.assertFalse([c for c in web.calls[n:] if 'L%E1%BA%A1c' in c or 'Lạc' in urllib.parse.unquote(c)], 'đã có thể loại thì không tra lại')
        self.assertEqual(tai_len.read_track(self.tmp / 'lib' / 'Lạc Trôi.m4a')[0]['genre'], 'V-Pop')

    def test_tu_tim_nghe_si_va_tai_anh_bia(self):
        m = self.make_music(); web = web_with_songs()
        code, out = self.run_tool(m, web)
        self.assertEqual(code, 0, out)
        lib = self.tmp / 'lib'
        f = MP4(lib / 'Lạc Trôi.m4a')
        self.assertEqual(f.tags['\xa9ART'], ['Sơn Tùng M-TP']); self.assertEqual(f.tags['\xa9alb'], ['Lạc Trôi'])
        self.assertIn('covr', f.tags, 'phải gắn ảnh bìa tải về')
        self.assertTrue((m / 'Lạc Trôi.jpg').is_file(), 'ảnh tải về phải được lưu cạnh file nhạc, cùng tên')
        self.assertIn('Lạc Trôi.m4a  →  Sơn Tùng M-TP (nguồn: iTunes)', out)

        t = ID3(lib / 'Hello.mp3')
        self.assertNotIn('TPE1', t, 'không chắc thì không được gán nghệ sĩ')
        self.assertIn('Hello.mp3: ', out.split('Không chắc nghệ sĩ')[1])

        for n in ('Bài 1.mp3', 'Bài 2.mp3'):
            self.assertEqual(len(ID3(lib / 'Album X' / n).getall('APIC')), 1, 'phải dùng cover.jpg của thư mục: ' + n)
        self.assertNotIn('cover.jpg', out.split('Ảnh không khớp')[-1] if 'Ảnh không khớp' in out else '')
        thieu = out.split('Bài thiếu ảnh bìa')[1].split('\n\n')[0] if 'Bài thiếu ảnh bìa' in out else ''
        self.assertNotIn('Có sẵn ảnh.mp3', thieu, 'bài có sẵn ảnh trong file không được báo thiếu ảnh')
        self.assertNotIn('Vũ - Lạ Lùng', ' '.join(web.calls), 'bài đã có nghệ sĩ + ảnh thì không được tra')
        self.assertFalse(any('C%C3%B3 s%E1%BA%B5n' in c or 'Có sẵn' in c for c in web.calls), 'bài có sẵn đủ thông tin thì không tra')
        cache = json.loads((m / 'tra-cuu.json').read_text(encoding='utf-8'))
        self.assertEqual(cache['Lạc Trôi.m4a']['artist'], 'Sơn Tùng M-TP')

    def test_lan_sau_dung_ket_qua_da_ghi_nho_khong_tra_lai(self):
        m = self.make_music(); web = web_with_songs()
        songs = lambda: {k: v for k, v in md5_tree(self.tmp / 'lib').items() if k != 'bao-cao.txt'}
        self.run_tool(m, web); first = songs(); n = len(web.calls)
        code, out = self.run_tool(m, web)
        self.assertEqual(len(web.calls), n, 'lần chạy sau không được gọi mạng lại')
        self.assertEqual(songs(), first, 'file nhạc kết quả phải giống hệt lần trước (để không tải lên lại)')
        self.assertIn('Lạc Trôi.m4a  →  Sơn Tùng M-TP', out, 'vẫn báo nghệ sĩ đã tìm từ kết quả ghi nhớ')

    def test_sua_nghe_si_trong_tra_cuu_json(self):
        m = self.make_music(); web = web_with_songs()
        self.run_tool(m, web)
        cache = json.loads((m / 'tra-cuu.json').read_text(encoding='utf-8'))
        cache['Hello.mp3'].update(status='ok', artist='Adele', album='25')
        (m / 'tra-cuu.json').write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')
        code, out = self.run_tool(m, web, '--khong-tra-cuu')
        self.assertEqual(str(ID3(self.tmp / 'lib' / 'Hello.mp3')['TPE1']), 'Adele')

    def test_doi_ten_file_co_nghe_si_thi_khong_tra_nghe_si(self):
        m = self.make_music(); web = web_with_songs()
        (m / 'Hello.mp3').rename(m / 'Adele - Hello.mp3')
        web.add('Adele Hello', itunes=[('Hello', 'Adele', '25')])
        code, out = self.run_tool(m, web)
        t = ID3(self.tmp / 'lib' / 'Adele - Hello.mp3')
        self.assertEqual(str(t['TPE1']), 'Adele')
        self.assertEqual(len(t.getall('APIC')), 1, 'vẫn tra ảnh bìa theo đúng nghệ sĩ')
        self.assertTrue((m / 'Adele - Hello.jpg').is_file())

    def test_mat_mang_van_xu_ly_va_lan_sau_thu_lai(self):
        m = self.make_music(); web = web_with_songs(); web.offline = True
        code, out = self.run_tool(m, web)
        self.assertEqual(code, 0, out)
        self.assertIn('Không tra cứu được (mất mạng?)', out)
        self.assertTrue((self.tmp / 'lib' / 'Lạc Trôi.m4a').is_file(), 'vẫn phải xử lý bài')
        self.assertFalse((m / 'tra-cuu.json').exists(), 'không được ghi nhớ kết quả lỗi')
        web.offline = False
        code, out = self.run_tool(m, web)
        self.assertEqual(MP4(self.tmp / 'lib' / 'Lạc Trôi.m4a').tags['\xa9ART'], ['Sơn Tùng M-TP'])

    def test_bai_khong_chac_duoc_doan_theo_cac_bai_cung_thu_muc(self):
        m = self.tmp / 'music' / 'HOYO'; m.mkdir(parents=True)
        web = FakeWeb()
        for t in ('Song A', 'Song B', 'Song C'):
            (m / f'{t}.m4a').write_bytes(m4a_bytes())
            web.add(t, itunes=[(t, 'San-Z & HOYO-MiX', t)], deezer=[(t, 'San-Z', t)])
        (m / 'BITE!.m4a').write_bytes(m4a_bytes())
        web.add('BITE!', itunes=[('Bite', 'aespa', 'LEMONADE'), ('BITE', 'Troye Sivan', 'Blue'), ('BITE!', 'San-Z & HOYO-MiX', 'BITE!')],
                deezer=[('Bite', 'Jay Park', 'Bite'), ('BITE!', 'San-Z', 'BITE!')])
        code, out = self.run_tool(self.tmp / 'music', web)
        self.assertEqual(code, 0, out)
        self.assertEqual(MP4(self.tmp / 'lib' / 'HOYO' / 'BITE!.m4a').tags['\xa9ART'], ['San-Z & HOYO-MiX'])
        self.assertIn('BITE!.m4a  →  San-Z & HOYO-MiX (đoán theo các bài cùng thư mục)', out)
        self.assertNotIn('Không chắc nghệ sĩ', out)
        self.assertTrue((m / 'BITE!.jpg').is_file(), 'phải tải ảnh bìa của lựa chọn đã chọn')

    def test_thu_muc_chi_con_bai_moi_thi_doan_theo_thu_vien(self):
        # Đã xóa nhạc cũ trên máy sau khi tải lên: thư mục chỉ còn 1 bài mới, dùng nghệ sĩ trong thư viện trên Supabase
        m = self.tmp / 'music'; m.mkdir()
        (m / 'BITE!.m4a').write_bytes(m4a_bytes())
        web = FakeWeb()
        web.add('BITE!', itunes=[('Bite', 'aespa', 'LEMONADE'), ('BITE', 'Troye Sivan', 'Blue'), ('BITE!', 'San-Z & HOYO-MiX', 'BITE!')],
                deezer=[('Bite', 'Jay Park', 'Bite'), ('BITE!', 'San-Z', 'BITE!')])
        env = self.tmp / '.env'; env.write_text('', encoding='utf-8')
        code, out = self.run_tool(m, web, '--env-file', str(env))
        self.assertNotIn('\xa9ART', MP4(self.tmp / 'lib' / 'BITE!.m4a').tags, 'chưa có thư viện thì không đoán')
        (self.tmp / '.cache').mkdir()
        (self.tmp / '.cache' / 'thu-vien.json').write_text(json.dumps(
            {'artists': ['San-Z & HOYO-MiX'] * 2 + ['HOYO-MiX & San-Z', 'Đen Vâu']}), encoding='utf-8')
        code, out = self.run_tool(m, web, '--env-file', str(env))
        self.assertEqual(code, 0, out)
        self.assertEqual(MP4(self.tmp / 'lib' / 'BITE!.m4a').tags['\xa9ART'], ['San-Z & HOYO-MiX'])
        self.assertIn('BITE!.m4a  →  San-Z & HOYO-MiX (đoán theo nghệ sĩ trong thư viện của bạn)', out)

    def test_tach_ten_nhieu_nghe_si(self):
        sp = tra_cuu.split_artists
        self.assertEqual(sp('Sān-Z, HOYO-MiX & Jane Huang'), ['Sān-Z', 'HOYO-MiX', 'Jane Huang'])
        self.assertEqual(sp('HOYO-MiX & Sān-Z'), ['HOYO-MiX', 'Sān-Z'])
        self.assertEqual(sp('Đen feat. MIN x Vũ'), ['Đen', 'MIN', 'Vũ'])
        self.assertEqual(sp('Sơn Tùng M-TP và Snoop Dogg'), ['Sơn Tùng M-TP', 'Snoop Dogg'])
        self.assertEqual(sp('AC/DC'), ['AC/DC'])
        self.assertEqual(sp('Lil Nas X'), ['Lil Nas X'])
        self.assertEqual(sp('A / B; a'), ['A', 'B'], 'bỏ trùng không phân biệt hoa thường')
        self.assertEqual(sp(''), [])

    def test_anh_nghe_si_chi_lay_khi_chac_chan(self):
        w = FakeWeb()
        w.add_artist('HOYO-MiX', fans=900); w.add_artist('HOYO-MiX', fans=3); w.add_artist('HOYO-MiX Band', fans=99999)
        w.add_artist('Ymir', fans=1729); w.add_artist('Ymir', fans=19 * 20)
        w.add_artist('Vô Danh', picture=False)
        L = w.lookup()
        self.assertIn('/images/artist/', L.artist_image('hoyo mix') or '', 'trùng khít tên (bỏ qua dấu, hoa thường)')
        self.assertNotIn('Band', L.artist_image('HOYO-MiX'))
        self.assertIsNone(L.artist_image('Ymir'), 'hai người trùng tên, không ai nổi tiếng hơn hẳn')
        self.assertIsNone(L.artist_image('Vô Danh'), 'Deezer không có ảnh thật')
        self.assertIsNone(L.artist_image('Không Có'))

    def test_thu_muc_nhieu_nghe_si_khac_nhau_thi_khong_doan(self):
        m = self.tmp / 'music'; m.mkdir()
        web = FakeWeb()
        for t, a in (('Song A', 'Ca Si 1'), ('Song B', 'Ca Si 2'), ('Song C', 'Ca Si 3')):
            (m / f'{t}.m4a').write_bytes(m4a_bytes()); web.add(t, itunes=[(t, a, t)], deezer=[(t, a, t)])
        (m / 'Hello.m4a').write_bytes(m4a_bytes())
        web.add('Hello', itunes=[('Hello', 'Adele', '25'), ('Hello', 'Ca Si 1', 'x')], deezer=[('Hello', 'Lionel Richie', 'D')])
        code, out = self.run_tool(m, web)
        self.assertNotIn('\xa9ART', MP4(self.tmp / 'lib' / 'Hello.m4a').tags, 'không có nghệ sĩ áp đảo thì không được đoán')
        self.assertIn('Hello.m4a: ', out.split('Không chắc nghệ sĩ')[1])

    def test_thu_muc_nhac_trong_env(self):
        m = self.make_music()
        env = self.tmp / '.env'
        env.write_text(f'MUSIC_DIR={m}\nLIBRARY_DIR={self.tmp / "ket-qua"}\nTRA_CUU=khong\n', encoding='utf-8')
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop('TRA_CUU', None)
            code, out = run(gan_anh_bia.main, ['--env-file', str(env)])
        self.assertEqual(code, 0, out)
        self.assertTrue((self.tmp / 'ket-qua' / 'Vũ - Lạ Lùng.mp3').is_file())
        self.assertIn('Không tra cứu trên mạng', out)



# ======================================================================
class BaoMatTest(TempDir):
    """Các lớp bảo vệ: chỉ tải qua https, không dùng khóa bí mật, không lộ bí mật trong repo, CSP và SQL."""

    def test_tra_cuu_chi_tai_qua_https(self):
        for url in ('file:///C:/Windows/win.ini', 'http://example.com/a.jpg', 'ftp://x/y', '/etc/passwd', ''):
            with self.assertRaises(tra_cuu.LookupFailed, msg=url):
                tra_cuu.http_bytes(url)
            with self.assertRaises(tra_cuu.LookupFailed, msg=url):
                tra_cuu.http_json(url)

    def test_tra_cuu_gioi_han_dung_luong(self):
        class Resp(io.BytesIO):
            def __enter__(self): return self
            def __exit__(self, *a): self.close()
        big = b'x' * (tra_cuu.MAX_IMAGE + 10)
        with mock.patch.object(tra_cuu._opener, 'open', return_value=Resp(big)):
            with self.assertRaisesRegex(tra_cuu.LookupFailed, 'quá lớn'):
                tra_cuu.http_bytes('https://example.com/a.jpg')
        with mock.patch.object(tra_cuu._opener, 'open', return_value=Resp(b'{"ok": 1}')):
            self.assertEqual(tra_cuu.http_json('https://example.com/x'), {'ok': 1})

    def test_khong_theo_chuyen_huong_sang_http(self):
        h = tra_cuu._HttpsOnlyRedirect()
        req = urllib.request.Request('https://example.com/a')
        with self.assertRaises(urllib.error.URLError):
            h.redirect_request(req, None, 302, 'Found', {}, 'http://example.com/a')
        self.assertIsNotNone(h.redirect_request(req, None, 302, 'Found', {}, 'https://cdn.example.com/a'))

    def test_cau_hinh_supabase_an_toan(self):
        import base64
        jwt = lambda role: 'x.' + base64.urlsafe_b64encode(json.dumps({'role': role}).encode()).decode().rstrip('=') + '.y'
        ok = cau_hinh.supabase_problem
        self.assertIsNone(ok('https://abc.supabase.co', 'sb_publishable_abc'))
        self.assertIsNone(ok('https://abc.supabase.co', jwt('anon')))
        self.assertIsNone(ok('http://127.0.0.1:5000', KEY), 'máy chủ thử trên chính máy này')
        self.assertIn('https://', ok('http://abc.supabase.co', 'sb_publishable_abc'))
        self.assertIn('https://', ok('file:///x', 'sb_publishable_abc'))
        self.assertIn('BÍ MẬT', ok('https://abc.supabase.co', 'sb_secret_abc'))
        self.assertIn('BÍ MẬT', ok('https://abc.supabase.co', jwt('service_role')))
        self.assertIn('Thiếu', ok('https://abc.supabase.co', ''))

    def test_tai_len_tu_choi_cau_hinh_khong_an_toan_truoc_khi_hoi_mat_khau(self):
        lib = self.tmp / 'lib'; lib.mkdir()
        for url, key in (('http://example.com', 'sb_publishable_x'), ('https://example.com', 'sb_secret_x')):
            cfg = self.tmp / 'config.json'
            cfg.write_text(json.dumps({'url': url, 'publishableKey': key}), encoding='utf-8')
            with mock.patch('builtins.input', side_effect=AssertionError('không được hỏi email')), \
                 mock.patch('getpass.getpass', side_effect=AssertionError('không được hỏi mật khẩu')):
                code, out = run(tai_len.main, ['--dir', str(lib), '--config', str(cfg), '--env-file', str(self.tmp / 'khong-co.env')])
            self.assertEqual(code, 2, out)
            self.assertIn('Không dùng cấu hình Supabase này', out)

    def test_kiem_tra_tu_choi_khoa_bi_mat_khong_goi_mang(self):
        cfg = self.tmp / 'config.json'
        cfg.write_text(json.dumps({'url': 'https://abc.supabase.co', 'publishableKey': 'sb_secret_x'}), encoding='utf-8')
        with mock.patch('urllib.request.urlopen', side_effect=AssertionError('không được gửi khóa bí mật đi')):
            code, out = run(lambda argv: kiem_tra_supabase.main(cfg, self.tmp / 'khong-co.env'), [])
        self.assertEqual(code, 1, out)
        self.assertIn('✗ supabase/config.json dùng https:// và khóa công khai', out)

    # ---------- repo ----------
    def tracked(self):
        import subprocess
        try:
            out = subprocess.run(['git', 'ls-files', '-z'], cwd=ROOT, capture_output=True, check=True).stdout
        except (OSError, subprocess.CalledProcessError):
            self.skipTest('không có git')
        return [ROOT / f for f in out.decode('utf-8').split('\0') if f]

    def test_repo_khong_chua_bi_mat_va_nhac(self):
        import base64, re
        files = self.tracked()
        self.assertTrue(files)
        bad = []
        for f in files:
            rel = f.relative_to(ROOT).as_posix()
            if rel == '.env' or rel.startswith(('music/', 'music-library/', '.cache/')) or f.suffix.lower() in ('.mp3', '.m4a'):
                bad.append(f'{rel}: không được đưa lên GitHub')
            if not f.is_file() or f.suffix.lower() in ('.png', '.jpg'):
                continue
            text = f.read_text(encoding='utf-8', errors='ignore')
            for m in re.finditer(r'sb_secret_[A-Za-z0-9_-]{8,}', text):
                bad.append(f'{rel}: khóa bí mật {m.group()[:14]}…')
            for m in re.finditer(r'eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}', text):
                try:
                    part = m.group(1)
                    if json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4))).get('role') == 'service_role':
                        bad.append(f'{rel}: khóa service_role')
                except ValueError:
                    pass
            for m in re.finditer(r'^[ \t]*SUPABASE_PASSWORD[ \t]*=[ \t]*([^\s#]+)', text, re.M):
                if m.group(1) not in ('...', '…') and rel != 'tests/test_tools.py':   # mẫu để trống / "…" thì được
                    bad.append(f'{rel}: có mật khẩu')
        self.assertEqual(bad, [])
        ignore = (ROOT / '.gitignore').read_text(encoding='utf-8').split()
        for need in ('.env', 'music/', 'music-library/', '.cache/'):
            self.assertIn(need, ignore)

    def test_cau_hinh_app_va_csp_khop_nhau(self):
        import re
        cfg = json.loads((ROOT / 'supabase' / 'config.json').read_text(encoding='utf-8'))
        self.assertIsNone(cau_hinh.supabase_problem(cfg['url'], cfg['publishableKey']))
        html = (ROOT / 'index.html').read_text(encoding='utf-8')
        csp = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', html).group(1)
        rules = {r.split()[0]: r.split()[1:] for r in csp.split(';') if r.strip()}
        url = cfg['url'].rstrip('/')
        self.assertEqual(rules['default-src'], ["'none'"])
        self.assertEqual(rules['script-src'], ["'self'"], 'không cho mã nhúng / eval / mã từ trang khác')
        self.assertEqual(rules['connect-src'], ["'self'", url, 'https://lrclib.net'], 'chỉ kết nối tới app, project Supabase và LRCLIB')
        self.assertIn(url, rules['media-src'])
        for d in ('object-src', 'base-uri', 'form-action'):
            self.assertEqual(rules[d], ["'none'"], d)
        self.assertNotRegex(html, r'<script(?![^>]*\bsrc=)', 'không có mã JavaScript viết thẳng trong index.html')
        self.assertNotRegex(html, r'\son[a-z]+=', 'không có thuộc tính onclick=… trong index.html')
        self.assertIn('name="referrer" content="no-referrer"', html)

    def test_file_bat_va_python_chay_duoc_tren_windows(self):
        # .bat xuống dòng kiểu Linux (LF): cmd đọc sai, chạy ra lệnh lạ ("'ww.python.org' is not recognized…")
        for bat in ROOT.glob('*.bat'):
            data = bat.read_bytes()
            self.assertEqual(data.count(b'\n'), data.count(b'\r\n'), f'{bat.name} phải xuống dòng kiểu Windows (CRLF)')
        self.assertIn('*.bat text eol=crlf', (ROOT / '.gitattributes').read_text(encoding='utf-8'))
        import warnings
        for py in list((ROOT / 'tools').glob('*.py')) + list((ROOT / 'tests').glob('*.py')):
            with warnings.catch_warnings():
                warnings.simplefilter('error', SyntaxWarning)
                compile(py.read_text(encoding='utf-8'), str(py), 'exec')     # ví dụ "\K" trong chuỗi: cảnh báo khi chạy

    def test_setup_sql(self):
        sql = (ROOT / 'supabase' / 'setup.sql').read_text(encoding='utf-8')
        for need in ('enable row level security', 'revoke all on public.tracks from anon',
                     'revoke truncate, references, trigger on public.tracks from authenticated',
                     "starts_with(audio_path, owner::text || '/music/')", "public, file_size_limit",
                     "array['music', 'covers', 'artists', 'profile', 'playlists']",
                     'alter table public.playlists enable row level security', 'revoke all on public.playlists from anon',
                     'revoke truncate, references, trigger on public.playlists from authenticated',
                     "starts_with(cover_path, owner::text || '/playlists/')",
                     'alter table public.listening enable row level security', 'revoke all on public.listening from anon',
                     'revoke truncate, references, trigger on public.listening from authenticated',
                     "device ~ '^[0-9a-z]{8,32}$'", "jsonb_typeof(log) = 'object'",
                     'add column if not exists liked boolean', 'add column if not exists features jsonb',
                     "jsonb_typeof(features) = 'object'"):
            if need == "public, file_size_limit":
                self.assertRegex(sql, r"values \('library', 'library', false"); continue
            self.assertIn(need, sql)
        self.assertNotIn('service_role', sql.replace('(service_role / secret)', ''), 'không cấp quyền gì cho service_role')
        try:
            import pglast
        except ImportError:
            self.skipTest('chưa cài pglast')
        pglast.parse_sql(sql)


class AnhTramTest(unittest.TestCase):
    def test_moi_tam_trang_co_anh_va_dung_mau(self):
        import re
        lib = (ROOT / 'lib.js').read_text(encoding='utf-8')
        moods = dict(re.findall(r"\{ id: '(\w+)'.*?c: \['(#[0-9a-f]{6})'", lib))
        self.assertGreaterEqual(len(moods), 7)
        for m, c0 in moods.items():
            self.assertIn(m, tao_anh_tram.THEMES, 'thiếu chủ đề cho tâm trạng ' + m)
            self.assertEqual(tao_anh_tram.THEMES[m][0], c0, 'màu lệch với lib.js: ' + m)
            self.assertTrue((ROOT / 'icons' / 'st' / (m + '.jpg')).is_file(), 'chưa vẽ ảnh ' + m)

    def test_ve_anh_dung_co_va_co_dinh(self):
        with tempfile.TemporaryDirectory() as d:
            a = tao_anh_tram.make('focus', d)
            first = Path(a).read_bytes()
            with Image.open(a) as im:
                self.assertEqual(im.size, (tao_anh_tram.SIZE, tao_anh_tram.SIZE))
                self.assertEqual(im.format, 'JPEG')
            tao_anh_tram.make('focus', d)
            self.assertEqual(Path(a).read_bytes(), first, 'chạy lại phải ra đúng ảnh cũ')


if __name__ == '__main__':
    unittest.main()
