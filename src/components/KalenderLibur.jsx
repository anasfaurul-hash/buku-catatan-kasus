import { useState } from 'react'
import { NAMA_HARI, keteranganLibur, tambahLibur, hapusSatuTanggal } from '../lib/libur'
import { bulanIni, geserBulan, labelBulan, geserHari, today, fmtPendek } from '../lib/util'

const HARI_PENDEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

/**
 * Kalender hari libur (khusus Admin).
 * Ketuk tanggal biasa untuk menjadikannya libur; ketuk tanggal libur untuk membatalkannya.
 * Mode "Rentang": ketuk tanggal awal lalu tanggal akhir.
 */
export default function KalenderLibur({ libur, busy, jalankan }) {
  const [bln, setBln] = useState(bulanIni())
  const [mode, setMode] = useState('satu') // 'satu' | 'rentang'
  const [awal, setAwal] = useState('')
  const [ket, setKet] = useState('')
  const [info, setInfo] = useState('')

  const [y, m] = bln.split('-').map(Number)
  const jumlahHari = new Date(y, m, 0).getDate()
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7 // Senin = kolom pertama
  const sel = [...Array(offset).fill(null), ...Array.from({ length: jumlahHari }, (_, i) => `${bln}-${String(i + 1).padStart(2, '0')}`)]
  while (sel.length % 7) sel.push(null)

  const rentangDi = (t) => libur.tanggal.find((r) => t >= r.mulai && t <= r.sampai)
  const mingguan = (t) => libur.mingguan.includes(new Date(t + 'T00:00').getDay())
  const jmlLiburBulan = sel.filter((t) => t && keteranganLibur(t, libur)).length

  const ketuk = (t) => {
    setInfo('')
    const r = rentangDi(t)
    if (mode === 'rentang') {
      if (!awal) { setAwal(t); setInfo(`Awal: ${fmtPendek(t)}. Ketuk tanggal akhir.`); return }
      const [a, b] = awal <= t ? [awal, t] : [t, awal]
      setAwal('')
      jalankan(() => tambahLibur({ mulai: a, sampai: b, keterangan: ket || 'Libur' }), `Libur ${fmtPendek(a)} – ${fmtPendek(b)} ditambahkan.`)
      return
    }
    if (r) {
      const teks = r.mulai === r.sampai
        ? `Batalkan libur ${fmtPendek(t)} (${r.keterangan || 'Libur'})?`
        : `${fmtPendek(t)} termasuk libur "${r.keterangan || 'Libur'}" (${fmtPendek(r.mulai)} – ${fmtPendek(r.sampai)}). Batalkan libur hanya untuk tanggal ini?`
      if (window.confirm(teks)) jalankan(() => hapusSatuTanggal(r, t, geserHari), `${fmtPendek(t)} tidak lagi libur.`)
      return
    }
    if (mingguan(t)) {
      setInfo(`${fmtPendek(t)} libur rutin hari ${NAMA_HARI[new Date(t + 'T00:00').getDay()]}. Ubah lewat centang "Libur rutin setiap pekan".`)
      return
    }
    jalankan(() => tambahLibur({ mulai: t, sampai: t, keterangan: ket || 'Libur' }), `${fmtPendek(t)} dijadikan libur.`)
  }

  const gaya = (t) => {
    const r = rentangDi(t)
    const rutin = !r && mingguan(t)
    const pilihAwal = t === awal
    return {
      aspectRatio: '1', minHeight: 38, border: 0, borderRadius: 12, cursor: busy ? 'wait' : 'pointer',
      fontSize: 15, fontWeight: t === today() ? 700 : 400, fontFamily: 'inherit',
      color: r ? '#fff' : rutin ? 'var(--bad)' : 'var(--ink)',
      background: pilihAwal ? 'var(--accent)' : r ? 'var(--bad)' : rutin ? 'var(--badbg)' : 'var(--bg)',
      boxShadow: r || pilihAwal ? 'var(--inset)' : 'var(--raise-s)',
      outline: t === today() ? '2px solid var(--accent)' : 'none', outlineOffset: -2,
    }
  }

  return (
    <div style={{ marginBottom: 20 }}>
      <label>Kalender libur</label>
      <div className="chips" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
        {[['satu', 'Ketuk satu hari'], ['rentang', 'Pilih rentang']].map(([v, l]) => (
          <button key={v} type="button" className="chip" aria-pressed={mode === v} onClick={() => { setMode(v); setAwal(''); setInfo('') }}
            style={{ border: 0, cursor: 'pointer', fontFamily: 'inherit', boxShadow: mode === v ? 'var(--inset)' : 'var(--raise-s)', fontWeight: mode === v ? 700 : 400 }}>{l}</button>
        ))}
      </div>
      <input aria-label="Keterangan libur baru" placeholder="Keterangan libur baru (mis. Maulid Nabi) — opsional" value={ket} onChange={(e) => setKet(e.target.value)} style={{ marginBottom: 12 }} />

      <div className="tgl-baris" style={{ alignItems: 'center' }}>
        <button className="circ" type="button" aria-label="Bulan sebelumnya" onClick={() => setBln(geserBulan(bln, -1))}>‹</button>
        <div style={{ flex: 1, textAlign: 'center', fontWeight: 700, textTransform: 'capitalize' }}>{labelBulan(bln)}</div>
        <button className="circ" type="button" aria-label="Bulan berikutnya" onClick={() => setBln(geserBulan(bln, 1))}>›</button>
      </div>

      <div role="grid" aria-label={`Kalender ${labelBulan(bln)}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginTop: 12 }}>
        {HARI_PENDEK.map((h, i) => (
          <div key={h} style={{ textAlign: 'center', fontSize: 13, color: i === 6 ? 'var(--bad)' : 'var(--muted)', fontWeight: 600 }}>{h}</div>
        ))}
        {sel.map((t, i) => t ? (
          <button key={t} type="button" disabled={busy} onClick={() => ketuk(t)} style={gaya(t)}
            title={keteranganLibur(t, libur) || 'Hari belajar'} aria-label={`${fmtPendek(t)}${keteranganLibur(t, libur) ? ', ' + keteranganLibur(t, libur) : ''}`}>
            {Number(t.slice(8))}
          </button>
        ) : <div key={'k' + i} />)}
      </div>

      <div className="hint" style={{ marginTop: 10, display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <span><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 4, background: 'var(--bad)', verticalAlign: 'middle' }} /> Tanggal libur</span>
        <span><span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 4, background: 'var(--badbg)', border: '1px solid var(--bad)', verticalAlign: 'middle' }} /> Libur rutin pekanan</span>
        <span>{jmlLiburBulan} hari libur · {jumlahHari - jmlLiburBulan} hari dihitung bulan ini</span>
      </div>
      <p className="hint" style={{ marginTop: 6 }}>
        {mode === 'satu' ? 'Ketuk tanggal untuk menjadikannya libur; ketuk tanggal merah untuk membatalkan.' : 'Ketuk tanggal awal, lalu tanggal akhir libur.'}
      </p>
      {info && <div role="status" className="hint">{info}</div>}
    </div>
  )
}
