-- ============================================================================
-- ATUR KELAS
-- Jalankan SETELAH supabase-schema.sql, supabase-guru.sql, dan supabase-siswa.sql.
-- Aman dijalankan ulang.
-- ============================================================================

-- 1. Tabel kelas (nama kelas = kunci, mis. 8B) -------------------------------
create table if not exists public.kelas (
  nama        text primary key,
  tingkat     int,
  created_at  timestamptz not null default now()
);

-- Tabel kelas sengaja dibiarkan KOSONG. Tambahkan kelas lewat tab Kelas di aplikasi
-- (atau diisi otomatis saat Admin mengimpor siswa dari Excel).

-- 2. Hubungkan siswa & wali kelas ke tabel kelas -------------------------------
--    Ganti nama kelas otomatis memperbarui siswa dan wali kelas.
--    "not valid": data lama tidak diperiksa, hanya data baru yang wajib memakai kelas terdaftar.
alter table public.siswa drop constraint if exists siswa_kelas_fk;
alter table public.siswa add constraint siswa_kelas_fk
  foreign key (kelas) references public.kelas(nama) on update cascade on delete restrict not valid;

alter table public.guru drop constraint if exists guru_kelas_wali_fk;
alter table public.guru add constraint guru_kelas_wali_fk
  foreign key (kelas_wali) references public.kelas(nama) on update cascade on delete set null not valid;

-- Catatan kasus menyimpan nama kelas sebagai teks (riwayat tetap ada bila kelas dihapus);
-- saat nama kelas diganti, catatannya ikut diperbarui.
create or replace function public.kelas_ganti_nama() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.nama <> old.nama then
    update public.kasus set kelas = new.nama where kelas = old.nama;
  end if;
  return new;
end $$;

drop trigger if exists kelas_ganti_nama on public.kelas;
create trigger kelas_ganti_nama after update of nama on public.kelas
  for each row execute function public.kelas_ganti_nama();

-- 3. Keamanan baris: semua guru aktif boleh melihat, hanya admin yang mengubah --
alter table public.kelas enable row level security;

drop policy if exists "kelas baca" on public.kelas;
create policy "kelas baca" on public.kelas for select to authenticated
  using (public.peran_saya() is not null);

drop policy if exists "kelas tambah" on public.kelas;
create policy "kelas tambah" on public.kelas for insert to authenticated
  with check (public.peran_saya() = 'admin');

drop policy if exists "kelas ubah" on public.kelas;
create policy "kelas ubah" on public.kelas for update to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

drop policy if exists "kelas hapus" on public.kelas;
create policy "kelas hapus" on public.kelas for delete to authenticated
  using (public.peran_saya() = 'admin');

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.kelas to authenticated;

-- 4. Atur wali kelas (atomik, khusus admin). p_guru = null untuk mengosongkan wali.
create or replace function public.atur_wali_kelas(p_kelas text, p_guru uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.peran_saya(), '') <> 'admin' then
    raise exception 'Hanya admin yang boleh mengatur wali kelas.';
  end if;
  if not exists (select 1 from public.kelas where nama = p_kelas) then
    raise exception 'Kelas % tidak ditemukan.', p_kelas;
  end if;

  -- lepas wali sebelumnya (peran wali_kelas kembali menjadi guru)
  update public.guru
     set kelas_wali = null,
         peran = case when peran = 'wali_kelas' then 'guru' else peran end
   where kelas_wali = p_kelas and (p_guru is null or id <> p_guru);

  if p_guru is not null then
    update public.guru
       set kelas_wali = p_kelas,
           peran = case when peran = 'guru' then 'wali_kelas' else peran end
     where id = p_guru;
  end if;
end $$;

-- 5. Pindahkan seluruh siswa satu kelas ke kelas lain (kenaikan kelas), khusus admin
create or replace function public.pindah_siswa_kelas(p_dari text, p_ke text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if coalesce(public.peran_saya(), '') <> 'admin' then
    raise exception 'Hanya admin yang boleh memindahkan siswa.';
  end if;
  if p_dari = p_ke then raise exception 'Kelas asal dan tujuan sama.'; end if;
  if not exists (select 1 from public.kelas where nama = p_ke) then
    raise exception 'Kelas tujuan % tidak ditemukan.', p_ke;
  end if;
  update public.siswa set kelas = p_ke where kelas = p_dari;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.kelas_ganti_nama()                 from public, anon, authenticated;
revoke execute on function public.atur_wali_kelas(text, uuid)        from public, anon;
revoke execute on function public.pindah_siswa_kelas(text, text)     from public, anon;
grant  execute on function public.atur_wali_kelas(text, uuid)        to authenticated;
grant  execute on function public.pindah_siswa_kelas(text, text)     to authenticated;
