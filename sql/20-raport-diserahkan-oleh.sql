-- 20. Pengambilan Raport: siapa yang menyerahkan raport (Wali kelas / BK / Sekpim)
--     Jalankan sekali di Supabase SQL Editor (setelah 15 & 16). Aman dijalankan ulang.
--     Guru BK & Sekpim kini juga boleh mencatat pengambilan/pengembalian raport (semua kelas),
--     untuk siswa yang raportnya diserahkan oleh BK/Sekpim.

alter table public.pengambilan_raport add column if not exists diserahkan_oleh text not null default 'Wali kelas';
alter table public.pengambilan_raport add column if not exists penyerah text;
alter table public.pengambilan_raport drop constraint if exists pengambilan_raport_diserahkan_cek;
alter table public.pengambilan_raport add constraint pengambilan_raport_diserahkan_cek
  check (diserahkan_oleh in ('Wali kelas','BK','Sekpim'));

drop policy if exists "raport kelola" on public.pengambilan_raport;
create policy "raport kelola" on public.pengambilan_raport for all to authenticated
  using (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()))
  with check (public.peran_saya() in ('admin','bk','sekpim')
         or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya()));

notify pgrst, 'reload schema';
