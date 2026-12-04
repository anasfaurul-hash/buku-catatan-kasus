// Pembantu Buku induk untuk ekspor/impor Excel (tanpa ketergantungan pustaka Excel agar mudah diuji)
export const HEAD_INDUK = [
  'NIS', 'NISN', 'Nama', 'JK', 'Kelas', 'Status', 'Tempat Lahir', 'Tanggal Lahir', 'Alamat',
  'Nama Ayah', 'Nama Ibu', 'Nama Wali', 'No HP Orang Tua', 'Tanggal Masuk',
]
export const LEBAR_INDUK = [16, 16, 32, 6, 8, 10, 18, 14, 36, 24, 24, 24, 18, 14]

export const KOLOM_INDUK = {
  nis: ['nis', 'nomorinduk', 'noinduk'],
  nisn: ['nisn'],
  nama: ['nama', 'namasiswa', 'namalengkap'],
  jk: ['jk', 'jeniskelamin'],
  kelas: ['kelas'],
  status: ['status'],
  tempat_lahir: ['tempatlahir', 'tempat'],
  tgl_lahir: ['tanggallahir', 'tgllahir'],
  alamat: ['alamat'],
  nama_ayah: ['namaayah', 'ayah'],
  nama_ibu: ['namaibu', 'ibu'],
  nama_wali: ['namawali', 'wali'],
  no_hp_ortu: ['nohportu', 'nohp', 'hportu', 'nohporangtua', 'nohporangtuawali', 'nohpwali', 'telepon', 'notelepon'],
  tgl_masuk: ['tanggalmasuk', 'tglmasuk'],
}
export const STATUS_SISWA = ['Aktif', 'Mutasi', 'Lulus', 'Keluar']

const pad = (n) => String(n).padStart(2, '0')
const valid = (y, m, d) => {
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1) return false
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d // tolak tanggal yang tidak ada, mis. 31/02
}

/** Mengubah nilai sel Excel (Date, nomor seri, atau teks) menjadi YYYY-MM-DD; '' bila tidak dikenali. */
export function isoTgl(v, parseSerial) {
  if (v == null || v === '') return ''
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const t = new Date(v.getTime() + 12 * 3600e3) // hindari selisih zona waktu
    return valid(t.getFullYear(), t.getMonth() + 1, t.getDate()) ? `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}` : ''
  }
  if (typeof v === 'number') {
    const d = v > 15000 && v < 80000 && parseSerial ? parseSerial(v) : null
    return d && valid(d.y, d.m, d.d) ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : ''
  }
  const s = String(v).trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m && valid(+m[1], +m[2], +m[3])) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  if (m && valid(+m[3], +m[2], +m[1])) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`
  return ''
}

/** YYYY-MM-DD -> DD/MM/YYYY (untuk ekspor) */
export const tglId = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

export const barisInduk = (s) => [
  s.nis || '', s.nisn || '', s.nama, s.jk || '', s.kelas, s.status || 'Aktif', s.tempat_lahir || '', tglId(s.tgl_lahir),
  s.alamat || '', s.nama_ayah || '', s.nama_ibu || '', s.nama_wali || '', s.no_hp_ortu || '', tglId(s.tgl_masuk),
]

/** Mencocokkan baris Excel dengan siswa yang ada: lewat NIS, atau nama + kelas. */
export function cocokkan(rows, siswa) {
  const perNis = new Map()
  const perNamaKelas = new Map()
  siswa.forEach((s) => {
    if (s.nis) perNis.set(String(s.nis).trim(), s)
    perNamaKelas.set(`${s.kelas}|${String(s.nama).trim().toLowerCase()}`, s)
  })
  const dipakai = new Set()
  const cocok = []
  const baru = []
  let tdk = 0
  rows.forEach((r) => {
    const s = (r.nis && perNis.get(r.nis)) || (r.kelas && r.nama && perNamaKelas.get(`${r.kelas}|${r.nama.toLowerCase()}`)) || null
    if (s) {
      if (dipakai.has(s.id)) { tdk++; return } // baris ganda untuk siswa yang sama
      dipakai.add(s.id); cocok.push({ s, r })
    } else if (r.nama && r.kelas) baru.push(r)
    else tdk++
  })
  return { cocok, baru, tdk }
}

/** Gabungkan data Excel ke siswa: sel kosong tidak menghapus data yang sudah ada. */
export function gabung(s, r) {
  const pilih = (a, b) => (a !== '' && a != null ? a : b ?? null)
  return {
    jk: pilih(r.jk, s.jk), status: pilih(r.status, s.status) || 'Aktif', nisn: pilih(r.nisn, s.nisn),
    tempat_lahir: pilih(r.tempat_lahir, s.tempat_lahir), tgl_lahir: pilih(r.tgl_lahir, s.tgl_lahir),
    alamat: pilih(r.alamat, s.alamat), nama_ayah: pilih(r.nama_ayah, s.nama_ayah), nama_ibu: pilih(r.nama_ibu, s.nama_ibu),
    nama_wali: pilih(r.nama_wali, s.nama_wali), no_hp_ortu: pilih(r.no_hp_ortu, s.no_hp_ortu), tgl_masuk: pilih(r.tgl_masuk, s.tgl_masuk),
  }
}
