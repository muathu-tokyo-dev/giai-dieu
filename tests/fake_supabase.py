"""Máy chủ Supabase GIẢ, chạy trong bộ nhớ, để kiểm thử tools/tai_len.py mà không đụng tới project thật.

Chỉ làm giống những API mà script dùng:
  POST   /auth/v1/token?grant_type=password | refresh_token
  GET/POST/PATCH/DELETE /rest/v1/tracks        (lọc id=eq.…, select, limit, offset)
  POST   /storage/v1/object/<bucket>/<path>    (x-upsert)
  DELETE /storage/v1/object/<bucket>           ({"prefixes": [...]})
và mô phỏng quy tắc phân quyền của supabase/setup.sql: mỗi tài khoản chỉ thấy / sửa dòng và file của mình.
Lưu ý: đây KHÔNG thay thế việc kiểm tra quy tắc phân quyền trên project Supabase thật.
"""
import json, threading, time, urllib.parse, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = 'sb_publishable_test'
BUCKET = 'library'
MAX_FILE = 50 * 1024 * 1024
MIMES = {'audio/mpeg', 'audio/mp4', 'image/jpeg'}
COLUMNS = ['id', 'owner', 'title', 'artist', 'album', 'track_no', 'duration', 'size', 'mime', 'audio_path',
           'cover_path', 'source_name', 'sha256', 'created_at', 'updated_at']


class FakeSupabase:
    def __init__(self):
        self.users = {}            # email -> {id, password}
        self.tokens = {}           # token -> (uid, hết hạn lúc)
        self.refresh = {}          # refresh token -> uid
        self.rows = []
        self.objects = {}          # (bucket, path) -> (bytes, mime)
        self.log = []              # (method, path) của mọi yêu cầu
        self.token_ttl = 3600
        # Các "công tắc" để giả lập project chưa cài đặt / cài đặt sai (dùng cho kiem_tra_supabase.py)
        self.disable_signup = True
        self.has_table = True
        self.has_bucket = True
        self.anon_can_read = False
        self.bucket_public = False
        self.lock = threading.Lock()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, status, body=None):
                data = b'' if body is None else json.dumps(body).encode()
                self.send_response(status)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _handle(self):
                n = int(self.headers.get('Content-Length') or 0)
                body = self.rfile.read(n) if n else b''
                with fake.lock:
                    fake.log.append((self.command, self.path))
                    status, out = fake.handle(self.command, self.path, self.headers, body)
                self._send(status, out)

            do_GET = do_POST = do_PATCH = do_DELETE = _handle

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()

    def add_user(self, email, password):
        uid = str(uuid.uuid4())
        self.users[email] = {'id': uid, 'password': password}
        return uid

    # ---------------------------------------------------------------
    def _session(self, uid):
        tok, ref = uuid.uuid4().hex, uuid.uuid4().hex
        self.tokens[tok] = (uid, time.time() + self.token_ttl)
        self.refresh[ref] = uid
        return {'access_token': tok, 'refresh_token': ref, 'expires_in': self.token_ttl, 'user': {'id': uid}}

    def _uid(self, headers):
        auth = headers.get('Authorization', '')
        t = self.tokens.get(auth[7:]) if auth.startswith('Bearer ') else None
        if not t or t[1] < time.time():
            return None
        return t[0]

    def handle(self, method, path, headers, body):
        if headers.get('apikey') != KEY:
            return 401, {'message': 'Invalid API key'}
        u = urllib.parse.urlsplit(path)
        q = urllib.parse.parse_qs(u.query)
        data = json.loads(body) if body and headers.get('Content-Type') == 'application/json' else body

        if u.path == '/auth/v1/token':
            grant = q.get('grant_type', [''])[0]
            if grant == 'password':
                user = self.users.get(data.get('email'))
                if not user or user['password'] != data.get('password'):
                    return 400, {'error': 'invalid_grant', 'error_description': 'Invalid login credentials'}
                return 200, self._session(user['id'])
            if grant == 'refresh_token':
                uid = self.refresh.pop(data.get('refresh_token'), None)
                return (200, self._session(uid)) if uid else (400, {'error': 'invalid_grant'})
            return 400, {'error': 'unsupported_grant_type'}

        if u.path == '/auth/v1/settings':
            return 200, {'disable_signup': self.disable_signup, 'external': {'email': True}}

        uid = self._uid(headers)
        if u.path == '/rest/v1/tracks':
            if not self.has_table:
                return 404, {'code': 'PGRST205', 'message': "Could not find the table 'public.tracks' in the schema cache"}
            if not uid and not self.anon_can_read:        # anon: không có quyền với bảng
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
                now = time.time()
                row = {c: None for c in COLUMNS} | {'artist': '', 'album': '', 'track_no': 0, 'duration': 0, 'size': 0}
                row |= data | {'id': data.get('id') or str(uuid.uuid4()), 'owner': uid, 'created_at': now, 'updated_at': now}
                if data.get('owner', uid) != uid:
                    return 403, {'code': '42501', 'message': 'new row violates row-level security policy'}
                self.rows.append(row)
                return 201, [row]
            if method == 'PATCH':
                for r in mine:
                    r.update(data, updated_at=time.time())
                return 204, None
            if method == 'DELETE':
                self.rows = [r for r in self.rows if r not in mine]
                return 204, None

        no_bucket = (400, {'statusCode': '404', 'error': 'Bucket not found', 'message': 'Bucket not found'})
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
            return (200, {'ok': True}) if obj else (400, {'statusCode': '404', 'error': 'not_found'})

        prefix = f'/storage/v1/object/{BUCKET}'
        if u.path == prefix and method == 'DELETE':
            if not uid:
                return 400, {'message': 'Invalid JWT'}
            for p in data.get('prefixes', []):
                if p.split('/')[0] == uid:                # chỉ xóa được file của mình
                    self.objects.pop((BUCKET, p), None)
            return 200, []
        if u.path.startswith(prefix + '/') and method == 'POST':
            if not uid:
                return 400, {'message': 'Invalid JWT'}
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
