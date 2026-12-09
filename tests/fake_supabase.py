"""Máy chủ Supabase GIẢ, chạy trong bộ nhớ, để kiểm thử tools/*.py và phần đồng bộ của web app
mà không đụng tới project thật.

Chỉ làm giống những API mà Giai Điệu dùng:
  POST   /auth/v1/token?grant_type=password | refresh_token      POST /auth/v1/logout
  GET    /auth/v1/settings                                      GET/PUT /auth/v1/user (user_metadata)
  POST   /storage/v1/object/sign/<bucket>/<path>                 GET /storage/v1/object/sign/<bucket>/<path>?token=… (có Range)
  GET/POST/PATCH/DELETE /rest/v1/tracks                          (lọc id=eq.…, select, limit, offset)
  GET/POST(upsert)/DELETE /rest/v1/playlists                     (kèm ràng buộc dữ liệu như setup.sql)
  GET    /lrclib/api/search                                     (giả lập lrclib.net cho phần lời bài hát)
  POST   /storage/v1/object/<bucket>/<path>  (x-upsert)          DELETE /storage/v1/object/<bucket>
  GET    /storage/v1/object/authenticated/<bucket>/<path>        POST /storage/v1/object/list/<bucket>
  GET    /storage/v1/object/public/<bucket>/<path>
và mô phỏng quy tắc phân quyền của supabase/setup.sql: mỗi tài khoản chỉ thấy / sửa dòng và file của mình.
Có CORS để trang test trong trình duyệt gọi được. Với control=True có thêm /__control/* để test điều khiển
dữ liệu (thêm / sửa / xóa bài, làm hết hạn token, giả lập máy chủ lỗi).
Lưu ý: đây KHÔNG thay thế việc kiểm tra quy tắc phân quyền trên project Supabase thật.
"""
import base64, datetime, json, re, threading, time, urllib.parse, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = 'sb_publishable_test'
BUCKET = 'library'
MAX_FILE = 50 * 1024 * 1024
MIMES = {'audio/mpeg', 'audio/mp4', 'image/jpeg'}
COLUMNS = ['id', 'owner', 'title', 'artist', 'album', 'track_no', 'duration', 'size', 'mime', 'audio_path',
           'cover_path', 'source_name', 'sha256', 'created_at', 'updated_at', 'liked', 'liked_at', 'genre', 'features']
PL_COLUMNS = ['owner', 'id', 'name', 'track_ids', 'cover_path', 'created_at', 'updated_at']
PL_ID = re.compile(r'^[0-9A-Za-z_-]{1,64}$')
CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-upsert, prefer, cache-control, x-client-info, range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Type, Content-Range, Accept-Ranges',
}


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


class FakeSupabase:
    def __init__(self, control=False):
        self.control = control
        self.users = {}            # email -> {id, password, meta}
        self.reset()
        self.lock = threading.Lock()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, status, body=None, ctype='application/json', extra=None):
                data = body if isinstance(body, bytes) else (b'' if body is None else json.dumps(body).encode())
                self.send_response(status)
                for k, v in {**CORS, **(extra or {})}.items():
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
                try:
                    self._send(*out)
                except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
                    pass                                   # trình duyệt tự ngắt (ví dụ dừng nghe trực tuyến giữa chừng)

            def do_OPTIONS(self):
                self._send(204)

            do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = _handle

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.server.server_address[1]}'
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def reset(self):
        self.tokens = {}           # token -> (uid, hết hạn lúc)
        self.refresh = {}          # refresh token -> uid
        self.rows = []
        self.playlists = []
        self.listening = []        # thời gian nghe: một dòng cho mỗi (tài khoản, máy)
        self.objects = {}          # (bucket, path) -> (bytes, mime)
        self.log = []              # (method, path) của mọi yêu cầu
        self.signed = {}           # token -> (đường dẫn file, hết hạn lúc)
        self.token_ttl = 3600
        # Các "công tắc" để giả lập project chưa cài đặt / cài đặt sai / máy chủ lỗi
        self.disable_signup = True
        self.has_table = True
        self.has_bucket = True
        self.anon_can_read = False
        self.bucket_public = False
        self.fail_all = False
        self.fail_sign = False     # không tạo được link tạm (app phải tải cả bài như cũ)
        self.has_like_cols = True  # False: project chưa chạy lại setup.sql mới (chưa có cột liked)
        self.has_playlists = True  # False: chưa có bảng playlists
        self.has_listening = True  # False: chưa có bảng listening (chưa chạy lại setup.sql)
        self.has_mood_cols = True  # False: chưa có cột genre / features
        self.lyrics = []           # kết quả trả về cho /lrclib/api/search (giả lập lrclib.net)
        self.lyrics_fail = False

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def add_user(self, email, password):
        if email in self.users:
            return self.users[email]['id']
        uid = str(uuid.uuid4())
        self.users[email] = {'id': uid, 'password': password, 'meta': {}}
        return uid

    def add_track(self, uid, row, audio=None, cover=None):
        """Thêm một bài (như tools/tai_len.py) cho tài khoản uid, kèm file nhạc / ảnh bìa nếu có."""
        tid = row.get('id') or str(uuid.uuid4())
        ext = '.m4a' if row.get('mime') == 'audio/mp4' else '.mp3'
        r = {c: None for c in COLUMNS} | {'artist': '', 'album': '', 'track_no': 0, 'duration': 0, 'size': 0, 'liked': False, 'genre': '',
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
    def _playlists(self, method, q, headers, data, uid):
        if not self.has_playlists:
            return 404, {'code': 'PGRST205', 'message': "Could not find the table 'public.playlists' in the schema cache"}
        if not uid and not self.anon_can_read:
            return 401, {'code': '42501', 'message': 'permission denied for table playlists'}
        mine = [p for p in self.playlists if p['owner'] == uid or (not uid and self.anon_can_read)]
        if 'id' in q:
            pid = q['id'][0].removeprefix('eq.')
            mine = [p for p in mine if p['id'] == pid]
        if method == 'GET':
            cols = q.get('select', ['*'])[0].split(',')
            rows = sorted(mine, key=lambda p: p['created_at'])
            off, lim = int(q.get('offset', [0])[0]), int(q.get('limit', [10 ** 9])[0])
            return 200, [{c: p[c] for c in (PL_COLUMNS if cols == ['*'] else cols)} for p in rows[off:off + lim]]
        if method == 'DELETE':
            self.playlists = [p for p in self.playlists if p not in mine]
            return 204, None
        if method == 'POST':
            if data.get('owner', uid) != uid:
                return 403, {'code': '42501', 'message': 'new row violates row-level security policy for table "playlists"'}
            ids, cover = data.get('track_ids') or [], data.get('cover_path')
            ok = (isinstance(data.get('id'), str) and PL_ID.match(data['id']) and isinstance(data.get('name'), str)
                  and 1 <= len(data['name']) <= 200 and len(ids) <= 20000 and all(isinstance(x, str) and PL_ID.match(x) for x in ids)
                  and (cover is None or (cover.startswith(f'{uid}/playlists/') and '..' not in cover)))
            if not ok:
                return 400, {'code': '23514', 'message': 'new row for relation "playlists" violates check constraint "playlists_hop_le"'}
            old = next((p for p in self.playlists if p['owner'] == uid and p['id'] == data['id']), None)
            if old and 'merge-duplicates' not in headers.get('Prefer', ''):
                return 409, {'code': '23505', 'message': 'duplicate key value violates unique constraint "playlists_pkey"'}
            if old:
                old.update({k: v for k, v in data.items() if k not in ('owner', 'created_at')}, updated_at=now_iso())
            else:
                self.playlists.append({'cover_path': None, 'created_at': now_iso(), **data, 'owner': uid, 'updated_at': now_iso()})
            return 201, None
        return 405, {'message': 'method not allowed'}

    # ---------------------------------------------------------------
    def _listening(self, method, q, headers, data, uid):
        if not self.has_listening:
            return 404, {'code': 'PGRST205', 'message': "Could not find the table 'public.listening' in the schema cache"}
        if not uid and not self.anon_can_read:
            return 401, {'code': '42501', 'message': 'permission denied for table listening'}
        mine = [r for r in self.listening if r['owner'] == uid or (not uid and self.anon_can_read)]
        if method == 'GET':
            cols = q.get('select', ['*'])[0].split(',')
            lim = int(q.get('limit', [10 ** 9])[0])
            return 200, [{c: r[c] for c in (['owner', 'device', 'log', 'updated_at'] if cols == ['*'] else cols)} for r in mine[:lim]]
        if method == 'POST':
            if data.get('owner', uid) != uid:
                return 403, {'code': '42501', 'message': 'new row violates row-level security policy for table "listening"'}
            dev, log = data.get('device'), data.get('log')
            if not (isinstance(dev, str) and re.fullmatch(r'[0-9a-z]{8,32}', dev) and isinstance(log, dict) and len(json.dumps(log)) <= 65536):
                return 400, {'code': '23514', 'message': 'new row for relation "listening" violates check constraint "listening_hop_le"'}
            old = next((r for r in mine if r['device'] == dev), None)
            if old and 'merge-duplicates' not in headers.get('Prefer', ''):
                return 409, {'code': '23505', 'message': 'duplicate key value violates unique constraint "listening_pkey"'}
            if old:
                old.update(log=log, updated_at=now_iso())
            else:
                self.listening.append({'owner': uid, 'device': dev, 'log': log, 'updated_at': now_iso()})
            return 201, None
        return 405, {'message': 'method not allowed'}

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
        if path == '/__control/put_playlist':          # máy khác tạo / sửa playlist
            uid = self.users[data['email']]['id']
            row = {'owner': uid, 'cover_path': None, 'track_ids': [], 'created_at': now_iso(), **data['row'], 'updated_at': now_iso()}
            self.playlists = [p for p in self.playlists if not (p['owner'] == uid and p['id'] == row['id'])] + [row]
            return 200, {}
        if path == '/__control/delete_playlist':
            self.playlists = [p for p in self.playlists if p['id'] != data['id']]
            return 200, {}
        if path == '/__control/put_listening':         # máy khác của cùng tài khoản gửi thời gian nghe
            uid = self.users[data['email']]['id']
            self.listening = [r for r in self.listening if not (r['owner'] == uid and r['device'] == data['device'])]
            self.listening.append({'owner': uid, 'device': data['device'], 'log': data['log'], 'updated_at': now_iso()})
            return 200, {}
        if path == '/__control/set':
            for k, v in data.items():
                setattr(self, k, v)
            return 200, {}
        if path == '/__control/state':
            rows = [{k: r[k] for k in COLUMNS} for r in self.rows]
            return 200, {'rows': rows, 'objects': [k[1] for k in self.objects], 'playlists': [dict(p) for p in self.playlists],
                         'listening': [dict(r) for r in self.listening],
                         'log': [f'{m} {p}' for m, p in self.log if not p.startswith('/__control')]}
        return 404, {'message': 'unknown control'}

    def handle(self, method, path, headers, body):
        u = urllib.parse.urlsplit(path)
        q = urllib.parse.parse_qs(u.query)
        ctype = (headers.get('Content-Type') or '').split(';')[0]
        data = json.loads(body) if body and ctype == 'application/json' else body
        if self.control and u.path.startswith('/__control/'):
            return self._control(method, u.path, data or {})
        if u.path.startswith('/lrclib/api/'):          # giả lập lrclib.net: không cần khóa
            if self.lyrics_fail:
                return 503, {'message': 'Service Unavailable'}
            return (200, self.lyrics) if u.path == '/lrclib/api/search' else (404, {'message': 'not found'})
        if self.fail_all:
            return 503, {'message': 'Service Unavailable'}
        signed_get = method == 'GET' and u.path.startswith(f'/storage/v1/object/sign/{BUCKET}/')   # link tạm: không cần khóa
        if headers.get('apikey') != KEY and not signed_get:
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
        if u.path == '/auth/v1/user':
            if not uid:
                return 401, {'message': 'invalid JWT'}
            email, user = next((e, x) for e, x in self.users.items() if x['id'] == uid)
            if method == 'PUT':
                user['meta'].update(data.get('data') or {})
            return 200, {'id': uid, 'email': email, 'user_metadata': dict(user['meta'])}
        if u.path == '/auth/v1/logout':
            if not uid:
                return 401, {'message': 'invalid JWT'}
            if q.get('scope', ['global'])[0] == 'local':     # chỉ phiên này
                self.tokens.pop(headers.get('Authorization', '')[7:], None)
                return 204, None
            self.tokens = {k: v for k, v in self.tokens.items() if v[0] != uid}
            self.refresh = {k: v for k, v in self.refresh.items() if v != uid}
            return 204, None

        if u.path == '/rest/v1/playlists':
            return self._playlists(method, q, headers, data, uid)
        if u.path == '/rest/v1/listening':
            return self._listening(method, q, headers, data, uid)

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
            absent = (set() if self.has_like_cols else {'liked', 'liked_at'}) | (set() if self.has_mood_cols else {'genre', 'features'})
            if method == 'GET':
                cols = q.get('select', ['*'])[0].split(',')
                if absent & set(cols):
                    return 400, {'code': '42703', 'message': f'column tracks.{sorted(absent & set(cols))[0]} does not exist'}
                if cols == ['*']:
                    cols = [c for c in COLUMNS if c not in absent]
                rows = sorted(mine, key=lambda r: r['created_at'])
                off, lim = int(q.get('offset', [0])[0]), int(q.get('limit', [10 ** 9])[0])
                return 200, [{c: r[c] for c in (COLUMNS if cols == ['*'] else cols)} for r in rows[off:off + lim]]
            if method == 'POST':
                if any(r['owner'] == uid and r['source_name'] == data['source_name'] for r in self.rows):
                    return 409, {'code': '23505', 'message': 'duplicate key value violates unique constraint'}
                if data.get('owner', uid) != uid:
                    return 403, {'code': '42501', 'message': 'new row violates row-level security policy'}
                if absent & set(data):
                    return 400, {'code': 'PGRST204', 'message': f"Could not find the '{sorted(absent & set(data))[0]}' column of 'tracks' in the schema cache"}
                row = {c: None for c in COLUMNS} | {'artist': '', 'album': '', 'track_no': 0, 'duration': 0, 'size': 0, 'genre': ''}
                row |= data | {'id': data.get('id') or str(uuid.uuid4()), 'owner': uid,
                               'created_at': now_iso(), 'updated_at': now_iso()}
                self.rows.append(row)
                return 201, [row]
            if method == 'PATCH':
                if absent & set(data):
                    return 400, {'code': 'PGRST204', 'message': f"Could not find the '{sorted(absent & set(data))[0]}' column of 'tracks' in the schema cache"}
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
        sign_prefix = f'/storage/v1/object/sign/{BUCKET}/'
        if u.path.startswith(sign_prefix):
            name = urllib.parse.unquote(u.path[len(sign_prefix):])
            if method == 'POST':                            # tạo link tạm
                if not uid:
                    return bad_jwt
                if self.fail_sign:
                    return 500, {'message': 'sign failed'}
                if (BUCKET, name) not in self.objects or name.split('/')[0] != uid:
                    return 400, {'statusCode': '404', 'error': 'not_found', 'message': 'Object not found'}
                tok = uuid.uuid4().hex
                self.signed[tok] = (name, time.time() + int(data.get('expiresIn', 60)))
                return 200, {'signedURL': f'/object/sign/{BUCKET}/{urllib.parse.quote(name)}?token={tok}'}
            tok = q.get('token', [''])[0]                   # mở link tạm: không cần đăng nhập
            sig = self.signed.get(tok)
            if not sig or sig[0] != name or sig[1] < time.time() or (BUCKET, name) not in self.objects:
                return 400, {'statusCode': '400', 'error': 'InvalidSignature', 'message': 'invalid signature'}
            data, mime = self.objects[(BUCKET, name)]
            rng = headers.get('Range', '')
            if rng.startswith('bytes='):
                a, _, b = rng[6:].partition('-')
                a = int(a or 0); b = min(int(b) if b else len(data) - 1, len(data) - 1)
                return 206, data[a:b + 1], mime, {'Content-Range': f'bytes {a}-{b}/{len(data)}', 'Accept-Ranges': 'bytes'}
            return 200, data, mime, {'Accept-Ranges': 'bytes'}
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
            parts = obj.split('/')
            if parts[0] != uid or len(parts) < 3 or parts[1] not in ('music', 'covers', 'artists', 'profile', 'playlists'):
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
