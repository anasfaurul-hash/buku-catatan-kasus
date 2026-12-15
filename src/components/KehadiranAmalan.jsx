import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, fmt, geserHari, bulanIni, geserBulan, labelBulan, daftarBulan, rentangBulan, rentangPeriode, labelPeriode, kunciPeriode, daftarBulanPanjang, kelasBoleh, urutKelas, byNama } from '../lib/util'
import { ambilSemua } from '../lib/data'
import { hitungRekapKehadiran, rincianKehadiran } from '../lib/rekapSetoran'
import { useLibur, tanpaLibur, keteranganLibur } from '../lib/libur'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'

const STATUS = ['Hadir', 'Izin', 'Sakit', 'Alpa']
const AMALAN = [['Khulasoh', 'Khulasoh'], ['Waqiah', 'Waqiah']]

const IkonCek = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 13l4 4L14 8" /><path d="M10 15l2 2L22 8" />
  </svg>
)
const IkonSimpan = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /><path d="M7 3v6h8V3" /><rect x="7" y="14" width="10" height="7" />
  </svg>
)

function Input({ siswa, kelas, me }) {
  const boleh = kelasBoleh(kelas, me)
  const [tgl, setTgl] = useState(today())
  const libur = useLibur()
  const [kl, setKl] = useState('')
  const [amalan, setAmalan] = useState('Khulasoh')
  const [isi, setIsi] = useState({})
  const [tercatat, setTercatat] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setIsi({}); setTercatat(false); return }
    const { data, error } = await sb.from('kehadiran_amalan').select('id,nama,status').eq('tgl', tgl).eq('kelas', kelasAktif).eq('amalan', amalan)
    if (error) { setMsg('Gagal memuat: ' + error.message); return }
    const m = {}
    data.forEach((d) => { m[d.nama] = { id: d.id, status: d.status } })
    setIsi(m)
    setTercatat(data.length > 0)
  }, [tgl, kelasAktif, amalan])
  useEffect(() => { muat() }, [muat])

  const set = (nama, status) => setIsi((p) => ({ ...p, [nama]: { ...p[nama], status: p[nama]?.status === status ? '' : status } }))
  const semuaHadir = () => setIsi((p) => Object.fromEntries(murid.map((s) => [s.nama, { ...p[s.nama], status: 'Hadir' }])))
  const hitung = (st) => murid.filter((s) => isi[s.nama]?.status === st).length
  const kosong = murid.filter((s) => !isi[s.nama]?.status).length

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

  if (!boleh.length) {
    return (
      <section className="sheet">
        <p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p>
      </section>
    )
  }

  return (
    <section className="sheet">
      {boleh.length > 1 && (
        <>
          <label htmlFor="hKelas">Kelas</label>
          <select id="hKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>
            {boleh.map((k) => <option key={k}>{k}</option>)}
          </select>
        </>
      )}
      <div className="tgl-baris">
        <button className="circ" type="button" aria-label="Hari sebelumnya" onClick={() => setTgl(geserHari(tgl, -1))}>‹</button>
        <input type="date" aria-label="Tanggal kehadiran" value={tgl} onChange={(e) => e.target.value && setTgl(e.target.value)} />
        <button className="circ" type="button" aria-label="Hari berikutnya" onClick={() => setTgl(geserHari(tgl, 1))}>›</button>
      </div>

      <div className="seg" role="radiogroup" aria-label="Amalan" style={{ marginBottom: 16 }}>
        {AMALAN.map(([k, l]) => (
          <label key={k}><input type="radio" name="amalan" value={k} checked={amalan === k} onChange={() => setAmalan(k)} /><span>{l}</span></label>
        ))}
      </div>

      <button className="btn ghost aksi" type="button" onClick={semuaHadir}><IkonCek /> Hadir semua</button>
      <button className="btn aksi" type="button" disabled={busy || !murid.length} onClick={simpan}><IkonSimpan /> Simpan</button>

      <p className="hint" style={{ margin: '14px 0 10px' }}>{fmt(tgl)} · {amalan} · {tercatat ? 'sudah dicatat' : 'belum dicatat'}</p>
      {keteranganLibur(tgl, libur) && <p role="note" className="hint" style={{ color: 'var(--bad)', marginTop: 0 }}>Hari libur ({keteranganLibur(tgl, libur)}) — catatan hari ini tidak ikut direkap.</p>}
      {msg && <div role="status" className="hint">{msg}</div>}

      <div className="chips">
        <span className="chip">Hadir: <b>{hitung('Hadir')}</b></span>
        <span className="chip">Izin: <b>{hitung('Izin')}</b></span>
        <span className="chip">Sakit: <b>{hitung('Sakit')}</b></span>
        <span className="chip">Alpa: <b>{hitung('Alpa')}</b></span>
        {kosong > 0 && <span className="chip">Belum diisi: <b>{kosong}</b></span>}
      </div>

      {!murid.length ? <div className="empty">Belum ada siswa di kelas {kelasAktif}.</div> : (
        <div className="tw tabel-setor">
          <table>
            <thead><tr><th>No</th><th>Siswa</th><th>Keterangan</th></tr></thead>
            <tbody>
              {murid.map((s, i) => (
                <tr key={s.id}>
                  <td>{i + 1}</td>
                  <td><div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div></td>
                  <td>
                    <div className="pill-grid" role="group" aria-label={`Kehadiran ${s.nama}`}>
                      {STATUS.map((st) => (
                        <button key={st} type="button" className={'pill ' + st} aria-pressed={isi[s.nama]?.status === st} onClick={() => set(s.nama, st)}>{st}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {murid.length > 8 && (
        <button className="btn aksi" type="button" style={{ marginTop: 14 }} disabled={busy} onClick={simpan}><IkonSimpan /> Simpan</button>
      )}
    </section>
  )
}

function Rekap({ siswa, kelas, me }) {
  const boleh = kelasBoleh(kelas, me)
  const [bulan, setBulan] = useState(bulanIni())
  const [mode, setMode] = useState('bulan') // 'bulan' | 'rentang'
  const [dari, setDari] = useState(geserBulan(bulanIni(), -2))
  const daftarB = daftarBulanPanjang(bulan, dari)
  const mulai = mode === 'rentang' ? dari : bulan
  const periode = labelPeriode(mulai, bulan)
  const kPeriode = kunciPeriode(mulai, bulan)
  const [kl, setKl] = useState('')
  const [am, setAm] = useState('')
  const libur = useLibur()
  const [rows, setRows] = useState([])
  const [err, setErr] = useState('')
  const [sid, setSid] = useState('')
  const kelasAktif = me.peran === 'wali_kelas' ? boleh[0] || '' : kl

  useEffect(() => {
    let batal = false
    ;(async () => {
      try {
        const { awal, akhir } = rentangPeriode(mulai, bulan)
        const data = await ambilSemua(() => {
          let q = sb.from('kehadiran_amalan').select('*').gte('tgl', awal).lt('tgl', akhir)
          if (kelasAktif) q = q.eq('kelas', kelasAktif)
          if (am) q = q.eq('amalan', am)
          return q.order('tgl').order('id')
        })
        if (!batal) { setRows(tanpaLibur(data, libur)); setErr('') } // hari libur (diatur Admin) tidak direkap
      } catch (e) { if (!batal) setErr('Gagal memuat rekap: ' + e.message) }
    })()
    return () => { batal = true }
  }, [libur, mulai, bulan, kelasAktif, am])

  // Rekap disamakan dengan Catat: hanya siswa di Data siswa, nama lama yang mirip ikut dicocokkan,
  // dan pertemuan yang sudah dicatat tanpa catatan untuk siswa itu dihitung "Belum diisi".
  const scope = useMemo(() => siswa.filter((s) => boleh.includes(s.kelas) && (!kelasAktif || s.kelas === kelasAktif)), [siswa, boleh, kelasAktif])
  const { agregat, tidakCocok } = useMemo(() => hitungRekapKehadiran(scope, rows), [scope, rows])

  // Rekap per siswa: rincian setiap pertemuan untuk satu siswa terpilih.
  const pilih = agregat.find((a) => String(a.id) === String(sid)) || null
  const rincian = useMemo(() => (pilih ? rincianKehadiran(scope, rows, pilih.id) : []), [scope, rows, pilih])

  const total = (a) => a.Hadir + a.Izin + a.Sakit + a.Alpa + a.Kosong
  const persen = (a) => (total(a) ? Math.round((a.Hadir / total(a)) * 100) + '%' : '-')
  const pertemuan = new Set(rows.map((r) => `${r.tgl}|${r.amalan}|${r.kelas}`)).size
  const jumlah = (k) => agregat.reduce((n, a) => n + a[k], 0)
  const semuaSlot = agregat.reduce((n, a) => n + total(a), 0)
  const persenAll = semuaSlot ? Math.round((jumlah('Hadir') / semuaSlot) * 100) + '%' : '-'
  const sub = pilih
    ? `${periode} — ${pilih.nama} (Kelas ${pilih.kelas})${am ? ` — ${am}` : ''}`
    : `${periode}${kelasAktif ? ` — Kelas ${kelasAktif}` : ''}${am ? ` — ${am}` : ''}`

  const unduh = () => pilih ? unduhXlsx(`rekap-kehadiran-${kPeriode}-${pilih.nama.replace(/[^A-Za-z0-9]+/g, '-')}${am ? '-' + am : ''}.xlsx`, [{
    judul: 'Rekap Kehadiran Siswa',
    baris: [
      ['Rekap Kehadiran Khulasoh / Waqiah per Siswa', sub], [],
      ['Hadir', pilih.Hadir], ['Izin', pilih.Izin], ['Sakit', pilih.Sakit], ['Alpa', pilih.Alpa], ['Belum diisi', pilih.Kosong], ['Persen hadir', persen(pilih)], [],
      ['No', 'Tanggal', 'Amalan', 'Status'],
      ...rincian.map((r, i) => [i + 1, fmt(r.tgl), r.amalan, r.status]),
    ],
    lebar: [6, 30, 14, 14],
  }]) : unduhXlsx(`rekap-kehadiran-${kPeriode}${kelasAktif ? '-' + kelasAktif : ''}${am ? '-' + am : ''}.xlsx`, [{
    judul: 'Rekap Kehadiran',
    baris: [
      ['Rekap Kehadiran Khulasoh / Waqiah', sub], [],
      ['Kelas', 'Nama', 'Hadir', 'Izin', 'Sakit', 'Alpa', 'Belum diisi', 'Persen hadir'],
      ...agregat.map((a) => [a.kelas, a.nama, a.Hadir, a.Izin, a.Sakit, a.Alpa, a.Kosong, persen(a)]),
    ],
    lebar: [8, 34, 10, 10, 10, 10, 12, 14],
  }])

  return (
    <>
      <section className="sheet noprint">
        <h2>Rekap kehadiran</h2>
        <div className="row">
          <div>
            <label htmlFor="rhMode">Periode</label>
            <select id="rhMode" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="bulan">Per bulan</option><option value="rentang">Beberapa bulan</option>
            </select>
          </div>
          {mode === 'rentang' && (
            <div>
              <label htmlFor="rhDari">Dari bulan</label>
              <select id="rhDari" value={dari} onChange={(e) => setDari(e.target.value)}>
                {daftarB.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="rhBulan">{mode === 'rentang' ? 'Sampai bulan' : 'Bulan'}</label>
            <select id="rhBulan" value={bulan} onChange={(e) => setBulan(e.target.value)}>
              {daftarB.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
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
          <div>
            <label htmlFor="rhSiswa">Siswa</label>
            <select id="rhSiswa" value={pilih ? String(pilih.id) : ''} onChange={(e) => setSid(e.target.value)}>
              <option value="">Semua siswa</option>
              {agregat.map((a) => <option key={a.id} value={String(a.id)}>{kelasAktif ? a.nama : `${a.kelas} · ${a.nama}`}</option>)}
            </select>
          </div>
        </div>
        {me.peran !== 'sekpim' && (
          <div className="acts" style={{ marginTop: 16 }}>
            <button className="btn ghost" type="button" onClick={() => cetakHalaman('rekap-kehadiran')}>Cetak / simpan PDF</button>
            <PilihanTtd />
            <button className="btn ghost" type="button" disabled={!agregat.length} onClick={unduh}>Unduh Excel</button>
          </div>
        )}
      </section>

      <KepalaCetak judul="Rekap Kehadiran Khulasoh / Waqiah" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}
      {tidakCocok > 0 && <p className="hint noprint">{tidakCocok} catatan tidak dihitung karena namanya tidak ditemukan di Data siswa.</p>}

      {pilih ? (
        <>
          <div className="rstats">
            <div className="stat hl"><b>{persen(pilih)}</b><span>persen hadir</span></div>
            <div className="stat"><b>{pilih.Hadir}</b><span>hadir dari {total(pilih)} pertemuan</span></div>
            <div className="stat"><b>{pilih.Alpa}</b><span>alpa</span></div>
            <div className="stat"><b>{pilih.Izin + pilih.Sakit}</b><span>izin / sakit</span></div>
          </div>
          <section className="sheet">
            <div className="rinci-kepala">
              <h2>{pilih.nama}<small> · Kelas {pilih.kelas}</small></h2>
              <button className="btn ghost noprint" type="button" onClick={() => setSid('')}>‹ Semua siswa</button>
            </div>
            {!rincian.length ? <div className="empty">Belum ada kehadiran tercatat pada periode ini.</div> : (
              <div className="tw">
                <table>
                  <thead><tr><th>No</th><th>Tanggal</th><th>Amalan</th><th>Status</th></tr></thead>
                  <tbody>
                    {rincian.map((r, i) => (
                      <tr key={`${r.tgl}|${r.amalan}`}>
                        <td>{i + 1}</td><td>{fmt(r.tgl)}</td><td>{r.amalan}</td>
                        <td><span className={`tanda ${r.status === 'Hadir' ? 'ok' : r.status === 'Alpa' ? 'bad' : r.status === 'Belum diisi' ? '' : 'warn'}`}>{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (<>
      <div className="rstats">
        <div className="stat hl"><b>{persenAll}</b><span>rata-rata kehadiran</span></div>
        <div className="stat"><b>{pertemuan}</b><span>pertemuan tercatat</span></div>
        <div className="stat"><b>{jumlah('Alpa')}</b><span>alpa</span></div>
        <div className="stat"><b>{jumlah('Izin') + jumlah('Sakit')}</b><span>izin / sakit</span></div>
      </div>

      <section className="sheet">
        <h2>Rekap per siswa</h2>
        {!agregat.length ? <div className="empty">Belum ada data.</div> : (
          <div className="tw">
            <table>
              <thead><tr><th>No</th>{!kelasAktif && <th>Kelas</th>}<th>Nama</th><th>Hadir</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Belum diisi</th><th>% hadir</th></tr></thead>
              <tbody>
                {agregat.map((a, i) => (
                  <tr key={a.id}>
                    <td>{i + 1}</td>{!kelasAktif && <td>{a.kelas}</td>}<td><button className="linknama" type="button" title="Lihat rincian per pertemuan" onClick={() => setSid(String(a.id))}>{a.nama}</button></td>
                    <td>{a.Hadir}</td><td>{a.Izin}</td><td>{a.Sakit}</td><td>{a.Alpa}</td><td>{a.Kosong}</td><td>{persen(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {agregat.length > 0 && <p className="hint noprint" style={{ marginTop: 10 }}>Ketuk nama siswa untuk melihat rincian per pertemuan.</p>}
      </section>
      </>)}
      <div className="printonly">
        <TandaTangan kelas={kl || (me.peran === 'wali_kelas' ? me.kelas_wali : '')} kolom={[{ jabatan: 'Wali Kelas', nama: me.peran === 'wali_kelas' ? me.nama : '' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
    </>
  )
}

export default function KehadiranAmalan({ siswa, kelas, me }) {
  const [tab, setTab] = useState('input')
  if (me.peran === 'sekpim') return <Rekap siswa={siswa} kelas={kelas} me={me} /> // Sekpim hanya melihat rekap
  return (
    <>
      <div className="tabs noprint" role="tablist">
        {[['input', 'Catat'], ['rekap', 'Rekap']].map(([id, l]) => (
          <button key={id} className="tab" role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'input' ? <Input siswa={siswa} kelas={kelas} me={me} /> : <Rekap siswa={siswa} kelas={kelas} me={me} />}
    </>
  )
}
