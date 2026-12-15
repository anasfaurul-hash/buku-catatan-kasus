-- 17. Layanan: Tanggungan siswa (Lunas / Belum lunas + bukti pembayaran)
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql). Aman dijalankan ulang.
--     Satu baris = status tanggungan seorang siswa per tahun pelajaran & semester.
--     Siswa tanpa baris dianggap "Belum lunas".
--     Bukti disimpan di Storage bucket privat "bukti-tanggungan", folder pertama = nama kelas.
--     Hak akses: Admin & wali kelas (kelasnya sendiri) mencatat; Guru BK & Sekpim hanya melihat.

create table if not exists public.tanggungan (
  id          uuid primary key default gen_random_uuid(),
  tahun       text not null,
  semester    text not null check (semester in ('Ganjil','Genap')),
  kelas       text not null,
  nama        text not null,
  nis         text,
  status      text not null default 'Belum lunas' check (status in ('Lunas','Belum lunas')),
  tgl_lunas   date,
  keterangan  text,
  bukti       text,      -- path file di bucket bukti-tanggungan
  user_id     uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  unique (tahun, semester, kelas, nama)
);
create index if not exists tanggungan_idx on public.tanggungan (tahun, semester, kelas);

alter table public.tanggungan enable row level security;
grant select, insert, update, delete on public.tanggungan to authenticated;

drop policy if exists "tanggungan baca" on public.tanggungan;
create policy "tanggungan baca" on public.tanggungan for select to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "tanggungan kelola" on public.tanggungan;
create policy "tanggungan kelola" on public.tanggungan for all to authenticated
  using (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

-- Storage untuk bukti (privat, maks 5 MB, gambar atau PDF)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bukti-tanggungan', 'bukti-tanggungan', false, 5242880,
        array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "bukti tanggungan baca" on storage.objects;
create policy "bukti tanggungan baca" on storage.objects for select to authenticated
  using (bucket_id = 'bukti-tanggungan' and (
    public.peran_saya() in ('admin','bk','sekpim')
    or (public.peran_saya() = 'wali_kelas' and (storage.foldername(name))[1] = public.kelas_wali_saya())));

drop policy if exists "bukti tanggungan tambah" on storage.objects;
create policy "bukti tanggungan tambah" on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti-tanggungan' and (
    public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and (storage.foldername(name))[1] = public.kelas_wali_saya())));

drop policy if exists "bukti tanggungan ubah" on storage.objects;
create policy "bukti tanggungan ubah" on storage.objects for update to authenticated
  using (bucket_id = 'bukti-tanggungan' and (
    public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and (storage.foldername(name))[1] = public.kelas_wali_saya())));

drop policy if exists "bukti tanggungan hapus" on storage.objects;
create policy "bukti tanggungan hapus" on storage.objects for delete to authenticated
  using (bucket_id = 'bukti-tanggungan' and (
    public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and (storage.foldername(name))[1] = public.kelas_wali_saya())));

notify pgrst, 'reload schema';
