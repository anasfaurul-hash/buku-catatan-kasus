-- 19. Pengambilan raport: tab "Raport semester sebelumnya" (status Kembali / Belum)
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql). Aman dijalankan ulang.
--     Satu baris = raport semester sebelumnya milik seorang siswa sudah dikembalikan.
--     tahun & semester = semester SEBELUMNYA (raportnya), kelas = kelas siswa saat ini.
--     Siswa tanpa baris / sudah=false dianggap "Belum".
--     Hak akses: Admin & wali kelas (kelasnya sendiri) mencatat; Guru BK & Sekpim hanya melihat.

create table if not exists public.raport_semester_lalu (
  id          uuid primary key default gen_random_uuid(),
  tahun       text not null,
  semester    text not null check (semester in ('Ganjil','Genap')),
  kelas       text not null,
  nama        text not null,
  nis         text,
  sudah       boolean not null default false,
  user_id     uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  unique (tahun, semester, kelas, nama)
);
-- Keterangan opsional (aman bila tabel sudah dibuat sebelumnya)
alter table public.raport_semester_lalu add column if not exists keterangan text;

create index if not exists raport_semester_lalu_idx on public.raport_semester_lalu (tahun, semester, kelas);

alter table public.raport_semester_lalu enable row level security;
grant select, insert, update, delete on public.raport_semester_lalu to authenticated;

drop policy if exists "raport lalu baca" on public.raport_semester_lalu;
create policy "raport lalu baca" on public.raport_semester_lalu for select to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "raport lalu kelola" on public.raport_semester_lalu;
create policy "raport lalu kelola" on public.raport_semester_lalu for all to authenticated
  using (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

notify pgrst, 'reload schema';
