import { useState } from 'react'
import { useLibur, NAMA_HARI, simpanMingguan, tambahLibur, hapusLibur } from '../lib/libur'
import { fmtPendek } from '../lib/util'
import KalenderLibur from './KalenderLibur'

const URUT_HARI = [1, 2, 3, 4, 5, 6, 0] // Senin..Minggu

/** Pengaturan hari libur (khusus Admin) untuk rekap Setoran Mufrodat dan Kehadiran Khulasoh / Waqiah. */
export default function PengaturanLibur() {
  const libur = useLibur()
  const [f, setF] = useState({ mulai: '', sampai: '', keterangan: '' })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const jalankan = async (fn, ok) => {
    setBusy(true); setMsg('')
    try { await fn(); setMsg(ok) } catch (e) {
      setMsg(/hari_libur|pengaturan|schema cache/i.test(e.message)
        ? 'Tabel hari libur belum ada. Jalankan sql/14-hari-libur.sql sekali di Supabase SQL Editor.'
        : 'Gagal menyimpan: ' + e.message)
    }
    setBusy(false)
  }

  const ubahHari = (h) => {
    const baru = libur.mingguan.includes(h) ? libur.mingguan.filter((x) => x !== h) : [...libur.mingguan, h]
    jalankan(() => simpanMingguan(baru), 'Hari libur mingguan tersimpan.')
  }

  const tambah = () => {
    if (!f.mulai) { setMsg('Isi tanggal mulai libur.'); return }
    if (f.sampai && f.sampai < f.mulai) { setMsg('Tanggal selesai tidak boleh sebelum tanggal mulai.'); return }
    jalankan(async () => { await tambahLibur(f); setF({ mulai: '', sampai: '', keterangan: '' }) }, 'Hari libur ditambahkan.')
  }

  const label = (r) => (r.sampai && r.sampai !== r.mulai ? `${fmtPendek(r.mulai)} – ${fmtPendek(r.sampai)}` : fmtPendek(r.mulai))

  return (
    <section className="sheet">
      <h2>Hari libur</h2>
      <p className="hint">
        Hari libur tidak dihitung di rekap Setoran Vocab / Mufrodat dan Kehadiran Khulasoh / Waqiah (termasuk persentase, cetak, dan Excel).
        Catatan yang terlanjur dibuat pada hari libur tetap tersimpan.
      </p>
      {libur.siap && libur.belumAda && (
        <p role="alert" style={{ color: 'var(--bad)' }}>
          Tabel hari libur belum ada. Jalankan <b>sql/14-hari-libur.sql</b> sekali di Supabase SQL Editor. Sementara ini hanya hari Minggu yang dianggap libur.
        </p>
      )}

      <label>Libur rutin setiap pekan</label>
      <div className="chips" style={{ flexWrap: 'wrap', marginBottom: 16 }}>
        {URUT_HARI.map((h) => (
          <label key={h} className="chip" style={{ cursor: 'pointer', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" disabled={busy} checked={libur.mingguan.includes(h)} onChange={() => ubahHari(h)} style={{ width: 'auto', margin: 0 }} />
            {NAMA_HARI[h]}
          </label>
        ))}
      </div>

      <KalenderLibur libur={libur} busy={busy} jalankan={jalankan} />

      <label>Atau tambah lewat isian tanggal</label>
      <div className="row">
        <div><label htmlFor="lMulai">Dari tanggal</label><input id="lMulai" type="date" value={f.mulai} onChange={(e) => setF({ ...f, mulai: e.target.value })} /></div>
        <div><label htmlFor="lSampai">Sampai tanggal (opsional)</label><input id="lSampai" type="date" value={f.sampai} min={f.mulai || undefined} onChange={(e) => setF({ ...f, sampai: e.target.value })} /></div>
        <div><label htmlFor="lKet">Keterangan</label><input id="lKet" placeholder="mis. Libur semester, Maulid Nabi" value={f.keterangan} onChange={(e) => setF({ ...f, keterangan: e.target.value })} /></div>
      </div>
      <button className="btn" type="button" disabled={busy} onClick={tambah}>Tambah hari libur</button>
      <div role="status" className="hint" style={{ marginTop: 8 }}>{msg}</div>

      {libur.tanggal.length > 0 ? (
        <div style={{ overflowX: 'auto', marginTop: 12 }}>
          <table>
            <thead><tr><th>Tanggal</th><th>Keterangan</th><th></th></tr></thead>
            <tbody>
              {[...libur.tanggal].sort((a, b) => b.mulai.localeCompare(a.mulai)).map((r) => (
                <tr key={r.id}>
                  <td>{label(r)}</td>
                  <td>{r.keterangan || '-'}</td>
                  <td><button className="btn ghost" type="button" disabled={busy}
                    onClick={() => { if (window.confirm(`Hapus libur ${label(r)}?`)) jalankan(() => hapusLibur(r.id), 'Hari libur dihapus.') }}>Hapus</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="hint" style={{ marginTop: 12 }}>Belum ada tanggal libur khusus.</p>}
    </section>
  )
}
