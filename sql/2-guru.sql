-- ============================================================================
-- AUTENTIKASI & DATA GURU
-- Jalankan SETELAH supabase-schema.sql (SQL Editor > New query > Run).
-- Aman dijalankan ulang. Perlu tabel public.kasus dari supabase-schema.sql.
-- ============================================================================

-- 1. Tabel data guru (satu baris per akun login) -----------------------------
create table if not exists public.guru (
  id          uuid primary key references auth.users(id) on delete cascade,
  nama        text not null default '',
  nip         text unique,
  email       text,
  no_hp       text,
  mapel       text,
  peran       text not null default 'guru' check (peran in ('guru','wali_kelas','bk','admin')),
  kelas_wali  text,
  aktif       boolean not null default true,
  created_at  timestamptz not null default now()
);

-- 2. Fungsi bantu: peran & kelas perwalian akun yang sedang masuk -------------
create or replace function public.peran_saya() returns text
language sql stable security definer set search_path = '' as $$
  select peran from public.guru where id = (select auth.uid()) and aktif
$$;

create or replace function public.kelas_wali_saya() returns text
language sql stable security definer set search_path = '' as $$
  select kelas_wali from public.guru where id = (select auth.uid()) and aktif
$$;

-- 3. Baris guru dibuat otomatis saat akun baru mendaftar ---------------------
--    Akun pertama yang mendaftar otomatis menjadi admin; selanjutnya "guru".
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sudah_ada_admin boolean;
begin
  select exists (select 1 from public.guru where peran = 'admin' and aktif) into sudah_ada_admin;

  insert into public.guru (id, email, nama, peran)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'nama', ''),
    case when sudah_ada_admin then 'guru' else 'admin' end
  )
  on conflict (id) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3b. Sinkronkan email jika akun mengganti email -----------------------------
create or replace function public.sinkron_email_guru() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.guru set email = new.email where id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sinkron_email_guru();

-- 3c. Isi untuk akun yang sudah ada sebelum skrip ini dijalankan --------------
insert into public.guru (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- Jika belum ada admin sama sekali, jadikan akun tertua sebagai admin
update public.guru set peran = 'admin'
where id = (select id from auth.users order by created_at limit 1)
  and not exists (select 1 from public.guru where peran = 'admin');

-- 4. Penjaga kolom ------------------------------------------------------------
--    - Guru biasa tidak boleh mengubah peran, status aktif, kelas perwalian,
--      id, atau email sendiri.
--    - Admin aktif terakhir tidak boleh diturunkan atau dinonaktifkan.
create or replace function public.jaga_kolom_guru() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and coalesce(public.peran_saya(), '') <> 'admin' then
    new.id := old.id;
    new.email := old.email;
    new.peran := old.peran;
    new.aktif := old.aktif;
    new.kelas_wali := old.kelas_wali;
    new.created_at := old.created_at;
  end if;

  if old.peran = 'admin' and old.aktif
     and (new.peran <> 'admin' or not new.aktif)
     and not exists (select 1 from public.guru where peran = 'admin' and aktif and id <> old.id) then
    raise exception 'Harus ada minimal satu admin aktif.';
  end if;

  return new;
end $$;

drop trigger if exists jaga_kolom_guru on public.guru;
create trigger jaga_kolom_guru before update on public.guru
  for each row execute function public.jaga_kolom_guru();

-- 5. Keamanan baris (RLS) untuk tabel guru ------------------------------------
alter table public.guru enable row level security;

drop policy if exists "guru baca" on public.guru;
create policy "guru baca" on public.guru for select to authenticated
  using (id = (select auth.uid()) or public.peran_saya() in ('admin','bk','wali_kelas'));

drop policy if exists "guru ubah" on public.guru;
create policy "guru ubah" on public.guru for update to authenticated
  using (id = (select auth.uid()) or public.peran_saya() = 'admin')
  with check (id = (select auth.uid()) or public.peran_saya() = 'admin');

-- Baris guru tidak dihapus lewat aplikasi: nonaktifkan akun (kolom "aktif").
drop policy if exists "guru hapus" on public.guru;

-- 6. Hubungkan catatan kasus ke data guru (untuk menampilkan nama pencatat) ---
alter table public.kasus drop constraint if exists kasus_guru_fk;
alter table public.kasus add constraint kasus_guru_fk
  foreign key (user_id) references public.guru(id) on delete cascade;

-- 7. Hak akses catatan kasus berdasarkan peran ---------------------------------
drop policy if exists "staf baca kasus" on public.kasus;
create policy "staf baca kasus" on public.kasus for select to authenticated
  using (
    public.peran_saya() in ('admin','bk')
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya())
  );

drop policy if exists "staf ubah kasus" on public.kasus;
create policy "staf ubah kasus" on public.kasus for update to authenticated
  using (public.peran_saya() in ('admin','bk'))
  with check (public.peran_saya() in ('admin','bk'));

-- Akun yang dinonaktifkan tidak bisa membaca/menulis catatan sama sekali
drop policy if exists "hanya guru aktif" on public.kasus;
create policy "hanya guru aktif" on public.kasus as restrictive for all to authenticated
  using (public.peran_saya() is not null)
  with check (public.peran_saya() is not null);

-- 8. Batasi siapa yang boleh memanggil fungsi lewat API -----------------------
revoke execute on function public.handle_new_user()    from public, anon, authenticated;
revoke execute on function public.sinkron_email_guru() from public, anon, authenticated;
revoke execute on function public.jaga_kolom_guru()    from public, anon, authenticated;
revoke execute on function public.peran_saya()         from public, anon;
revoke execute on function public.kelas_wali_saya()    from public, anon;
grant  execute on function public.peran_saya()         to authenticated;
grant  execute on function public.kelas_wali_saya()    to authenticated;

-- 9. Pastikan akun Anda menjadi admin (aman dijalankan berkali-kali) ----------
update public.guru set peran = 'admin' where email = 'anasfarul@gmail.com';

-- Hak akses Data API (wajib di project Supabase baru)
grant usage on schema public to anon, authenticated;
grant select, update on public.guru to authenticated;
