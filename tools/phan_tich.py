"""Phân tích âm thanh một bài hát để app Giai Điệu tự xếp bài vào các playlist theo tâm trạng (Chill, Chạy bộ, …),
Radio theo bài, Mix hằng ngày, Gợi ý hôm nay.

Chạy hoàn toàn trên máy tính: không gửi nhạc đi đâu. Đo các đặc điểm (số thô, app so sánh giữa các bài trong
thư viện của bạn để biết bài nào "sôi động hơn", "chậm hơn"…):
    bpm     nhịp (số phách mỗi phút), 60–200
    beat    độ rõ của nhịp (0–1): nhạc điện tử / dance cao, ballad / nhạc không lời thấp
    db      độ to trung bình (dBFS)
    flux    mức độ âm thanh thay đổi liên tục (nhiều trống, nhiều nốt): càng cao càng "dồn dập"
    bright  độ sáng của âm thanh (Hz, tâm phổ): cao = chói, nhiều tần số cao; thấp = ấm, trầm
    dyn     độ chênh giữa đoạn nhỏ và đoạn to (dB): cao = có cao trào (ballad, nhạc phim); thấp = đều (EDM)

Cần thư viện:  py -m pip install numpy av
Dùng thử:      py tools/phan_tich.py "music/Bài hát.m4a"
"""
import sys

VERSION = 1          # tăng khi đổi cách đo: tai_len.py sẽ phân tích lại các bài đã có
SR = 11025           # đủ cho nhịp và độ sáng, nhẹ hơn nhiều so với 44.1 kHz
N, HOP = 1024, 256   # khung phân tích ~93 ms, bước ~23 ms (43 khung / giây)
MAX_SEC = 240        # bài dài hơn: chỉ lấy 4 phút ở giữa
MIN_SEC = 8

try:
    import numpy as np
    import av
except ImportError:                                   # tai_len.py kiểm tra available() trước khi dùng
    np = av = None


def available():
    return np is not None and av is not None


def decode(path):
    """Giải mã thành mảng float32 mono SR Hz (chỉ phần giữa bài nếu bài dài)."""
    chunks = []
    with av.open(str(path)) as c:
        stream = c.streams.audio[0]
        rs = av.AudioResampler(format='flt', layout='mono', rate=SR)
        for frame in c.decode(stream):
            for f in rs.resample(frame):
                chunks.append(f.to_ndarray().reshape(-1))
        for f in rs.resample(None):
            chunks.append(f.to_ndarray().reshape(-1))
    x = np.concatenate(chunks).astype(np.float32) if chunks else np.zeros(0, np.float32)
    if len(x) > MAX_SEC * SR:
        mid = len(x) // 2
        x = x[mid - MAX_SEC * SR // 2: mid + MAX_SEC * SR // 2]
    return x


def tempo(onset, fps):
    """Nhịp từ hàm tự tương quan của đường "điểm bắt đầu nốt", ưu tiên quanh 120 BPM (như cách tai người cảm nhận)."""
    o = onset - onset.mean()
    n = len(o)
    spec = np.fft.rfft(o, 2 * n)
    ac = np.fft.irfft(np.abs(spec) ** 2)[:n]
    if ac[0] <= 0:
        return 0.0, 0.0
    ac = ac / ac[0]
    lo, hi = int(fps * 60 / 200), int(fps * 60 / 60) + 1
    lags = np.arange(lo, min(hi, n - 1))
    bpms = fps * 60 / lags
    prior = np.exp(-0.5 * (np.log2(bpms / 120) / 0.9) ** 2)
    k = int(np.argmax(ac[lags] * prior))
    lag = float(lags[k])
    if 0 < k < len(lags) - 1:                         # nội suy parabol cho chính xác hơn
        a, b, c = ac[lags[k] - 1], ac[lags[k]], ac[lags[k] + 1]
        d = a - 2 * b + c
        if d < 0:
            lag += 0.5 * (a - c) / d
    return fps * 60 / lag, float(max(0.0, ac[lags[k]]))


def analyze(path):
    """Trả về dict đặc điểm của bài, hoặc None nếu bài quá ngắn / im lặng."""
    x = decode(path)
    if len(x) < MIN_SEC * SR:
        return None
    nfr = 1 + (len(x) - N) // HOP
    win = np.hanning(N).astype(np.float32)
    rms = np.empty(nfr, np.float32)
    cent = np.empty(nfr, np.float32)
    flux = np.zeros(nfr, np.float32)
    freqs = np.fft.rfftfreq(N, 1 / SR).astype(np.float32)
    prev = None
    step = 2048                                       # xử lý từng đoạn cho đỡ tốn bộ nhớ
    for s in range(0, nfr, step):
        e = min(nfr, s + step)
        idx = np.arange(N)[None, :] + HOP * np.arange(s, e)[:, None]
        fr = x[idx]
        rms[s:e] = np.sqrt((fr ** 2).mean(axis=1))
        mag = np.abs(np.fft.rfft(fr * win, axis=1)).astype(np.float32)
        tot = mag.sum(axis=1)
        cent[s:e] = np.where(tot > 1e-6, (mag * freqs).sum(axis=1) / np.maximum(tot, 1e-6), 0)
        lm = np.log1p(100 * mag)
        both = lm if prev is None else np.vstack([prev, lm])
        d = np.maximum(0, np.diff(both, axis=0)).sum(axis=1)
        flux[s + (1 if prev is None else 0):e] = d
        prev = lm[-1:]
    if rms.max() < 1e-3:                              # im lặng (hoặc gần như im lặng)
        return None
    db_fr = 20 * np.log10(np.maximum(rms, 1e-6))
    active = db_fr > db_fr.max() - 40
    if active.sum() < 50:
        return None
    total_db = float(10 * np.log10(np.mean(rms[active] ** 2) + 1e-12))
    p10, p90 = np.percentile(db_fr[active], [10, 90])
    fps = SR / HOP
    # Điểm bắt đầu nốt: phần flux vượt trên mức trung bình cục bộ (~1 giây)
    k = int(fps)
    local = np.convolve(flux, np.ones(k) / k, mode='same')
    onset = np.maximum(0, flux - local)
    bpm, beat = tempo(onset, fps)
    w = rms[active]
    bright = float((cent[active] * w).sum() / max(w.sum(), 1e-9))
    return {'v': VERSION, 'bpm': round(float(bpm), 1), 'beat': round(beat, 3), 'db': round(total_db, 2),
            'flux': round(float(flux[active].mean()), 2), 'bright': round(bright, 1), 'dyn': round(float(p90 - p10), 2)}


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    if not available():
        sys.exit('Thiếu thư viện. Cài bằng lệnh:  py -m pip install numpy av')
    for p in sys.argv[1:]:
        print(p, analyze(p))
