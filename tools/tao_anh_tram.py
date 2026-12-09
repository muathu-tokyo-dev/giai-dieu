"""Vẽ ảnh bìa cho các playlist tự động (theo tâm trạng, Gợi ý hôm nay, Khám phá lại) -> icons/st/<mã>.jpg

Ảnh trừu tượng vẽ bằng code (numpy + Pillow), mỗi chủ đề một kiểu: Chill là sóng nước và các đốm mờ, Chạy bộ là các vệt
tốc độ, Chơi game là lưới neon kiểu synthwave… Màu lấy theo cặp màu của tâm trạng trong lib.js (MOODS). Chữ (tên playlist)
do app tự vẽ đè lên ảnh nên không nằm trong ảnh. Chạy lại khi thêm tâm trạng mới:

    py tools\\tao_anh_tram.py

Kết quả cố định (cùng hạt giống ngẫu nhiên) để chạy lại không làm đổi file.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE = 480          # cỡ ảnh lưu
SS = 2              # vẽ to gấp đôi rồi thu nhỏ cho mịn cạnh
W = SIZE * SS
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'icons', 'st')

# Cặp màu giống lib.js (MOODS) và app.js (station).
THEMES = {
    'chill': ('#2f7d6d', '#9be7c4'),
    'motivation': ('#d9480f', '#ffc078'),
    'running': ('#1971c2', '#74c0fc'),
    'gaming': ('#5f3dc4', '#e599f7'),
    'focus': ('#364fc7', '#91a7ff'),
    'party': ('#c2255c', '#ffa8a8'),
    'night': ('#1c2a4a', '#748ffc'),
    'today': ('#e8590c', '#fcc419'),
    'discover': ('#0b7285', '#66d9e8'),
}


def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def mix(a, b, t):
    return a + (b - a) * t


def grid():
    y, x = np.mgrid[0:W, 0:W].astype(np.float32) / W
    return x, y


def gradient(c0, c1, angle=135, dark=0.0):
    """Nền chuyển màu theo góc, tối dần về một góc để chữ trắng dễ đọc."""
    x, y = grid()
    a = math.radians(angle)
    t = np.clip((x * math.cos(a) + y * math.sin(a) + 1) / 2 * 1.4 - 0.2, 0, 1)[..., None]
    img = mix(c0, c1, t)
    if dark:
        img *= (1 - dark * np.clip(y * 1.2 - 0.2, 0, 1))[..., None]
    return img


def to_img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB')


def to_arr(im):
    return np.asarray(im.convert('RGB'), dtype=np.float32)


def screen(base, layer, alpha=1.0):
    """Hòa trộn kiểu "screen": chỗ sáng của lớp trên làm sáng nền (giống ánh sáng phát ra)."""
    b, l = base / 255, layer / 255
    return (1 - (1 - b) * (1 - l * alpha)) * 255


def glow_layer(draw_fn, blur):
    """Vẽ lên lớp đen rồi làm nhòe: ra quầng sáng."""
    im = Image.new('RGB', (W, W), 'black')
    draw_fn(ImageDraw.Draw(im))
    sharp = to_arr(im)
    soft = to_arr(im.filter(ImageFilter.GaussianBlur(blur * SS))) if blur else 0
    return sharp, soft


def finish(arr, rng, grain=5.0):
    arr = arr + rng.normal(0, grain, arr.shape[:2])[..., None]       # hạt nhiễu nhẹ cho đỡ "phẳng"
    x, y = grid()
    vig = 1 - 0.28 * np.clip(((x - .5) ** 2 + (y - .5) ** 2) * 2.2, 0, 1)
    arr = arr * vig[..., None]
    return to_img(arr).resize((SIZE, SIZE), Image.LANCZOS)


def lighten(c, k):
    return np.clip(c + (255 - c) * k, 0, 255)


def tup(c, a=None):
    c = tuple(int(v) for v in np.clip(c, 0, 255))
    return c if a is None else c + (a,)


# ---------------- từng chủ đề ----------------

def chill(c0, c1, rng):
    base = gradient(c0 * 0.55, c1 * 0.8, 60)
    blobs = Image.new('RGB', (W, W), 'black')
    d = ImageDraw.Draw(blobs)
    for _ in range(7):
        r = rng.uniform(.12, .3) * W
        x, y = rng.uniform(0, W), rng.uniform(0, W * .7)
        d.ellipse([x - r, y - r, x + r, y + r], fill=tup(mix(c1, np.array([255, 255, 255.]), rng.uniform(.1, .5)) * .6))
    base = screen(base, to_arr(blobs.filter(ImageFilter.GaussianBlur(60 * SS))), .8)
    # sóng nước
    x, y = grid()
    for k in range(9):
        y0 = .48 + k * .055
        wave = y0 + .018 * np.sin(x * 2 * math.pi * (1.2 + k * .15) + k * 1.7) + .01 * np.sin(x * 11 + k)
        line = np.exp(-((y - wave) / .0035) ** 2) * (.55 - k * .04)
        base = screen(base, lighten(c1, .6)[None, None, :] * line[..., None])
    return base


def motivation(c0, c1, rng):
    base = gradient(c0 * 0.8, c1, 300)
    x, y = grid()
    cx, cy = .18, 1.02
    ang = np.arctan2(y - cy, x - cx)
    dist = np.hypot(x - cx, y - cy)
    rays = (np.sin(ang * 26) > .35).astype(np.float32) * np.clip(1.1 - dist, 0, 1) * .35
    rays = np.asarray(to_img(rays[..., None].repeat(3, 2) * 255).filter(ImageFilter.GaussianBlur(3 * SS)), np.float32) / 255
    base = screen(base, lighten(c1, .5) * rays)
    sun = np.exp(-(dist / .28) ** 2)[..., None] * lighten(c1, .8)
    base = screen(base, sun, .9)
    # tia sét
    bolt = [(.60, .10), (.44, .47), (.55, .47), (.47, .84), (.71, .40), (.59, .40), (.70, .10)]
    pts = [(px * W, py * W) for px, py in bolt]
    sharp, soft = glow_layer(lambda d: d.polygon(pts, fill='white'), 18)
    return screen(screen(base, soft * lighten(c1, .2) / 255, 1.6), sharp * lighten(c1, .85) / 255, 1)


def running(c0, c1, rng):
    base = gradient(c0 * .6, c1 * .9, 20)
    layer = Image.new('RGB', (W, W), 'black')
    d = ImageDraw.Draw(layer)
    for _ in range(46):
        y = rng.uniform(-.2, 1.2) * W
        x = rng.uniform(-.3, 1) * W
        ln = rng.uniform(.15, .6) * W
        wdt = int(rng.uniform(1.5, 7) * SS)
        col = tup(lighten(c1, rng.uniform(.2, .9)) * rng.uniform(.4, 1))
        d.line([(x, y), (x + ln, y - ln * .42)], fill=col, width=wdt)
    blur = layer.filter(ImageFilter.GaussianBlur(10 * SS))
    base = screen(base, to_arr(blur), 1.2)
    base = screen(base, to_arr(layer), .7)
    # đường chạy cong ở dưới
    x, y = grid()
    for k in range(4):
        cy = 1.25 + k * .09
        r = np.hypot(x - .5, (y - cy) * 1.6)
        line = np.exp(-((r - .72) / .004) ** 2) * .7
        base = screen(base, np.array([255, 255, 255.])[None, None] * line[..., None])
    return base


def gaming(c0, c1, rng):
    x, y = grid()
    sky = mix(np.array([20, 8, 40.]), c0 * .9, np.clip(y * 1.6, 0, 1)[..., None])
    hz = .58
    # mặt trời có sọc
    dist = np.hypot(x - .5, (y - hz) * 1.0)
    sun = (dist < .27) & (y < hz)
    stripes = ~((np.sin((y - hz) * 90) > .55) & (y > hz - .14))
    sun_col = mix(lighten(c1, .5), np.array([255, 120, 160.]), np.clip((y - (hz - .27)) / .27, 0, 1)[..., None])
    img = np.where((sun & stripes)[..., None], sun_col, sky)
    img = screen(img, lighten(c1, .2)[None, None] * (np.exp(-(dist / .33) ** 2) * .45)[..., None])
    # lưới phối cảnh dưới đường chân trời
    below = y > hz
    depth = (y - hz) / (1 - hz) + 1e-4
    zz = 1 / depth
    hl = np.abs(((zz * 1.2) % 1) - .5) < .5 * np.clip(depth * .2, .03, .2)
    vx = (x - .5) / depth
    vl = np.abs(((vx * 6) % 1) - .5) < np.clip(depth * .06, .01, .05)
    gridm = (below & (hl | vl)).astype(np.float32)
    gl = to_arr(to_img(gridm[..., None].repeat(3, 2) * 255).filter(ImageFilter.GaussianBlur(4 * SS))) / 255
    neon = lighten(c1, .3)
    img = np.where(below[..., None], img * .55, img)
    img = screen(img, neon[None, None] * gridm[..., None])
    img = screen(img, neon[None, None] * gl, 1.2)
    # sao
    for _ in range(70):
        sx, sy = rng.uniform(0, W), rng.uniform(0, hz * W * .8)
        b = rng.uniform(.3, 1)
        yy, xx = int(sy), int(sx)
        img[max(yy - SS, 0):yy + SS, max(xx - SS, 0):xx + SS] = screen(img[max(yy - SS, 0):yy + SS, max(xx - SS, 0):xx + SS], np.array([255, 255, 255.]) * b)
    return img


def focus(c0, c1, rng):
    base = gradient(c0 * .5, c0 * 1.05, 135)
    x, y = grid()
    cx, cy = .66, .36
    r = np.hypot(x - cx, y - cy)
    rings = np.zeros_like(r)
    for k in range(1, 16):
        rings += np.exp(-((r - k * .055) / (.0025 + k * .0002)) ** 2) * (1 - k / 18)
    base = screen(base, lighten(c1, .4)[None, None] * rings[..., None] * .8)
    base = screen(base, lighten(c1, .5)[None, None] * (np.exp(-(r / .05) ** 2))[..., None])
    base = screen(base, c1[None, None] * (np.exp(-(r / .4) ** 2) * .35)[..., None])
    # lưới chấm mảnh
    dots = ((np.abs((x * 24) % 1 - .5) < .06) & (np.abs((y * 24) % 1 - .5) < .06)).astype(np.float32) * .25
    return screen(base, np.array([255, 255, 255.])[None, None] * dots[..., None])


def party(c0, c1, rng):
    base = gradient(np.array([30, 8, 30.]), c0 * .9, 110)
    palette = [c1, lighten(c0, .3), np.array([255, 212, 59.]), np.array([116, 192, 252.]), np.array([229, 153, 247.])]
    bokeh = Image.new('RGB', (W, W), 'black')
    d = ImageDraw.Draw(bokeh)
    for _ in range(34):
        r = rng.uniform(.03, .11) * W
        x, y = rng.uniform(0, W), rng.uniform(0, W)
        c = palette[rng.integers(len(palette))] * rng.uniform(.35, .8)
        d.ellipse([x - r, y - r, x + r, y + r], fill=tup(c))
    base = screen(base, to_arr(bokeh.filter(ImageFilter.GaussianBlur(9 * SS))), 1)
    conf = Image.new('RGB', (W, W), 'black')
    d = ImageDraw.Draw(conf)
    for _ in range(90):
        x, y = rng.uniform(0, W), rng.uniform(0, W)
        a = rng.uniform(0, math.pi)
        ln, wd = rng.uniform(8, 22) * SS, rng.uniform(3, 6) * SS
        dx, dy = math.cos(a) * ln / 2, math.sin(a) * ln / 2
        d.line([(x - dx, y - dy), (x + dx, y + dy)], fill=tup(palette[rng.integers(len(palette))]), width=int(wd))
    return screen(base, to_arr(conf), .9)


def night(c0, c1, rng):
    x, y = grid()
    img = mix(c0 * .45, c0 * 1.25, np.clip(y * 1.1, 0, 1)[..., None])
    img = screen(img, c1[None, None] * (np.exp(-((x - .5) ** 2 + (y - 1.05) ** 2) / .18) * .35)[..., None])
    # sao, vài ngôi sáng có quầng
    sharp, soft = glow_layer(lambda d: [d.ellipse([px - r, py - r, px + r, py + r], fill=tup(np.array([255, 255, 255.]) * b))
                                        for px, py, r, b in ((rng.uniform(0, W), rng.uniform(0, W * .62), rng.uniform(.6, 2.4) * SS,
                                                              rng.uniform(.4, 1)) for _ in range(140))], 3)
    img = screen(screen(img, soft * lighten(c1, .5) / 255, 1.5), sharp, 1)
    # trăng khuyết
    r = np.hypot(x - .7, y - .27)
    moon = (r < .1) & (np.hypot(x - .75, y - .235) > .095)
    img = screen(img, lighten(c1, .7)[None, None] * (np.exp(-(r / .2) ** 2) * .35)[..., None])
    img = np.where(moon[..., None], np.array([250, 246, 230.])[None, None] + 0 * img, img)
    # dãy núi
    for k, (amp, base_y, dark) in enumerate(((.07, .72, .55), (.05, .8, .38), (.04, .88, .22))):
        ridge = base_y - amp * (np.sin(x * (4 + k * 2.3) + k * 1.3) * .6 + np.sin(x * (11 + k * 3) + k) * .4)
        img = np.where((y > ridge)[..., None], (c0 * dark)[None, None] + 0 * img, img)
    return img


def today(c0, c1, rng):
    x, y = grid()
    img = mix(lighten(c1, .25), c0, np.clip(y * 1.3, 0, 1)[..., None])
    hz = .66
    r = np.hypot(x - .5, y - hz)
    sun = (r < .2) & (y < hz)
    img = np.where(sun[..., None], lighten(c1, .75)[None, None] + 0 * img, img)
    img = screen(img, lighten(c1, .6)[None, None] * (np.exp(-(r / .35) ** 2) * .55)[..., None])
    # các dải đồi/mây phía dưới, tối dần
    for k in range(5):
        hh = hz + k * .065 + .02 * np.sin(x * (5 + k) + k * 2)
        band = y > hh
        col = mix(c0, np.array([60, 20, 10.]), .25 + k * .16)
        img = np.where(band[..., None], col[None, None] + 0 * img, img)
    return img


def discover(c0, c1, rng):
    base = gradient(c0 * .55, c0 * 1.1, 45)
    x, y = grid()
    h = np.zeros_like(x)
    for _ in range(6):
        cx, cy, s = rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(.12, .3)
        h += rng.uniform(.5, 1) * np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / s ** 2)
    h += .15 * np.sin(x * 7 + y * 3)
    lv = h * 14
    frac = np.abs((lv % 1) - .5)
    lines = np.clip(1 - (.5 - frac) / .07, 0, 1) ** 3
    major = (np.floor(lv) % 4 == 0)
    strength = np.where(major, .9, .45)
    base = screen(base, lighten(c1, .3)[None, None] * (lines * strength)[..., None])
    # điểm đánh dấu
    sharp, soft = glow_layer(lambda d: d.ellipse([.68 * W - 14 * SS, .3 * W - 14 * SS, .68 * W + 14 * SS, .3 * W + 14 * SS],
                                                 fill='white'), 14)
    return screen(screen(base, soft * lighten(c1, .4) / 255, 1.5), sharp, 1)


ART = {'chill': chill, 'motivation': motivation, 'running': running, 'gaming': gaming, 'focus': focus,
       'party': party, 'night': night, 'today': today, 'discover': discover}


def make(name, out_dir=OUT):
    c0, c1 = (rgb(c) for c in THEMES[name])
    rng = np.random.default_rng(sum(map(ord, name)) * 7919)
    arr = ART[name](c0, c1, rng)
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, name + '.jpg')
    finish(arr, rng).save(path, 'JPEG', quality=84, optimize=True, progressive=True)
    return path


def main(argv):
    names = argv or list(ART)
    for n in names:
        if n not in ART:
            sys.exit('Không có chủ đề "%s". Có: %s' % (n, ', '.join(ART)))
        p = make(n)
        print('%-11s %s  %d KB' % (n, os.path.relpath(p), os.path.getsize(p) // 1024))


if __name__ == '__main__':
    main(sys.argv[1:])
