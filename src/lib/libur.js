import { useEffect, useState } from 'react'
import { sb } from '../supabase'

/**
 * Hari libur untuk rekap Setoran Mufrodat dan Kehadiran Khulasoh / Waqiah.
 *  - mingguan: hari libur rutin tiap pekan (0 = Minggu ... 6 = Sabtu). Bawaan: Minggu.
 *  - tanggal : daftar { id, mulai, sampai, keterangan } (rentang inklusif, format 'YYYY-MM-DD').
 * Diatur Admin di menu Seting → Hari libur (tabel public.pengaturan & public.hari_libur, sql/14-hari-libur.sql).
 */
export const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const BAWAAN = { mingguan: [0], tanggal: [], siap: false, belumAda: false }

let data = BAWAAN
let memuat = null
const pendengar = new Set()
const set = (d) => { data = d; pendengar.forEach((f) => f(d)) }

export async function muatLibur(paksa = false) {
  if (memuat && !paksa) return memuat
  memuat = (async () => {
    const [p, h] = await Promise.all([
      sb.from('pengaturan').select('nilai').eq('kunci', 'libur_mingguan').maybeSingle(),
      sb.from('hari_libur').select('*').order('mulai'),
    ])
    const belumAda = !!(p.error || h.error)
    const mingguan = !p.error && Array.isArray(p.data?.nilai) ? p.data.nilai.map(Number) : [0]
    set({ mingguan, tanggal: h.error ? [] : h.data || [], siap: true, belumAda })
  })()
  return memuat
}

/** Hook: konfigurasi libur terkini (diperbarui otomatis saat Admin mengubahnya). */
export function useLibur() {
  const [d, setD] = useState(data)
  useEffect(() => {
    pendengar.add(setD)
    muatLibur()
    setD(data)
    return () => { pendengar.delete(setD) }
  }, [])
  return d
}

const hariKe = (tgl) => {
  const [y, m, d] = String(tgl || '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return -1
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Mengembalikan keterangan libur ('Minggu', 'Libur semester', ...) atau '' bila bukan hari libur. */
export function keteranganLibur(tgl, cfg = data) {
  const t = String(tgl || '').slice(0, 10)
  const r = cfg.tanggal.find((x) => t >= x.mulai && t <= x.sampai)
  if (r) return r.keterangan || 'Hari libur'
  const h = hariKe(t)
  return h >= 0 && cfg.mingguan.includes(h) ? `Libur hari ${NAMA_HARI[h]}` : ''
}
export const isLibur = (tgl, cfg = data) => !!keteranganLibur(tgl, cfg)
export const tanpaLibur = (rows, cfg = data) => (rows || []).filter((r) => !isLibur(r.tgl, cfg))

export async function simpanMingguan(arr) {
  const nilai = [...new Set(arr)].sort()
  const { error } = await sb.from('pengaturan').upsert({ kunci: 'libur_mingguan', nilai, diubah_pada: new Date().toISOString() })
  if (error) throw new Error(error.message)
  await muatLibur(true)
}
export async function tambahLibur({ mulai, sampai, keterangan }) {
  const { error } = await sb.from('hari_libur').insert({ mulai, sampai: sampai || mulai, keterangan: keterangan?.trim() || null })
  if (error) throw new Error(error.message)
  await muatLibur(true)
}
export async function hapusLibur(id) {
  const { error } = await sb.from('hari_libur').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await muatLibur(true)
}

/** Membuang satu tanggal dari sebuah rentang libur (rentang dipecah bila tanggal ada di tengah). */
export async function hapusSatuTanggal(r, tgl, geserHari) {
  const sisa = []
  if (tgl > r.mulai) sisa.push({ mulai: r.mulai, sampai: geserHari(tgl, -1), keterangan: r.keterangan })
  if (tgl < r.sampai) sisa.push({ mulai: geserHari(tgl, 1), sampai: r.sampai, keterangan: r.keterangan })
  if (sisa.length) {
    const { error } = await sb.from('hari_libur').insert(sisa)
    if (error) throw new Error(error.message)
  }
  const { error } = await sb.from('hari_libur').delete().eq('id', r.id)
  if (error) throw new Error(error.message)
  await muatLibur(true)
}
