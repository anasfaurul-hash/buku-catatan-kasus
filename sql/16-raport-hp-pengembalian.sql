-- 16. Pengambilan Raport: tambah No. HP/WA dan tanggal pengembalian
--     Jalankan sekali di Supabase SQL Editor (setelah 15-pengambilan-raport.sql). Aman dijalankan ulang.
--     Kolom tgl yang sudah ada = tanggal pengambilan.

alter table public.pengambilan_raport add column if not exists no_hp text;
alter table public.pengambilan_raport add column if not exists tgl_kembali date;

notify pgrst, 'reload schema';
