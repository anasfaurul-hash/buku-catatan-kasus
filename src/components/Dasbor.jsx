import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import { fmt, bulanIni, geserBulan, labelBulan, rentangBulan } from '../lib/util'

export default function Dasbor({ kasus, siswa, kelas, me, buka, izin, setBulanRekap, tahunAktif }) {
  const bln = bulanIni()
  const [r, setR] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    const { awal, akhir } = rentangBulan(bln)
    sb.rpc('ringkasan_dasbor', { p_awal: awal, p_akhir: akhir }).then(({ data, error }) => {
      if (error) setErr('Ringkasan setoran dan kehadiran belum tersedia. Jalankan sql/9-mufrodat-kehadiran.sql di Supabase.')
      else { setR(data); setErr('') }
    })
  }, [bln])

  const kasusBulan = kasus.filter((k) => k.tgl.startsWith(bln))
  const belum = kasusBulan.filter((k) => !k.selesai).length
  const persen = r && r.amalan_total ? Math.round((r.amalan_hadir / r.amalan_total) * 100) + '%' : '-'

  const sekarang = new Date()
  const akhirBulan = new Date(sekarang.getFullYear(), sekarang.getMonth() + 1, 0).getDate()
  const pengingat = sekarang.getDate() >= akhirBulan - 2
    ? { bulan: bln, teks: `Akhir bulan sudah dekat. Lihat rekap ${labelBulan(bln)}.` }
    : sekarang.getDate() <= 3
      ? { bulan: geserBulan(bln, -1), teks: `Rekap ${labelBulan(geserBulan(bln, -1))} sudah bisa dilihat.` }
      : null

  const lihatSaja = me.peran === 'sekpim'
  const pintas = lihatSaja ? [] : [['kasus', 'Catat kasus'], ['mufrodat', 'Input setoran vocab / mufrodat'], ['khulasoh', 'Input kehadiran Khulasoh/Waqiah']].filter(([id]) => izin(id))

  return (
    <>
      <p style={{ marginTop: 0 }}>Selamat datang, <b>{me.nama || 'Bapak/Ibu guru'}</b>. Ringkasan bulan {labelBulan(bln)}{tahunAktif ? ` · Tahun pelajaran ${tahunAktif}` : ''}:</p>

      {pengingat && (
        <div className="acct" role="status" style={{ marginBottom: 20 }}>
          <span>{pengingat.teks}</span>
          <button className="btn ghost" type="button" onClick={() => { setBulanRekap(pengingat.bulan); buka('kasus', 'rekap') }}>Buka rekap</button>
        </div>
      )}

      <div className="rstats">
        <div className="stat hl"><b>{kasusBulan.length}</b><span>kasus bulan ini</span></div>
        <div className="stat"><b>{belum}</b><span>kasus belum selesai</span></div>
        <div className="stat"><b>{r && r.mufrodat_setor != null ? r.mufrodat_setor : '-'}</b><span>setor mufrodat (dari {r ? r.mufrodat_setoran : '-'} tercatat)</span></div>
        <div className="stat"><b>{persen}</b><span>kehadiran Khulasoh/Waqiah</span></div>
        <div className="stat"><b>{siswa.length}</b><span>siswa</span></div>
        <div className="stat"><b>{kelas.length}</b><span>kelas</span></div>
      </div>
      {err && <p className="hint">{err}</p>}

      {pintas.length > 0 && (
        <section className="sheet">
          <h2>Pintasan</h2>
          <div className="acts" style={{ flexWrap: 'wrap' }}>
            {pintas.map(([id, l]) => <button key={id} className="btn ghost" type="button" onClick={() => buka(id, 'catatan')}>{l}</button>)}
          </div>
        </section>
      )}

      {!lihatSaja && (
      <section className="sheet" style={{ marginTop: 26 }}>
        <h2>Catatan kasus terbaru</h2>
        {!kasus.length && <p className="hint">Belum ada catatan kasus.</p>}
        {kasus.slice(0, 5).map((k) => (
          <div className="gitem" key={k.id}>
            <div className="top"><strong>{k.nama}</strong><span className={'tag ' + k.lv}>{k.lv}</span></div>
            <div className="meta">{fmt(k.tgl)}{k.kelas ? ` · Kelas ${k.kelas}` : ''} · {k.jenis}</div>
          </div>
        ))}
        {kasus.length > 5 && <button className="btn ghost" type="button" style={{ marginTop: 14 }} onClick={() => buka('kasus', 'catatan')}>Lihat semua catatan</button>}
      </section>
      )}
    </>
  )
}
