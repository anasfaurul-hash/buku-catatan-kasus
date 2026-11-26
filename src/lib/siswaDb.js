import { sb } from '../supabase'
import { kunci, pesanDb, tingkatDari } from './util'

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

/** Simpan siswa: NIS yang sama diperbarui; tanpa NIS dicocokkan lewat nama + kelas. */
export async function simpanSiswa(rows, existing, bolehBuatKelas = false) {
  const db = (r) => ({ nis: r.nis || null, nama: r.nama, kelas: r.kelas, jk: r.jk || null })
  const ada = new Set(existing.map(kunci))
  if (bolehBuatKelas) {
    const names = [...new Set(rows.map((r) => r.kelas))]
    const { error } = await sb.from('kelas')
      .upsert(names.map((nama) => ({ nama, tingkat: tingkatDari(nama) })), { onConflict: 'nama', ignoreDuplicates: true })
    if (error) throw new Error(pesanDb(error))
  }
  const a = rows.filter((r) => r.nis).map(db)
  const b = rows.filter((r) => !r.nis && !ada.has(kunci(r))).map(db)
  for (let i = 0; i < a.length; i += 500) {
    const { error } = await sb.from('siswa').upsert(a.slice(i, i + 500), { onConflict: 'nis' })
    if (error) throw new Error(pesanDb(error))
  }
  for (let i = 0; i < b.length; i += 500) {
    const { error } = await sb.from('siswa').insert(b.slice(i, i + 500))
    if (error) throw new Error(pesanDb(error))
  }
  return `${rows.length} siswa berhasil diproses.`
}

/** Ganti SELURUH data siswa dengan isi file (atomik, khusus admin). */
export async function gantiSiswa(rows) {
  const payload = rows.map((r) => ({ nis: r.nis || '', nama: r.nama, kelas: r.kelas, jk: r.jk || '' }))
  const { data, error } = await sb.rpc('ganti_data_siswa', { p_rows: payload })
  if (error) throw new Error(pesanDb(error))
  return `Data siswa diganti: ${data} siswa tersimpan.`
}
