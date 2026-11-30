-- ============================================================================
-- PENYEDERHANAAN SETORAN MUFRODAT: status hanya "Setor" dan "Belum setor"
-- Jalankan SEKALI bila tabel setoran_mufrodat sudah dibuat dengan versi lama
-- (status Lancar / Kurang lancar / Belum setor). Aman dijalankan ulang.
-- Jika tabelnya belum pernah dibuat, jalankan saja supabase-mufrodat-kehadiran.sql (versi terbaru).
-- ============================================================================
alter table public.setoran_mufrodat drop constraint if exists setoran_mufrodat_status_check;

-- Data lama: Lancar dan Kurang lancar dianggap sudah setor
update public.setoran_mufrodat set status = 'Setor' where status in ('Lancar', 'Kurang lancar');

alter table public.setoran_mufrodat
  add constraint setoran_mufrodat_status_check check (status in ('Setor', 'Belum setor'));

-- Ringkasan Dasbor ikut disesuaikan
create or replace function public.ringkasan_dasbor(p_awal date, p_akhir date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'mufrodat_setoran', (select count(*) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir),
    'mufrodat_setor',   (select count(*) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir and status = 'Setor'),
    'mufrodat_kata',    (select coalesce(sum(jumlah), 0) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir),
    'mufrodat_nilai',   (select round(avg(nilai)::numeric, 1) from public.setoran_mufrodat where tgl >= p_awal and tgl < p_akhir and nilai is not null),
    'amalan_total',     (select count(*) from public.kehadiran_amalan where tgl >= p_awal and tgl < p_akhir),
    'amalan_hadir',     (select count(*) from public.kehadiran_amalan where tgl >= p_awal and tgl < p_akhir and status = 'Hadir')
  )
$$;
revoke execute on function public.ringkasan_dasbor(date, date) from public, anon;
grant  execute on function public.ringkasan_dasbor(date, date) to authenticated;
