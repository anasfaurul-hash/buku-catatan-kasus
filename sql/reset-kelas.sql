-- ============================================================================
-- KOSONGKAN DATA KELAS  (opsional, jalankan sekali jika perlu)
-- PERINGATAN: skrip ini menghapus SEMUA data siswa dan SEMUA kelas, serta
-- melepas semua wali kelas. Catatan kasus dan akun guru TIDAK dihapus.
-- Jalankan hanya jika data siswa yang ada hanyalah data contoh.
-- ============================================================================

-- Lepas wali kelas (peran wali_kelas kembali menjadi guru)
update public.guru
   set kelas_wali = null,
       peran = case when peran = 'wali_kelas' then 'guru' else peran end
 where kelas_wali is not null;

delete from public.siswa;
delete from public.kelas;

select (select count(*) from public.kelas) as jumlah_kelas,
       (select count(*) from public.siswa) as jumlah_siswa;
