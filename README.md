# Buku Kasus Kelas (Vite + React + Supabase)

Aplikasi pencatatan kasus harian di kelas, dengan login guru, data siswa per kelas, dan impor dari Excel.

## 1. Siapkan Supabase
1. Buat project di https://supabase.com.
2. Buka **SQL Editor**, jalankan berurutan: `sql/1-schema.sql`, `sql/2-guru.sql`, `sql/3-siswa.sql`, `sql/4-kelas.sql`, `5-ganti-siswa.sql`, `6-guru-tambah.sql`, `9-mufrodat-kehadiran.sql` (modul setoran mufrodat dan kehadiran), `11-sinkron-nama-siswa.sql` (catatan lama ikut berganti saat nama siswa diubah), `13-stempel-ttd.sql` (stempel dan tanda tangan pada dokumen cetak; unggah gambarnya di menu Seting → Stempel & tanda tangan), `14-hari-libur.sql` (hari libur untuk rekap mufrodat dan kehadiran; diatur Admin di menu Seting → Hari libur), `15-pengambilan-raport.sql` (menu Layanan → Pengambilan raport), `16-raport-hp-pengembalian.sql` (No. HP/WA dan tanggal pengembalian raport), `17-tanggungan.sql` (menu Layanan → Tanggungan: Lunas/Belum lunas dan unggah bukti; sekaligus membuat Storage bucket privat `bukti-tanggungan`), `18-pengambilan-kartu.sql` (menu Layanan → Pengambilan kartu: tab Pengambilan & Pengembalian, status Ambil/Kembali–Belum dan keterangan opsional), `19-raport-semester-lalu.sql` (tab Raport semester sebelumnya di Pengambilan raport: Kembali/Belum dan keterangan opsional), `20-raport-diserahkan-oleh.sql` (pilihan "Diserahkan oleh" Wali kelas/BK/Sekpim di Pengambilan raport; BK & Sekpim boleh mencatat), `21-pembagian-raport.sql` (wali kelas menugaskan siswa tertentu agar raportnya dibagikan oleh BK/Sekpim; tampil di filter "Bagian saya" akun BK/Sekpim), `22-nilai-rangking.sql` (tab Nilai raport & rangking di Pengambilan raport: jumlah nilai, rata-rata, rangking otomatis).
3. Buka **Project Settings → API**, salin **Project URL** dan **anon public key**.
4. Daftar satu akun lewat aplikasi, lalu jalankan baris `update public.guru set peran = 'admin' ...`
   (di bagian akhir `sql/2-guru.sql`, setelah mengganti emailnya) untuk menjadikannya Admin pertama.

## 2. Jalankan lokal (opsional)
```bash
cp .env.example .env.local   # isi URL dan anon key
npm install
npm run dev
```

## 3. Deploy ke Vercel
1. Unggah folder ini ke repositori GitHub.
2. Di Vercel: **Add New → Project**, pilih repositori. Framework otomatis terdeteksi sebagai **Vite**.
3. Tambahkan Environment Variables: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
4. Klik **Deploy**.
5. Di Supabase, buka **Authentication → URL Configuration**: isi **Site URL** dengan alamat Vercel Anda
   (mis. `https://nama-proyek.vercel.app`) agar tautan konfirmasi email mengarah ke aplikasi.

Alternatif lewat CLI: `npm i -g vercel` lalu `vercel` di folder ini.

## Catatan
- Kunci anon aman berada di frontend karena data dilindungi Row Level Security di database.
- Jangan pernah memakai kunci `service_role` di frontend.
- Format Excel: kolom NIS, Nama, Kelas, JK. Template ada di `public/template-data-siswa.xlsx`.

## Mode offline / internet lemah (PWA)

Aplikasi memakai service worker (`vite-plugin-pwa`):
- Tampilan aplikasi tersimpan di perangkat setelah dibuka sekali dengan internet, sehingga tetap bisa dibuka saat sinyal lemah atau putus.
- Data dari Supabase memakai "jaringan dulu": bila jaringan lebih lambat dari 4 detik atau putus, data terakhir yang tersimpan ditampilkan, lalu diperbarui saat jaringan membalas.
- Saat offline muncul pita pemberitahuan; menyimpan/mengubah data tetap memerlukan internet.
- Tombol **Keluar** menghapus data tersimpan di perangkat.
- Di HP, aplikasi bisa dipasang ke layar utama (menu browser → *Tambahkan ke layar utama*).
