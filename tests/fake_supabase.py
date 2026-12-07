"""Máy chủ Supabase GIẢ, chạy trong bộ nhớ, để kiểm thử tools/*.py và phần đồng bộ của web app
mà không đụng tới project thật.

Chỉ làm giống những API mà Giai Điệu dùng:
  POST   /auth/v1/token?grant_type=password | refresh_token      POST /auth/v1/logout
  GET    /auth/v1/settings
  GET/POST/PATCH/DELETE /rest/v1/tracks                          (lọc id=eq.…, select, limit, offset)
  POST   /storage/v1/object/<bucket>/<path>  (x-upsert)          DELETE /storage/v1/object/<bucket>
  GET    /storage/v1/object/authenticated/<bucket>/<path>        POST /storage/v1/object/list/<bucket>
  GET    /storage/v1/object/public/<bucket>/<path>
và mô phỏng quy tắc phân quyền của supabase/setup.sql: mỗi tài khoản chỉ thấy / sửa dòng và file của mình.
Có CORS để trang test trong trình duyệt gọi được. Với control=True có thêm /__control/* để test điều khiển
dữ liệu (thêm / sửa / xóa bài, làm hết hạn token, giả lập máy chủ lỗi).
Lưu ý: đây KHÔNG thay thế việc kiểm tra quy tắc phân quyền trên project Supabase thật.
"""
import base64, datetime, json, threading, time, urllib.parse, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = 'sb_publishable_test'
BUCKET = 'library'
MAX_FILE = 50 * 1024 * 1024
MIMES = {'audio/mpeg', 'audio/mp4', 'image/jpeg'}
COLUMNS = ['id', 'owner', 'title', 'artist', 'album', 'track_no', 'duration', 'size', 'mime', 'audio_path',
           'cover_path', 'source_name', 'sha256', 'created_at', 'updated_at']
CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-upsert, prefer, cache-control, x-client-info',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Type',
}


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


class FakeSupabase:
    def __init__(self, control=False):
        self.control = control
        self.users = {}            # email -> {id, password}
        self.reset()
        self.lock = threading.Lock()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, status, body=None, ctype='application/json'):
                data = body if isinstance(body, bytes) else (b'' if body is None else json.dumps(body).encode())
                self.send_response(status)
                for k, v in CORS.items():
                    self.send_header(k, v)
                self.send_header('Content-Type', ctype)
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _handle(self):
                n = int(self.headers.get('Content-Length') or 0)
                body = self.rfile.read(n) if n else b''
                with fake.lock:
                    fake.log.append((self.command, self.path))
                    out = fake.handle(self.command, self.path, self.headers, body)
                self._send(*out)

            def do_OPTIONS(self):
                self._send(204)

            do_GET = do_POST = do_PATCH = do_DELETE = _handle

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def reset(self):
        self.tokens = {}           # token -> (uid, hết hạn lúc)
        self.refresh = {}          # refresh token -> uid
        self.rows = []
        self.objects = {}          # (bucket, path) -> (bytes, mime)
        self.log = []              # (method, path) của mọi yêu cầu
        self.token_ttl = 3600
        # Các "công tắc" để giả lập project chưa cài đặt / cài đặt sai / máy chủ lỗi
        self.disable_signup = True
        self.has_table = True
        self.has_bucket = True
        self.anon_can_read = False
        self.bucket_public = False
        self.fail_all = False

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def add_user(self, email, password):
        if email in self.users:
            return self.users[email]['id']
        uid = str(uuid.uuid4())
        self.users[email] = {'id': uid, 'password': password}
        return uid

    def add_track(self, uid, row, audio=None, cover=None):
        """Thêm một bài (như tools/tai_len.py) cho tài khoản uid, kèm file nhạc / ảnh bìa nếu có."""
        tid = row.get('id') or str(uuid.uuid4())
        ext = '.m4a' if row.get('mime') == 'audio/mp4' else '.mp3'
        r = {c: None for c in COLUMNS} | {'artist': '', 'album': '', 'track_no': 0, 'duration': 0, 'size': 0,
                                           'mime': 'audio/mpeg', 'source_name': tid, 'sha256': uuid.uuid4().hex}
        r |= row | {'id': tid, 'owner': uid, 'created_at': now_iso(), 'updated_at': now_iso(),
                    'audio_path': f'{uid}/music/{tid}{ext}'}
        if audio is not None:
            r['size'] = len(audio)
            self.objects[(BUCKET, r['audio_path'])] = (audio, r['mime'])
        if cover is not None:
            r['cover_path'] = f'{uid}/covers/{tid}.jpg'
            self.objects[(BUCKET, r['cover_path'])] = (cover, 'image/jpeg')
        self.rows.append(r)
        return r

    # ---------------------------------------------------------------
    def _session(self, uid):
        tok, ref = uuid.uuid4().hex, uuid.uuid4().hex
        self.tokens[tok] = (uid, time.time() + self.token_ttl)
        self.refresh[ref] = uid
        email = next((e for e, u in self.users.items() if u['id'] == uid), '')
        return {'access_token': tok, 'refresh_token': ref, 'expires_in': self.token_ttl,
                'user': {'id': uid, 'email': email}}

    def _uid(self, headers):
        auth = headers.get('Authorization', '')
        t = self.tokens.get(auth[7:]) if auth.startswith('Bearer ') else None
        if not t or t[1] < time.time():
            return None
        return t[0]

    def _control(self, method, path, data):
        b64 = lambda s: base64.b64decode(s) if s else None
        if path == '/__control/reset':
            self.reset(); return 200, {}
        if path == '/__control/add_user':
            return 200, {'id': self.add_user(data['email'], data['password'])}
        if path == '/__control/add_track':
            uid = self.users[data['email']]['id']
            r = self.add_track(uid, data.get('row', {}), b64(data.get('audio')), b64(data.get('cover')))
            return 200, {k: r[k] for k in COLUMNS}
        if path == '/__control/update_track':
            r = next(r for r in self.rows if r['id'] == data['id'])
            r.update(data.get('row', {}), updated_at=now_iso())
            if data.get('audio'):
                self.objects[(BUCKET, r['audio_path'])] = (b64(data['audio']), r['mime'])
                r['size'] = len(b64(data['audio']))
            return 200, {}
        if path == '/__control/delete_track':
            r = next(r for r in self.rows if r['id'] == data['id'])
            self.rows.remove(r)
            for p in (r['audio_path'], r['cover_path']):
                self.objects.pop((BUCKET, p), None)
            return 200, {}
        if path == '/__control/put_object':            # đặt / xóa một file trong thư mục của tài khoản
            uid = self.users[data['email']]['id']
            key = (BUCKET, f"{uid}/{data['path']}")
            if data.get('data') is None:
                self.objects.pop(key, None)
            else:
                self.objects[key] = (b64(data['data']), data.get('mime', 'image/jpeg'))
            return 200, {'path': key[1]}
        if path == '/__control/expire_tokens':        # máy chủ coi mọi token hiện tại là hết hạn
            self.tokens = {k: (v[0], 0) for k, v in self.tokens.items()}
            return 200, {}
        if path == '/__control/revoke_sessions':      # thu hồi hẳn phiên đăng nhập (đổi mật khẩu, …)
            self.tokens, self.refresh = {}, {}
            return 200, {}
        if path == '/__control/set':
            for k, v in data.items():
                setattr(self, k, v)
            return 200, {}
        if path == '/__control/state':
            rows = [{k: r[k] for k in COLUMNS} for r in self.rows]
            return 200, {'rows': rows, 'objects': [k[1] for k in self.objects],
                         'log': [f'{m} {p}' for m, p in self.log if not p.startswith('/__control')]}
        return 404, {'message': 'unknown control'}

    def handle(self, method, path, headers, body):
        u = urllib.parse.urlsplit(path)
        q = urllib.parse.parse_qs(u.query)
        ctype = (headers.get('Content-Type') or '').split(';')[0]
        data = json.loads(body) if body and ctype == 'application/json' else body
        if self.control and u.path.startswith('/__control/'):
            return self._control(method, u.path, data or {})
        if self.fail_all:
            return 503, {'message': 'Service Unavailable'}
        if headers.get('apikey') != KEY:
            return 401, {'message': 'Invalid API key'}

        if u.path == '/auth/v1/token':
            grant = q.get('grant_type', [''])[0]
            if grant == 'password':
                user = self.users.get(data.get('email'))
                if not user or user['password'] != data.get('password'):
                    return 400, {'error': 'invalid_grant', 'error_description': 'Invalid login credentials'}
                return 200, self._session(user['id'])
            if grant == 'refresh_token':
                uid = self.refresh.pop(data.get('refresh_token'), None)   # refresh token chỉ dùng được một lần
                return (200, self._session(uid)) if uid else (400, {'error': 'invalid_grant', 'error_description': 'Invalid Refresh Token'})
            return 400, {'error': 'unsupported_grant_type'}

        if u.path == '/auth/v1/settings':
            return 200, {'disable_signup': self.disable_signup, 'external': {'email': True}}

        uid = self._uid(headers)
        if u.path == '/auth/v1/logout':
            if not uid:
                return 401, {'message': 'invalid JWT'}
            self.tokens = {k: v for k, v in self.tokens.items() if v[0] != uid}
            self.refresh = {k: v for k, v in self.refresh.items() if v != uid}
            return 204, None

        if u.path == '/rest/v1/tracks':
            if not self.has_table:
                return 404, {'code': 'PGRST205', 'message': "Could not find the table 'public.tracks' in the schema cache"}
            if not uid and not self.anon_can_read:        # anon / token hết hạn: không có quyền với bảng
                auth = headers.get('Authorization', '')
                if auth.startswith('Bearer ') and auth[7:] in self.tokens:
                    return 401, {'code': 'PGRST303', 'message': 'JWT expired'}
                return 401, {'code': '42501', 'message': 'permission denied for table tracks'}
            mine = [r for r in self.rows if r['owner'] == uid or (not uid and self.anon_can_read)]
            if 'id' in q:
                tid = q['id'][0].removeprefix('eq.')
                mine = [r for r in mine if r['id'] == tid]
            if method == 'GET':
                cols = q.get('select', ['*'])[0].split(',')
                rows = sorted(mine, key=lambda r: r['created_at'])
                off, lim = int(q.get('offset', [0])[0]), int(q.get('limit', [10 ** 9])[0])
                return 200, [{c: r[c] for c in (COLUMNS if cols == ['*'] else cols)} for r in rows[off:off + lim]]
            if method == 'POST':
                if any(r['owner'] == uid and r['source_name'] == data['source_name'] for r in self.rows):
                    return 409, {'code': '23505', 'message': 'duplicate key value violates unique constraint'}
                if data.get('owner', uid) != uid:
                    return 403, {'code': '42501', 'message': 'new row violates row-level security policy'}
                row = {c: None for c in COLUMNS} | {'artist': '', 'album': '', 'track_no': 0, 'duration': 0, 'size': 0}
                row |= data | {'id': data.get('id') or str(uuid.uuid4()), 'owner': uid,
                               'created_at': now_iso(), 'updated_at': now_iso()}
                self.rows.append(row)
                return 201, [row]
            if method == 'PATCH':
                if 'owner' in data and data['owner'] != uid:
                    return 403, {'code': '42501', 'message': 'new row violates row-level security policy'}
                for r in mine:
                    r.update(data, updated_at=now_iso())
                return 204, None
            if method == 'DELETE':
                self.rows = [r for r in self.rows if r not in mine]
                return 204, None

        no_bucket = (400, {'statusCode': '404', 'error': 'Bucket not found', 'message': 'Bucket not found'})
        bad_jwt = (400, {'statusCode': '403', 'error': 'Unauthorized', 'message': 'jwt expired'})
        if u.path == f'/storage/v1/object/list/{BUCKET}' and method == 'POST':
            if not self.has_bucket or not (uid or self.bucket_public):
                return no_bucket if not self.has_bucket else (200, [])
            pre = data.get('prefix', '')
            names = [k[1] for k in self.objects if k[1].startswith(pre) and (self.bucket_public or k[1].split('/')[0] == uid)]
            return 200, [{'name': n[len(pre):]} for n in names][:data.get('limit', 100)]
        if u.path.startswith(f'/storage/v1/object/public/{BUCKET}/'):
            if not (self.has_bucket and self.bucket_public):
                return no_bucket
            obj = self.objects.get((BUCKET, urllib.parse.unquote(u.path.split(f'/public/{BUCKET}/', 1)[1])))
            return (200, obj[0], obj[1]) if obj else (400, {'statusCode': '404', 'error': 'not_found'})
        auth_prefix = f'/storage/v1/object/authenticated/{BUCKET}/'
        if u.path.startswith(auth_prefix) and method == 'GET':
            if not uid:
                return bad_jwt
            name = urllib.parse.unquote(u.path[len(auth_prefix):])
            obj = self.objects.get((BUCKET, name))
            if not obj or name.split('/')[0] != uid:       # file của người khác: như không tồn tại
                return 400, {'statusCode': '404', 'error': 'not_found', 'message': 'Object not found'}
            return 200, obj[0], obj[1]

        prefix = f'/storage/v1/object/{BUCKET}'
        if u.path == prefix and method == 'DELETE':
            if not uid:
                return bad_jwt
            for p in data.get('prefixes', []):
                if p.split('/')[0] == uid:                # chỉ xóa được file của mình
                    self.objects.pop((BUCKET, p), None)
            return 200, []
        if u.path.startswith(prefix + '/') and method == 'POST':
            if not uid:
                return bad_jwt
            obj = urllib.parse.unquote(u.path[len(prefix) + 1:])
            if obj.split('/')[0] != uid:
                return 403, {'statusCode': '403', 'message': 'new row violates row-level security policy'}
            mime = headers.get('Content-Type', '')
            if mime not in MIMES:
                return 415, {'statusCode': '415', 'message': f'mime type {mime} is not supported'}
            if len(body) > MAX_FILE:
                return 413, {'statusCode': '413', 'message': 'The object exceeded the maximum allowed size'}
            if (BUCKET, obj) in self.objects and headers.get('x-upsert') != 'true':
                return 409, {'statusCode': '409', 'message': 'The resource already exists'}
            self.objects[(BUCKET, obj)] = (body, mime)
            return 200, {'Key': f'{BUCKET}/{obj}'}
        return 404, {'message': 'not found'}
