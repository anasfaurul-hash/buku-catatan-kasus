import { useMemo, useState } from 'react'
import { fmt, urutKelas, bulanIni, geserBulan, labelBulan } from '../lib/util'
import { Kop, TandaTangan } from './Kop'
import { SEKOLAH } from '../config/sekolah'

const TINGKAT = [['Berat', 'var(--bad)'], ['Sedang', 'var(--warn)'], ['Ringan', 'var(--ok)']]

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return rows.map(([label, v, warna]) => (
    <div className="rb" key={label}>
      <span>{label}</span>
      <div className="track">
        <div className="fill" style={{ width: v ? `${Math.max(4, (v / max) * 100)}%` : 0, ...(warna ? { background: warna } : {}) }} />
      </div>
      <b>{v}</b>
    </div>
  ))
}

export default function RekapView({ kasus, me, user, bulan, setBulan }) {
  const [kf, setKf] = useState('')
  const [busy, setBusy] = useState(false)

  const bulanList = useMemo(() => {
    const s = new Set([bulan, bulanIni()])
    for (let i = 1; i <= 11; i++) s.add(geserBulan(bulanIni(), -i))
    kasus.forEach((k) => s.add(k.tgl.slice(0, 7)))
    return [...s].sort().reverse()
  }, [kasus, bulan])
  const kelasList = useMemo(() => [...new Set(kasus.map((k) => k.kelas).filter(Boolean))].sort(urutKelas), [kasus])

  const daftar = useMemo(
    () => kasus.filter((k) => k.tgl.slice(0, 7) === bulan && (!kf || k.kelas === kf)).sort((a, b) => a.tgl.localeCompare(b.tgl)),
    [kasus, bulan, kf]
  )
  const lalu = kasus.filter((k) => k.tgl.slice(0, 7) === geserBulan(bulan, -1) && (!kf || k.kelas === kf)).length

  const hitung = (fn) => {
    const m = new Map()
    daftar.forEach((k) => { const key = fn(k); m.set(key, (m.get(key) || 0) + 1) })
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }
  const perJenis = hitung((k) => k.jenis)
  const perKelas = hitung((k) => k.kelas || '(tanpa kelas)')
  const perSiswa = hitung((k) => `${k.nama}${k.kelas ? ` (${k.kelas})` : ''}`).slice(0, 5)
  const perLv = TINGKAT.map(([t, c]) => [t, daftar.filter((k) => k.lv === t).length, c])
  const selesai = daftar.filter((k) => k.selesai).length
  const berat = perLv[0][1]
  const persen = daftar.length ? Math.round((selesai / daftar.length) * 100) : 0
  const selisih = daftar.length - lalu
  const oleh = (k) => (k.user_id === user.id ? me.nama || 'Saya' : k.guru?.nama || k.guru?.email || '')

  const ringkasan = daftar.length
    ? `Pada ${labelBulan(bulan)} tercatat ${daftar.length} kasus di ${perKelas.length} kelas, ${berat} di antaranya tingkat berat. ` +
      `Sebanyak ${selesai} kasus (${persen}%) sudah selesai dan ${daftar.length - selesai} belum selesai. ` +
      `Dibanding bulan sebelumnya (${lalu} kasus), jumlahnya ${selisih > 0 ? `naik ${selisih}` : selisih < 0 ? `turun ${-selisih}` : 'tidak berubah'}.`
    : ''

  function imprimir() {
    document.body.classList.remove('cetak-dokumen')
    window.print()
  }

  async function unduh() {
    setBusy(true)
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()
      const ringkas = [
        ['Rekap Catatan Kasus', labelBulan(bulan)], [kf ? `Kelas ${kf}` : 'Semua kelas'], [],
        ['Total kasus', daftar.length], ['Selesai', selesai], ['Belum selesai', daftar.length - selesai], [],
        ['Menurut tingkat'], ...perLv.map(([t, n]) => [t, n]), [],
        ['Menurut jenis kasus'], ...perJenis, [],
        ['Menurut kelas'], ...perKelas,
      ]
      const s1 = XLSX.utils.aoa_to_sheet(ringkas)
      s1['!cols'] = [{ wch: 34 }, { wch: 18 }]
      const s2 = XLSX.utils.aoa_to_sheet([
        ['Tanggal', 'Kelas', 'Nama siswa', 'Jenis kasus', 'Tingkat', 'Status', 'Kronologi', 'Tindak lanjut', 'Dicatat oleh'],
        ...daftar.map((k) => [k.tgl, k.kelas || '', k.nama, k.jenis, k.lv, k.selesai ? 'Selesai' : 'Belum selesai', k.deskripsi || '', k.tindak_lanjut || '', oleh(k)]),
      ])
      s2['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 28 }, { wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 50 }, { wch: 36 }, { wch: 26 }]
      XLSX.utils.book_append_sheet(wb, s1, 'Ringkasan')
      XLSX.utils.book_append_sheet(wb, s2, 'Daftar Kasus')
      XLSX.writeFile(wb, `rekap-kasus-${bulan}${kf ? '-' + kf : ''}.xlsx`)
    } finally { setBusy(false) }
  }

  return (
    <>
      <section className="sheet noprint">
        <h2>Rekap bulanan</h2>
        <div className="row">
          <div>
            <label htmlFor="rBulan">Bulan</label>
            <select id="rBulan" value={bulan} onChange={(e) => setBulan(e.target.value)}>
              {bulanList.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
            </select>
          </div>
          {kelasList.length > 1 && (
            <div>
              <label htmlFor="rKelas">Kelas</label>
              <select id="rKelas" value={kf} onChange={(e) => setKf(e.target.value)}>
                <option value="">Semua kelas</option>
                {kelasList.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16 }}>
          <button className="btn ghost" type="button" onClick={imprimir}>Cetak / simpan PDF</button>
          <button className="btn ghost" type="button" disabled={busy || !daftar.length} onClick={unduh}>Unduh Excel</button>
        </div>
      </section>

      <div className="printonly">
        <Kop />
        <h2 className="dok-judul">Rekap Catatan Kasus — {labelBulan(bulan)}{kf ? ` — Kelas ${kf}` : ''}</h2>
        <p>Dicetak oleh {me.nama || user.email} pada {fmt(new Date().toISOString().slice(0, 10))}</p>
      </div>

      {!daftar.length ? (
        <div className="empty" style={{ marginTop: 26 }}>Tidak ada catatan kasus pada {labelBulan(bulan)}{kf ? ` untuk kelas ${kf}` : ''}.</div>
      ) : (
        <>
          <p style={{ marginTop: 22 }}>{ringkasan}</p>
          <div className="rstats">
            <div className="stat hl"><b>{daftar.length}</b><span>total kasus</span></div>
            <div className="stat"><b>{selesai}</b><span>selesai ({persen}%)</span></div>
            <div className="stat"><b>{daftar.length - selesai}</b><span>belum selesai</span></div>
            <div className="stat"><b>{berat}</b><span>tingkat berat</span></div>
          </div>

          <div className="grid2">
            <section className="sheet"><h2>Menurut tingkat</h2><Bars rows={perLv} /></section>
            <section className="sheet"><h2>Menurut jenis kasus</h2><Bars rows={perJenis} /></section>
            <section className="sheet"><h2>Menurut kelas</h2><Bars rows={perKelas} /></section>
            <section className="sheet"><h2>Siswa dengan kasus terbanyak</h2><Bars rows={perSiswa} /></section>
          </div>

          <section className="sheet" style={{ marginTop: 26 }}>
            <h2>Daftar kasus</h2>
            <div className="tw">
              <table>
                <thead>
                  <tr><th>Tanggal</th><th>Kelas</th><th>Nama</th><th>Jenis</th><th>Tingkat</th><th>Status</th><th>Tindak lanjut</th><th>Dicatat oleh</th></tr>
                </thead>
                <tbody>
                  {daftar.map((k) => (
                    <tr key={k.id}>
                      <td>{k.tgl}</td><td>{k.kelas || '-'}</td><td>{k.nama}</td><td>{k.jenis}</td>
                      <td><span className={'tag ' + k.lv}>{k.lv}</span></td>
                      <td>{k.selesai ? 'Selesai' : 'Belum'}</td><td>{k.tindak_lanjut || '-'}</td><td>{oleh(k) || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <div className="printonly">
        <TandaTangan kolom={[{ jabatan: 'Wali Kelas / Guru BK' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
    </>
  )
}
