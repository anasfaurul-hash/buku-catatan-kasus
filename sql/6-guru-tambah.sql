-- ============================================================================
-- TAMBAH DATA GURU (khusus admin)
-- Jalankan setelah supabase-guru.sql dan supabase-kelas.sql. Aman dijalankan ulang.
--
-- Cara kerja:
--  * Admin memasukkan data guru (nama, email, NIP, mapel, peran, kelas wali).
--  * Jika email itu SUDAH punya akun, datanya langsung diperbarui.
--  * Jika BELUM punya akun, data disimpan di "guru_undangan". Begitu guru
--    mendaftar dengan email yang sama, data tersebut otomatis dipasang.
-- ============================================================================

create table if not exists public.guru_undangan (
  email       text primary key,           -- selalu huruf kecil
  nama        text not null default '',
  nip         text,
  no_hp       text,
  mapel       text,
  peran       text not null default 'guru' check (peran in ('guru','wali_kelas','bk','admin')),
  kelas_wali  text references public.kelas(nama) on update cascade on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.guru_undangan enable row level security;

drop policy if exists "undangan baca" on public.guru_undangan;
create policy "undangan baca" on public.guru_undangan for select to authenticated
  using (public.peran_saya() = 'admin');

drop policy if exists "undangan hapus" on public.guru_undangan;
create policy "undangan hapus" on public.guru_undangan for delete to authenticated
  using (public.peran_saya() = 'admin');

grant usage on schema public to anon, authenticated;
grant select, delete on public.guru_undangan to authenticated;

-- Pendaftaran akun baru: pasang data dari undangan bila emailnya cocok -------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sudah_ada_admin boolean;
  u     public.guru_undangan%rowtype;
  v_nip text;
begin
  select exists (select 1 from public.guru where peran = 'admin' and aktif) into sudah_ada_admin;
  select * into u from public.guru_undangan where email = lower(new.email);

  v_nip := u.nip;
  if v_nip is not null and exists (select 1 from public.guru where nip = v_nip) then
    v_nip := null;  -- hindari gagal daftar karena NIP ganda
  end if;

  insert into public.guru (id, email, nama, nip, no_hp, mapel, peran, kelas_wali)
  values (
    new.id,
    new.email,
    coalesce(nullif(u.nama, ''), new.raw_user_meta_data->>'nama', ''),
    v_nip,
    u.no_hp,
    u.mapel,
    case when not sudah_ada_admin then 'admin' else coalesce(u.peran, 'guru') end,
    u.kelas_wali
  )
  on conflict (id) do nothing;

  delete from public.guru_undangan where email = lower(new.email);
  return new;
end $$;

-- Tambah / perbarui banyak guru sekaligus (atomik, khusus admin) ---------------
create or replace function public.tambah_data_guru(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r       jsonb;
  v_email text;
  v_peran text;
  v_kelas text;
  g_id    uuid;
  upd     int := 0;
  menunggu int := 0;
begin
  if coalesce(public.peran_saya(), '') <> 'admin' then
    raise exception 'Hanya admin yang boleh menambah data guru.';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Data guru kosong.';
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    v_email := lower(trim(coalesce(r->>'email', '')));
    if v_email = '' then raise exception 'Email wajib diisi untuk setiap guru.'; end if;

    v_peran := coalesce(nullif(r->>'peran', ''), 'guru');
    if v_peran not in ('guru','wali_kelas','bk','admin') then
      raise exception 'Peran % tidak dikenal (email %).', v_peran, v_email;
    end if;

    v_kelas := nullif(upper(regexp_replace(coalesce(r->>'kelas_wali', ''), '\s', '', 'g')), '');
    if v_kelas is not null and not exists (select 1 from public.kelas where nama = v_kelas) then
      raise exception 'Kelas % belum terdaftar (email %). Tambahkan dulu di tab Kelas.', v_kelas, v_email;
    end if;

    select id into g_id from public.guru where lower(email) = v_email;

    if g_id is not null then
      update public.guru set
        nama       = coalesce(nullif(r->>'nama', ''), nama),
        nip        = coalesce(nullif(r->>'nip', ''), nip),
        no_hp      = coalesce(nullif(r->>'no_hp', ''), no_hp),
        mapel      = coalesce(nullif(r->>'mapel', ''), mapel),
        peran      = case when peran = 'admin' then peran else v_peran end,
        kelas_wali = coalesce(v_kelas, kelas_wali)
      where id = g_id;
      upd := upd + 1;
    else
      insert into public.guru_undangan (email, nama, nip, no_hp, mapel, peran, kelas_wali)
      values (v_email, coalesce(r->>'nama', ''), nullif(r->>'nip', ''), nullif(r->>'no_hp', ''),
              nullif(r->>'mapel', ''), v_peran, v_kelas)
      on conflict (email) do update set
        nama = excluded.nama, nip = excluded.nip, no_hp = excluded.no_hp,
        mapel = excluded.mapel, peran = excluded.peran, kelas_wali = excluded.kelas_wali;
      menunggu := menunggu + 1;
    end if;
  end loop;

  return jsonb_build_object('diperbarui', upd, 'menunggu', menunggu);
end $$;

revoke execute on function public.tambah_data_guru(jsonb) from public, anon;
grant  execute on function public.tambah_data_guru(jsonb) to authenticated;
