-- ============================================================================
-- GABUNGKAN CATATAN BERNAMA LAMA KE SISWA YANG SEKARANG
-- Catatan setoran / kehadiran / kasus yang namanya tidak ada lagi di Data siswa
-- (mis. setelah data siswa diganti lewat Excel, ejaan berubah, ada titik atau spasi ganda)
-- dicocokkan dengan nama paling mirip di kelas yang sama.
-- Jalankan di Supabase SQL Editor, BAGIAN 1 dulu, periksa hasilnya, baru BAGIAN 2.
-- ============================================================================

-- ===== BAGIAN 1: siapkan fungsi lalu lihat daftar pasangan =====================
create extension if not exists pg_trgm with schema extensions;

create or replace function public.norm_nama(t text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(upper(regexp_replace(coalesce(t, ''), '[^A-Za-z ]', ' ', 'g')), '\s+', ' ', 'g'))
$$;

create or replace function public.pasangan_nama_lama()
returns table (kelas text, nama_lama text, nama_baru text, skor real, jumlah_catatan bigint)
language sql stable set search_path = public, extensions as $$
  with y as (
    select t.kelas, t.nama, count(*) as n from (
      select kelas, nama from public.setoran_mufrodat
      union all select kelas, nama from public.kehadiran_amalan
      union all select kelas, nama from public.kasus
    ) t
    where not exists (select 1 from public.siswa s where s.kelas = t.kelas and s.nama = t.nama)
    group by t.kelas, t.nama
  )
  select y.kelas, y.nama, m.nama, m.skor, y.n
  from y
  left join lateral (
    select s.nama, similarity(public.norm_nama(s.nama), public.norm_nama(y.nama)) as skor
    from public.siswa s where s.kelas = y.kelas
    order by 2 desc limit 1
  ) m on true
  order by y.kelas, m.skor desc nulls last
$$;
revoke execute on function public.pasangan_nama_lama() from public, anon, authenticated;

-- Lihat hasilnya. skor 1 = sama persis setelah titik/spasi diabaikan.
select * from public.pasangan_nama_lama();


-- ===== BAGIAN 2: gabungkan (jalankan setelah daftar di atas dicek) =============
-- Pasangan dengan skor di bawah 0.5 dilewati. Untuk melewati pasangan tertentu,
-- tambahkan:  and nama_lama not in ('NAMA YANG SALAH COCOK')
begin;
create temp table g on commit drop as
  select kelas, nama_lama as lama, nama_baru as baru
  from public.pasangan_nama_lama()
  where skor >= 0.5;

-- Setoran: tanggal yang tercatat di dua nama -> pertahankan "Setor"
update public.setoran_mufrodat b set status = 'Setor'
from public.setoran_mufrodat l, g
where l.kelas = g.kelas and l.nama = g.lama and b.kelas = g.kelas and b.nama = g.baru
  and b.tgl = l.tgl and l.status = 'Setor';
delete from public.setoran_mufrodat l using public.setoran_mufrodat b, g
where l.kelas = g.kelas and l.nama = g.lama and b.kelas = g.kelas and b.nama = g.baru and b.tgl = l.tgl;
update public.setoran_mufrodat s set nama = g.baru from g where s.kelas = g.kelas and s.nama = g.lama;

-- Kehadiran Khulasoh / Waqiah
delete from public.kehadiran_amalan l using public.kehadiran_amalan b, g
where l.kelas = g.kelas and l.nama = g.lama and b.kelas = g.kelas and b.nama = g.baru
  and b.tgl = l.tgl and b.amalan = l.amalan;
update public.kehadiran_amalan s set nama = g.baru from g where s.kelas = g.kelas and s.nama = g.lama;

-- Catatan kasus
update public.kasus s set nama = g.baru from g where s.kelas = g.kelas and s.nama = g.lama;
commit;

-- Sisa yang belum tergabung (seharusnya kosong atau hanya yang sengaja dilewati)
select * from public.pasangan_nama_lama();
