-- ============================================================================
-- MODUL WALI KELAS: Setoran Mufrodat (Vocab) & Kehadiran Khulasoh / Waqiah
-- Jalankan setelah supabase-schema.sql, -guru.sql, dan -kelas.sql. Aman dijalankan ulang.
--
-- Hak akses (berlaku di database):
--   * Wali kelas  : membaca & mengelola data kelas yang diwalikannya
--   * Guru BK/Admin: membaca & mengelola semua kelas
--   * Guru biasa  : tidak punya akses ke dua modul ini
-- ============================================================================

-- 1. Setoran Mufrodat (satu setoran per siswa per tanggal) -----------------------
create table if not exists public.setoran_mufrodat (
  id          uuid primary key default gen_random_uuid(),
  tgl         date not null default current_date,
  kelas       text not null,
  nama        text not null,
  nis         text,
  materi      text,
  jumlah      int  check (jumlah is null or jumlah >= 0),
  status      text not null check (status in ('Setor','Belum setor')),
  nilai       int  check (nilai is null or nilai between 0 and 100),
  catatan     text,
  user_id     uuid not null default auth.uid() references public.guru(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (tgl, kelas, nama)
);
create index if not exists setoran_mufrodat_kelas_tgl_idx on public.setoran_mufrodat (kelas, tgl);

-- 2. Kehadiran Khulasoh / Waqiah (satu catatan per siswa per tanggal per amalan) --
create table if not exists public.kehadiran_amalan (
  id          uuid primary key default gen_random_uuid(),
  tgl         date not null default current_date,
  amalan      text not null check (amalan in ('Khulasoh','Waqiah')),
  kelas       text not null,
  nama        text not null,
  nis         text,
  status      text not null check (status in ('Hadir','Izin','Sakit','Alpa')),
  catatan     text,
  user_id     uuid not null default auth.uid() references public.guru(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (tgl, amalan, kelas, nama)
);
create index if not exists kehadiran_amalan_kelas_tgl_idx on public.kehadiran_amalan (kelas, tgl);

-- 3. Keamanan baris (RLS) ---------------------------------------------------------
alter table public.setoran_mufrodat enable row level security;
alter table public.kehadiran_amalan enable row level security;

-- Setoran Mufrodat
drop policy if exists "mufrodat baca" on public.setoran_mufrodat;
create policy "mufrodat baca" on public.setoran_mufrodat for select to authenticated
  using (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "mufrodat tambah" on public.setoran_mufrodat;
create policy "mufrodat tambah" on public.setoran_mufrodat for insert to authenticated
  with check (user_id = (select auth.uid())
              and (public.peran_saya() in ('admin','bk')
                   or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya())));

drop policy if exists "mufrodat ubah" on public.setoran_mufrodat;
create policy "mufrodat ubah" on public.setoran_mufrodat for update to authenticated
  using (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "mufrodat hapus" on public.setoran_mufrodat;
create policy "mufrodat hapus" on public.setoran_mufrodat for delete to authenticated
  using (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "mufrodat guru aktif" on public.setoran_mufrodat;
create policy "mufrodat guru aktif" on public.setoran_mufrodat as restrictive for all to authenticated
  using (public.peran_saya() is not null) with check (public.peran_saya() is not null);

-- Kehadiran Khulasoh / Waqiah
drop policy if exists "amalan baca" on public.kehadiran_amalan;
create policy "amalan baca" on public.kehadiran_amalan for select to authenticated
  using (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "amalan tambah" on public.kehadiran_amalan;
create policy "amalan tambah" on public.kehadiran_amalan for insert to authenticated
  with check (user_id = (select auth.uid())
              and (public.peran_saya() in ('admin','bk')
                   or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya())));

drop policy if exists "amalan ubah" on public.kehadiran_amalan;
create policy "amalan ubah" on public.kehadiran_amalan for update to authenticated
  using (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "amalan hapus" on public.kehadiran_amalan;
create policy "amalan hapus" on public.kehadiran_amalan for delete to authenticated
  using (public.peran_saya() in ('admin','bk')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "amalan guru aktif" on public.kehadiran_amalan;
create policy "amalan guru aktif" on public.kehadiran_amalan as restrictive for all to authenticated
  using (public.peran_saya() is not null) with check (public.peran_saya() is not null);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.setoran_mufrodat to authenticated;
grant select, insert, update, delete on public.kehadiran_amalan to authenticated;

-- 4. Ringkasan untuk Dasbor (mengikuti hak akses pemanggil, karena security invoker) ----
create or replace function public.ringkasan_dasbor(p_awal date, p_akhir date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'mufrodat_setoran', (select count(*) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir),
    'mufrodat_setor',   (select count(*) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir and status = 'Setor'),
    'mufrodat_kata',    (select coalesce(sum(jumlah), 0) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir),
    'mufrodat_nilai',   (select round(avg(nilai)::numeric, 1) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir and nilai is not null),
    'amalan_total',     (select count(*) from public.kehadiran_amalan where tgl >= p_awal and tgl < p_akhir),
    'amalan_hadir',     (select count(*) from public.kehadiran_amalan where tgl >= p_awal and tgl < p_akhir and status = 'Hadir')
  )
$$;
revoke execute on function public.ringkasan_dasbor(date, date) from public, anon;
grant  execute on function public.ringkasan_dasbor(date, date) to authenticated;
