-- Jalankan SETELAH supabase-schema.sql dan supabase-guru.sql. Aman dijalankan ulang.
create table if not exists public.siswa (
  id          uuid primary key default gen_random_uuid(),
  nis         text unique,
  nama        text not null,
  kelas       text not null,
  jk          text check (jk in ('L','P')),
  aktif       boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists siswa_kelas_idx on public.siswa (kelas, nama);

alter table public.siswa enable row level security;

-- Semua guru aktif boleh melihat data siswa
drop policy if exists "siswa baca" on public.siswa;
create policy "siswa baca" on public.siswa for select to authenticated
  using (public.peran_saya() is not null);

-- Admin mengelola semua kelas; wali kelas hanya kelas yang diwalikannya
drop policy if exists "siswa tambah" on public.siswa;
create policy "siswa tambah" on public.siswa for insert to authenticated
  with check (public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "siswa ubah" on public.siswa;
create policy "siswa ubah" on public.siswa for update to authenticated
  using (public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "siswa hapus" on public.siswa;
create policy "siswa hapus" on public.siswa for delete to authenticated
  using (public.peran_saya() = 'admin'
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

-- Hak akses Data API (wajib di project Supabase baru)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.siswa to authenticated;
