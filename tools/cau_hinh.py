"""Cấu hình chung cho các script trong tools/: đọc file .env (ở thư mục giai-dieu) và biến môi trường.

Các khóa trong .env (đều không bắt buộc):
    MUSIC_DIR=D:\\Nhac             thư mục nhạc gốc (mặc định: giai-dieu\\music)
    LIBRARY_DIR=D:\\Nhac-da-xu-ly  thư mục kết quả đã gắn ảnh bìa / tên bài (mặc định: giai-dieu\\music-library)
    TRA_CUU=khong                  tắt việc tự tra nghệ sĩ / ảnh bìa trên mạng (mặc định: bật)
    SUPABASE_EMAIL=…               tài khoản Supabase dùng cho tai_len.py
    SUPABASE_PASSWORD=…            bỏ trống thì script hỏi khi chạy
"""
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent          # thư mục giai-dieu
ENV_FILE = HERE / '.env'


def load_env(path=ENV_FILE):
    env = {}
    path = Path(path)
    if path.is_file():
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def settings(env_file=ENV_FILE):
    """Giá trị trong .env, bị biến môi trường cùng tên ghi đè."""
    keys = ('SUPABASE_', 'MUSIC_DIR', 'LIBRARY_DIR', 'TRA_CUU')
    return {**load_env(env_file), **{k: v for k, v in os.environ.items() if k.startswith(keys)}}


def music_dir(env_file=ENV_FILE):
    v = settings(env_file).get('MUSIC_DIR')
    return Path(os.path.expandvars(v)).expanduser() if v else HERE / 'music'


def library_dir(env_file=ENV_FILE):
    v = settings(env_file).get('LIBRARY_DIR')
    return Path(os.path.expandvars(v)).expanduser() if v else HERE / 'music-library'


def lookup_enabled(env_file=ENV_FILE):
    return settings(env_file).get('TRA_CUU', '').strip().lower() not in ('khong', 'không', '0', 'no', 'off', 'false')


def supabase_problem(url, key):
    """Lý do không được dùng cấu hình Supabase này, hoặc None nếu an toàn:
    - phải là https:// (mật khẩu không bao giờ đi qua kết nối không mã hóa; http chỉ cho máy chủ thử trên chính máy này);
    - khóa phải là khóa CÔNG KHAI: khóa bí mật (secret / service_role) bỏ qua mọi quy tắc phân quyền, không được dùng ở đây."""
    import base64, json, urllib.parse
    u = urllib.parse.urlsplit(str(url or ''))
    if not (u.scheme == 'https' or (u.scheme == 'http' and u.hostname in ('127.0.0.1', 'localhost'))) or not u.hostname:
        return f'URL Supabase phải bắt đầu bằng https:// ({url})'
    key = str(key or '')
    role = None
    try:
        part = key.split('.')[1]
        role = json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4))).get('role')
    except (IndexError, ValueError, AttributeError):
        pass
    if key.lower().startswith('sb_secret_') or role == 'service_role':
        return ('Đây là khóa BÍ MẬT (secret / service_role). Chỉ dùng khóa công khai (publishable / anon); '
                'nếu khóa bí mật đã lộ, hãy tạo khóa mới trong Supabase → Project Settings → API Keys.')
    if not key:
        return 'Thiếu khóa công khai (publishableKey)'
    return None


def library_file(env_file=ENV_FILE):
    """Danh sách nghệ sĩ của thư viện trên Supabase (tai_len.py ghi sau mỗi lần chạy), để gan_anh_bia.py đoán
    nghệ sĩ cho bài mới kể cả khi thư mục nhạc chỉ còn vài bài (bạn đã xóa nhạc cũ sau khi tải lên).
    Nằm cạnh file .env, trong thư mục .cache (không đưa lên GitHub)."""
    return Path(env_file).resolve().parent / '.cache' / 'thu-vien.json'


def library_artists(env_file=ENV_FILE):
    import json
    try:
        return [a for a in json.loads(library_file(env_file).read_text(encoding='utf-8')).get('artists', []) if a]
    except (OSError, ValueError, AttributeError):
        return []
