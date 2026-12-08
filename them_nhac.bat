@echo off
rem Giai Dieu: them nhac tu thu muc music len Supabase (nhay dup file nay).
rem Them --prune de xoa tren Supabase nhung bai da xoa khoi thu muc music:  them_nhac.bat --prune
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul || (echo Chưa cài Python. Tải tại https://www.python.org/downloads/ rồi chạy lại. & pause & exit /b 1)
py -c "import mutagen, PIL, av, numpy" 2>nul || py -m pip install --user mutagen pillow av numpy
echo.
echo === Bước 1/2: gắn ảnh bìa và tên bài (music → music-library) ===
py tools/gan_anh_bia.py
echo.
echo === Bước 2/2: tải lên Supabase ===
py tools/tai_len.py %*
set KQ=%errorlevel%
echo.
if %KQ%==0 (echo Xong. Mở app Giai Điệu trên iPhone hoặc kéo trang Thư viện xuống để thấy bài mới.) else (echo Có lỗi, xem thông báo ở trên. Sửa xong thì chạy lại file này.)
pause
