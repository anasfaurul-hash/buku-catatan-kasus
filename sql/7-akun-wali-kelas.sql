-- ============================================================================
-- AKUN WALI KELAS (17 akun: 7A-7F, 8A-8E, 9A-9F)
-- Jalankan di SQL Editor Supabase setelah supabase-guru.sql dan supabase-kelas.sql.
-- Aman dijalankan ulang: akun yang sudah ada tidak dibuat ulang dan kata sandinya tidak diubah.
--
-- Email login  : wali<kelas huruf kecil>@kasus.test   (mis. wali7a@kasus.test)
-- Kata sandi   : 12345678 (awal; guru diminta menggantinya di tab Guru)
-- Peran        : Wali kelas untuk kelas masing-masing (hanya melihat kasus kelasnya)
-- ============================================================================
do $$
declare
  r       record;
  v_email text;
  v_uid   uuid;
  v_pwd   constant text := '12345678';
  dibuat  int := 0;
begin
  for r in
    select * from (values
      ('7A', 'Ahmad Yoyon Bahtiar, S.Pd', 'PJOK'),
      ('7B', 'Fikri Khoirunnisak, S.Pd', 'BK'),
      ('7C', 'Farida Yuliani, S.Pd', 'BK'),
      ('7D', 'Dwi Novitasari, S.Pd', 'IPS'),
      ('7E', 'Muslihatul Aima, S.Pd', 'Matematika'),
      ('7F', 'Siti Aisah Hidayatul Maghfiroh, S.Pd', 'IPA'),
      ('8A', 'Moh. Dakkir, S.Pd.I', 'PJOK'),
      ('8B', 'Siti Halimatus Sa''diyah, S.Pd', 'Perpustakaan'),
      ('8C', 'Dinda Agustin Amalia Putri, S.Pd', 'Bahasa Indonesia'),
      ('8D', 'Ade Yuanita Taufani, S.Pd', 'Bahasa Indonesia'),
      ('8E', 'Tutik Handayani, S.Sos', 'Bahasa Inggris'),
      ('9A', 'Faurul Anas, S.Pd.I', 'Bahasa Arab'),
      ('9B', 'Wardartus Sholecha, S.Pd.', 'IPA'),
      ('9C', 'Efa Dzullaeka Wahana Pertiwi, S.Pd', 'Bahasa Inggris'),
      ('9D', 'Dra. Nur Erna Djuraijah', 'Bahasa Indonesia'),
      ('9E', 'Nita Sari, S.Pd.', 'Bahasa Inggris'),
      ('9F', 'Reni Rahayu, S.Pd', 'Matematika')
    ) as t(kelas, nama, mapel)
  loop
    -- kelas dibuat bila belum ada
    insert into public.kelas (nama, tingkat) values (r.kelas, left(r.kelas, 1)::int)
    on conflict (nama) do nothing;

    v_email := 'wali' || lower(r.kelas) || '@kasus.test';
    select id into v_uid from auth.users where email = v_email;

    if v_uid is null then
      v_uid := gen_random_uuid();

      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new,
        email_change_token_current, phone_change, phone_change_token, reauthentication_token
      ) values (
        '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
        extensions.crypt(v_pwd, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('nama', r.nama, 'ganti_sandi', true),
        now(), now(),
        '', '', '', '', '', '', '', ''
      );

      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (
        gen_random_uuid(), v_uid, v_uid::text,
        jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
        'email', now(), now(), now()
      );

      dibuat := dibuat + 1;
    end if;

    -- data guru (baris dibuat otomatis oleh trigger; ini sekadar memastikan)
    insert into public.guru (id, email) values (v_uid, v_email) on conflict (id) do nothing;

    update public.guru
       set nama       = r.nama,
           mapel      = r.mapel,
           peran      = case when peran = 'admin' then peran else 'wali_kelas' end,
           kelas_wali = r.kelas,
           aktif      = true
     where id = v_uid;
  end loop;

  raise notice '% akun baru dibuat.', dibuat;
end $$;

-- Periksa hasilnya
select kelas_wali as kelas, nama, mapel, email, peran
from public.guru
where kelas_wali is not null
order by kelas_wali;
