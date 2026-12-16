-- 18. Layanan: Pengambilan kartu (tab Pengambilan & Pengembalian)
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql). Aman dijalankan ulang.
--     Satu baris = status kartu seorang siswa per tahun pelajaran, semester, dan jenis
--     (jenis 'ambil' = pengambilan, 'kembali' = pengembalian). Siswa tanpa baris dianggap "Belum".
--     Hak akses: Admin & wali kelas (kelasnya sendiri) mencatat; Guru BK & Sekpim hanya melihat.

create table if not exists public.pengambilan_kartu (
  id          uuid primary key default gen_random_uuid(),
  tahun       text not null,
  semester    text not null check (semester in ('Ganjil','Genap')),
  kelas       text not null,
  nama        text not null,
  nis         text,
  jenis       text not null check (jenis in ('ambil','kembali')),
  sudah       boolean not null default false,
  keterangan  text,
  user_id     uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  unique (tahun, semester, kelas, nama, jenis)
);
create index if not exists pengambilan_kartu_idx on public.pengambilan_kartu (tahun, semester, kelas);

alter table public.pengambilan_kartu enable row level security;
grant select, insert, update, delete on public.pengambilan_kartu to authenticated;

drop policy if exists "kartu baca" on public.pengambilan_kartu;
create policy "kartu baca" on public.pengambilan_kartu for select to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "kartu kelola" on public.pengambilan_kartu;
create policy "kartu kelola" on public.pengambilan_kartu for all to authenticated
  using (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

notify pgrst, 'reload schema';
