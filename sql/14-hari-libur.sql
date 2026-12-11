-- 14. Hari libur untuk rekap Setoran Mufrodat dan Kehadiran Khulasoh / Waqiah
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql).
--     - pengaturan 'libur_mingguan': hari libur rutin tiap pekan (0 = Minggu, 1 = Senin, ... 6 = Sabtu).
--     - hari_libur: tanggal / rentang tanggal libur (tanggal merah, libur semester, dll.).
--     Semua guru boleh membaca; hanya Admin yang boleh mengubah.

create table if not exists public.pengaturan (
  kunci        text primary key,
  nilai        jsonb not null,
  diubah_pada  timestamptz not null default now()
);
insert into public.pengaturan (kunci, nilai) values ('libur_mingguan', '[0]'::jsonb)
  on conflict (kunci) do nothing;

create table if not exists public.hari_libur (
  id           bigserial primary key,
  mulai        date not null,
  sampai       date not null,
  keterangan   text,
  dibuat_pada  timestamptz not null default now(),
  check (sampai >= mulai)
);

alter table public.pengaturan enable row level security;
alter table public.hari_libur enable row level security;
grant select, insert, update, delete on public.pengaturan to authenticated;
grant select, insert, update, delete on public.hari_libur to authenticated;
grant usage, select on sequence public.hari_libur_id_seq to authenticated;

drop policy if exists "pengaturan baca" on public.pengaturan;
create policy "pengaturan baca" on public.pengaturan for select to authenticated
  using (public.peran_saya() is not null);
drop policy if exists "pengaturan admin" on public.pengaturan;
create policy "pengaturan admin" on public.pengaturan for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

drop policy if exists "libur baca" on public.hari_libur;
create policy "libur baca" on public.hari_libur for select to authenticated
  using (public.peran_saya() is not null);
drop policy if exists "libur admin" on public.hari_libur;
create policy "libur admin" on public.hari_libur for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

notify pgrst, 'reload schema';
