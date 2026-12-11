import { useEffect, useState } from 'react'
import { sb } from '../supabase'

/**
 * Gambar tanda tangan dan stempel untuk dokumen cetak (tabel public.tanda_tangan).
 * Kunci: 'stempel', 'kepala', 'sekpim', 'bk', dan 'wali:<KELAS>' (mis. 'wali:8B').
 */
export const kunciWali = (kelas) => (kelas ? 'wali:' + String(kelas).toUpperCase().replace(/\s+/g, '') : '')
export const KUNCI_JABATAN = { 'Kepala Madrasah': 'kepala', Sekpim: 'sekpim', 'Guru BK': 'bk' }

const cache = new Map() // kunci -> { gambar, nama } | null
const memuat = new Set()
const pendengar = new Set()
const beritahu = () => pendengar.forEach((f) => f())

export async function muatTtd(keys, paksa = false) {
  const perlu = [...new Set(keys)].filter((k) => k && !memuat.has(k) && (paksa || !cache.has(k)))
  if (!perlu.length) return
  perlu.forEach((k) => memuat.add(k))
  const { data, error } = await sb.from('tanda_tangan').select('kunci,gambar,nama').in('kunci', perlu)
  perlu.forEach((k) => { memuat.delete(k); cache.set(k, null) })
  if (!error) (data || []).forEach((r) => cache.set(r.kunci, { gambar: r.gambar, nama: r.nama || '' }))
  beritahu()
}

/** Mengembalikan fungsi ambil(kunci) -> { gambar, nama } | null, dan memuat kunci yang belum ada. */
export function useTtd(keys) {
  const [, setN] = useState(0)
  const sig = keys.filter(Boolean).join('|')
  useEffect(() => {
    const f = () => setN((n) => n + 1)
    pendengar.add(f)
    return () => { pendengar.delete(f) }
  }, [])
  useEffect(() => { muatTtd(sig ? sig.split('|') : []) }, [sig])
  return (k) => (k && cache.get(k)) || null
}

export async function simpanTtd(kunci, gambar, nama) {
  const { error } = await sb.from('tanda_tangan')
    .upsert({ kunci, gambar, nama: nama || null, diubah_pada: new Date().toISOString() })
  if (error) throw new Error(error.message)
  cache.set(kunci, { gambar, nama: nama || '' })
  beritahu()
}

export async function hapusTtd(kunci) {
  const { error } = await sb.from('tanda_tangan').delete().eq('kunci', kunci)
  if (error) throw new Error(error.message)
  cache.set(kunci, null)
  beritahu()
}

/* Pilihan "sertakan stempel & tanda tangan" disimpan per perangkat */
const KEY = 'cetak-ttd'
const pakaiTtd = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
export function usePakaiTtd() {
  const [v, setV] = useState(pakaiTtd)
  useEffect(() => {
    const f = () => setV(pakaiTtd())
    window.addEventListener('ttd-pakai', f)
    return () => window.removeEventListener('ttd-pakai', f)
  }, [])
  const ubah = (b) => {
    try { localStorage.setItem(KEY, b ? '1' : '0') } catch { /* abaikan */ }
    window.dispatchEvent(new Event('ttd-pakai'))
  }
  return [v, ubah]
}

/**
 * Membuat latar kertas transparan pada data RGBA (dipakai juga untuk foto berlatar abu-abu
 * atau pencahayaan tidak rata). Warna latar ditaksir per petak lalu diratakan menjadi putih.
 */
export function hapusLatarData(d, w, h) {
  const cs = Math.max(16, Math.round(Math.max(w, h) / 10))
  const gx = Math.ceil(w / cs), gy = Math.ceil(h / cs)
  const bg = new Float32Array(gx * gy * 3)
  const kanal = [[], [], []]
  for (let cy = 0; cy < gy; cy++) {
    for (let cx = 0; cx < gx; cx++) {
      kanal[0].length = 0; kanal[1].length = 0; kanal[2].length = 0
      for (let y = cy * cs; y < Math.min(h, (cy + 1) * cs); y += 2) {
        for (let x = cx * cs; x < Math.min(w, (cx + 1) * cs); x += 2) {
          const i = (y * w + x) * 4
          kanal[0].push(d[i]); kanal[1].push(d[i + 1]); kanal[2].push(d[i + 2])
        }
      }
      for (let c = 0; c < 3; c++) {
        const a = kanal[c].sort((p, q) => p - q)
        bg[(cy * gx + cx) * 3 + c] = Math.max(40, a[Math.floor(a.length * 0.8)] || 255)
      }
    }
  }
  const ambilBg = (x, y, c) => {
    const fx = Math.min(gx - 1, Math.max(0, x / cs - 0.5)), fy = Math.min(gy - 1, Math.max(0, y / cs - 0.5))
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(gx - 1, x0 + 1), y1 = Math.min(gy - 1, y0 + 1)
    const tx = fx - x0, ty = fy - y0
    const v = (xx, yy) => bg[(yy * gx + xx) * 3 + c]
    return (v(x0, y0) * (1 - tx) + v(x1, y0) * tx) * (1 - ty) + (v(x0, y1) * (1 - tx) + v(x1, y1) * tx) * ty
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, d[i + c] * 255 / ambilBg(x, y, c))
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
      if (l >= 200) d[i + 3] = 0
      else {
        if (l > 120) d[i + 3] = Math.round(d[i + 3] * (200 - l) / 80)
        // pertegas tinta agar jelas saat dicetak
        for (let c = 0; c < 3; c++) d[i + c] = Math.round(d[i + c] * 0.6)
      }
    }
  }
}

/**
 * Mengubah kanvas menjadi PNG: latar kertas dibuat transparan (opsional),
 * lalu dipotong rapat ke bagian yang bergambar.
 */
export function rapikanKanvas(src, hapusLatar = true) {
  const w = src.width, h = src.height
  const ctx = src.getContext('2d', { willReadFrequently: true })
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  if (hapusLatar) hapusLatarData(d, w, h)
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 60) {
      const p = i / 4, x = p % w, y = (p - x) / w
      if (x < x0) x0 = x; if (x > x1) x1 = x
      if (y < y0) y0 = y; if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return ''
  ctx.putImageData(img, 0, 0)
  const pad = 6
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad)
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad)
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
  out.getContext('2d').drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}

/** Membaca file foto/scan, memperkecil, dan merapikan menjadi PNG (data URL). */
export function olahFile(file, hapusLatar = true, maks = 700) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const im = new Image()
    im.onload = () => {
      URL.revokeObjectURL(url)
      const s = Math.min(1, maks / Math.max(im.width, im.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s))
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
      const hasil = rapikanKanvas(c, hapusLatar)
      if (!hasil) reject(new Error('Tanda tangan tidak terbaca. Pakai tinta yang lebih gelap, atau matikan "Hapus latar".'))
      else resolve(hasil)
    }
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('File bukan gambar yang bisa dibaca.')) }
    im.src = url
  })
}
