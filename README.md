<div align="center">

<img src="icons/icon-192.png" width="96" alt="Giai Điệu">

# Giai Điệu

**Nghe nhạc của chính bạn. Không quảng cáo, không thuê bao.**

Web app (PWA) cho iPhone, Android, máy tính · nhạc đồng bộ qua kho riêng tư trên Supabase

![PWA](https://img.shields.io/badge/PWA-iOS%2015%2B-ff7a59?style=flat-square)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-private-3ecf8e?style=flat-square&logo=supabase&logoColor=white)
![Không quảng cáo](https://img.shields.io/badge/qu%E1%BA%A3ng%20c%C3%A1o-0-8a5cf6?style=flat-square)

<img src="docs/desktop.jpg" alt="Giai Điệu trên máy tính" width="100%">

</div>

<img src="docs/phones.jpg" alt="Giai Điệu trên điện thoại" width="100%">

<table><tr>
<td width="50%"><img src="docs/greeting.gif" alt="Lời chào tự gõ nhiều thứ tiếng" width="100%"></td>
<td width="50%"><img src="docs/hover.gif" alt="Hiệu ứng rê chuột trên máy tính" width="100%"></td>
</tr></table>

## ✨ Có gì

| | |
|---|---|
| 🎧 **Nghe mọi nơi** | Thêm nhạc trên máy tính, iPhone tự có. Nghe offline, điều khiển từ màn hình khóa |
| 👋 **Dùng như khách** | Ai cũng mở link là dùng được với nhạc của chính họ, không cần tài khoản |
| 🌈 **Playlist tự động** | Chill · Động lực · Chạy bộ · Chơi game · Tập trung · Tiệc tùng · Đêm khuya, Mix hằng ngày, Gợi ý hôm nay, Radio |
| 🎤 **Lời bài hát** | Chạy theo nhạc, chạm một dòng để tua tới đó |
| 💜 **Đồng bộ** | Playlist, bài đã thích, ảnh bìa, hồ sơ giữa điện thoại và máy tính |
| 🖥️ **Máy tính / tablet** | Sidebar thu gọn được, ô tìm kiếm trên cùng (phím `/`), thanh phát có âm lượng, phím cách để phát / dừng |
| 🎶 **Thanh Đang phát** | Màn hình rộng: ảnh bìa + lời bài hát bên phải, thu gọn thành một dải hẹp |
| 📊 **Thống kê** | Biểu đồ thời gian nghe theo tuần / tháng / năm trong Hồ sơ, cộng từ mọi máy của bạn |
| 🔈 **Loa / tai nghe** | AirPlay và Bluetooth ngay trong app (Safari) |
| 🎨 **Đẹp** | Màu theo ảnh bìa, ảnh bìa playlist vẽ theo chủ đề, chấm sáng theo chuột |
| ⚙️ **Cài đặt** | Giao diện **Tối** (mặc định) · **Sáng** · **Hồng**; ngôn ngữ Tiếng Việt · English · 中文 · 日本語 · 한국어 |

## 🚀 Bắt đầu

**1. Cài lên iPhone:** mở `https://muathu-tokyo-dev.github.io/giai-dieu/` bằng **Safari** → **Chia sẻ** → **Thêm vào MH chính**.

> [!IMPORTANT]
> Thêm nhạc **sau khi** đã cài lên màn hình chính. Nhạc thêm trong tab Safari không có trong app đã cài.

**2. Thêm nhạc:** chọn một trong hai cách.

| 📱 Từ iPhone | 💻 Từ máy tính (khuyên dùng) |
|---|---|
| Nút **+** → chọn file trong app Tệp | Chép nhạc vào `music\` → nháy đúp **`them_nhac.bat`** → mở app |
| Chỉ nằm trên máy đó | Tự tìm nghệ sĩ, ảnh bìa, phân loại tâm trạng; có trên mọi máy |

Tên file chỉ cần là **tên bài** (`Lạc Trôi.m4a`). Muốn chỉ rõ nghệ sĩ thì đặt `Nghệ sĩ - Tên bài.m4a`. Ảnh playlist nghệ sĩ: đặt `music\<Tên nghệ sĩ>.jpg`.

```
music\ ──▶ them_nhac.bat ──▶ Supabase (riêng tư) ──▶ app
```

> [!NOTE]
> `music\` nằm trong `.gitignore`. Nhạc **không bao giờ** lên GitHub.

## 👋 Dùng như khách

Gửi link cho bạn bè là xong, **không cần tài khoản**:

1. Mở link → **＋ Thêm nhạc của bạn** → chọn file MP3 / M4A trên máy (file M4A tải từ YouTube cũng được: app tự chuyển định dạng, giữ nguyên chất lượng)
2. Nghe như bình thường: playlist, bài đã thích, lời bài hát, thống kê đều có

| | Khách | Chủ sở hữu (đăng nhập) |
|---|---|---|
| Nhạc lưu ở đâu | Trong trình duyệt của họ | Kho riêng tư trên Supabase |
| Đồng bộ giữa các máy | ✗ | ✓ |
| Đụng tới Supabase của bạn | **Không** — không gửi gì, không đọc được gì | ✓ |

> [!WARNING]
> Nhạc của khách mất khi xóa dữ liệu trình duyệt. Trên iPhone nên **Thêm vào MH chính** để Safari không tự dọn.

Người lạ không tự tạo tài khoản được (đã tắt đăng ký ở bước Supabase bên dưới), nên chỉ bạn đăng nhập được.

## ⚙️ Cài đặt

Máy tính: **Cài đặt** ở thanh bên, ngay dưới Thư viện. Điện thoại: tab **Cài đặt** bên phải Thư viện.

| | |
|---|---|
| 🎨 **Giao diện** | **Tối** (mặc định), **Sáng**, **Hồng**. Đổi là áp dụng ngay: màu nền, chữ, nền chấm, màu lấy từ ảnh bìa đều chỉnh theo cho dễ nhìn; Hồng dùng phông chữ tròn |
| 🌐 **Ngôn ngữ** | Tiếng Việt, English, 中文, 日本語, 한국어. Đổi xong app tự tải lại |

Lựa chọn được nhớ trên từng máy. Lời chào ở Trang chủ là "chữ ký" của app: luôn tự gõ lần lượt nhiều thứ tiếng, không theo cài đặt ngôn ngữ (trên điện thoại không có con trỏ `|`).

## ☁️ Cài Supabase (một lần)

1. [supabase.com](https://supabase.com) → **SQL Editor** → dán `supabase/setup.sql` → **Run**
2. **Authentication → Users → Add user** (đánh dấu *Auto Confirm*)
3. **Authentication → Sign In / Providers** → **tắt** *Allow new users to sign up* và *anonymous sign-ins*
4. Chép `.env.example` thành `.env`, điền email
5. Kiểm tra: `py tools/kiem_tra_supabase.py` → mọi dòng phải là ✓

> [!TIP]
> Cập nhật app mà có tính năng đồng bộ mới (vd. biểu đồ thời gian nghe giữa các máy)? Chạy lại **toàn bộ** `supabase/setup.sql` — an toàn, không mất dữ liệu.

> [!CAUTION]
> Chỉ dùng **khóa công khai** (publishable) trong `supabase/config.json`. **Không bao giờ** đưa khóa bí mật (`sb_secret_…`, `service_role`) hay file `.env` vào repo.

<details>
<summary><b>🛠️ Lệnh hay dùng</b></summary>

```bat
them_nhac.bat                  :: chuẩn bị + tải nhạc lên
them_nhac.bat --prune          :: xóa trên Supabase bài đã xóa khỏi music\ (hỏi lại trước)
py tools\tai_len.py --dry-run  :: xem trước
py tools\tao_anh_tram.py       :: vẽ lại ảnh bìa playlist tâm trạng (icons\st\)
py tests\run.py                :: chạy toàn bộ test (cần Edge hoặc Chrome)
```

Cập nhật code: tăng `VERSION` trong `sw.js` **và** số `?v=` trong `index.html` (test báo nếu lệch), commit, push. Đóng hẳn app trên iPhone rồi mở lại.
</details>

<details>
<summary><b>⚠️ Giới hạn của iPhone</b></summary>

- iOS thỉnh thoảng tự dừng nhạc của web app khi chạy nền (lỗi WebKit). Mở lại app là phát tiếp. Hay bị quá thì mở bằng tab Safari.
- Web app có khoảng 1 GB bộ nhớ. Xem dung lượng ở **Thư viện → ⓘ**.
- Xóa app khỏi màn hình chính = xóa nhạc đã nhập bằng nút **+**.
- iPhone không cho web chỉnh âm lượng: dùng nút cạnh máy.
</details>

<details>
<summary><b>🔒 Bảo mật</b></summary>

- CSP chặn mọi mã lạ; app chỉ nói chuyện với chính nó, Supabase và `lrclib.net` (chỉ gửi tên bài + nghệ sĩ).
- Mỗi tài khoản chỉ thấy dữ liệu của mình (Row Level Security). Link nghe nhạc hết hạn sau 1 giờ.
- Ảnh tự chọn được vẽ lại thành JPEG mới (xóa GPS, thông tin máy).
- App và script từ chối `http://` và khóa bí mật. Không cho trang khác nhúng app.
- Mất điện thoại: **Hồ sơ → Đăng xuất khỏi mọi thiết bị**.
- Bật MFA cho tài khoản supabase.com; dùng mật khẩu riêng.
- Đừng đưa trang không tin cậy lên GitHub Pages cùng tài khoản (chung tên miền).
</details>

<details>
<summary><b>🧩 Cấu trúc code</b></summary>

| File | Việc |
|---|---|
| `index.html` · `style.css` | Khung giao diện, CSP |
| `theme.js` | Giao diện Tối / Sáng / Hồng (nạp sớm để không nháy màu) |
| `i18n.js` | Ngôn ngữ giao diện: bảng dịch và hàm `T()` |
| `lib.js` | Đọc thẻ nhạc, tìm kiếm không dấu, thuật toán tâm trạng, lời chào |
| `cloud.js` | Kết nối Supabase |
| `app.js` | Giao diện, trình phát, IndexedDB, đồng bộ |
| `sw.js` | Chạy offline |
| `tools/` | Script trên máy tính: tra cứu, ảnh bìa, phân tích âm thanh, tải lên |
| `tests/` | Test web (trình duyệt headless + Supabase giả) và Python |
</details>

<div align="center"><sub>Nguồn nhạc hợp pháp miễn phí: jamendo.com · freemusicarchive.org · Bandcamp. Nhạc Apple Music có DRM, không dùng được.</sub></div>
