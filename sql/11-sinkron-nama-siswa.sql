-- ============================================================================
-- SINKRON NAMA SISWA
-- Bila nama siswa diganti di Data siswa / Buku induk, semua catatan lamanya
-- (setoran mufrodat, kehadiran Khulasoh/Waqiah, catatan kasus) ikut memakai nama baru,
-- sehingga rekap tidak memunculkan nama lama sebagai baris terpisah.
-- Jalankan di Supabase SQL Editor. Aman dijalankan ulang.
-- Catatan: penggantian SELURUH data siswa lewat impor Excel (ganti_data_siswa) menghapus
-- lalu membuat ulang siswa, jadi tidak terdeteksi sebagai ganti nama.
-- ============================================================================
create or replace function public.sinkron_nama_siswa() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lama text := old.nama;
  baru text := new.nama;
  kl   text := old.kelas;
begin
  if lama is not distinct from baru then
    return new;
  end if;

  -- Setoran mufrodat: tanggal yang sudah tercatat di nama baru -> pertahankan "Setor" bila salah satunya setor
  update public.setoran_mufrodat b set status = 'Setor'
  from public.setoran_mufrodat l
  where l.kelas = kl and l.nama = lama and b.kelas = kl and b.nama = baru
    and b.tgl = l.tgl and l.status = 'Setor';
  delete from public.setoran_mufrodat l using public.setoran_mufrodat b
  where l.kelas = kl and l.nama = lama and b.kelas = kl and b.nama = baru and b.tgl = l.tgl;
  update public.setoran_mufrodat set nama = baru where kelas = kl and nama = lama;

  -- Kehadiran Khulasoh / Waqiah
  delete from public.kehadiran_amalan l using public.kehadiran_amalan b
  where l.kelas = kl and l.nama = lama and b.kelas = kl and b.nama = baru
    and b.tgl = l.tgl and b.amalan = l.amalan;
  update public.kehadiran_amalan set nama = baru where kelas = kl and nama = lama;

  -- Catatan kasus
  update public.kasus set nama = baru where kelas = kl and nama = lama;

  return new;
end $$;

revoke execute on function public.sinkron_nama_siswa() from public, anon, authenticated;

drop trigger if exists sinkron_nama_siswa on public.siswa;
create trigger sinkron_nama_siswa after update of nama on public.siswa
  for each row execute function public.sinkron_nama_siswa();
