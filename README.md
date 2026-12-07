# Giai Điệu: app nghe nhạc không quảng cáo cho iPhone

Đây là một web app (PWA). Bạn mở bằng Safari, thêm vào màn hình chính và dùng như một app bình thường.
App chạy trên iPhone X (iOS 16) và các máy cũ hơn từ iOS 15 trở lên.

## Tính năng
- **Thêm nhạc trên máy tính, iPhone tự hiện:** đồng bộ qua kho riêng tư trên Supabase (xem phần "Thêm nhạc trên máy tính" bên dưới).
- Nhập file nhạc MP3, M4A/AAC, WAV, FLAC, AIFF từ app Tệp. Nhạc được lưu trong app, nghe được cả khi không có mạng.
- Tự đọc tên bài, nghệ sĩ, album và ảnh bìa từ file. Nếu file không có thông tin, app lấy tên từ tên file theo dạng "Nghệ sĩ - Tên bài.mp3".
- Trang chủ có mục Nghe gần đây, Nghe nhiều nhất và Mới thêm.
- Tìm kiếm không cần gõ dấu ("den vau" vẫn ra "Đen Vâu").
- Thư viện chia theo Bài hát, Playlist, Nghệ sĩ, Album.
- **Playlist nghệ sĩ tự động:** bài của cùng nghệ sĩ được gom thành playlist mang tên nghệ sĩ, kèm ảnh nghệ sĩ. Bài của nhiều nghệ sĩ ("Sān-Z, HOYO-MiX & Jane Huang") được xếp vào từng người.
- Thích bài hát, tạo, đổi tên và xóa playlist. Ảnh bìa playlist mặc định ghép từ 4 bài thêm vào gần nhất; đổi được bằng ảnh trong máy (⋯ → Đổi ảnh bìa), áp dụng cho cả playlist nghệ sĩ.
- Phát ngẫu nhiên, lặp lại (cả danh sách hoặc một bài), danh sách chờ, "Phát tiếp theo".
- Điều khiển nhạc từ màn hình khóa và Trung tâm điều khiển.
- Hẹn giờ tắt nhạc (15, 30, 45, 60 phút hoặc khi hết bài).
- Sửa thông tin bài hát, xóa bài khỏi app (bài từ máy tính thì xóa vĩnh viễn trên Supabase ngay trong app).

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
- **Phát nền / khi khóa màn hình:** nhạc tiếp tục phát khi về màn hình chính hoặc khóa máy, điều khiển được từ màn hình khóa.
  - App chuẩn bị sẵn bài kế tiếp trong lúc bài hiện tại đang phát, nên hết bài là chuyển ngay (tránh lỗi iOS 16/17 không tự chuyển bài khi chạy nền).
  - iOS đôi khi vẫn tự dừng nhạc của web app cài trên màn hình chính (lỗi của WebKit, app không ngăn được). Khi đó chỉ cần mở lại app: nhạc tự phát tiếp từ chỗ dừng.
  - Nếu iOS dừng nhạc quá thường xuyên: mở trang bằng **tab Safari** (không mở từ biểu tượng trên màn hình chính). Trong Safari, phát nền ổn định hơn. Lưu ý Safari có bộ nhớ riêng: đăng nhập ☁ một lần là có lại nhạc từ máy tính.
  - App native (cài từ App Store) không bị các lỗi này.
- **Dung lượng:** iOS 16 giới hạn bộ nhớ cho web app, khoảng 1 GB hoặc hơn tùy máy. Nút ⓘ trong Thư viện cho biết dung lượng đang dùng.
- **Xóa app khỏi màn hình chính sẽ xóa luôn nhạc đã thêm vào app.** File gốc trong iCloud hoặc app Tệp vẫn còn.
- **Khi cập nhật code:** tăng số phiên bản trong `sw.js` (ví dụ `giaidieu-v1` → `giaidieu-v2`), rồi chạy `git add -A`, `git commit -m "mô tả thay đổi"` và `git push`. Sau khoảng 1 phút, đóng hẳn app trên iPhone rồi mở lại (có thể cần mở lại 2 lần) để nhận bản mới.

## Thêm nhạc trên máy tính, iPhone tự hiện (đồng bộ qua Supabase)
Nhạc được lưu ở một kho **riêng tư** trên Supabase (gói Free: 1 GB, khoảng 150–200 bài). App trên iPhone đăng nhập một lần, sau đó tự lấy bài mới.

**Mỗi lần thêm nhạc:**
1. Chép file nhạc (`.mp3` / `.m4a`) vào thư mục nhạc (mặc định `music\`, đổi được bằng `MUSIC_DIR` trong `.env`). Chỉ cần đặt tên file theo **tên bài**, ví dụ `Lạc Trôi.m4a`:
   - **nghệ sĩ và album được tự tra** trên iTunes / Deezer (chỉ gửi đi tên bài). Nhiều bài trùng tên thì chỉ gán khi chắc chắn, hoặc khi các bài cùng thư mục cho thấy rõ nghệ sĩ; không chắc thì báo cáo liệt kê lựa chọn. Muốn tự chỉ định: đặt tên `Nghệ sĩ - Tên bài`;
   - **ảnh bìa** (không bắt buộc): ảnh cùng tên đặt cạnh file nhạc, hoặc một ảnh `cover.jpg` dùng chung cho cả thư mục. Không có ảnh thì dùng ảnh có sẵn trong file, nếu vẫn không có thì tự tải ảnh 1000×1000 về, lưu cạnh file nhạc với cùng tên.
2. Nháy đúp **`them_nhac.bat`** (chuẩn bị nhạc, rồi tải lên Supabase). Kết quả tra cứu được ghi nhớ trong `tra-cuu.json` ở thư mục nhạc, lần sau không tra lại. Ảnh nghệ sĩ cũng được tự tìm trên Deezer (chỉ gửi đi tên nghệ sĩ).
3. Trên iPhone: mở app, hoặc kéo trang xuống khi đang ở đầu trang. Bài mới hiện ra kèm ảnh bìa.
4. (Không bắt buộc) Tải lên xong có thể **xóa nhạc trong `music\`** cho nhẹ máy: bài vẫn nằm trên Supabase. Lần sau thư mục chỉ cần chứa bài mới; danh sách nghệ sĩ trong thư viện được nhớ trong `.cache\thu-vien.json` nên bài mới trùng tên vẫn đoán được nghệ sĩ. Nên giữ một bản sao nhạc ở nơi khác (ổ cứng ngoài, Google Drive…), vì gói Free của Supabase không có sao lưu.

**Trong app:** Thư viện → nút ☁ để đăng nhập (lần đầu), đồng bộ ngay, tải tất cả để nghe offline, xóa các bản đã tải, đăng xuất.
- Danh sách bài và ảnh bìa được đồng bộ mỗi khi mở app. File nhạc chỉ tải về khi phát lần đầu (bài kế tiếp trong danh sách chờ được tải trước), sau đó nghe được khi không có mạng. Bài chưa tải về có dấu ☁ nhỏ.
- **Xóa bài:** trong app, ⋯ → Xóa khỏi thư viện → **Xóa vĩnh viễn**: bài bị xóa trên Supabase và biến mất trên mọi máy. (Hoặc xóa file trong `music\` rồi chạy `them_nhac.bat --prune`; script liệt kê và hỏi lại trước khi xóa.)
- **Sửa tên bài / nghệ sĩ / album** trong app (⋯ → Sửa thông tin) được lưu lên Supabase.
- Nhạc nhập bằng nút **+** vẫn dùng như trước và chỉ nằm trên iPhone.

```
music\  →  tools/gan_anh_bia.py  →  music-library\  →  tools/tai_len.py  →  Supabase (kho riêng tư)  →  app trên iPhone
```
Thư mục `music\` và `music-library\` nằm trong `.gitignore`: **nhạc không bao giờ được đưa lên GitHub** (repo và trang GitHub Pages là công khai).

### Cài đặt Supabase (làm một lần)
1. Vào project trên [supabase.com](https://supabase.com) → **SQL Editor** → **New query** → dán toàn bộ file `supabase/setup.sql` → **Run**.
   File này tạo bảng danh sách bài `tracks`, kho file riêng tư `library` và quy tắc "mỗi tài khoản chỉ thấy nhạc của mình". Chạy lại nhiều lần vẫn an toàn.
2. **Authentication → Users → Add user → Create new user**: tạo tài khoản của bạn (email + mật khẩu), đánh dấu *Auto Confirm User*.
3. **Authentication → Sign In / Providers**: **tắt "Allow new users to sign up"**, để người lạ không tự tạo tài khoản rồi dùng hết dung lượng của bạn.
4. Chép `.env.example` thành `.env` và điền email (mật khẩu có thể bỏ trống, script sẽ hỏi).
5. Kiểm tra: `py tools/kiem_tra_supabase.py`. Script chỉ đọc, báo ✓ / ✗ cho từng mục bảo mật và cách sửa.

**Về các khóa:** `supabase/config.json` chứa URL và **khóa công khai** (publishable): được phép nằm trong web app và trên GitHub, vì không đăng nhập thì không đọc được gì.
**Khóa bí mật** (secret / service_role) thì **không bao giờ** được đưa vào repo; các script ở đây cũng không cần tới nó, vì chúng đăng nhập bằng tài khoản của bạn.

### Các script (chạy trên máy tính)
Cài thư viện một lần: `py -m pip install mutagen pillow av` (`them_nhac.bat` tự cài nếu thiếu). Cấu hình chung trong `.env`, xem mẫu `.env.example` (`tools/cau_hinh.py`).

**`tools/gan_anh_bia.py`**: chuẩn bị nhạc (MP3 và M4A) trong thư mục nhạc, ghi kết quả ra thư mục kết quả. File nhạc gốc không bị sửa (chỉ có thể thêm ảnh bìa tải về và `tra-cuu.json`).
- **Nghệ sĩ:** tên file dạng `Nghệ sĩ - Tên bài` > thông tin có sẵn trong file > tự tra trên iTunes (giữ đúng dấu tiếng Việt), Deezer dự phòng (`tools/tra_cuu.py`). Chỉ gán khi chắc chắn: bỏ các bản remix / live / cover, và bản gốc phải đứng đầu ở cả hai nguồn; nếu không, dùng ngữ cảnh thư mục (phần lớn bài cùng thư mục cùng một nghệ sĩ), rồi tới nghệ sĩ trong thư viện trên Supabase (`.cache\thu-vien.json`, do `tai_len.py` ghi). Sửa kết quả: đổi tên file, hoặc sửa trong `tra-cuu.json`. Tắt tra cứu: `--khong-tra-cuu` hoặc `TRA_CUU=khong` trong `.env`;
- **Ảnh bìa:** ảnh cùng tên > `cover.jpg` / `folder.jpg` / `album.jpg` / `front.jpg` của thư mục > ảnh có sẵn trong file > tự tải từ iTunes / Deezer. Tên ảnh khác chút ít về ký hiệu vẫn khớp, ví dụ `1% Bài.m4a` với `1_ Bài.jpg`;
- **M4A dạng DASH** (thường gặp khi tải từ YouTube / Google; iPhone không phát được) được tự đóng gói lại thành M4A thường. Chỉ chép nguyên dữ liệu âm thanh, không mã hóa lại, nên chất lượng giữ nguyên. `tai_len.py` từ chối tải lên file DASH chưa được đóng gói lại;
- báo cáo (lưu vào `bao-cao.txt` ở thư mục kết quả): nghệ sĩ đã tự tìm, ảnh đã tải, bài không chắc kèm lựa chọn, bài thiếu ảnh / thiếu nghệ sĩ, ảnh hỏng, ảnh quá lớn, ảnh không khớp bài nào.

**`tools/tai_len.py`**: tải `music-library\` lên Supabase.
- đọc tên bài / nghệ sĩ / album / thời lượng / ảnh bìa ngay trong file; ảnh bìa được thu nhỏ còn 600×600 để app hiện Thư viện nhanh mà không phải tải cả bài;
- chạy lại bao nhiêu lần cũng được: bài không đổi thì bỏ qua, bài đã sửa thì cập nhật, file trùng nội dung thì bỏ qua;
- **ảnh nghệ sĩ:** mỗi nghệ sĩ trong thư viện được tìm ảnh trên Deezer (chỉ nhận người trùng khít tên, có ảnh thật), thu nhỏ 600×600, tải lên `<tài khoản>/artists/`. Ảnh của nghệ sĩ không còn bài nào được tự xóa. Tên ghép như `Sān-Z & HOYO-MiX` được tách thành từng người, trừ khi chính tên ghép là một nhóm trên Deezer (ví dụ `Earth, Wind & Fire`);
- `--dry-run` để xem trước, `--prune` để xóa trên Supabase những bài không còn trong thư mục (liệt kê rồi hỏi lại, gõ `xoa` để xác nhận; `--yes` để bỏ qua bước hỏi). Bài có trên Supabase nhưng không có trong thư mục chỉ được báo lại, không bị xóa.

```
them_nhac.bat                  # = py tools/gan_anh_bia.py rồi py tools/tai_len.py
them_nhac.bat --prune          # thêm: xóa trên Supabase những bài đã xóa khỏi music\ (hỏi lại trước khi xóa)
py tools/tai_len.py --dry-run  # xem trước sẽ tải lên những gì
```

## Kiểm thử (dành cho người sửa code)
Code web app chia làm 3 file: `lib.js` chứa các hàm đọc thông tin bài hát và tiện ích, `cloud.js` lo việc kết nối Supabase (đăng nhập, lấy danh sách bài, tải file), còn `app.js` chứa giao diện, trình phát, cơ sở dữ liệu và phần đồng bộ.
Test nằm trong thư mục `tests/`. Cần Python 3 và Edge (hoặc Chrome):

```
py tests/run.py            # chạy toàn bộ test
py tests/run.py --web      # chỉ test web app
py tests/run.py --python   # chỉ test các script Python
py tests/run.py --serve    # mở trang test web app để xem trực tiếp trong trình duyệt
```

- **Web app** (chạy trong trình duyệt headless): unit test cho `lib.js` (đọc thẻ ID3/M4A, thời lượng, tên file, tìm kiếm không dấu) và test tích hợp chạy app thật (nhập nhạc, lưu trữ, ảnh bìa, tìm kiếm, playlist, playlist nghệ sĩ, ảnh bìa ghép / tự chọn, phát nhạc, hẹn giờ, xóa bài, mở lại app).
- **Đồng bộ Supabase** (`tests/cloud.test.js`): app thật + máy chủ Supabase **giả** (`tests/fake_supabase.py`): đăng nhập, sai mật khẩu, đồng bộ thêm / sửa / xóa bài, tải nhạc khi phát, tải trước bài kế tiếp, tải tất cả, token hết hạn, phiên bị thu hồi, Supabase lỗi, đăng xuất.
- **Script Python**: cũng chạy với máy chủ Supabase giả, không đụng tới project thật. Việc kiểm tra quy tắc phân quyền trên project thật do `tools/kiem_tra_supabase.py` đảm nhận.

File nhạc và ảnh dùng để test do code tự tạo ra, không cần file thật.
