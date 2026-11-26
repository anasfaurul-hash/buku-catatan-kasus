-- Jalankan di Supabase: SQL Editor > New query > Run
create table if not exists public.kasus (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tgl           date not null default current_date,
  kelas         text,
  nama          text not null,
  jenis         text not null,
  lv            text not null check (lv in ('Ringan','Sedang','Berat')),
  deskripsi     text,
  tindak_lanjut text,
  selesai       boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists kasus_user_tgl_idx on public.kasus (user_id, tgl desc);

-- Row Level Security: setiap guru hanya bisa mengakses catatannya sendiri
alter table public.kasus enable row level security;

create policy "baca catatan sendiri"  on public.kasus for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "tambah catatan sendiri" on public.kasus for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "ubah catatan sendiri"   on public.kasus for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "hapus catatan sendiri"  on public.kasus for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Hak akses Data API (wajib di project Supabase baru)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.kasus to authenticated;
