-- 22. Pengambilan raport: tab "Nilai raport & rangking"
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql). Aman dijalankan ulang.
--     Satu baris = jumlah nilai & rata-rata raport seorang siswa pada tahun/semester/kelas tsb.
--     Rangking dihitung otomatis di aplikasi (nilai sama = rangking sama).
--     Hak akses: Admin & wali kelas (kelasnya sendiri) mengisi; Guru BK & Sekpim hanya melihat.

create table if not exists public.nilai_raport (
  id          uuid primary key default gen_random_uuid(),
  tahun       text not null,
  semester    text not null check (semester in ('Ganjil','Genap')),
  kelas       text not null,
  nama        text not null,
  nis         text,
  jumlah      numeric,
  rata        numeric,
  keterangan  text,
  user_id     uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  unique (tahun, semester, kelas, nama)
);
create index if not exists nilai_raport_idx on public.nilai_raport (tahun, semester, kelas);

alter table public.nilai_raport enable row level security;
grant select, insert, update, delete on public.nilai_raport to authenticated;

drop policy if exists "nilai raport baca" on public.nilai_raport;
create policy "nilai raport baca" on public.nilai_raport for select to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "nilai raport kelola" on public.nilai_raport;
create policy "nilai raport kelola" on public.nilai_raport for all to authenticated
  using (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

-- Nama siswa diedit → ikut disinkronkan
create or replace function public.sinkron_nama_nilai_raport() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.nama is distinct from old.nama then
    update public.nilai_raport set nama = new.nama where nama = old.nama and kelas = new.kelas;
  end if;
  return new;
end $$;
drop trigger if exists sinkron_nama_nilai_raport on public.siswa;
create trigger sinkron_nama_nilai_raport after update of nama on public.siswa
  for each row execute function public.sinkron_nama_nilai_raport();

notify pgrst, 'reload schema';
