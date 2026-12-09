import { urutKelas } from './util'

/**
 * Rekap disamakan dengan halaman Catat:
 *  - Yang tampil hanya siswa yang ada di Data siswa (seperti daftar di Catat).
 *  - Catatan lama yang ejaan namanya sedikit berbeda (titik, spasi ganda, "M." / "MOCH." / "MUHAMMAD",
 *    huruf dobel) dicocokkan otomatis ke siswa yang paling mirip di kelas yang sama.
 *  - Hari/pertemuan yang sudah dicatat untuk kelas tetapi tidak ada catatan untuk siswa itu dihitung
 *    sebagaimana tampil di Catat: "Belum setor" (mufrodat) atau "Belum diisi" (kehadiran).
 */

const SINGKATAN = new Set(['M', 'MOCH', 'MOCHAMAD', 'MOCHAMMAD', 'MOH', 'MOHAMAD', 'MOHAMMAD', 'MOHAMMED',
  'MUH', 'MUHAMAD', 'MUHAMMAD', 'MUHAMMED', 'MUCH', 'MUCHAMAD', 'MUCHAMMAD', 'MHD', 'MOKH', 'MOKHAMMAD'])

export const normNama = (n) => String(n ?? '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim()

const kunciMirip = (n) => normNama(n).split(' ').map((t) => (SINGKATAN.has(t) ? 'M' : t)).join(' ')
  .replace(/([A-Z])\1+/g, '$1') // huruf dobel: BADILLAH = BADILAH
  .replace(/OE/g, 'U').replace(/DH/g, 'D').replace(/TH/g, 'T').replace(/KH/g, 'K')

const bigram = (s) => {
  const t = s.replace(/ /g, '')
  const m = new Map()
  for (let i = 0; i < t.length - 1; i++) { const b = t.slice(i, i + 2); m.set(b, (m.get(b) || 0) + 1) }
  return m
}
const mirip = (a, b) => {
  if (a === b) return 1
  const A = bigram(a), B = bigram(b)
  let sama = 0, na = 0, nb = 0
  A.forEach((v, k) => { na += v; sama += Math.min(v, B.get(k) || 0) })
  B.forEach((v) => { nb += v })
  return na + nb ? (2 * sama) / (na + nb) : 0
}

/** Membuat fungsi pencocok: (kelas, nama) -> siswa dari daftar, atau null bila tidak ada yang cukup mirip. */
export function buatPencocok(daftarSiswa) {
  const perKelas = new Map()
  daftarSiswa.forEach((s) => {
    if (!perKelas.has(s.kelas)) perKelas.set(s.kelas, [])
    perKelas.get(s.kelas).push({ s, n: normNama(s.nama), k: kunciMirip(s.nama) })
  })
  const cache = new Map()
  return (kelas, nama) => {
    const key = `${kelas}|${nama}`
    if (cache.has(key)) return cache.get(key)
    const calon = perKelas.get(kelas) || []
    let hasil = calon.find((c) => c.s.nama === nama)?.s
    if (!hasil) { const n = normNama(nama); hasil = calon.find((c) => c.n === n)?.s }
    if (!hasil) {
      const k = kunciMirip(nama)
      const sk = calon.map((c) => ({ s: c.s, v: mirip(c.k, k) })).sort((a, b) => b.v - a.v)
      if (sk[0] && sk[0].v >= 0.8 && (!sk[1] || sk[0].v - sk[1].v >= 0.05)) hasil = sk[0].s
    }
    cache.set(key, hasil || null)
    return hasil || null
  }
}

/** Hari Minggu libur: tanggal 'YYYY-MM-DD' yang jatuh pada hari Minggu tidak ikut direkap. */
export const isMinggu = (tgl) => {
  const [y, m, d] = String(tgl || '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return false
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0
}
export const tanpaMinggu = (rows) => (rows || []).filter((r) => !isMinggu(r.tgl))

const urut = (a, b) => urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id')

/** Rekap setoran mufrodat per siswa. Mengembalikan { agregat, tidakCocok }. */
export function hitungRekapSetoran(siswaScope, rows) {
  const cocok = buatPencocok(siswaScope)
  const status = new Map() // siswa.id -> Map(tgl -> status)
  const hariKelas = new Map()
  let tidakCocok = 0
  rows.forEach((r) => {
    const s = cocok(r.kelas, r.nama)
    if (!s) { tidakCocok++; return }
    if (!hariKelas.has(s.kelas)) hariKelas.set(s.kelas, new Set())
    hariKelas.get(s.kelas).add(r.tgl)
    if (!status.has(s.id)) status.set(s.id, new Map())
    const m = status.get(s.id)
    if (m.get(r.tgl) !== 'Setor') m.set(r.tgl, r.status) // catatan dobel di tanggal yang sama: "Setor" menang
  })
  const agregat = siswaScope.map((s) => {
    const hari = [...(hariKelas.get(s.kelas) || [])]
    const m = status.get(s.id) || new Map()
    const setor = hari.filter((t) => m.get(t) === 'Setor').length
    return { id: s.id, kelas: s.kelas, nama: s.nama, setor, belum: hari.length - setor }
  }).sort(urut)
  return { agregat, tidakCocok }
}

/** Rekap kehadiran Khulasoh / Waqiah per siswa. Mengembalikan { agregat, tidakCocok }. */
export function hitungRekapKehadiran(siswaScope, rows) {
  const cocok = buatPencocok(siswaScope)
  const status = new Map() // siswa.id -> Map(tgl|amalan -> { status, persis })
  const pertemuanKelas = new Map()
  let tidakCocok = 0
  rows.forEach((r) => {
    const s = cocok(r.kelas, r.nama)
    if (!s) { tidakCocok++; return }
    const k = `${r.tgl}|${r.amalan}`
    if (!pertemuanKelas.has(s.kelas)) pertemuanKelas.set(s.kelas, new Set())
    pertemuanKelas.get(s.kelas).add(k)
    if (!status.has(s.id)) status.set(s.id, new Map())
    const m = status.get(s.id)
    const persis = r.nama === s.nama
    if (!m.has(k) || (persis && !m.get(k).persis)) m.set(k, { status: r.status, persis }) // catatan dobel: nama terbaru menang
  })
  const agregat = siswaScope.map((s) => {
    const pert = [...(pertemuanKelas.get(s.kelas) || [])]
    const m = status.get(s.id) || new Map()
    const a = { id: s.id, kelas: s.kelas, nama: s.nama, Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0, Kosong: 0 }
    pert.forEach((k) => { const st = m.get(k)?.status; if (st && st in a) a[st]++; else a.Kosong++ })
    return a
  }).sort(urut)
  return { agregat, tidakCocok }
}

/** Rincian setoran satu siswa per tanggal (hari yang tercatat untuk kelasnya). */
export function rincianSetoran(siswaScope, rows, siswaId) {
  const target = siswaScope.find((s) => s.id === siswaId)
  if (!target) return []
  const cocok = buatPencocok(siswaScope)
  const hari = new Map() // tgl -> { status, materi }
  rows.forEach((r) => {
    const s = cocok(r.kelas, r.nama)
    if (!s || s.kelas !== target.kelas) return
    if (!hari.has(r.tgl)) hari.set(r.tgl, null)
    if (s.id !== target.id) return
    const lama = hari.get(r.tgl)
    if (!lama || (lama.status !== 'Setor' && r.status === 'Setor')) hari.set(r.tgl, { status: r.status, materi: r.materi || '' })
  })
  return [...hari.keys()].sort().map((tgl) => {
    const c = hari.get(tgl)
    return { tgl, status: c?.status === 'Setor' ? 'Setor' : 'Belum setor', materi: c?.materi || '', kosong: !c }
  })
}

/** Rincian kehadiran Khulasoh / Waqiah satu siswa per pertemuan. */
export function rincianKehadiran(siswaScope, rows, siswaId) {
  const target = siswaScope.find((s) => s.id === siswaId)
  if (!target) return []
  const cocok = buatPencocok(siswaScope)
  const pert = new Map() // tgl|amalan -> { status, persis }
  rows.forEach((r) => {
    const s = cocok(r.kelas, r.nama)
    if (!s || s.kelas !== target.kelas) return
    const k = `${r.tgl}|${r.amalan}`
    if (!pert.has(k)) pert.set(k, null)
    if (s.id !== target.id) return
    const persis = r.nama === s.nama
    const lama = pert.get(k)
    if (!lama || (persis && !lama.persis)) pert.set(k, { status: r.status, persis })
  })
  return [...pert.keys()].sort().map((k) => {
    const [tgl, amalan] = k.split('|')
    const c = pert.get(k)
    return { tgl, amalan, status: c?.status || 'Belum diisi', kosong: !c }
  })
}
