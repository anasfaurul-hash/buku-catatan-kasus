import { urutKelas } from './util'

/**
 * Rekap setoran per siswa.
 *  - siswaScope : siswa yang ditampilkan (sudah disaring kelas)
 *  - rows       : catatan setoran pada periode itu
 *  - semuaSiswa : seluruh daftar siswa (untuk mendeteksi catatan dengan nama yang tidak cocok)
 * "kosong" = jumlah hari setoran kelasnya (ada catatan untuk siswa lain) yang tidak ada catatannya untuk siswa ini.
 * Hari kosong dihitung sebagai belum setor pada persentase, supaya siswa yang tidak tercatat tidak "hilang".
 */
export function hitungRekapSetoran(siswaScope, rows, semuaSiswa) {
  const m = new Map()
  const ambil = (kelas, nama) => {
    const key = `${kelas}|${nama}`
    if (!m.has(key)) m.set(key, { kelas, nama, setor: 0, belum: 0, kosong: 0, tgls: new Set(), yatim: false })
    return m.get(key)
  }
  const ada = new Set(semuaSiswa.map((x) => `${x.kelas}|${x.nama}`))
  siswaScope.forEach((s) => ambil(s.kelas, s.nama))

  const hariKelas = new Map()
  rows.forEach((r) => {
    const a = ambil(r.kelas, r.nama)
    if (!ada.has(`${r.kelas}|${r.nama}`)) a.yatim = true
    if (r.status === 'Setor') a.setor++; else a.belum++
    a.tgls.add(r.tgl)
    if (!hariKelas.has(r.kelas)) hariKelas.set(r.kelas, new Set())
    hariKelas.get(r.kelas).add(r.tgl)
  })

  m.forEach((a) => {
    if (a.yatim) return
    const hari = hariKelas.get(a.kelas)
    a.kosong = hari ? [...hari].filter((t) => !a.tgls.has(t)).length : 0
  })
  return [...m.values()].sort((a, b) => urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id'))
}
