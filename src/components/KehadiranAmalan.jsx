import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, bulanIni, labelBulan, daftarBulan, rentangBulan, kelasBoleh, urutKelas, byNama } from '../lib/util'
import { ambilSemua } from '../lib/data'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { SEKOLAH } from '../config/sekolah'

const STATUS = ['Hadir', 'Izin', 'Sakit', 'Alpa']
const AMALAN = [['Khulasoh', 'Khulasoh'], ['Waqiah', 'Waqiah']]

function Input({ siswa, kelas, me }) {
  const boleh = kelasBoleh(kelas, me)
  const [tgl, setTgl] = useState(today())
  const [kl, setKl] = useState('')
  const [amalan, setAmalan] = useState('Khulasoh')
  const [isi, setIsi] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setIsi({}); return }
    const { data, error } = await sb.from('kehadiran_amalan').select('*').eq('tgl', tgl).eq('kelas', kelasAktif).eq('amalan', amalan)
    if (error) { setMsg('Gagal memuat: ' + error.message); return }
    const m = {}
    data.forEach((d) => { m[d.nama] = { id: d.id, status: d.status } })
    setIsi(m)
  }, [tgl, kelasAktif, amalan])
  useEffect(() => { muat() }, [muat])

  const set = (nama, status) => setIsi((p) => ({ ...p, [nama]: { ...p[nama], status: p[nama]?.status === status ? '' : status } }))
  const semuaHadir = () => setIsi((p) => Object.fromEntries(murid.map((s) => [s.nama, { ...p[s.nama], status: 'Hadir' }])))

  async function simpan() {
    const rows = []
    const hapus = []
    murid.forEach((s) => {
      const d = isi[s.nama]
      if (!d) return
      if (!d.status) { if (d.id) hapus.push(d.id); return }
      rows.push({ tgl, amalan, kelas: kelasAktif, nama: s.nama, nis: s.nis || null, status: d.status })
    })
    if (!rows.length && !hapus.length) { setMsg('Belum ada kehadiran yang dipilih.'); return }
    setBusy(true); setMsg('')
    try {
      if (rows.length) {
        const { error } = await sb.from('kehadiran_amalan').upsert(rows, { onConflict: 'tgl,amalan,kelas,nama' })
        if (error) throw error
      }
      if (hapus.length) {
        const { error } = await sb.from('kehadiran_amalan').delete().in('id', hapus)
        if (error) throw error
      }
      setMsg(`${rows.length} kehadiran tersimpan${hapus.length ? `, ${hapus.length} dihapus` : ''}.`)
      await muat()
    } catch (e) { setMsg('Gagal menyimpan: ' + e.message) }
    setBusy(false)
  }

  const hitung = (st) => murid.filter((s) => isi[s.nama]?.status === st).length

  return (
    <section className="sheet">
      <h2>Kehadiran Khulasoh / Waqiah</h2>
      {!boleh.length ? (
        <p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p>
      ) : (
        <>
          <div className="row">
            <div><label htmlFor="hTgl">Tanggal</label><input id="hTgl" type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} /></div>
            <div>
              <label htmlFor="hKelas">Kelas</label>
              <select id="hKelas" value={kelasAktif} disabled={boleh.length === 1} onChange={(e) => setKl(e.target.value)}>
                {boleh.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
          </div>
          <label>Amalan</label>
          <div className="seg" role="radiogroup" aria-label="Amalan">
            {AMALAN.map(([k, l]) => (
              <label key={k}><input type="radio" name="amalan" value={k} checked={amalan === k} onChange={() => setAmalan(k)} /><span>{l}</span></label>
            ))}
          </div>
          <div className="acts" style={{ marginTop: 16 }}>
            <button className="btn ghost" type="button" onClick={semuaHadir}>Tandai semua hadir</button>
          </div>
          <p className="hint" style={{ marginTop: 14 }}>
            Hadir {hitung('Hadir')} · Izin {hitung('Izin')} · Sakit {hitung('Sakit')} · Alpa {hitung('Alpa')} · dari {murid.length} siswa
          </p>
          {!murid.length && <div className="empty">Belum ada siswa di kelas {kelasAktif}.</div>}
          {murid.map((s) => (
            <div className="gitem" key={s.id}>
              <strong>{s.nama}</strong>
              <div className="pills" role="group" aria-label={`Kehadiran ${s.nama}`}>
                {STATUS.map((st) => (
                  <button key={st} type="button" className={'pill ' + st} aria-pressed={isi[s.nama]?.status === st} onClick={() => set(s.nama, st)}>{st}</button>
                ))}
              </div>
            </div>
          ))}
          <button className="btn" type="button" disabled={busy || !murid.length} onClick={simpan}>Simpan kehadiran</button>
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
  const [am, setAm] = useState('')
  const [rows, setRows] = useState([])
  const [err, setErr] = useState('')
  const kelasAktif = me.peran === 'wali_kelas' ? boleh[0] || '' : kl

  useEffect(() => {
    let batal = false
    ;(async () => {
      try {
        const { awal, akhir } = rentangBulan(bulan)
        const data = await ambilSemua(() => {
          let q = sb.from('kehadiran_amalan').select('*').gte('tgl', awal).lt('tgl', akhir)
          if (kelasAktif) q = q.eq('kelas', kelasAktif)
          if (am) q = q.eq('amalan', am)
          return q.order('tgl').order('id')
        })
        if (!batal) { setRows(data); setErr('') }
      } catch (e) { if (!batal) setErr('Gagal memuat rekap: ' + e.message) }
    })()
    return () => { batal = true }
  }, [bulan, kelasAktif, am])

  const agregat = useMemo(() => {
    const m = new Map()
    const ambil = (k, n) => {
      const key = `${k}|${n}`
      if (!m.has(key)) m.set(key, { kelas: k, nama: n, Hadir: 0, Izin: 0, Sakit: 0, Alpa: 0 })
      return m.get(key)
    }
    siswa.filter((s) => boleh.includes(s.kelas) && (!kelasAktif || s.kelas === kelasAktif)).forEach((s) => ambil(s.kelas, s.nama))
    rows.forEach((r) => { ambil(r.kelas, r.nama)[r.status]++ })
    return [...m.values()].sort((a, b) => urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id'))
  }, [siswa, rows, boleh, kelasAktif])

  const total = (a) => a.Hadir + a.Izin + a.Sakit + a.Alpa
  const persen = (a) => (total(a) ? Math.round((a.Hadir / total(a)) * 100) + '%' : '-')
  const pertemuan = new Set(rows.map((r) => `${r.tgl}|${r.amalan}|${r.kelas}`)).size
  const hadirAll = rows.filter((r) => r.status === 'Hadir').length
  const persenAll = rows.length ? Math.round((hadirAll / rows.length) * 100) + '%' : '-'
  const sub = `${labelBulan(bulan)}${kelasAktif ? ` — Kelas ${kelasAktif}` : ''}${am ? ` — ${am}` : ''}`

  const unduh = () => unduhXlsx(`rekap-kehadiran-${bulan}${kelasAktif ? '-' + kelasAktif : ''}${am ? '-' + am : ''}.xlsx`, [{
    judul: 'Rekap Kehadiran',
    baris: [
      ['Rekap Kehadiran Khulasoh / Waqiah', sub], [],
      ['Kelas', 'Nama', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Persen hadir'],
      ...agregat.map((a) => [a.kelas, a.nama, a.Hadir, a.Izin, a.Sakit, a.Alpa, persen(a)]),
    ],
    lebar: [8, 34, 10, 10, 10, 10, 14],
  }])

  return (
    <>
      <section className="sheet noprint">
        <h2>Rekap bulanan kehadiran</h2>
        <div className="row">
          <div>
            <label htmlFor="rhBulan">Bulan</label>
            <select id="rhBulan" value={bulan} onChange={(e) => setBulan(e.target.value)}>
              {daftarBulan(bulan).map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rhAm">Amalan</label>
            <select id="rhAm" value={am} onChange={(e) => setAm(e.target.value)}>
              <option value="">Khulasoh dan Waqiah</option><option value="Khulasoh">Khulasoh</option><option value="Waqiah">Waqiah</option>
            </select>
          </div>
          {me.peran !== 'wali_kelas' && (
            <div>
              <label htmlFor="rhKelas">Kelas</label>
              <select id="rhKelas" value={kl} onChange={(e) => setKl(e.target.value)}>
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

      <KepalaCetak judul="Rekap Kehadiran Khulasoh / Waqiah" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{persenAll}</b><span>rata-rata kehadiran</span></div>
        <div className="stat"><b>{pertemuan}</b><span>pertemuan tercatat</span></div>
        <div className="stat"><b>{rows.filter((r) => r.status === 'Alpa').length}</b><span>alpa</span></div>
        <div className="stat"><b>{rows.filter((r) => r.status === 'Izin' || r.status === 'Sakit').length}</b><span>izin / sakit</span></div>
      </div>

      <section className="sheet">
        <h2>Rekap per siswa</h2>
        {!agregat.length ? <div className="empty">Belum ada data.</div> : (
          <div className="tw">
            <table>
              <thead><tr><th>No</th>{!kelasAktif && <th>Kelas</th>}<th>Nama</th><th>Hadir</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>% hadir</th></tr></thead>
              <tbody>
                {agregat.map((a, i) => (
                  <tr key={a.kelas + a.nama}>
                    <td>{i + 1}</td>{!kelasAktif && <td>{a.kelas}</td>}<td>{a.nama}</td>
                    <td>{a.Hadir}</td><td>{a.Izin}</td><td>{a.Sakit}</td><td>{a.Alpa}</td><td>{persen(a)}</td>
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

export default function KehadiranAmalan({ siswa, kelas, me }) {
  const [tab, setTab] = useState('input')
  return (
    <>
      <div className="tabs noprint" role="tablist">
        {[['input', 'Input kehadiran'], ['rekap', 'Rekap bulanan']].map(([id, l]) => (
          <button key={id} className="tab" role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'input' ? <Input siswa={siswa} kelas={kelas} me={me} /> : <Rekap siswa={siswa} kelas={kelas} me={me} />}
    </>
  )
}
