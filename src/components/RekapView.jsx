import { useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { fmt, urutKelas, bulanIni, geserBulan, labelBulan, labelPeriode, kunciPeriode, jenisUtama } from '../lib/util'
import { Kop, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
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

export default function RekapView({ kasus, kelas = [], me, user, bulan, setBulan }) {
  // BK, Sekpim, dan Admin melihat semua kelas: rekap per kelas lalu per siswa di kelas yang dipilih
  const modeKelas = ['bk', 'sekpim', 'admin'].includes(me.peran)
  const [kf, setKf] = useState('')
  const [wali, setWali] = useState('')
  useEffect(() => {
    if (!modeKelas || !kf) { setWali(''); return undefined }
    let batal = false
    sb.from('guru').select('nama').eq('kelas_wali', kf).limit(1).then(({ data }) => { if (!batal) setWali(data?.[0]?.nama || '') })
    return () => { batal = true }
  }, [modeKelas, kf])
  const [sf, setSf] = useState('')
  const [busy, setBusy] = useState(false)
  // Periode: satu bulan atau beberapa bulan (dari..sampai)
  const [mode, setMode] = useState('bulan')
  const [dari, setDari] = useState(geserBulan(bulan, -2))
  const [bA, bB] = mode === 'rentang' ? (dari <= bulan ? [dari, bulan] : [bulan, dari]) : [bulan, bulan]
  const jmlBulan = (() => { const [y1, m1] = bA.split('-').map(Number); const [y2, m2] = bB.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1) + 1 })()
  const dalam = (tgl) => { const b = tgl.slice(0, 7); return b >= bA && b <= bB }
  const laluA = geserBulan(bA, -jmlBulan), laluB = geserBulan(bA, -1)
  const dalamLalu = (tgl) => { const b = tgl.slice(0, 7); return b >= laluA && b <= laluB }
  const periode = labelPeriode(bA, bB)
  const periodeLalu = jmlBulan > 1 ? 'periode sebelumnya' : 'bulan sebelumnya'

  const bulanList = useMemo(() => {
    const s = new Set([bulan, dari, bulanIni()])
    for (let i = 1; i <= 23; i++) s.add(geserBulan(bulanIni(), -i))
    kasus.forEach((k) => s.add(k.tgl.slice(0, 7)))
    return [...s].sort().reverse()
  }, [kasus, bulan, dari])
  const kelasList = useMemo(
    () => [...new Set([...(modeKelas ? kelas.map((k) => k.nama) : []), ...kasus.map((k) => k.kelas).filter(Boolean)])].sort(urutKelas),
    [kasus, kelas, modeKelas]
  )

  const kunciSiswa = (k) => `${k.kelas || ''}|${k.nama}`
  const bulanKasus = useMemo(() => kasus.filter((k) => dalam(k.tgl) && (!kf || k.kelas === kf)), [kasus, bA, bB, kf])
  const siswaList = useMemo(() => {
    const m = new Map()
    bulanKasus.forEach((k) => m.set(kunciSiswa(k), { key: kunciSiswa(k), nama: k.nama, kelas: k.kelas || '' }))
    return [...m.values()].sort((a, b) => urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id'))
  }, [bulanKasus])
  const siswaPilih = siswaList.find((x) => x.key === sf) || null
  const daftar = useMemo(
    () => bulanKasus.filter((k) => !siswaPilih || kunciSiswa(k) === siswaPilih.key).sort((a, b) => a.tgl.localeCompare(b.tgl)),
    [bulanKasus, siswaPilih]
  )
  const lalu = kasus.filter((k) => dalamLalu(k.tgl) && (!kf || k.kelas === kf)
    && (!siswaPilih || kunciSiswa(k) === siswaPilih.key)).length
  const barisSiswa = useMemo(() => {
    const m = new Map()
    bulanKasus.forEach((k) => {
      const key = kunciSiswa(k)
      if (!m.has(key)) m.set(key, { key, nama: k.nama, kelas: k.kelas || '', n: 0, Ringan: 0, Sedang: 0, Berat: 0, belum: 0 })
      const a = m.get(key)
      a.n++; a[k.lv]++
      if (!k.selesai) a.belum++
    })
    return [...m.values()].sort((a, b) => b.n - a.n || urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id'))
  }, [bulanKasus])

  const hitung = (fn) => {
    const m = new Map()
    daftar.forEach((k) => { const key = fn(k); m.set(key, (m.get(key) || 0) + 1) })
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }
  const perJenis = hitung((k) => jenisUtama(k.jenis))
  const barisKelas = useMemo(() => {
    const m = new Map()
    const ambil = (nama) => {
      if (!m.has(nama)) m.set(nama, { nama, n: 0, Ringan: 0, Sedang: 0, Berat: 0, belum: 0 })
      return m.get(nama)
    }
    if (modeKelas) kelas.forEach((k) => ambil(k.nama))
    bulanKasus.forEach((k) => {
      const a = ambil(k.kelas || '(tanpa kelas)')
      a.n++; a[k.lv]++
      if (!k.selesai) a.belum++
    })
    return [...m.values()].sort((a, b) => urutKelas(a.nama, b.nama))
  }, [bulanKasus, kelas, modeKelas])
  const perKelas = hitung((k) => k.kelas || '(tanpa kelas)')
  const perLv = TINGKAT.map(([t, c]) => [t, daftar.filter((k) => k.lv === t).length, c])
  const selesai = daftar.filter((k) => k.selesai).length
  const berat = perLv[0][1]
  const persen = daftar.length ? Math.round((selesai / daftar.length) * 100) : 0
  const selisih = daftar.length - lalu
  const oleh = (k) => (k.user_id === user.id ? me.nama || 'Saya' : k.guru?.nama || k.guru?.email || '')

  const ringkasanUmum = daftar.length
    ? `Pada ${periode} tercatat ${daftar.length} kasus di ${perKelas.length} kelas, ${berat} di antaranya tingkat berat. ` +
      `Sebanyak ${selesai} kasus (${persen}%) sudah selesai dan ${daftar.length - selesai} belum selesai. ` +
      `Dibanding ${periodeLalu} (${lalu} kasus), jumlahnya ${selisih > 0 ? `naik ${selisih}` : selisih < 0 ? `turun ${-selisih}` : 'tidak berubah'}.`
    : ''
  const ringkasan = siswaPilih && daftar.length
    ? `${siswaPilih.nama}${siswaPilih.kelas ? ` (kelas ${siswaPilih.kelas})` : ''} tercatat ${daftar.length} kasus pada ${periode}, ${berat} di antaranya tingkat berat. ` +
      `Sebanyak ${selesai} kasus (${persen}%) sudah selesai dan ${daftar.length - selesai} belum selesai. ${jmlBulan > 1 ? 'Periode' : 'Bulan'} sebelumnya: ${lalu} kasus.`
    : ringkasanUmum

  function imprimir() {
    cetakHalaman('rekap-kasus')
  }

  async function unduh() {
    setBusy(true)
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()
      const ringkas = [
        ['Rekap Catatan Kasus', periode], [kf ? `Kelas ${kf}` : 'Semua kelas'], [siswaPilih ? `Siswa: ${siswaPilih.nama}` : 'Semua siswa'], [],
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
      if (modeKelas && !kf) {
        const sk = XLSX.utils.aoa_to_sheet([
          ['Kelas', 'Jumlah kasus', 'Ringan', 'Sedang', 'Berat', 'Belum selesai'],
          ...barisKelas.map((a) => [a.nama, a.n, a.Ringan, a.Sedang, a.Berat, a.belum]),
        ])
        sk['!cols'] = [{ wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }]
        XLSX.utils.book_append_sheet(wb, sk, 'Per Kelas')
      }
      if (!siswaPilih) {
        const s3 = XLSX.utils.aoa_to_sheet([
          ['Kelas', 'Nama siswa', 'Jumlah kasus', 'Ringan', 'Sedang', 'Berat', 'Belum selesai'],
          ...barisSiswa.map((a) => [a.kelas, a.nama, a.n, a.Ringan, a.Sedang, a.Berat, a.belum]),
        ])
        s3['!cols'] = [{ wch: 8 }, { wch: 32 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }]
        XLSX.utils.book_append_sheet(wb, s3, 'Per Siswa')
      }
      XLSX.utils.book_append_sheet(wb, s2, 'Daftar Kasus')
      XLSX.writeFile(wb, `rekap-kasus-${kunciPeriode(bA, bB)}${kf ? '-' + kf : ''}${siswaPilih ? '-' + siswaPilih.nama.replace(/\s+/g, '_') : ''}.xlsx`)
    } finally { setBusy(false) }
  }

  return (
    <>
      <section className="sheet noprint">
        <h2>Rekap catatan kasus</h2>
        <div className="row">
          <div>
            <label htmlFor="rMode">Periode</label>
            <select id="rMode" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="bulan">Per bulan</option><option value="rentang">Beberapa bulan</option>
            </select>
          </div>
          {mode === 'rentang' && (
            <div>
              <label htmlFor="rDari">Dari bulan</label>
              <select id="rDari" value={dari} onChange={(e) => setDari(e.target.value)}>
                {bulanList.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="rBulan">{mode === 'rentang' ? 'Sampai bulan' : 'Bulan'}</label>
            <select id="rBulan" value={bulan} onChange={(e) => setBulan(e.target.value)}>
              {bulanList.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
            </select>
          </div>
          {(kelasList.length > 1 || modeKelas) && (
            <div>
              <label htmlFor="rKelas">Kelas</label>
              <select id="rKelas" value={kf} onChange={(e) => setKf(e.target.value)}>
                <option value="">Semua kelas</option>
                {kelasList.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="rSiswa">Siswa</label>
            <select id="rSiswa" value={siswaPilih ? siswaPilih.key : ''} onChange={(e) => setSf(e.target.value)}>
              <option value="">Semua siswa</option>
              {siswaList.map((x) => <option key={x.key} value={x.key}>{x.nama}{x.kelas ? ` (${x.kelas})` : ''}</option>)}
            </select>
          </div>
        </div>
        {me.peran !== 'sekpim' && (
          <div className="acts" style={{ marginTop: 16 }}>
            <button className="btn ghost" type="button" onClick={imprimir}>Cetak / simpan PDF</button>
            <PilihanTtd />
            <button className="btn ghost" type="button" disabled={busy || !daftar.length} onClick={unduh}>Unduh Excel</button>
          </div>
        )}
      </section>

      <div className="printonly">
        <Kop />
        <h2 className="dok-judul">Rekap Catatan Kasus — {periode}{kf ? ` — Kelas ${kf}` : ''}{siswaPilih ? ` — ${siswaPilih.nama}${siswaPilih.kelas ? ` (${siswaPilih.kelas})` : ''}` : ''}</h2>
        {kf && wali && <p style={{ textAlign: 'center', margin: '0 0 8px' }}>Wali kelas: {wali}</p>}
        <p>Dicetak oleh {me.nama || user.email} pada {fmt(new Date().toISOString().slice(0, 10))}</p>
      </div>

      {!daftar.length ? (
        <>
          {modeKelas && kf && (
            <button className="btn ghost noprint" type="button" style={{ marginTop: 18 }} onClick={() => setKf('')}>← Semua kelas</button>
          )}
          <div className="empty" style={{ marginTop: 26 }}>Tidak ada catatan kasus pada {periode}{kf ? ` untuk kelas ${kf}` : ''}.</div>
        </>
      ) : (
        <>
          {modeKelas && kf && !siswaPilih && (
            <button className="btn ghost noprint" type="button" style={{ marginTop: 18 }} onClick={() => setKf('')}>← Semua kelas</button>
          )}
          {modeKelas && kf && <p style={{ margin: '14px 0 0', fontWeight: 700 }}>Kelas {kf}{wali ? ` · Wali kelas: ${wali}` : ''}</p>}
          {siswaPilih && (
            <button className="btn ghost noprint" type="button" style={{ marginTop: 18 }} onClick={() => setSf('')}>← Semua siswa</button>
          )}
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
            {!siswaPilih && !kf && <section className="sheet"><h2>Menurut kelas</h2><Bars rows={perKelas} /></section>}
          </div>

          {modeKelas && !kf && !siswaPilih && (
            <section className="sheet" style={{ marginTop: 26 }}>
              <h2>Rekap per kelas</h2>
              <div className="tw">
                <table>
                  <thead>
                    <tr><th>No</th><th>Kelas</th><th>Jumlah kasus</th><th>Ringan</th><th>Sedang</th><th>Berat</th><th>Belum selesai</th><th className="noprint">Aksi</th></tr>
                  </thead>
                  <tbody>
                    {barisKelas.map((a, i) => (
                      <tr key={a.nama}>
                        <td>{i + 1}</td><td><b>{a.nama}</b></td><td><b>{a.n}</b></td><td>{a.Ringan}</td><td>{a.Sedang}</td><td>{a.Berat}</td><td>{a.belum}</td>
                        <td className="noprint">
                          <button className="btn ghost" type="button" onClick={() => { setKf(a.nama); setSf(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Lihat</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hint noprint" style={{ marginTop: 12 }}>Klik Lihat, atau pilih kelas di bagian atas, untuk melihat rekap per siswa pada kelas itu.</p>
            </section>
          )}

          {!siswaPilih && (!modeKelas || kf) && (
            <section className="sheet" style={{ marginTop: 26 }}>
              <h2>Rekap per siswa</h2>
              <div className="tw">
                <table>
                  <thead>
                    <tr><th>No</th><th>Kelas</th><th>Nama</th><th>Jumlah</th><th>Ringan</th><th>Sedang</th><th>Berat</th><th>Belum selesai</th><th className="noprint">Aksi</th></tr>
                  </thead>
                  <tbody>
                    {barisSiswa.map((a, i) => (
                      <tr key={a.key}>
                        <td>{i + 1}</td><td>{a.kelas || '-'}</td><td>{a.nama}</td><td><b>{a.n}</b></td>
                        <td>{a.Ringan}</td><td>{a.Sedang}</td><td>{a.Berat}</td><td>{a.belum}</td>
                        <td className="noprint">
                          <button className="btn ghost" type="button" onClick={() => { setSf(a.key); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Lihat</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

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
        <TandaTangan kelas={kf || (me.peran === 'wali_kelas' ? me.kelas_wali : '')} kolom={[{ jabatan: 'Wali Kelas / Guru BK' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
    </>
  )
}
