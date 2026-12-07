# Giai Điệu: app nghe nhạc không quảng cáo cho iPhone

Đây là một web app (PWA). Bạn mở bằng Safari, thêm vào màn hình chính và dùng như một app bình thường.
App chạy trên iPhone X (iOS 16) và các máy cũ hơn từ iOS 15 trở lên.

## Tính năng
- Nhập file nhạc MP3, M4A/AAC, WAV, FLAC, AIFF từ app Tệp. Nhạc được lưu trong app, nghe được cả khi không có mạng.
- Tự đọc tên bài, nghệ sĩ, album và ảnh bìa từ file. Nếu file không có thông tin, app lấy tên từ tên file theo dạng "Nghệ sĩ - Tên bài.mp3".
- Trang chủ có mục Nghe gần đây, Nghe nhiều nhất và Mới thêm.
- Tìm kiếm không cần gõ dấu ("den vau" vẫn ra "Đen Vâu").
- Thư viện chia theo Bài hát, Playlist, Nghệ sĩ, Album.
- Thích bài hát, tạo, đổi tên và xóa playlist.
- Phát ngẫu nhiên, lặp lại (cả danh sách hoặc một bài), danh sách chờ, "Phát tiếp theo".
- Điều khiển nhạc từ màn hình khóa và Trung tâm điều khiển.
- Hẹn giờ tắt nhạc (15, 30, 45, 60 phút hoặc khi hết bài).
- Sửa thông tin bài hát, xóa bài khỏi app.

## Bước 1: App đã có sẵn trên GitHub Pages
App được host miễn phí bằng GitHub Pages từ nhánh `main` của repo này, tại địa chỉ `https://<tên-github>.github.io/giai-dieu/`.
Mỗi lần đẩy code mới lên nhánh `main`, trang sẽ tự cập nhật sau khoảng 1 phút.

## Bước 2: Cài app lên iPhone
1. Mở địa chỉ trên bằng **Safari** (bắt buộc dùng Safari, không dùng Chrome).
2. Nhấn nút **Chia sẻ** (ô vuông có mũi tên lên) → **Thêm vào MH chính** → **Thêm**.
3. Mở app **Giai Điệu** từ màn hình chính.

⚠️ Chỉ thêm nhạc **sau khi** đã cài app lên màn hình chính. Nhạc thêm khi đang mở trong Safari sẽ không xuất hiện trong app đã cài.

## Bước 3: Đưa nhạc vào iPhone
1. Trên máy tính Windows, tải file nhạc lên **iCloud Drive** (qua icloud.com hoặc app iCloud cho Windows).
   Bạn cũng có thể tải nhạc trực tiếp bằng Safari trên iPhone, file sẽ nằm trong app Tệp → Tải về.
2. Trong app Giai Điệu, nhấn **+** → **Duyệt** → mở thư mục chứa nhạc → nhấn **Chọn** → chọn các bài → **Mở**.

Nguồn nhạc hợp pháp và miễn phí: jamendo.com, freemusicarchive.org, hoặc nhạc bạn đã mua trên Bandcamp.
Nhạc từ Apple Music có DRM nên không dùng được.

## Giới hạn cần biết
- **Phát khi khóa màn hình:** iOS 16 đôi khi tạm dừng nhạc của web app khi tắt màn hình hoặc chuyển sang app khác lâu. Nếu gặp, mở lại app và nhấn phát. App native không bị lỗi này.
- **Dung lượng:** iOS 16 giới hạn bộ nhớ cho web app, khoảng 1 GB hoặc hơn tùy máy. Nút ⓘ trong Thư viện cho biết dung lượng đang dùng.
- **Xóa app khỏi màn hình chính sẽ xóa luôn nhạc đã thêm vào app.** File gốc trong iCloud hoặc app Tệp vẫn còn.
- **Khi cập nhật code:** tăng số phiên bản trong `sw.js` (ví dụ `giaidieu-v1` → `giaidieu-v2`), rồi chạy `git add -A`, `git commit -m "mô tả thay đổi"` và `git push`. Sau khoảng 1 phút, đóng hẳn app trên iPhone rồi mở lại (có thể cần mở lại 2 lần) để nhận bản mới.
