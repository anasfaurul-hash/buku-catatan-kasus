import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, bulanIni, labelBulan, daftarBulan, rentangBulan, kelasBoleh, urutKelas, byNama } from '../lib/util'
import { ambilSemua } from '../lib/data'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { SEKOLAH } from '../config/sekolah'

const PILIHAN = [['Setor', 'Setor'], ['Belum setor', 'Belum']]

function Input({ siswa, kelas, me }) {
  const boleh = kelasBoleh(kelas, me)
  const [tgl, setTgl] = useState(today())
  const [kl, setKl] = useState('')
  const [isi, setIsi] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setIsi({}); return }
    const { data, error } = await sb.from('setoran_mufrodat').select('id,nama,status').eq('tgl', tgl).eq('kelas', kelasAktif)
    if (error) { setMsg('Gagal memuat: ' + error.message); return }
    const m = {}
    data.forEach((d) => { m[d.nama] = { id: d.id, status: d.status } })
    setIsi(m)
  }, [tgl, kelasAktif])
  useEffect(() => { muat() }, [muat])

  const pilih = (nama, status) => setIsi((p) => ({ ...p, [nama]: { ...p[nama], status: p[nama]?.status === status ? '' : status } }))
  const semua = (status) => setIsi((p) => Object.fromEntries(murid.map((s) => [s.nama, { ...p[s.nama], status }])))

  async function simpan() {
    const rows = []
    const hapus = []
    murid.forEach((s) => {
      const d = isi[s.nama]
      if (!d) return
      if (!d.status) { if (d.id) hapus.push(d.id); return }
      rows.push({ tgl, kelas: kelasAktif, nama: s.nama, nis: s.nis || null, status: d.status })
    })
    if (!rows.length && !hapus.length) { setMsg('Belum ada siswa yang ditandai.'); return }
    setBusy(true); setMsg('')
    try {
      if (rows.length) {
        const { error } = await sb.from('setoran_mufrodat').upsert(rows, { onConflict: 'tgl,kelas,nama' })
        if (error) throw error
      }
      if (hapus.length) {
        const { error } = await sb.from('setoran_mufrodat').delete().in('id', hapus)
        if (error) throw error
      }
      setMsg(`Tersimpan: ${rows.filter((r) => r.status === 'Setor').length} setor, ${rows.filter((r) => r.status !== 'Setor').length} belum setor.`)
      await muat()
    } catch (e) { setMsg('Gagal menyimpan: ' + e.message) }
    setBusy(false)
  }

  const hitung = (st) => murid.filter((s) => isi[s.nama]?.status === st).length

  return (
    <section className="sheet">
      <h2>Setoran Vocab / Mufrodat</h2>
      {!boleh.length ? (
        <p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p>
      ) : (
        <>
          <div className="row">
            <div><label htmlFor="mTgl">Tanggal</label><input id="mTgl" type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} /></div>
            <div>
              <label htmlFor="mKelas">Kelas</label>
              <select id="mKelas" value={kelasAktif} disabled={boleh.length === 1} onChange={(e) => setKl(e.target.value)}>
                {boleh.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
          </div>
          <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
            <button className="btn ghost" type="button" onClick={() => semua('Setor')}>Tandai semua setor</button>
            <button className="btn ghost" type="button" onClick={() => semua('Belum setor')}>Tandai semua belum setor</button>
          </div>
          <p className="hint" style={{ marginTop: 14 }}>
            Setor {hitung('Setor')} · Belum setor {hitung('Belum setor')} · dari {murid.length} siswa
          </p>
          {!murid.length && <div className="empty">Belum ada siswa di kelas {kelasAktif}.</div>}
          {murid.map((s) => (
            <div className="gitem" key={s.id}>
              <strong>{s.nama}</strong>
              <div className="pills" role="group" aria-label={`Setoran ${s.nama}`}>
                {PILIHAN.map(([nilai, kelasCss]) => (
                  <button key={nilai} type="button" className={'pill ' + kelasCss} aria-pressed={isi[s.nama]?.status === nilai} onClick={() => pilih(s.nama, nilai)}>{nilai}</button>
                ))}
              </div>
            </div>
          ))}
          <button className="btn" type="button" disabled={busy || !murid.length} onClick={simpan}>Simpan setoran</button>
          {msg && <div role="status" className="hint" style={{ marginTop: 10 }}>{msg}</div>}
        </>
      )}
    </section>
  )
}

function Rekap({ siswa, kelas, me }) {
  const boleh = kelasBoleh(kelas, me)
  const [bulan, setBulan] = useState(bulanIni())
  const [kl, setKl] = useState('')
  const [rows, setRows] = useState([])
  const [err, setErr] = useState('')
  const kelasAktif = me.peran === 'wali_kelas' ? boleh[0] || '' : kl

  useEffect(() => {
    let batal = false
    ;(async () => {
      try {
        const { awal, akhir } = rentangBulan(bulan)
        const data = await ambilSemua(() => {
          let q = sb.from('setoran_mufrodat').select('*').gte('tgl', awal).lt('tgl', akhir)
          if (kelasAktif) q = q.eq('kelas', kelasAktif)
          return q.order('tgl').order('id')
        })
        if (!batal) { setRows(data); setErr('') }
      } catch (e) { if (!batal) setErr('Gagal memuat rekap: ' + e.message) }
    })()
    return () => { batal = true }
  }, [bulan, kelasAktif])

  const agregat = useMemo(() => {
    const m = new Map()
    const ambil = (k, n) => {
      const key = `${k}|${n}`
      if (!m.has(key)) m.set(key, { kelas: k, nama: n, setor: 0, belum: 0 })
      return m.get(key)
    }
    siswa.filter((s) => boleh.includes(s.kelas) && (!kelasAktif || s.kelas === kelasAktif)).forEach((s) => ambil(s.kelas, s.nama))
    rows.forEach((r) => { const a = ambil(r.kelas, r.nama); if (r.status === 'Setor') a.setor++; else a.belum++ })
    return [...m.values()].sort((a, b) => urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id'))
  }, [siswa, rows, boleh, kelasAktif])

  const jml = (a) => a.setor + a.belum
  const persen = (a) => (jml(a) ? Math.round((a.setor / jml(a)) * 100) + '%' : '-')
  const totalSetor = rows.filter((r) => r.status === 'Setor').length
  const hari = new Set(rows.map((r) => `${r.tgl}|${r.kelas}`)).size
  const persenAll = rows.length ? Math.round((totalSetor / rows.length) * 100) + '%' : '-'
  const sub = `${labelBulan(bulan)}${kelasAktif ? ` — Kelas ${kelasAktif}` : ''}`

  const unduh = () => unduhXlsx(`rekap-mufrodat-${bulan}${kelasAktif ? '-' + kelasAktif : ''}.xlsx`, [{
    judul: 'Rekap Mufrodat',
    baris: [
      ['Rekap Setoran Vocab / Mufrodat', sub], [],
      ['Kelas', 'Nama', 'Setor', 'Belum setor', 'Persen setor'],
      ...agregat.map((a) => [a.kelas, a.nama, a.setor, a.belum, persen(a)]),
    ],
    lebar: [8, 34, 10, 14, 14],
  }])

  return (
    <>
      <section className="sheet noprint">
        <h2>Rekap bulanan setoran mufrodat</h2>
        <div className="row">
          <div>
            <label htmlFor="rmBulan">Bulan</label>
            <select id="rmBulan" value={bulan} onChange={(e) => setBulan(e.target.value)}>
              {daftarBulan(bulan).map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
            </select>
          </div>
          {me.peran !== 'wali_kelas' && (
            <div>
              <label htmlFor="rmKelas">Kelas</label>
              <select id="rmKelas" value={kl} onChange={(e) => setKl(e.target.value)}>
                <option value="">Semua kelas</option>{boleh.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16 }}>
          <button className="btn ghost" type="button" onClick={() => window.print()}>Cetak / simpan PDF</button>
          <button className="btn ghost" type="button" disabled={!agregat.length} onClick={unduh}>Unduh Excel</button>
        </div>
      </section>

      <KepalaCetak judul="Rekap Setoran Vocab / Mufrodat" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{persenAll}</b><span>rata-rata setor</span></div>
        <div className="stat"><b>{hari}</b><span>hari setoran tercatat</span></div>
        <div className="stat"><b>{totalSetor}</b><span>setor</span></div>
        <div className="stat"><b>{rows.length - totalSetor}</b><span>belum setor</span></div>
      </div>

      <section className="sheet">
        <h2>Rekap per siswa</h2>
        {!agregat.length ? <div className="empty">Belum ada data.</div> : (
          <div className="tw">
            <table>
              <thead><tr><th>No</th>{!kelasAktif && <th>Kelas</th>}<th>Nama</th><th>Setor</th><th>Belum setor</th><th>% setor</th></tr></thead>
              <tbody>
                {agregat.map((a, i) => (
                  <tr key={a.kelas + a.nama}>
                    <td>{i + 1}</td>{!kelasAktif && <td>{a.kelas}</td>}<td>{a.nama}</td><td>{a.setor}</td><td>{a.belum}</td><td>{persen(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div className="printonly">
        <TandaTangan kolom={[{ jabatan: 'Wali Kelas', nama: me.peran === 'wali_kelas' ? me.nama : '' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
    </>
  )
}

export default function SetoranMufrodat({ siswa, kelas, me }) {
  const [tab, setTab] = useState('input')
  return (
    <>
      <div className="tabs noprint" role="tablist">
        {[['input', 'Input setoran'], ['rekap', 'Rekap bulanan']].map(([id, l]) => (
          <button key={id} className="tab" role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'input' ? <Input siswa={siswa} kelas={kelas} me={me} /> : <Rekap siswa={siswa} kelas={kelas} me={me} />}
    </>
  )
}
