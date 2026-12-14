-- 15. Layanan: Pengambilan Raport
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql). Aman dijalankan ulang.
--     Satu baris = raport seorang siswa sudah diambil (per tahun pelajaran, semester, kelas).
--     Hak akses: Admin & wali kelas (kelasnya sendiri) mencatat; Guru BK & Sekpim hanya melihat.

create table if not exists public.pengambilan_raport (
  id          uuid primary key default gen_random_uuid(),
  tahun       text not null,
  semester    text not null check (semester in ('Ganjil','Genap')),
  kelas       text not null,
  nama        text not null,
  nis         text,
  tgl         date not null default current_date,
  pengambil   text not null,
  hubungan    text,
  catatan     text,
  user_id     uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (tahun, semester, kelas, nama)
);
create index if not exists pengambilan_raport_idx on public.pengambilan_raport (tahun, semester, kelas);

alter table public.pengambilan_raport enable row level security;
grant select, insert, update, delete on public.pengambilan_raport to authenticated;

drop policy if exists "raport baca" on public.pengambilan_raport;
create policy "raport baca" on public.pengambilan_raport for select to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "raport kelola" on public.pengambilan_raport;
create policy "raport kelola" on public.pengambilan_raport for all to authenticated
  using (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

notify pgrst, 'reload schema';
