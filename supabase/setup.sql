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
create policy "library: chủ sở hữu thêm" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "library: chủ sở hữu sửa" on storage.objects
  for update to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "library: chủ sở hữu xóa" on storage.objects
  for delete to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = (select auth.uid())::text);
