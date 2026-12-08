"""Tự tra nghệ sĩ, album và ảnh bìa từ tên bài hát.

Nguồn: iTunes Search API của Apple (giữ đúng dấu tiếng Việt, ảnh bìa 1000x1000), Deezer API làm dự phòng.
Cả hai miễn phí, không cần tài khoản. Chỉ gửi đi TÊN BÀI (và tên nghệ sĩ nếu đã biết), không gửi gì khác.

Trùng tên bài rất hay gặp, nên chỉ trả kết quả "chắc chắn" khi:
  - tên bài khớp (bỏ qua dấu, hoa thường, phần "(feat. …)");
  - bỏ các bản remix / live / instrumental / cover… (trừ khi chính tên bài có các chữ đó);
  - các kết quả khớp đều thuộc MỘT nghệ sĩ, hoặc một nghệ sĩ áp đảo rõ rệt.
Không chắc thì trả "ambiguous" kèm các lựa chọn để người dùng tự quyết.
"""
import difflib, json, re, time, unicodedata, urllib.error, urllib.parse, urllib.request

USER_AGENT = 'GiaiDieu/1.0 (trinh nghe nhac ca nhan)'
ITUNES_INTERVAL = 3.1     # giây giữa hai lần gọi iTunes (giới hạn khoảng 20 lần / phút)
MIN_SCORE = 0.8           # độ giống tên bài tối thiểu để tính là khớp
VARIANT_WORDS = ('remix', 'live', 'instrumental', 'karaoke', 'acoustic', 'cover', 'sped up', 'slowed', 'lofi',
                 'lo fi', 'beat', 'version', 'edit', 'piano', 'nightcore', '8d', 'reverb', 'tiktok', 'harmony',
                 'mashup', 'demo', 'concert', 'tour', 'remaster', 'extended', 'inst')
_last_itunes = 0.0


class LookupFailed(Exception):
    """Không gọi được dịch vụ tra cứu (mất mạng, bị giới hạn số lần gọi, …)."""


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').replace('đ', 'd').replace('Đ', 'd').lower()
    return ' '.join(re.sub(r'[\W_]+', ' ', s).split())


def core_title(t):
    """Tên bài bỏ phần trong ngoặc và "feat. …": 'Lạc Trôi (Triple D Remix)' -> 'lac troi'."""
    s = re.sub(r'[(\[].*?[)\]]', ' ', str(t or ''))
    s = re.sub(r'\s(feat|ft)\.?\s.*$', ' ', s, flags=re.I)
    return norm(s) or norm(t)   # cả tên nằm trong ngoặc: dùng nguyên tên


def is_variant(cand_title, query_title):
    c, q = f' {norm(cand_title)} ', f' {norm(query_title)} '
    return any(f' {w} ' in c and f' {w} ' not in q for w in VARIANT_WORDS)


def artist_key(a):
    """Nghệ sĩ chính, bỏ dấu: 'Sān-Z & HOYO-MiX' -> 'san z'; 'Son Tung M-TP' và 'Sơn Tùng M-TP' -> 'son tung m tp'."""
    first = re.split(r'\s*(?:&|,|;|/|\bfeat\.?|\bft\.?|\sx\s|\svà\s|\swith\s)\s*', str(a or ''), flags=re.I)[0]
    return norm(first)


def artist_names(a):
    """Tách các nghệ sĩ trong một chuỗi: 'Sān-Z, HOYO-MiX & YMIR' -> {'san z', 'hoyo mix', 'ymir'}."""
    parts = re.split(r'\s*(?:&|,|;|/|\bfeat\.?|\bft\.?|\sx\s|\svà\s|\swith\s)\s*', str(a or ''), flags=re.I)
    return {norm(p) for p in parts if norm(p)}


# Cách tách tên nhiều nghệ sĩ, GIỐNG HỆT splitArtists() trong app.js (app gom bài theo từng nghệ sĩ).
# Không tách ở "/" liền chữ (AC/DC) và chữ "x" cuối tên (Lil Nas X).
SPLIT_ARTISTS = re.compile(r'\s*(?:,|&|;|、|\s/\s|\s(?:feat\.?|ft\.?|featuring|x|và|with)\s)\s*', re.I)


def split_artists(a):
    """'Sān-Z, HOYO-MiX & Jane Huang' -> ['Sān-Z', 'HOYO-MiX', 'Jane Huang'] (giữ nguyên chữ, bỏ trùng)."""
    out, seen = [], set()
    for p in SPLIT_ARTISTS.split(unicodedata.normalize('NFC', str(a or ''))):
        p = p.strip()
        if p and p.lower() not in seen:
            seen.add(p.lower()); out.append(p)
    return out


def clean_album(a):
    return re.sub(r'\s+-\s+(Single|EP)$', '', str(a or '')).strip()


MAX_JSON = 5 * 1024 * 1024          # kết quả tìm kiếm lớn hơn mức này là bất thường
MAX_IMAGE = 20 * 1024 * 1024        # ảnh bìa / ảnh nghệ sĩ


class _HttpsOnlyRedirect(urllib.request.HTTPRedirectHandler):
    """Không đi theo chuyển hướng sang kết nối không mã hóa (http) hay giao thức khác."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlsplit(newurl).scheme != 'https':
            raise urllib.error.URLError('bị chuyển hướng sang kết nối không an toàn')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_opener = urllib.request.build_opener(_HttpsOnlyRedirect)


def _fetch(url, limit, timeout):
    """Tải một địa chỉ HTTPS, tối đa limit byte. Địa chỉ lấy từ kết quả tra cứu hoặc tra-cuu.json (có thể bị sửa),
    nên từ chối mọi thứ không phải https:// (ví dụ file:///… sẽ đọc file trên máy rồi tải lên Supabase)."""
    if urllib.parse.urlsplit(str(url)).scheme != 'https':
        raise LookupFailed('chỉ tải qua https://')
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    try:
        with _opener.open(req, timeout=timeout) as r:
            data = r.read(limit + 1)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise LookupFailed(str(getattr(e, 'reason', e))) from None
    if len(data) > limit:
        raise LookupFailed('dữ liệu tải về quá lớn')
    return data


def http_json(url):
    try:
        return json.loads(_fetch(url, MAX_JSON, 20))
    except ValueError:
        raise LookupFailed('kết quả không phải JSON') from None


def http_bytes(url):
    return _fetch(url, MAX_IMAGE, 30)


class Lookup:
    """Tra cứu, có thể thay hàm gọi mạng (get_json) để kiểm thử mà không cần internet."""

    def __init__(self, get_json=http_json, get_bytes=http_bytes, throttle=True):
        self.get_json, self.get_bytes, self.throttle = get_json, get_bytes, throttle

    def itunes(self, term, country):
        global _last_itunes
        if self.throttle:
            wait = ITUNES_INTERVAL - (time.time() - _last_itunes)
            if wait > 0:
                time.sleep(wait)
            _last_itunes = time.time()
        q = urllib.parse.urlencode({'term': term, 'media': 'music', 'entity': 'song', 'limit': 15, 'country': country})
        j = self.get_json('https://itunes.apple.com/search?' + q)
        return [{'title': x.get('trackName', ''), 'artist': x.get('artistName', ''), 'album': x.get('collectionName', ''),
                 'art': (x.get('artworkUrl100') or '').replace('100x100bb', '1000x1000bb') or None, 'src': 'iTunes',
                 'genre': x.get('primaryGenreName') or ''}
                for x in j.get('results', []) if x.get('kind', 'song') == 'song']

    def deezer(self, term):
        j = self.get_json('https://api.deezer.com/search?' + urllib.parse.urlencode({'q': term, 'limit': 15}))
        return [{'title': x.get('title', ''), 'artist': (x.get('artist') or {}).get('name', ''),
                 'album': (x.get('album') or {}).get('title', ''), 'art': (x.get('album') or {}).get('cover_xl'), 'src': 'Deezer'}
                for x in j.get('data', [])]

    def _matches(self, cands, title, artist):
        """[(độ giống, là biến thể?, bài)] của các kết quả khớp tên bài (và khớp nghệ sĩ nếu đã biết), giữ thứ tự gốc."""
        want, out = core_title(title), []
        for c in cands:
            score = difflib.SequenceMatcher(None, want, core_title(c['title'])).ratio()
            if score >= MIN_SCORE and (not artist or artist_key(c['artist']) == artist_key(artist)
                                       or artist_key(artist) in norm(c['artist'])):
                out.append((score, is_variant(c['title'], title), c))
        return out

    def decide(self, it, dz, title, artist=None):
        """it / dz: kết quả từ iTunes / Deezer theo thứ tự liên quan của mỗi bên."""
        m_it, m_dz = self._matches(it, title, artist), self._matches(dz, title, artist)
        orig = [(s, c) for s, v, c in m_it + m_dz if not v]        # bỏ remix / live / cover…
        if not orig:
            return {'status': 'none'}
        groups = {}
        for s, c in orig:
            groups.setdefault(artist_key(c['artist']), []).append((s, c))
        ranked = sorted(groups.items(), key=lambda g: (-len(g[1]), -max(s for s, _ in g[1])))
        win = None
        if len(ranked) == 1:
            win = ranked[0][0]
        else:
            # Bản gốc thường đứng đầu ở CẢ HAI nguồn (xếp theo độ phổ biến); bản cover thì không.
            first_it = artist_key(m_it[0][2]['artist']) if m_it else None
            first_dz = artist_key(m_dz[0][2]['artist']) if m_dz else None
            if first_it and first_it == first_dz and first_it in groups:
                win = first_it
            elif not (m_it and m_dz):                               # chỉ một nguồn có kết quả: cần áp đảo rõ
                top, second = ranked[0][1], ranked[1][1]
                if len(top) >= 3 and len(top) >= 2 * len(second):
                    win = ranked[0][0]
        if not win:
            opts, choices = [], []
            for _, g in ranked[:6]:
                s, c = max(g, key=lambda x: (x[1]['src'] == 'iTunes', x[0]))
                opts.append(f"{c['artist']} – {c['title']}" + (f" ({clean_album(c['album'])})" if c['album'] else ''))
                choices.append({'artist': c['artist'], 'title': c['title'], 'album': clean_album(c['album']),
                                'art': c['art'] or next((x['art'] for _, x in g if x['art']), None), 'src': c['src'],
                                'genre': c.get('genre') or next((x.get('genre') for _, x in g if x.get('genre')), '')})
            return {'status': 'ambiguous', 'options': opts[:4], 'choices': choices}
        top = groups[win]
        # Đại diện: ưu tiên iTunes (giữ đúng dấu, ghi đủ nghệ sĩ), rồi bài khớp tên nhất.
        best = max(top, key=lambda x: (x[1]['src'] == 'iTunes', x[0]))[1]
        art = best['art'] or next((c['art'] for _, c in top if c['art']), None)
        genre = best.get('genre') or next((c.get('genre') for _, c in top if c.get('genre')), '')   # thể loại (iTunes)
        return {'status': 'ok', 'artist': best['artist'], 'album': clean_album(best['album']), 'art': art,
                'src': best['src'], 'matched': best['title'], 'genre': genre}

    def find(self, title, artist=None):
        """Tra một bài trên cả iTunes và Deezer. Trả về dict: status = ok | ambiguous | none
        (kèm artist, album, art, src, hoặc options để người dùng chọn)."""
        term = f'{artist} {title}' if artist else title
        it = self.itunes(term, 'VN') or self.itunes(term, 'US')
        dz = self.deezer(term)
        return self.decide(it, dz, title, artist)

    def artist_image(self, name):
        """Ảnh đại diện (1000x1000) của nghệ sĩ trên Deezer, hoặc None nếu không chắc là đúng người.
        Chỉ nhận nghệ sĩ trùng KHÍT tên (bỏ qua dấu, hoa thường) và có ảnh thật; nhiều người trùng tên thì
        chỉ chọn khi một người nổi tiếng hơn hẳn (gấp 10 lần số người theo dõi)."""
        j = self.get_json('https://api.deezer.com/search/artist?' + urllib.parse.urlencode({'q': name, 'limit': 10}))
        want = norm(name)
        hits = [x for x in j.get('data', []) if norm(x.get('name')) == want and x.get('picture_xl')
                and '/artist//' not in x['picture_xl']]          # nghệ sĩ chưa có ảnh: Deezer trả ảnh trống
        hits.sort(key=lambda x: -(x.get('nb_fan') or 0))
        if not hits or (len(hits) > 1 and (hits[0].get('nb_fan') or 0) < 10 * max(1, hits[1].get('nb_fan') or 0)):
            return None
        return hits[0]['picture_xl']

    def download_art(self, url):
        data = self.get_bytes(url)
        if not (data[:3] == b'\xff\xd8\xff' or data[:8] == b'\x89PNG\r\n\x1a\n'):
            raise LookupFailed('ảnh tải về không phải JPG/PNG')
        return data
