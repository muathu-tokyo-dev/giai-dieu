"""Chạy toàn bộ test của Giai Điệu.

  1. Test của web app (lib.js, app.js) trong trình duyệt headless (Edge hoặc Chrome).
  2. Test của các script Python trong tools/ (tests/test_tools.py).

Cách dùng (từ thư mục giai-dieu):
    py tests/run.py              # chạy cả hai phần
    py tests/run.py --web        # chỉ test web app
    py tests/run.py --python     # chỉ test script Python
    py tests/run.py --serve      # mở trang test web app để xem trực tiếp trong trình duyệt
"""
import http.server, json, os, shutil, subprocess, sys, tempfile, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TIMEOUT = 120
result = {}
done = threading.Event()
FAKE = None   # máy chủ Supabase giả cho test web (tests/fake_supabase.py)


def make_dash_m4a():
    """File M4A dạng DASH THẬT (như tải từ YouTube: sidx / moof / mdat lặp lại), 3 giây tiếng bíp 440 Hz, AAC.
    Tạo lúc chạy test bằng PyAV (không đưa file âm thanh vào repo). Trả về None nếu chưa cài PyAV / numpy."""
    try:
        import io, math, av, numpy as np
    except ImportError:
        return None
    buf = io.BytesIO()
    with av.open(buf, 'w', format='mp4', options={'movflags': 'empty_moov+default_base_moof+dash+frag_keyframe',
                                                     'frag_duration': '500000'}) as o:
        o.metadata['title'] = 'Bài DASH thật'
        o.metadata['artist'] = 'Nghệ sĩ Thử'
        st = o.add_stream('aac', rate=44100, layout='stereo')
        st.bit_rate = 64000
        sr, n = 44100, 44100 * 3
        x = (0.2 * np.sin(2 * math.pi * 440 * np.arange(n) / sr)).astype(np.float32)
        data = np.stack([x, x])
        for i in range(0, n, 1024):
            fr = av.AudioFrame.from_ndarray(data[:, i:i + 1024].copy(), format='fltp', layout='stereo')
            fr.sample_rate, fr.pts = sr, i
            for pkt in st.encode(fr):
                o.mux(pkt)
        for pkt in st.encode(None):
            o.mux(pkt)
    return buf.getvalue()


def check_m4a(data):
    """Đọc file M4A bằng PyAV (ffmpeg): các khối ngoài cùng, thời lượng, số gói âm thanh, số mẫu giải mã được, thông tin bài."""
    import io, struct, av
    names, p = [], 0
    while p + 8 <= len(data):
        size, = struct.unpack('>I', data[p:p + 4])
        if size == 1:
            size, = struct.unpack('>Q', data[p + 8:p + 16])
        names.append(data[p + 4:p + 8].decode('latin-1'))
        if size < 8:
            break
        p += size
    with av.open(io.BytesIO(data)) as c:
        st = c.streams.audio[0]
        pkts = [pk for pk in c.demux(st) if pk.size]
        c.seek(0)
        samples = sum(f.samples for f in c.decode(st))
        return {'boxes': names, 'codec': st.codec_context.name, 'packets': len(pkts), 'samples': samples,
                'bytes': sum(pk.size for pk in pkts),
                'duration': float(st.duration * st.time_base) if st.duration else c.duration / 1e6,
                'title': c.metadata.get('title', ''), 'artist': c.metadata.get('artist', '')}


DASH_M4A = []


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html'}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        # Trong lúc test, app đọc cấu hình trỏ tới máy chủ Supabase GIẢ, không bao giờ gọi project thật.
        if FAKE and self.path.split('?')[0] == '/supabase/config.json':
            from fake_supabase import KEY
            data = json.dumps({'url': FAKE.url, 'publishableKey': KEY, 'bucket': 'library'}).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
            return
        if FAKE and self.path.split('?')[0] in ('/', '/index.html'):
            # Giữ nguyên chính sách bảo mật (CSP) của app, chỉ đổi project Supabase thật thành máy chủ giả, và cho
            # phép eval: trang test đọc trạng thái app bằng w.eval(...). Vi phạm CSP nào khác cũng làm test báo lỗi.
            real = json.load(open(os.path.join(ROOT, 'supabase', 'config.json'), encoding='utf-8'))['url'].rstrip('/')
            html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
            assert html.count(real) == 2, 'CSP trong index.html phải có đúng URL Supabase của supabase/config.json'
            html = html.replace(real, FAKE.url).replace("script-src 'self'", "script-src 'self' 'unsafe-eval'")
            data = html.encode()
            self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
            return
        if self.path == '/__fixture/dash-remux.json':  # chuẩn để so: chính file mẫu, đóng gói lại bằng tools/gan_anh_bia.py
            try:
                import tempfile
                sys.path.insert(0, os.path.join(ROOT, 'tools'))
                from gan_anh_bia import remux_m4a
                if not DASH_M4A:
                    DASH_M4A.append(make_dash_m4a())
                with tempfile.TemporaryDirectory() as tmp:
                    a, b = os.path.join(tmp, 'a.m4a'), os.path.join(tmp, 'b.m4a')
                    open(a, 'wb').write(DASH_M4A[0])
                    remux_m4a(a, b)
                    res = check_m4a(open(b, 'rb').read())
            except Exception as e:
                res = {'error': f'{type(e).__name__}: {e}'}
            data = json.dumps(res, ensure_ascii=False).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
            return
        if self.path == '/__fixture/dash.m4a':
            if not DASH_M4A:
                DASH_M4A.append(make_dash_m4a())
            if not DASH_M4A[0]:
                self.send_error(404, 'chưa cài PyAV'); return
            self.send_response(200); self.send_header('Content-Type', 'audio/mp4')
            self.send_header('Content-Length', str(len(DASH_M4A[0]))); self.end_headers(); self.wfile.write(DASH_M4A[0])
            return
        super().do_GET()

    def do_POST(self):
        if self.path == '/__check/m4a':                 # kiểm tra file app tạo ra bằng ffmpeg (PyAV)
            body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
            try:
                res = check_m4a(body)
            except Exception as e:
                res = {'error': f'{type(e).__name__}: {e}'}
            data = json.dumps(res, ensure_ascii=False).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
            return
        if self.path != '/__result':
            self.send_error(404); return
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        result.update(json.loads(body))
        self.send_response(204); self.end_headers()
        done.set()

    def log_message(self, *a):
        pass


def find_browser():
    cands = [shutil.which(n) for n in ('msedge', 'chrome', 'google-chrome', 'chromium')]
    for base in (os.environ.get('ProgramFiles(x86)', ''), os.environ.get('ProgramFiles', ''), os.environ.get('LOCALAPPDATA', '')):
        cands += [os.path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
                  os.path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe')]
    return next((c for c in cands if c and os.path.isfile(c)), None)


def run_python_tests():
    print('\n== Test script Python (tools/) ==', flush=True)
    env = {**os.environ, 'PYTHONIOENCODING': 'utf-8'}
    return subprocess.call([sys.executable, '-W', 'ignore', '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py', '-v'],
                           cwd=ROOT, env=env)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    web, py = '--python' not in sys.argv, '--web' not in sys.argv
    code = run_web_tests() if web else 0
    if py:
        code = max(code, 1 if run_python_tests() else 0)
    print('\nKẾT QUẢ CHUNG:', 'ĐẠT' if code == 0 else 'CÓ LỖI')
    return code


def run_web_tests():
    print('== Test web app (trình duyệt) ==', flush=True)
    global FAKE
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from fake_supabase import FakeSupabase
    FAKE = FakeSupabase(control=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    url = f'http://127.0.0.1:{srv.server_address[1]}/tests/index.html'
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    if '--serve' in sys.argv:
        print('Mở trong trình duyệt:', url, '(Ctrl+C để dừng)')
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            return 0
    browser = find_browser()
    if not browser:
        print('Không tìm thấy Edge hoặc Chrome.'); return 2
    profile = tempfile.mkdtemp(prefix='giaidieu-test-')
    proc = subprocess.Popen([browser, '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
                             '--autoplay-policy=no-user-gesture-required', '--mute-audio',
                             f'--user-data-dir={profile}', url],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        if not done.wait(TIMEOUT):
            print(f'Hết thời gian chờ ({TIMEOUT} giây), test không gửi kết quả về.'); return 2
    finally:
        proc.kill(); proc.wait()
        srv.shutdown(); FAKE.close()
        shutil.rmtree(profile, ignore_errors=True)

    res = result.get('results', [])
    mark = {'pass': '✓', 'fail': '✗', 'skip': '–'}
    for r in res:
        print(f"{mark[r['status']]} {r['name']}  ({r['ms']} ms)")
        if r.get('msg'):
            print('    ' + r['msg'].replace('\n', '\n    '))
    n = {k: sum(r['status'] == k for r in res) for k in mark}
    print(f"\n{n['pass']} đạt, {n['fail']} lỗi, {n['skip']} bỏ qua — {result.get('ua', '')}")
    return 1 if n['fail'] or not res else 0


if __name__ == '__main__':
    sys.exit(main())
