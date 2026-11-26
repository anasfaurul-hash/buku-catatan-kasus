-- ============================================================================
-- BATASI AKSES WALI KELAS: hanya catatan kasus
-- Jalankan setelah supabase-schema.sql, -guru.sql, -siswa.sql, dan -kelas.sql.
-- Aman dijalankan ulang.
--
-- Wali kelas setelah ini hanya bisa:
--   * melihat dan mengubah catatan kasus di kelas yang diwalikannya, serta mencatat kasus baru
--   * melihat nama siswa kelasnya (untuk saran nama di form kasus)
--   * melihat nama guru pencatat di kasus kelasnya
--   * mengubah profil dan kata sandinya sendiri
-- Wali kelas TIDAK bisa lagi: mengelola/mengimpor siswa, melihat data siswa kelas lain,
-- atau melihat data guru lain.
-- ============================================================================

-- 1. Siswa: wali kelas hanya melihat kelasnya sendiri; hanya admin yang mengelola
drop policy if exists "siswa baca" on public.siswa;
create policy "siswa baca" on public.siswa for select to authenticated
  using (
    public.peran_saya() in ('admin','bk','guru')
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya())
  );

drop policy if exists "siswa tambah" on public.siswa;
create policy "siswa tambah" on public.siswa for insert to authenticated
  with check (public.peran_saya() = 'admin');

drop policy if exists "siswa ubah" on public.siswa;
create policy "siswa ubah" on public.siswa for update to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');

drop policy if exists "siswa hapus" on public.siswa;
create policy "siswa hapus" on public.siswa for delete to authenticated
  using (public.peran_saya() = 'admin');

-- 2. Guru: wali kelas hanya melihat dirinya dan guru yang mencatat kasus di kelasnya
drop policy if exists "guru baca" on public.guru;
create policy "guru baca" on public.guru for select to authenticated
  using (
    id = (select auth.uid())
    or public.peran_saya() in ('admin','bk')
    or (
      public.peran_saya() = 'wali_kelas'
      and exists (
        select 1 from public.kasus k
        where k.user_id = guru.id and k.kelas = public.kelas_wali_saya()
      )
    )
  );

-- 3. Kasus: wali kelas boleh menandai selesai / mengubah kasus di kelasnya
drop policy if exists "staf ubah kasus" on public.kasus;
create policy "staf ubah kasus" on public.kasus for update to authenticated
  using (
    public.peran_saya() in ('admin','bk')
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya())
  )
  with check (
    public.peran_saya() in ('admin','bk')
    or (public.peran_saya() = 'wali_kelas' and kelas = public.kelas_wali_saya())
  );
