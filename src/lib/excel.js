import { normKelas, normJk, kunci } from './util'

const KOLOM = {
  nis: ['nis', 'nisn', 'noinduk', 'nomorinduk'],
  nama: ['nama', 'namasiswa', 'namalengkap'],
  kelas: ['kelas', 'rombel', 'rombonganbelajar'],
  jk: ['jk', 'jeniskelamin', 'lp', 'gender', 'kelamin'],
}
const nk = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '')

/** Membaca sheet pertama dari file .xlsx/.xls/.csv dan memetakan kolom siswa. */
export async function bacaFile(file) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const json = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false })
  const map = new Map()
  let skip = 0
  let adaNama = false

  for (const o of json) {
    const m = {}
    for (const k of Object.keys(o)) {
      const n = nk(k)
      for (const f of Object.keys(KOLOM)) if (m[f] === undefined && KOLOM[f].includes(n)) m[f] = o[k]
    }
    if (m.nama !== undefined) adaNama = true
    const r = {
      nis: String(m.nis ?? '').trim(),
      nama: String(m.nama ?? '').trim(),
      kelas: normKelas(m.kelas),
      jk: normJk(m.jk),
    }
    if (!r.nama && !r.kelas && !r.nis) continue
    if (!r.nama || !r.kelas || /^contoh/i.test(r.nama)) { skip++; continue }
    map.set(kunci(r), r)
  }
  if (!json.length || !adaNama)
    throw new Error('kolom Nama tidak ditemukan. Baris pertama harus berisi judul kolom: NIS, Nama, Kelas, JK.')
  return { rows: [...map.values()], skip }
}

const KOLOM_GURU = {
  nama: ['nama', 'namaguru', 'namalengkap'],
  email: ['email', 'surel', 'emailguru'],
  nip: ['nip'],
  no_hp: ['nohp', 'hp', 'telepon', 'notelepon', 'nowa', 'nomorhp'],
  mapel: ['mapel', 'matapelajaran', 'pelajaran'],
  peran: ['peran', 'jabatan', 'role'],
  kelas_wali: ['kelaswali', 'walikelas', 'kelasyangdiwalikan', 'kelas'],
}
const normPeran = (v) => {
  const n = nk(v ?? '')
  if (!n) return ''
  if (n.includes('admin')) return 'admin'
  if (n.includes('sekpim')) return 'sekpim'
  if (n.includes('bk') || n.includes('konseling')) return 'bk'
  if (n.includes('wali')) return 'wali_kelas'
  return 'guru'
}

/** Membaca sheet pertama berisi data guru (Nama, Email, NIP, No HP, Mapel, Peran, Kelas Wali). */
export async function bacaFileGuru(file) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false })
  const map = new Map()
  let skip = 0
  let adaEmail = false
  for (const o of json) {
    const m = {}
    for (const k of Object.keys(o)) {
      const n = nk(k)
      for (const f of Object.keys(KOLOM_GURU)) if (m[f] === undefined && KOLOM_GURU[f].includes(n)) m[f] = o[k]
    }
    if (m.email !== undefined) adaEmail = true
    const r = {
      nama: String(m.nama ?? '').trim(),
      email: String(m.email ?? '').trim().toLowerCase(),
      nip: String(m.nip ?? '').trim(),
      no_hp: String(m.no_hp ?? '').trim(),
      mapel: String(m.mapel ?? '').trim(),
      peran: normPeran(m.peran),
      kelas_wali: normKelas(m.kelas_wali),
    }
    if (!r.nama && !r.email) continue
    if (!r.nama || !/^\S+@\S+\.\S+$/.test(r.email) || /^contoh/i.test(r.nama)) { skip++; continue }
    if (r.kelas_wali && !r.peran) r.peran = 'wali_kelas'
    map.set(r.email, r)
  }
  if (!json.length || !adaEmail)
    throw new Error('kolom Email tidak ditemukan. Baris pertama harus berisi judul kolom: Nama, Email, NIP, No HP, Mapel, Peran, Kelas Wali.')
  return { rows: [...map.values()], skip }
}

/** Membaca sheet pertama berisi data Buku induk. Mengembalikan baris yang sudah dinormalisasi. */
export async function bacaFileInduk(file) {
  const XLSX = await import('xlsx')
  const { KOLOM_INDUK, STATUS_SISWA, isoTgl } = await import('./induk.js')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true })
  const rows = []
  let skip = 0
  let tglSalah = 0
  let statusSalah = 0
  let adaKunci = false
  const t = (v) => String(v ?? '').trim()

  for (const o of json) {
    const m = {}
    for (const k of Object.keys(o)) {
      const n = nk(k)
      for (const f of Object.keys(KOLOM_INDUK)) if (m[f] === undefined && KOLOM_INDUK[f].includes(n)) m[f] = o[k]
    }
    if (m.nis !== undefined || m.nama !== undefined) adaKunci = true
    const r = {
      nis: t(m.nis), nisn: t(m.nisn), nama: t(m.nama), jk: normJk(m.jk), kelas: normKelas(m.kelas),
      tempat_lahir: t(m.tempat_lahir), alamat: t(m.alamat), nama_ayah: t(m.nama_ayah), nama_ibu: t(m.nama_ibu),
      nama_wali: t(m.nama_wali), no_hp_ortu: t(m.no_hp_ortu),
      tgl_lahir: isoTgl(m.tgl_lahir, XLSX.SSF.parse_date_code), tgl_masuk: isoTgl(m.tgl_masuk, XLSX.SSF.parse_date_code),
    }
    const st = t(m.status).toLowerCase()
    r.status = STATUS_SISWA.find((x) => x.toLowerCase() === st) || ''
    if (st && !r.status) statusSalah++
    if (t(m.tgl_lahir) && !r.tgl_lahir) tglSalah++
    if (t(m.tgl_masuk) && !r.tgl_masuk) tglSalah++
    if (!r.nis && !r.nama) { if (Object.values(r).some(Boolean)) skip++; continue }
    if (/^contoh/i.test(r.nama)) { skip++; continue }
    rows.push(r)
  }
  if (!json.length || !adaKunci)
    throw new Error('kolom NIS atau Nama tidak ditemukan. Baris pertama harus berisi judul kolom seperti pada template.')
  return { rows, skip, tglSalah, statusSalah }
}
