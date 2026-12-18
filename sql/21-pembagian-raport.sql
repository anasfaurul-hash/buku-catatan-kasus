-- 21. Pengambilan Raport: wali kelas menugaskan siswa tertentu ke BK / Sekpim
--     Jalankan sekali di Supabase SQL Editor (setelah 15, 16 & 20). Aman dijalankan ulang.
--     Satu baris = raport siswa tsb dibagikan oleh BK atau Sekpim (tanpa baris = oleh wali kelas).
--     Hak akses: Admin & wali kelas (kelasnya sendiri) menugaskan; BK & Sekpim melihat semua kelas.

create table if not exists public.pembagian_raport (
  id          uuid primary key default gen_random_uuid(),
  tahun       text not null,
  semester    text not null check (semester in ('Ganjil','Genap')),
  kelas       text not null,
  nama        text not null,
  oleh        text not null check (oleh in ('BK','Sekpim')),
  user_id     uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (tahun, semester, kelas, nama)
);
create index if not exists pembagian_raport_idx on public.pembagian_raport (tahun, semester, kelas);

alter table public.pembagian_raport enable row level security;
grant select, insert, update, delete on public.pembagian_raport to authenticated;

drop policy if exists "pembagian baca" on public.pembagian_raport;
create policy "pembagian baca" on public.pembagian_raport for select to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

drop policy if exists "pembagian kelola" on public.pembagian_raport;
create policy "pembagian kelola" on public.pembagian_raport for all to authenticated
  using (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() = 'admin'
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

-- Nama siswa diedit → ikut disinkronkan
create or replace function public.sinkron_nama_pembagian() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.nama is distinct from old.nama then
    update public.pembagian_raport set nama = new.nama where nama = old.nama and kelas = new.kelas;
  end if;
  return new;
end $$;
drop trigger if exists sinkron_nama_pembagian on public.siswa;
create trigger sinkron_nama_pembagian after update of nama on public.siswa
  for each row execute function public.sinkron_nama_pembagian();

notify pgrst, 'reload schema';
