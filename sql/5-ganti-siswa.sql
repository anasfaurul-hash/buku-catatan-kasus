-- ============================================================================
-- GANTI SELURUH DATA SISWA DARI EXCEL (khusus admin)
-- Jalankan setelah supabase-siswa.sql dan supabase-kelas.sql. Aman dijalankan ulang.
-- Seluruh proses berjalan dalam satu transaksi: bila ada yang gagal, data lama tetap utuh.
-- Kelas yang belum ada dibuat otomatis. Kelas yang sudah ada (dan wali kelasnya) tidak dihapus.
-- ============================================================================
create or replace function public.ganti_data_siswa(p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if coalesce(public.peran_saya(), '') <> 'admin' then
    raise exception 'Hanya admin yang boleh mengganti data siswa.';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Data siswa kosong. Penggantian dibatalkan.';
  end if;

  delete from public.siswa;

  insert into public.kelas (nama, tingkat)
  select distinct t.r->>'kelas', nullif(substring(t.r->>'kelas' from '^\d{1,2}'), '')::int
  from jsonb_array_elements(p_rows) as t(r)
  on conflict (nama) do nothing;

  insert into public.siswa (nis, nama, kelas, jk)
  select nullif(t.r->>'nis', ''), t.r->>'nama', t.r->>'kelas', nullif(t.r->>'jk', '')
  from jsonb_array_elements(p_rows) as t(r);

  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.ganti_data_siswa(jsonb) from public, anon;
grant  execute on function public.ganti_data_siswa(jsonb) to authenticated;
