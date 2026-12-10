-- 13. Stempel & tanda tangan untuk dokumen cetak
--     Jalankan sekali di Supabase SQL Editor (setelah 2-guru.sql).
--     Kunci gambar: 'stempel', 'kepala', 'sekpim', 'bk', dan 'wali:<KELAS>' (mis. 'wali:8B').

create table if not exists public.tanda_tangan (
  kunci        text primary key
               check (kunci in ('stempel','kepala','sekpim','bk') or kunci ~ '^wali:[A-Z0-9-]+$'),
  gambar       text not null check (left(gambar, 11) = 'data:image/' and length(gambar) < 2000000),
  nama         text,
  diubah_oleh  uuid default auth.uid(),
  diubah_pada  timestamptz not null default now()
);

-- Siapa boleh mengubah gambar apa:
--   Admin: semua. Guru BK: 'bk'. Sekpim: 'sekpim'. Wali kelas: tanda tangan kelasnya sendiri.
create or replace function public.boleh_ubah_ttd(p_kunci text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.peran_saya() = 'admin' then true
    when p_kunci = 'bk' then public.peran_saya() = 'bk'
    when p_kunci = 'sekpim' then public.peran_saya() = 'sekpim'
    when p_kunci like 'wali:%' then public.peran_saya() = 'wali_kelas'
      and public.kelas_wali_saya() is not null
      and p_kunci = 'wali:' || upper(regexp_replace(public.kelas_wali_saya(), '\s+', '', 'g'))
    else false
  end
$$;
revoke execute on function public.boleh_ubah_ttd(text) from public, anon;
grant  execute on function public.boleh_ubah_ttd(text) to authenticated;

alter table public.tanda_tangan enable row level security;
grant select, insert, update, delete on public.tanda_tangan to authenticated;

drop policy if exists "ttd baca" on public.tanda_tangan;
create policy "ttd baca" on public.tanda_tangan for select to authenticated
  using (public.peran_saya() is not null);

drop policy if exists "ttd tambah" on public.tanda_tangan;
create policy "ttd tambah" on public.tanda_tangan for insert to authenticated
  with check (public.boleh_ubah_ttd(kunci));

drop policy if exists "ttd ubah" on public.tanda_tangan;
create policy "ttd ubah" on public.tanda_tangan for update to authenticated
  using (public.boleh_ubah_ttd(kunci)) with check (public.boleh_ubah_ttd(kunci));

drop policy if exists "ttd hapus" on public.tanda_tangan;
create policy "ttd hapus" on public.tanda_tangan for delete to authenticated
  using (public.boleh_ubah_ttd(kunci));
