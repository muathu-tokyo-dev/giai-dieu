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
- **Playlist và bài đã thích đồng bộ giữa các máy** (khi đăng nhập): tạo playlist trên máy tính thì iPhone cũng có, kể cả ảnh bìa tự chọn. Thay đổi làm lúc mất mạng được gửi lên khi có mạng lại. Bài đã thích xếp theo lần thích gần nhất.
- **Playlist tự động, như Spotify** (Trang chủ):
  - **Theo tâm trạng:** Chill, Động lực, Chạy bộ (nhịp 150–180 BPM), Chơi game, Tập trung, Tiệc tùng, Đêm khuya. Bài được xếp tự động theo đặc điểm âm thanh (nhịp, độ sôi động, độ sáng, độ cao trào) do máy tính đo khi bạn chạy `them_nhac.bat`, cộng thể loại từ iTunes. Mỗi lần thêm nhạc, bài mới tự được phân loại.
  - **Dành cho bạn:** gợi ý theo giờ (sáng: Động lực, chiều: Tập trung, tối: Chill, khuya: Đêm khuya), **Gợi ý hôm nay** (bài bạn thích xen bài nên nghe lại), **Mix hằng ngày 1–3** (các nhóm bài bạn hay nghe có âm thanh giống nhau, cộng bài giống chưa nghe), **Khám phá lại** (bài lâu rồi chưa nghe, hợp gu gần đây).
  - **Radio:** ⋯ ở bài hát → Mở radio theo bài này; ⋯ ở playlist nghệ sĩ → Radio nghệ sĩ.
  - Các danh sách đổi mỗi ngày và giữ nguyên trong ngày. ⋯ → Lưu thành playlist để giữ lại. Tự động phát bài tương tự cũng ưu tiên bài nghe giống bài vừa nghe.
  - Chỉ bài tải lên từ máy tính (đã phân tích) mới vào playlist theo tâm trạng; Gợi ý hôm nay, Radio và Khám phá lại dùng được cho mọi bài.
- **Lời bài hát chạy theo nhạc:** trong trình phát, nút lời bài hát (cạnh nút danh sách chờ). Dòng đang hát được tô sáng và tự cuộn; chạm một dòng để tua tới đó. Lời lấy miễn phí từ [LRCLIB](https://lrclib.net) và chỉ được tìm khi bạn mở phần lời (gửi đi tên bài và nghệ sĩ, không gì khác); lời đã tải được lưu trên máy để xem offline. App chỉ nhận bản lời đúng tên bài, đúng nghệ sĩ và dài gần bằng bài (tránh lời của bản remix / live).
- **Tự động phát bài tương tự** khi hết danh sách chờ: cùng nghệ sĩ trước, rồi bài cùng album, bài bạn thích / nghe nhiều. Tắt / bật trong Danh sách chờ. Mất mạng thì chỉ chọn bài đã có trên máy.
- **Màu theo ảnh bìa:** nền trình phát, thanh phát nhỏ và đầu trang playlist / album / nghệ sĩ lấy màu chủ đạo của ảnh bìa.
- **Sắp xếp bằng kéo thả:** giữ ≡ rồi kéo để đổi thứ tự trong Danh sách chờ và trong "Sửa playlist" (nút bút chì ở trang playlist); nhấn ⊖ để bỏ bài.
- **Chọn nhiều bài:** nhấn giữ một bài (máy tính: chuột phải hoặc Ctrl + bấm), hoặc nút chọn ở trang playlist / Thư viện. Sau đó phát, phát tiếp, thêm vào danh sách chờ / playlist, thích, tải về hoặc bỏ khỏi playlist cùng lúc.
- Phát ngẫu nhiên, lặp lại (cả danh sách hoặc một bài), danh sách chờ (chia phần "Tiếp theo" và "Tự động phát"), "Phát tiếp theo".
- Điều khiển nhạc từ màn hình khóa và Trung tâm điều khiển: bài trước, phát / tạm dừng, bài sau.
- Hồ sơ (chạm ảnh đại diện ở Trang chủ): tên hiển thị, ảnh đại diện, thống kê nghe nhạc. Khi đăng nhập, hồ sơ được lưu lên Supabase để máy khác cũng thấy.
- Trên máy tính (màn hình rộng): Trang chủ có thêm thanh tìm kiếm.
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
2. Nháy đúp **`them_nhac.bat`** (chuẩn bị nhạc, rồi tải lên Supabase). Kết quả tra cứu được ghi nhớ trong `tra-cuu.json` ở thư mục nhạc, lần sau không tra lại. Ảnh nghệ sĩ cũng được tự tìm trên Deezer (chỉ gửi đi tên nghệ sĩ). Muốn tự chọn ảnh cho playlist của một nghệ sĩ: đặt ảnh tên đúng bằng tên nghệ sĩ vào thư mục nhạc, ví dụ `music\Kirara Magic.jpg`.
3. Trên iPhone: mở app, hoặc kéo trang xuống khi đang ở đầu trang. Bài mới hiện ra kèm ảnh bìa.
4. (Không bắt buộc) Tải lên xong có thể **xóa nhạc trong `music\`** cho nhẹ máy: bài vẫn nằm trên Supabase. Lần sau thư mục chỉ cần chứa bài mới; danh sách nghệ sĩ trong thư viện được nhớ trong `.cache\thu-vien.json` nên bài mới trùng tên vẫn đoán được nghệ sĩ. Nên giữ một bản sao nhạc ở nơi khác (ổ cứng ngoài, Google Drive…), vì gói Free của Supabase không có sao lưu.

**Trong app:** Thư viện → nút ☁ để đăng nhập (lần đầu), đồng bộ ngay, tải tất cả để nghe offline, xóa các bản đã tải, đăng xuất.
- Danh sách bài và ảnh bìa được đồng bộ mỗi khi mở app. Bài chưa có trên máy được **phát ngay** bằng link trực tuyến tạm thời (hết hạn sau 1 giờ; khi đó app tự chuyển sang bản đã tải về), đồng thời được tải về máy ở chế độ nền; bài kế tiếp trong danh sách chờ cũng được tải trước. Sau đó nghe được khi không có mạng. Bài chưa tải về có dấu ☁ nhỏ.
- **Xóa bài:** trong app, ⋯ → Xóa khỏi thư viện → **Xóa vĩnh viễn**: bài bị xóa trên Supabase và biến mất trên mọi máy. (Hoặc xóa file trong `music\` rồi chạy `them_nhac.bat --prune`; script liệt kê và hỏi lại trước khi xóa.)
- **Sửa tên bài / nghệ sĩ / album** trong app (⋯ → Sửa thông tin) được lưu lên Supabase.
- **Playlist, ảnh bìa playlist và bài đã thích** được lưu lên Supabase (bảng `playlists`, cột `liked` của bảng `tracks`, ảnh trong `<tài khoản>/playlists/`). Ảnh playlist nghệ sĩ bạn tự chọn trong app cũng đồng bộ hai chiều (`<tài khoản>/artists/<nghệ sĩ>.<thời điểm>.cu.jpg`, không cần chạy lại `setup.sql`); ảnh mới nhất thắng, `tai_len.py` không đụng tới các ảnh này. Đăng xuất thì chúng rời khỏi máy, đăng nhập lại là có; playlist có thay đổi chưa gửi được (mất mạng) thì được giữ lại trên máy. Playlist có bài nhập bằng nút + của máy khác: máy này chỉ hiện các bài nó có. Nếu chưa chạy lại `supabase/setup.sql` bản mới, app vẫn đồng bộ bài hát bình thường và nhắc bạn chạy lại (trong Thư viện → ☁).
- Nhạc nhập bằng nút **+** vẫn dùng như trước và chỉ nằm trên iPhone.

```
music\  →  tools/gan_anh_bia.py  →  music-library\  →  tools/tai_len.py  →  Supabase (kho riêng tư)  →  app trên iPhone
```
Thư mục `music\` và `music-library\` nằm trong `.gitignore`: **nhạc không bao giờ được đưa lên GitHub** (repo và trang GitHub Pages là công khai).

### Cài đặt Supabase (làm một lần)
1. Vào project trên [supabase.com](https://supabase.com) → **SQL Editor** → **New query** → dán toàn bộ file `supabase/setup.sql` → **Run**.
   File này tạo bảng danh sách bài `tracks`, bảng `playlists`, kho file riêng tư `library` và quy tắc "mỗi tài khoản chỉ thấy dữ liệu của mình". Chạy lại nhiều lần vẫn an toàn.
2. **Authentication → Users → Add user → Create new user**: tạo tài khoản của bạn (email + mật khẩu), đánh dấu *Auto Confirm User*.
3. **Authentication → Sign In / Providers**: **tắt "Allow new users to sign up"**, để người lạ không tự tạo tài khoản rồi dùng hết dung lượng của bạn.
4. Chép `.env.example` thành `.env` và điền email (mật khẩu có thể bỏ trống, script sẽ hỏi).
5. Kiểm tra: `py tools/kiem_tra_supabase.py`. Script chỉ đọc, báo ✓ / ✗ cho từng mục bảo mật và cách sửa.

**Về các khóa:** `supabase/config.json` chứa URL và **khóa công khai** (publishable): được phép nằm trong web app và trên GitHub, vì không đăng nhập thì không đọc được gì.
**Khóa bí mật** (secret / service_role) thì **không bao giờ** được đưa vào repo; các script ở đây cũng không cần tới nó, vì chúng đăng nhập bằng tài khoản của bạn.

### Các script (chạy trên máy tính)
Cài thư viện một lần: `py -m pip install mutagen pillow av numpy` (`them_nhac.bat` tự cài nếu thiếu). Cấu hình chung trong `.env`, xem mẫu `.env.example` (`tools/cau_hinh.py`).

**`tools/gan_anh_bia.py`**: chuẩn bị nhạc (MP3 và M4A) trong thư mục nhạc, ghi kết quả ra thư mục kết quả. File nhạc gốc không bị sửa (chỉ có thể thêm ảnh bìa tải về và `tra-cuu.json`).
- **Thể loại:** lấy từ iTunes khi tra cứu (cả với bài đã có nghệ sĩ và ảnh bìa, chỉ gửi đi tên bài và nghệ sĩ), ghi vào file kết quả; kết quả tra từ bản cũ chưa có thể loại được tra bù một lần;
- **Nghệ sĩ:** tên file dạng `Nghệ sĩ - Tên bài` > thông tin có sẵn trong file > tự tra trên iTunes (giữ đúng dấu tiếng Việt), Deezer dự phòng (`tools/tra_cuu.py`). Chỉ gán khi chắc chắn: bỏ các bản remix / live / cover, và bản gốc phải đứng đầu ở cả hai nguồn; nếu không, dùng ngữ cảnh thư mục (phần lớn bài cùng thư mục cùng một nghệ sĩ), rồi tới nghệ sĩ trong thư viện trên Supabase (`.cache\thu-vien.json`, do `tai_len.py` ghi). Sửa kết quả: đổi tên file, hoặc sửa trong `tra-cuu.json`. Tắt tra cứu: `--khong-tra-cuu` hoặc `TRA_CUU=khong` trong `.env`;
- **Ảnh bìa:** ảnh cùng tên > `cover.jpg` / `folder.jpg` / `album.jpg` / `front.jpg` của thư mục > ảnh có sẵn trong file > tự tải từ iTunes / Deezer. Tên ảnh khác chút ít về ký hiệu vẫn khớp, ví dụ `1% Bài.m4a` với `1_ Bài.jpg`;
- **M4A dạng DASH** (thường gặp khi tải từ YouTube / Google; iPhone không phát được) được tự đóng gói lại thành M4A thường. Chỉ chép nguyên dữ liệu âm thanh, không mã hóa lại, nên chất lượng giữ nguyên. `tai_len.py` từ chối tải lên file DASH chưa được đóng gói lại;
- báo cáo (lưu vào `bao-cao.txt` ở thư mục kết quả): nghệ sĩ đã tự tìm, ảnh đã tải, bài không chắc kèm lựa chọn, bài thiếu ảnh / thiếu nghệ sĩ, ảnh hỏng, ảnh quá lớn, ảnh không khớp bài nào.

**`tools/tai_len.py`**: tải `music-library\` lên Supabase.
- đọc tên bài / nghệ sĩ / album / thời lượng / ảnh bìa ngay trong file; ảnh bìa được thu nhỏ còn 600×600 để app hiện Thư viện nhanh mà không phải tải cả bài;
- chạy lại bao nhiêu lần cũng được: bài không đổi thì bỏ qua, bài đã sửa thì cập nhật, file trùng nội dung thì bỏ qua;
- **ảnh nghệ sĩ:** mỗi nghệ sĩ trong thư viện được tìm ảnh trên Deezer (chỉ nhận người trùng khít tên, có ảnh thật), thu nhỏ 600×600, tải lên `<tài khoản>/artists/`. Ảnh bạn tự đặt (`<Tên nghệ sĩ>.jpg` / `.png` trong thư mục nhạc, không phân biệt hoa thường) luôn được dùng thay ảnh Deezer; đổi ảnh thì lần chạy sau tự thay ảnh cũ trên Supabase. Ảnh của nghệ sĩ không còn bài nào được tự xóa. Tên ghép như `Sān-Z & HOYO-MiX` được tách thành từng người, trừ khi chính tên ghép là một nhóm trên Deezer (ví dụ `Earth, Wind & Fire`);
- **phân tích âm thanh** (`tools/phan_tich.py`, cần `numpy`): đo nhịp (BPM), độ rõ nhịp, độ to, độ dồn dập, độ sáng, độ cao trào của mỗi bài, chạy hoàn toàn trên máy tính (khoảng 1 giây một bài, không gửi nhạc đi đâu), lưu vào cột `features` cùng thể loại (`genre`, `gan_anh_bia.py` lấy từ iTunes và ghi vào file). Bài đã tải lên từ trước được phân tích bù mà không tải lại file nhạc; bài không phân tích được (im lặng, quá ngắn) được ghi nhớ để không thử lại. Supabase chưa có hai cột này thì script vẫn tải nhạc bình thường và nhắc chạy lại `setup.sql`;
- `--dry-run` để xem trước, `--prune` để xóa trên Supabase những bài không còn trong thư mục (liệt kê rồi hỏi lại, gõ `xoa` để xác nhận; `--yes` để bỏ qua bước hỏi). Bài có trên Supabase nhưng không có trong thư mục chỉ được báo lại, không bị xóa.

```
them_nhac.bat                  # = py tools/gan_anh_bia.py rồi py tools/tai_len.py
them_nhac.bat --prune          # thêm: xóa trên Supabase những bài đã xóa khỏi music\ (hỏi lại trước khi xóa)
py tools/tai_len.py --dry-run  # xem trước sẽ tải lên những gì
```

## Bảo mật
**Đã có sẵn trong app và script:**
- **Chặn mã lạ (Content-Security-Policy trong `index.html`):** app chỉ chạy mã của chính nó, chỉ kết nối tới chính nó, project Supabase và `lrclib.net` (lời bài hát). Kể cả khi một file nhạc có tên bài chứa mã độc, mã đó không chạy được. Mọi tên bài / nghệ sĩ / album / playlist cũng được mã hóa trước khi hiện (có test thử với mã độc thật).
- **Không cho trang lạ nhúng app** (chống lừa bấm "Xóa vĩnh viễn" qua một trang giả).
- **Chỉ nhận cấu hình an toàn:** app và script từ chối Supabase qua `http://` và từ chối khóa bí mật (`sb_secret_…`, `service_role`), không gửi chúng đi đâu, và kiểm tra TRƯỚC khi hỏi mật khẩu.
- **Kho nhạc riêng tư:** chỉ tài khoản của bạn đọc / ghi được (quy tắc trong `supabase/setup.sql`). Link nghe trực tuyến chỉ có hiệu lực 1 giờ. Bài nào trỏ tới file ngoài thư mục của tài khoản bị bỏ qua.
- **Playlist trên Supabase** có cùng quy tắc: chỉ chủ sở hữu đọc / ghi được, dữ liệu bị ràng buộc (mã playlist và mã bài chỉ gồm chữ / số, tên tối đa 200 ký tự, ảnh bìa phải nằm trong thư mục của chủ). App cũng bỏ qua playlist có dữ liệu lạ.
- **Lời bài hát:** chỉ gửi tên bài và nghệ sĩ tới `lrclib.net`, không cookie, không gửi email hay mã tài khoản; lời được hiện như chữ thường (không chạy được mã).
- **Ảnh đại diện / ảnh bìa tự chọn được vẽ lại thành JPEG mới**, nên thông tin ẩn trong ảnh chụp (vị trí GPS, loại máy…) không bị tải lên.
- **Script trên máy tính chỉ tải qua `https://`**, giới hạn dung lượng tải về, không theo chuyển hướng sang `http://`, từ chối ảnh "bom giải nén". Địa chỉ dạng `file:///…` (đọc file trên máy) bị từ chối, kể cả khi ai đó sửa `tra-cuu.json`.
- **Đăng xuất khỏi mọi thiết bị** (Hồ sơ → Đăng xuất khỏi mọi thiết bị) khi mất điện thoại.
- **Test tự động** quét repo: không có khóa bí mật, mật khẩu, file nhạc, `.env`; CSP khớp `supabase/config.json`.

**Việc bạn cần làm trên Supabase (một lần, sau khi cập nhật):**
1. Chạy lại **toàn bộ `supabase/setup.sql`** trong SQL Editor (an toàn, không mất dữ liệu). Bản mới thêm: bảng `playlists` và cột `liked` (đồng bộ playlist / bài đã thích), cột `genre` và `features` (playlist theo tâm trạng), cấm `TRUNCATE`, ràng buộc dữ liệu (file phải nằm trong thư mục của chủ bài, đúng loại, độ dài hợp lý), và chỉ cho ghi vào các thư mục `music`, `covers`, `artists`, `profile`, `playlists`.
2. Chạy `py tools/kiem_tra_supabase.py`: mọi mục phải là ✓.
3. **Authentication → Sign In / Providers:** giữ **tắt** "Allow new users to sign up"; tắt "Allow anonymous sign-ins".
4. **Authentication → Policies / Passwords** (nếu có): độ dài mật khẩu tối thiểu 12, yêu cầu chữ hoa, chữ thường, số và ký hiệu. Dùng mật khẩu **riêng** cho Supabase, không dùng lại mật khẩu ở nơi khác.
5. **Bật xác thực 2 lớp (MFA) cho tài khoản supabase.com** của bạn (Account → Security), vì ai vào được trang quản trị là đọc được mọi thứ.
6. Để trống `SUPABASE_PASSWORD` trong `.env` (script sẽ hỏi mỗi lần chạy).

**Giới hạn cần biết:** phiên đăng nhập được lưu trong bộ nhớ của app trên máy (như mọi web app). GitHub Pages dùng chung một tên miền `<tên-github>.github.io` cho mọi repo của bạn, nên **đừng đưa trang web không tin cậy lên GitHub Pages của cùng tài khoản**: chúng chạy chung tên miền với app. Muốn tách hẳn thì dùng tên miền riêng.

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
- **Đồng bộ Supabase** (`tests/cloud.test.js`): app thật + máy chủ Supabase **giả** (`tests/fake_supabase.py`): đăng nhập, sai mật khẩu, đồng bộ thêm / sửa / xóa bài, tải nhạc khi phát, tải trước bài kế tiếp, tải tất cả, token hết hạn, phiên bị thu hồi, Supabase lỗi, đăng xuất, đồng bộ playlist / bài đã thích (cả lúc mất mạng, cả khi chưa chạy lại setup.sql), lời bài hát (LRCLIB giả).
- **Phân tích âm thanh** (`tests/test_tools.py`): đo đúng nhịp của bản nhạc mẫu 90 / 128 / 170 BPM, bài im lặng / quá ngắn, phân tích bù không tải lại nhạc, ghi thể loại.
- **Playlist tự động** (`tests/lib.test.js`, `tests/app.test.js`): bài sôi động / nhẹ vào đúng tâm trạng, nhịp chạy bộ, giữ nguyên trong ngày, Mix hằng ngày, Khám phá lại, Radio, lưu thành playlist, dữ liệu lạ từ Supabase bị bỏ qua.
- **Tính năng giống Spotify** (`tests/app.test.js`): tự động phát bài tương tự, kéo thả trong danh sách chờ và khi sửa playlist, chọn nhiều bài, màu theo ảnh bìa.
- **Script Python**: cũng chạy với máy chủ Supabase giả, không đụng tới project thật. Việc kiểm tra quy tắc phân quyền trên project thật do `tools/kiem_tra_supabase.py` đảm nhận.

File nhạc và ảnh dùng để test do code tự tạo ra, không cần file thật.
