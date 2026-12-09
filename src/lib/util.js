export const LABEL = { guru: 'Guru', wali_kelas: 'Wali kelas', bk: 'Guru BK', sekpim: 'Sekpim', admin: 'Admin' }

export const JENIS = [
  'Bobol/keluar tanpa ijin', 'Pacaran/Hubungan lawan jenis', 'Merokok', 'Perkelahian/konflik/bully',
  'Tidak berbahasa', 'Pelanggaran seragam dan atribut', 'Tidak hadir tanpa keterangan', 'Lainnya',
]

/** Jenis "Lainnya" disimpan sebagai "Lainnya: <uraian>". Fungsi ini mengembalikan kategori induknya. */
export const jenisUtama = (j) => (j && j.startsWith('Lainnya') ? 'Lainnya' : j)
export const jenisLainnya = (j) => (j && j.startsWith('Lainnya:') ? j.slice(8).trim() : '')

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmt = (s) => {
  try {
    return new Date(s + 'T00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  } catch { return s }
}

export const normKelas = (v) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '')
export const normJk = (v) => {
  const c = String(v ?? '').trim().charAt(0).toUpperCase()
  return c === 'L' ? 'L' : c === 'P' || c === 'W' ? 'P' : ''
}
export const kunci = (r) => (r.nis ? `n:${r.nis}` : `m:${String(r.nama).toLowerCase()}|${r.kelas}`)
export const tingkatDari = (n) => {
  const m = /^(\d{1,2})/.exec(n)
  return m ? parseInt(m[1], 10) : null
}
export const urutKelas = (a, b) => a.localeCompare(b, 'id', { numeric: true })
export const bolehKelola = (me) => me.peran === 'admin' || me.peran === 'wali_kelas'
export const pesanDb = (e) =>
  e?.code === '42501' ? 'Anda hanya boleh mengelola siswa di kelas yang Anda walikan.'
  : e?.code === '23503' ? 'Kelas belum terdaftar. Minta Admin menambahkannya di tab Kelas.'
  : e?.code === '23505' ? 'Data ganda: NIS/NIP atau email sudah dipakai.'
  : e?.message || String(e)

export const bulanIni = () => today().slice(0, 7)
export const labelBulan = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
}
export const geserBulan = (ym, d) => {
  const [y, m] = ym.split('-').map(Number)
  const t = new Date(y, m - 1 + d, 1)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`
}

export const fmtPendek = (s) => {
  try {
    return new Date(s + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch { return s }
}

export const rentangBulan = (ym) => ({ awal: `${ym}-01`, akhir: `${geserBulan(ym, 1)}-01` })
export const daftarBulan = (...tambahan) => {
  const s = new Set([bulanIni(), ...tambahan])
  for (let i = 1; i <= 11; i++) s.add(geserBulan(bulanIni(), -i))
  return [...s].sort().reverse()
}
/** Periode rekap: satu bulan atau rentang beberapa bulan (dari..sampai, inklusif). */
export const rentangPeriode = (dari, sampai) => {
  const [a, b] = dari <= sampai ? [dari, sampai] : [sampai, dari]
  return { awal: `${a}-01`, akhir: `${geserBulan(b, 1)}-01`, a, b }
}
export const labelPeriode = (dari, sampai) => {
  const { a, b } = rentangPeriode(dari, sampai)
  return a === b ? labelBulan(a) : `${labelBulan(a)} s.d. ${labelBulan(b)}`
}
export const kunciPeriode = (dari, sampai) => {
  const { a, b } = rentangPeriode(dari, sampai)
  return a === b ? a : `${a}_sd_${b}`
}
/** Daftar bulan untuk pilihan rentang: 24 bulan terakhir. */
export const daftarBulanPanjang = (...tambahan) => {
  const s = new Set([bulanIni(), ...tambahan])
  for (let i = 1; i <= 23; i++) s.add(geserBulan(bulanIni(), -i))
  return [...s].sort().reverse()
}
/** Daftar nama kelas yang boleh dikelola: wali kelas hanya kelasnya, admin/BK semua kelas. */
export const kelasBoleh = (kelas, me) =>
  me.peran === 'wali_kelas' ? (me.kelas_wali ? [me.kelas_wali] : []) : kelas.map((k) => k.nama)
export const byNama = (a, b) => a.nama.localeCompare(b.nama, 'id')

export const geserHari = (tgl, d) => {
  const t = new Date(tgl + 'T00:00')
  t.setDate(t.getDate() + d)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}
