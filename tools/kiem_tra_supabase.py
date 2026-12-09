"""Kiểm tra project Supabase của Giai Điệu đã cài đặt đúng và an toàn chưa.

Chạy SAU KHI đã chạy supabase/setup.sql:      py tools/kiem_tra_supabase.py
Script chỉ ĐỌC, không thay đổi gì trên Supabase. Kiểm tra:
  1. supabase/config.json dùng https:// và khóa CÔNG KHAI (không phải khóa bí mật), khóa hợp lệ;
  2. đã tắt đăng ký tài khoản mới (để người lạ không tạo tài khoản rồi dùng hết dung lượng của bạn);
  3. đã có bảng tracks, playlists, listening (và cột liked), người CHƯA đăng nhập không đọc được bảng nào;
  4. kho "library" là riêng tư: người chưa đăng nhập không xem / tải được file;
  5. (nếu .env có email + mật khẩu) đăng nhập được và đọc được danh sách bài của bạn.
"""
import json, os, sys, urllib.error, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tai_len import CONFIG, ENV_FILE, ApiError, Supabase, load_env  # noqa: E402
from cau_hinh import supabase_problem  # noqa: E402


def call(url, key, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url + path, data=data, method=method,
                                 headers={'apikey': key, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read().decode()
            return r.status, json.loads(raw) if raw[:1] in '[{' else raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, raw
    except urllib.error.URLError as e:
        return 0, str(e.reason)


def main(config=CONFIG, env_file=ENV_FILE):
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    cfg = json.loads(Path(config).read_text(encoding='utf-8'))
    url, key, bucket = cfg['url'].rstrip('/'), cfg['publishableKey'], cfg.get('bucket', 'library')
    results = []

    def check(ok, label, fix=''):
        results.append(ok)
        print(('✓ ' if ok else '✗ ') + label + ('' if ok or not fix else f'\n    → {fix}'))

    problem = supabase_problem(url, key)
    check(not problem, 'supabase/config.json dùng https:// và khóa công khai', problem or '')
    if problem:
        return 1                                         # không gửi khóa bí mật / gửi qua http đi đâu cả

    s, settings = call(url, key, 'GET', '/auth/v1/settings')
    check(s == 200, f'Khóa công khai hợp lệ ({url})',
          f'Kiểm tra lại url / publishableKey trong supabase/config.json (mã lỗi {s}).')
    if s != 200:
        return 1
    check(bool(settings.get('disable_signup')), 'Đã tắt đăng ký tài khoản mới',
          'Supabase → Authentication → Sign In / Providers → tắt "Allow new users to sign up" '
          '(làm SAU khi đã tạo tài khoản cho bạn).')

    s, body = call(url, key, 'GET', '/rest/v1/tracks?select=id&limit=1')
    missing = isinstance(body, dict) and body.get('code') in ('PGRST205', '42P01')
    check(not missing, 'Đã có bảng tracks', 'Chạy file supabase/setup.sql trong SQL Editor của Supabase.')
    if not missing:
        check(s in (401, 403) or (s == 200 and body == []),
              'Người chưa đăng nhập KHÔNG đọc được bảng tracks',
              f'Bảng đang mở cho người lạ (mã {s}). Chạy lại supabase/setup.sql để bật phân quyền.')

    s, body = call(url, key, 'GET', '/rest/v1/playlists?select=id&limit=1')
    missing_pl = isinstance(body, dict) and body.get('code') in ('PGRST205', '42P01')
    check(not missing_pl, 'Đã có bảng playlists (đồng bộ playlist giữa các máy)',
          'Chạy lại TOÀN BỘ file supabase/setup.sql trong SQL Editor của Supabase (an toàn, không mất dữ liệu).')
    if not missing_pl:
        check(s in (401, 403) or (s == 200 and body == []),
              'Người chưa đăng nhập KHÔNG đọc được bảng playlists',
              f'Bảng đang mở cho người lạ (mã {s}). Chạy lại supabase/setup.sql để bật phân quyền.')

    s, body = call(url, key, 'GET', '/rest/v1/listening?select=device&limit=1')
    missing_ls = isinstance(body, dict) and body.get('code') in ('PGRST205', '42P01')
    check(not missing_ls, 'Đã có bảng listening (đồng bộ biểu đồ thời gian nghe giữa các máy)',
          'Chạy lại TOÀN BỘ file supabase/setup.sql trong SQL Editor của Supabase (an toàn, không mất dữ liệu).')
    if not missing_ls:
        check(s in (401, 403) or (s == 200 and body == []),
              'Người chưa đăng nhập KHÔNG đọc được bảng listening',
              f'Bảng đang mở cho người lạ (mã {s}). Chạy lại supabase/setup.sql để bật phân quyền.')

    # Kho riêng tư luôn trả "Bucket not found" cho người chưa đăng nhập (dù kho có tồn tại),
    # nên ở đây chỉ kiểm tra được là KHÔNG lộ ra ngoài; việc kho có tồn tại được kiểm tra sau khi đăng nhập.
    s, body = call(url, key, 'POST', f'/storage/v1/object/list/{bucket}', {'prefix': '', 'limit': 5})
    check(s >= 400 or body == [], f'Người chưa đăng nhập KHÔNG xem được file trong kho "{bucket}"',
          'Kho đang lộ danh sách file. Chạy lại supabase/setup.sql.')
    s, _ = call(url, key, 'POST', f'/storage/v1/object/sign/{bucket}/x/music/x.mp3', {'expiresIn': 60})
    check(s >= 400, f'Người chưa đăng nhập KHÔNG tạo được link tải file trong kho "{bucket}"',
          'Kho đang cho người lạ tạo link tải. Chạy lại supabase/setup.sql.')
    s, _ = call(url, key, 'GET', f'/storage/v1/object/public/{bucket}/x')
    check(s >= 400, f'Không tải được file qua đường link công khai của kho "{bucket}"',
          'Kho đang ở chế độ công khai. Chạy lại supabase/setup.sql.')

    env = {**load_env(Path(env_file)), **{k: v for k, v in os.environ.items() if k.startswith('SUPABASE_')}}
    if env.get('SUPABASE_EMAIL') and env.get('SUPABASE_PASSWORD'):
        sb = Supabase(url, key, bucket)
        try:
            sb.login(env['SUPABASE_EMAIL'], env['SUPABASE_PASSWORD'])
        except ApiError as e:
            check(False, f'Đăng nhập bằng {env["SUPABASE_EMAIL"]}', f'{e.message}. Kiểm tra email / mật khẩu trong .env, '
                  'và tài khoản đã được tạo (Authentication → Users → Add user).')
        else:
            check(True, f'Đăng nhập bằng {env["SUPABASE_EMAIL"]} được')
            if not missing:
                n = len(sb.list_tracks())
                check(True, f'Đọc được danh sách bài của bạn ({n} bài)')
                try:
                    sb._req('GET', '/rest/v1/tracks?select=liked,liked_at&limit=1')
                    check(True, 'Bảng tracks có cột liked (đồng bộ bài đã thích giữa các máy)')
                except ApiError as e:
                    check(False, 'Bảng tracks có cột liked (đồng bộ bài đã thích giữa các máy)',
                          f'{e.message}. Chạy lại TOÀN BỘ file supabase/setup.sql trong SQL Editor của Supabase.')
                try:
                    sb._req('GET', '/rest/v1/tracks?select=genre,features&limit=1')
                    check(True, 'Bảng tracks có cột genre, features (playlist theo tâm trạng)')
                except ApiError as e:
                    check(False, 'Bảng tracks có cột genre, features (playlist theo tâm trạng)',
                          f'{e.message}. Chạy lại TOÀN BỘ file supabase/setup.sql trong SQL Editor của Supabase.')
            try:
                sb._req('POST', f'/storage/v1/object/list/{bucket}', {'prefix': f'{sb.uid}/', 'limit': 1})
                check(True, f'Đã có kho "{bucket}" và bạn đọc được thư mục của mình')
            except ApiError as e:
                check(False, f'Đã có kho "{bucket}"', f'{e.message}. Chạy file supabase/setup.sql trong SQL Editor của Supabase.')
    else:
        print('– Bỏ qua kiểm tra đăng nhập và kho (chưa có SUPABASE_EMAIL / SUPABASE_PASSWORD trong .env)')

    bad = results.count(False)
    print(f'\n{len(results) - bad}/{len(results)} mục đạt.' + (' Sửa các mục ✗ ở trên rồi chạy lại.' if bad else ' Project đã sẵn sàng.'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
