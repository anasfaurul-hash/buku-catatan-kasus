import { sb } from '../supabase'
import { pesanDb, tingkatDari } from './util'

/** Mengambil seluruh siswa (Supabase membatasi 1000 baris per permintaan). */
export async function muatSiswa() {
  let all = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('siswa').select('*')
      .order('kelas').order('nama').order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    all = all.concat(data)
    if (data.length < 1000) break
  }
  return all
}

const kunciNK = (r) => `${r.kelas}|${String(r.nama).trim().toLowerCase()}`

/** Mencocokkan baris impor dengan siswa yang sudah ada: lewat NIS, atau nama + kelas. */
function cocokkanSiswa(rows, existing) {
  const perNis = new Map()
  const perNK = new Map()
  existing.forEach((s) => {
    if (s.nis) perNis.set(String(s.nis).trim(), s)
    perNK.set(kunciNK(s), s)
  })
  const timpa = []
  const baru = []
  const dipakai = new Set()
  rows.forEach((r) => {
    const s = (r.nis && perNis.get(String(r.nis).trim())) || perNK.get(kunciNK(r)) || null
    if (s && !dipakai.has(s.id)) { dipakai.add(s.id); timpa.push({ s, r }) }
    else if (!s) baru.push(r)
  })
  return { timpa, baru }
}

/** Untuk pratinjau: berapa baris yang akan menimpa data lama dan berapa yang baru. */
export function hitungTimpa(rows, existing) {
  const { timpa, baru } = cocokkanSiswa(rows, existing)
  return { timpa: timpa.length, baru: baru.length }
}

/**
 * Simpan siswa. Data yang sama (NIS yang sama, atau nama + kelas yang sama) OTOMATIS DITIMPA dengan isi file;
 * yang belum ada ditambahkan. Kolom Buku induk (alamat, orang tua, dll.) tidak ikut terhapus.
 */
export async function simpanSiswa(rows, existing, bolehBuatKelas = false) {
  if (bolehBuatKelas) {
    const names = [...new Set(rows.map((r) => r.kelas))]
    const { error } = await sb.from('kelas')
      .upsert(names.map((nama) => ({ nama, tingkat: tingkatDari(nama) })), { onConflict: 'nama', ignoreDuplicates: true })
    if (error) throw new Error(pesanDb(error))
  }
  const { timpa, baru } = cocokkanSiswa(rows, existing)

  // Semua baris pembaruan memuat kolom yang sama agar tidak ada kolom yang terisi null secara tidak sengaja
  const upd = timpa.map(({ s, r }) => ({
    id: s.id, nis: r.nis || s.nis || null, nama: r.nama, kelas: r.kelas, jk: r.jk || s.jk || null,
  }))
  for (let i = 0; i < upd.length; i += 200) {
    const { error } = await sb.from('siswa').upsert(upd.slice(i, i + 200), { onConflict: 'id' })
    if (error) throw new Error(pesanDb(error))
  }
  const ins = baru.map((r) => ({ nis: r.nis || null, nama: r.nama, kelas: r.kelas, jk: r.jk || null }))
  for (let i = 0; i < ins.length; i += 500) {
    const { error } = await sb.from('siswa').insert(ins.slice(i, i + 500))
    if (error) throw new Error(pesanDb(error))
  }
  return `${ins.length} siswa baru ditambahkan, ${upd.length} data lama ditimpa.`
}

/** Ganti SELURUH data siswa dengan isi file (atomik, khusus admin). */
export async function gantiSiswa(rows) {
  const payload = rows.map((r) => ({ nis: r.nis || '', nama: r.nama, kelas: r.kelas, jk: r.jk || '' }))
  const { data, error } = await sb.rpc('ganti_data_siswa', { p_rows: payload })
  if (error) throw new Error(pesanDb(error))
  return `Data siswa diganti: ${data} siswa tersimpan.`
}
