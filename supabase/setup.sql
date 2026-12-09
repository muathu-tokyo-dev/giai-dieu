-- Giai Điệu: cài đặt Supabase (bảng danh sách bài, kho file riêng tư, quy tắc phân quyền).
--
-- Cách dùng: Supabase → SQL Editor → New query → dán toàn bộ file này → Run.
-- Chạy lại nhiều lần vẫn an toàn (không xóa dữ liệu đã có).
--
-- Nguyên tắc bảo mật: mỗi tài khoản chỉ đọc / ghi được bài hát và file của chính mình.
-- Khóa công khai (anon / publishable) nằm trong web app là bình thường: không đăng nhập thì
-- không đọc được gì. KHÔNG BAO GIỜ đưa khóa bí mật (service_role / secret) vào app hay lên GitHub.

------------------------------------------------------------------------------
-- 1. Bảng danh sách bài hát
------------------------------------------------------------------------------
create table if not exists public.tracks (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null,
  artist      text not null default '',
  album       text not null default '',
  track_no    integer not null default 0,
  duration    real not null default 0,          -- giây
  size        bigint not null default 0,        -- byte của file nhạc
  mime        text not null,                    -- audio/mpeg hoặc audio/mp4
  audio_path  text not null,                    -- <owner>/music/<id>.mp3 trong kho "library"
  cover_path  text,                             -- <owner>/covers/<id>.jpg, null nếu không có ảnh
  source_name text not null,                    -- đường dẫn file trên máy tính, để nhận ra bài đã tải lên
  sha256      text not null,                    -- mã băm nội dung file, để biết file có thay đổi không
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner, source_name)
);
create index if not exists tracks_owner_idx on public.tracks (owner);

-- Tự cập nhật updated_at khi sửa một dòng (app dùng cột này để biết bài nào cần tải lại).
create or replace function public.tracks_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists tracks_touch on public.tracks;
create trigger tracks_touch before update on public.tracks
  for each row execute function public.tracks_touch();

------------------------------------------------------------------------------
-- 2. Phân quyền bảng (Row Level Security)
------------------------------------------------------------------------------
alter table public.tracks enable row level security;

revoke all on public.tracks from anon;                       -- chưa đăng nhập: không được gì
grant select, insert, update, delete on public.tracks to authenticated;
-- TRUNCATE xóa cả bảng và KHÔNG chịu quy tắc phân quyền: không ai (ngoài quản trị) được dùng.
revoke truncate, references, trigger on public.tracks from authenticated;

-- Ràng buộc dữ liệu: kể cả khi ai đó có được phiên đăng nhập của bạn, dòng trong bảng cũng chỉ được trỏ tới
-- file trong thư mục của chính chủ bài, đúng loại file, độ dài hợp lý. (Chạy lại file này: bỏ qua nếu đã có.)
do $$ begin
  alter table public.tracks add constraint tracks_hop_le check (
        starts_with(audio_path, owner::text || '/music/')
    and (cover_path is null or starts_with(cover_path, owner::text || '/covers/'))
    and position('..' in audio_path) = 0
    and position('..' in coalesce(cover_path, '')) = 0
    and mime in ('audio/mpeg', 'audio/mp4')
    and sha256 ~ '^[0-9a-f]{64}$'
    and char_length(title) between 1 and 500
    and char_length(artist) <= 500
    and char_length(album) <= 500
    and char_length(source_name) between 1 and 1000
    and size >= 0 and duration >= 0 and track_no >= 0
  );
exception when duplicate_object then null;
end $$;

-- Bài đã thích (♥) đồng bộ giữa các máy. tools/tai_len.py không bao giờ ghi hai cột này.
alter table public.tracks add column if not exists liked boolean not null default false;
alter table public.tracks add column if not exists liked_at timestamptz;

-- Thể loại (từ iTunes) và đặc điểm âm thanh (tools/phan_tich.py: nhịp, độ sôi động…) do tools/tai_len.py ghi,
-- để app tự xếp bài vào các playlist theo tâm trạng, Radio, Mix hằng ngày, Gợi ý hôm nay.
alter table public.tracks add column if not exists genre text not null default '';
alter table public.tracks add column if not exists features jsonb;
do $$ begin
  alter table public.tracks add constraint tracks_dac_diem_hop_le check (
        char_length(genre) <= 100
    and (features is null or (jsonb_typeof(features) = 'object' and pg_column_size(features) <= 2000))
  );
exception when duplicate_object then null;
end $$;

drop policy if exists "tracks: chủ sở hữu đọc" on public.tracks;
drop policy if exists "tracks: chủ sở hữu thêm" on public.tracks;
drop policy if exists "tracks: chủ sở hữu sửa" on public.tracks;
drop policy if exists "tracks: chủ sở hữu xóa" on public.tracks;

create policy "tracks: chủ sở hữu đọc" on public.tracks
  for select to authenticated using (owner = (select auth.uid()));
create policy "tracks: chủ sở hữu thêm" on public.tracks
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "tracks: chủ sở hữu sửa" on public.tracks
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "tracks: chủ sở hữu xóa" on public.tracks
  for delete to authenticated using (owner = (select auth.uid()));

------------------------------------------------------------------------------
-- 2b. Playlist của bạn, đồng bộ giữa các máy
--     track_ids: mã các bài theo thứ tự (bài từ máy tính, hoặc bài chỉ có trên một máy: máy khác bỏ qua).
--     cover_path: ảnh bìa tự chọn, <owner>/playlists/<mã playlist>-<thời điểm>.jpg
------------------------------------------------------------------------------
create table if not exists public.playlists (
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  name        text not null,
  track_ids   text[] not null default '{}',
  cover_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (owner, id),
  constraint playlists_hop_le check (
        id ~ '^[0-9A-Za-z_-]{1,64}$'
    and char_length(name) between 1 and 200
    and cardinality(track_ids) <= 20000
    and array_position(track_ids, null) is null
    and (cardinality(track_ids) = 0 or array_to_string(track_ids, ' ') ~ '^[0-9A-Za-z_-]{1,64}( [0-9A-Za-z_-]{1,64})*$')
    and (cover_path is null or (starts_with(cover_path, owner::text || '/playlists/') and position('..' in cover_path) = 0
                                and char_length(cover_path) <= 300))
  )
);

drop trigger if exists playlists_touch on public.playlists;
create trigger playlists_touch before update on public.playlists
  for each row execute function public.tracks_touch();

alter table public.playlists enable row level security;
revoke all on public.playlists from anon;
grant select, insert, update, delete on public.playlists to authenticated;
revoke truncate, references, trigger on public.playlists from authenticated;

drop policy if exists "playlists: chủ sở hữu đọc" on public.playlists;
drop policy if exists "playlists: chủ sở hữu thêm" on public.playlists;
drop policy if exists "playlists: chủ sở hữu sửa" on public.playlists;
drop policy if exists "playlists: chủ sở hữu xóa" on public.playlists;

create policy "playlists: chủ sở hữu đọc" on public.playlists
  for select to authenticated using (owner = (select auth.uid()));
create policy "playlists: chủ sở hữu thêm" on public.playlists
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "playlists: chủ sở hữu sửa" on public.playlists
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "playlists: chủ sở hữu xóa" on public.playlists
  for delete to authenticated using (owner = (select auth.uid()));

------------------------------------------------------------------------------
-- 2c. Thời gian nghe theo ngày (biểu đồ ở Hồ sơ), đồng bộ giữa các máy
--     Mỗi máy một dòng: device = mã ngẫu nhiên của máy, log = { "YYYY-MM-DD": số giây đã nghe }.
--     Mỗi máy chỉ ghi dòng của mình (không ghi đè lẫn nhau); biểu đồ cộng tất cả các máy lại.
------------------------------------------------------------------------------
create table if not exists public.listening (
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device      text not null,
  log         jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  primary key (owner, device),
  constraint listening_hop_le check (
        device ~ '^[0-9a-z]{8,32}$'
    and jsonb_typeof(log) = 'object'
    and pg_column_size(log) <= 65536
  )
);

drop trigger if exists listening_touch on public.listening;
create trigger listening_touch before update on public.listening
  for each row execute function public.tracks_touch();

alter table public.listening enable row level security;
revoke all on public.listening from anon;
grant select, insert, update, delete on public.listening to authenticated;
revoke truncate, references, trigger on public.listening from authenticated;

drop policy if exists "listening: chủ sở hữu đọc" on public.listening;
drop policy if exists "listening: chủ sở hữu thêm" on public.listening;
drop policy if exists "listening: chủ sở hữu sửa" on public.listening;
drop policy if exists "listening: chủ sở hữu xóa" on public.listening;

create policy "listening: chủ sở hữu đọc" on public.listening
  for select to authenticated using (owner = (select auth.uid()));
create policy "listening: chủ sở hữu thêm" on public.listening
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "listening: chủ sở hữu sửa" on public.listening
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "listening: chủ sở hữu xóa" on public.listening
  for delete to authenticated using (owner = (select auth.uid()));

------------------------------------------------------------------------------
-- 3. Kho file "library" (RIÊNG TƯ) cho nhạc và ảnh bìa
--    Mỗi file nằm trong thư mục mang mã tài khoản: <owner>/music/…, <owner>/covers/…
------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('library', 'library', false, 52428800,              -- 50 MB: giới hạn mỗi file của gói Free
        array['audio/mpeg', 'audio/mp4', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "library: chủ sở hữu đọc" on storage.objects;
drop policy if exists "library: chủ sở hữu thêm" on storage.objects;
drop policy if exists "library: chủ sở hữu sửa" on storage.objects;
drop policy if exists "library: chủ sở hữu xóa" on storage.objects;

create policy "library: chủ sở hữu đọc" on storage.objects
  for select to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Ghi file: chỉ vào thư mục của mình, và chỉ trong các thư mục con app dùng (nhạc, ảnh bìa, ảnh nghệ sĩ, ảnh đại diện, ảnh playlist).
create policy "library: chủ sở hữu thêm" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (storage.foldername(name))[2] = any (array['music', 'covers', 'artists', 'profile', 'playlists']));
create policy "library: chủ sở hữu sửa" on storage.objects
  for update to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (storage.foldername(name))[2] = any (array['music', 'covers', 'artists', 'profile', 'playlists']));
create policy "library: chủ sở hữu xóa" on storage.objects
  for delete to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text);
