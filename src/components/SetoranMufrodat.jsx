import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, fmt, geserHari, bulanIni, geserBulan, labelBulan, daftarBulan, rentangBulan, rentangPeriode, labelPeriode, kunciPeriode, daftarBulanPanjang, kelasBoleh, urutKelas, byNama } from '../lib/util'
import { ambilSemua } from '../lib/data'
import { hitungRekapSetoran, rincianSetoran } from '../lib/rekapSetoran'
import { useLibur, tanpaLibur, keteranganLibur } from '../lib/libur'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'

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
  const [materi, setMateri] = useState('')
  const [isi, setIsi] = useState({})
  const [tercatat, setTercatat] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setIsi({}); setTercatat(false); return }
    const { data, error } = await sb.from('setoran_mufrodat').select('nama,status,materi').eq('tgl', tgl).eq('kelas', kelasAktif)
    if (error) { setMsg('Gagal memuat: ' + error.message); return }
    const m = {}
    data.forEach((d) => { m[d.nama] = d.status })
    setIsi(m)
    setTercatat(data.length > 0)
    setMateri(data.find((d) => d.materi)?.materi || '')
  }, [tgl, kelasAktif])
  useEffect(() => { muat() }, [muat])

  // Siswa yang belum punya catatan dianggap "Belum setor"
  const status = (s) => isi[s.nama] || 'Belum setor'
  const pilih = (nama, st) => setIsi((p) => ({ ...p, [nama]: st }))
  const setorSemua = () => setIsi(Object.fromEntries(murid.map((s) => [s.nama, 'Setor'])))
  const nSetor = murid.filter((s) => status(s) === 'Setor').length

  async function simpan() {
    if (!murid.length) return
    setBusy(true); setMsg('')
    const rows = murid.map((s) => ({
      tgl, kelas: kelasAktif, nama: s.nama, nis: s.nis || null, materi: materi.trim() || null, status: status(s),
    }))
    const { error } = await sb.from('setoran_mufrodat').upsert(rows, { onConflict: 'tgl,kelas,nama' })
    if (error) setMsg('Gagal menyimpan: ' + error.message)
    else { setMsg(`Tersimpan: ${nSetor} setor, ${murid.length - nSetor} belum setor.`); await muat() }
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
          <label htmlFor="mKelas">Kelas</label>
          <select id="mKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>
            {boleh.map((k) => <option key={k}>{k}</option>)}
          </select>
        </>
      )}
      <div className="tgl-baris">
        <button className="circ" type="button" aria-label="Hari sebelumnya" onClick={() => setTgl(geserHari(tgl, -1))}>‹</button>
        <input type="date" aria-label="Tanggal setoran" value={tgl} onChange={(e) => e.target.value && setTgl(e.target.value)} />
        <button className="circ" type="button" aria-label="Hari berikutnya" onClick={() => setTgl(geserHari(tgl, 1))}>›</button>
      </div>

      <button className="btn ghost aksi" type="button" onClick={setorSemua}><IkonCek /> Setor semua</button>
      <button className="btn aksi" type="button" disabled={busy || !murid.length} onClick={simpan}><IkonSimpan /> Simpan</button>

      <input style={{ marginTop: 18 }} aria-label="Materi atau bab" placeholder="Materi / bab hari ini (opsional)" value={materi} onChange={(e) => setMateri(e.target.value)} />
      <p className="hint" style={{ margin: '14px 0 10px' }}>{fmt(tgl)} · {tercatat ? 'sudah dicatat' : 'belum dicatat'}</p>
      {keteranganLibur(tgl, libur) && <p role="note" className="hint" style={{ color: 'var(--bad)', marginTop: 0 }}>Hari libur ({keteranganLibur(tgl, libur)}) — catatan hari ini tidak ikut direkap.</p>}
      {msg && <div role="status" className="hint">{msg}</div>}

      <div className="chips">
        <span className="chip">Setor: <b>{nSetor}</b></span>
        <span className="chip">Belum setor: <b>{murid.length - nSetor}</b></span>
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
                    <div className="pill-kol" role="group" aria-label={`Setoran ${s.nama}`}>
                      <button type="button" className="pill Setor" aria-pressed={status(s) === 'Setor'} onClick={() => pilih(s.nama, 'Setor')}>Setor</button>
                      <button type="button" className="pill Belum" aria-pressed={status(s) === 'Belum setor'} onClick={() => pilih(s.nama, 'Belum setor')}>Belum setor</button>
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
          let q = sb.from('setoran_mufrodat').select('*').gte('tgl', awal).lt('tgl', akhir)
          if (kelasAktif) q = q.eq('kelas', kelasAktif)
          return q.order('tgl').order('id')
        })
        if (!batal) { setRows(tanpaLibur(data, libur)); setErr('') } // hari libur (diatur Admin) tidak direkap
      } catch (e) { if (!batal) setErr('Gagal memuat rekap: ' + e.message) }
    })()
    return () => { batal = true }
  }, [libur, mulai, bulan, kelasAktif])

  // Rekap disamakan dengan Catat: hanya siswa di Data siswa, nama lama yang mirip ikut dicocokkan,
  // dan hari yang sudah dicatat tanpa catatan untuk siswa itu dihitung "Belum setor".
  const scope = useMemo(() => siswa.filter((s) => boleh.includes(s.kelas) && (!kelasAktif || s.kelas === kelasAktif)), [siswa, boleh, kelasAktif])
  const { agregat, tidakCocok } = useMemo(() => hitungRekapSetoran(scope, rows), [scope, rows])

  // Rekap per siswa: rincian setiap tanggal untuk satu siswa terpilih.
  const pilih = agregat.find((a) => String(a.id) === String(sid)) || null
  const rincian = useMemo(() => (pilih ? rincianSetoran(scope, rows, pilih.id) : []), [scope, rows, pilih])

  const jml = (a) => a.setor + a.belum
  const persen = (a) => (jml(a) ? Math.round((a.setor / jml(a)) * 100) + '%' : '-')
  const totalSetor = agregat.reduce((n, a) => n + a.setor, 0)
  const totalBelum = agregat.reduce((n, a) => n + a.belum, 0)
  const hari = new Set(rows.map((r) => `${r.tgl}|${r.kelas}`)).size
  const persenAll = totalSetor + totalBelum ? Math.round((totalSetor / (totalSetor + totalBelum)) * 100) + '%' : '-'
  const sub = pilih
    ? `${periode} — ${pilih.nama} (Kelas ${pilih.kelas})`
    : `${periode}${kelasAktif ? ` — Kelas ${kelasAktif}` : ''}`

  const unduh = () => pilih ? unduhXlsx(`rekap-mufrodat-${kPeriode}-${pilih.nama.replace(/[^A-Za-z0-9]+/g, '-')}.xlsx`, [{
    judul: 'Rekap Mufrodat Siswa',
    baris: [
      ['Rekap Setoran Vocab / Mufrodat per Siswa', sub], [],
      ['Setor', pilih.setor], ['Belum setor', pilih.belum], ['Persen setor', persen(pilih)], [],
      ['No', 'Tanggal', 'Status', 'Materi'],
      ...rincian.map((r, i) => [i + 1, fmt(r.tgl), r.status, r.materi]),
    ],
    lebar: [6, 30, 14, 34],
  }]) : unduhXlsx(`rekap-mufrodat-${kPeriode}${kelasAktif ? '-' + kelasAktif : ''}.xlsx`, [{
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
        <h2>Rekap setoran mufrodat</h2>
        <div className="row">
          <div>
            <label htmlFor="rmMode">Periode</label>
            <select id="rmMode" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="bulan">Per bulan</option><option value="rentang">Beberapa bulan</option>
            </select>
          </div>
          {mode === 'rentang' && (
            <div>
              <label htmlFor="rmDari">Dari bulan</label>
              <select id="rmDari" value={dari} onChange={(e) => setDari(e.target.value)}>
                {daftarB.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="rmBulan">{mode === 'rentang' ? 'Sampai bulan' : 'Bulan'}</label>
            <select id="rmBulan" value={bulan} onChange={(e) => setBulan(e.target.value)}>
              {daftarB.map((b) => <option key={b} value={b}>{labelBulan(b)}</option>)}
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
          <div>
            <label htmlFor="rmSiswa">Siswa</label>
            <select id="rmSiswa" value={pilih ? String(pilih.id) : ''} onChange={(e) => setSid(e.target.value)}>
              <option value="">Semua siswa</option>
              {agregat.map((a) => <option key={a.id} value={String(a.id)}>{kelasAktif ? a.nama : `${a.kelas} · ${a.nama}`}</option>)}
            </select>
          </div>
        </div>
        {me.peran !== 'sekpim' && (
          <div className="acts" style={{ marginTop: 16 }}>
            <button className="btn ghost" type="button" onClick={() => cetakHalaman('rekap-setoran')}>Cetak / simpan PDF</button>
            <PilihanTtd />
            <button className="btn ghost" type="button" disabled={!agregat.length} onClick={unduh}>Unduh Excel</button>
          </div>
        )}
      </section>

      <KepalaCetak judul="Rekap Setoran Vocab / Mufrodat" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}
      {tidakCocok > 0 && <p className="hint noprint">{tidakCocok} catatan tidak dihitung karena namanya tidak ditemukan di Data siswa.</p>}

      {pilih ? (
        <>
          <div className="rstats">
            <div className="stat hl"><b>{persen(pilih)}</b><span>persen setor</span></div>
            <div className="stat"><b>{jml(pilih)}</b><span>hari setoran tercatat</span></div>
            <div className="stat"><b>{pilih.setor}</b><span>setor</span></div>
            <div className="stat"><b>{pilih.belum}</b><span>belum setor</span></div>
          </div>
          <section className="sheet">
            <div className="rinci-kepala">
              <h2>{pilih.nama}<small> · Kelas {pilih.kelas}</small></h2>
              <button className="btn ghost noprint" type="button" onClick={() => setSid('')}>‹ Semua siswa</button>
            </div>
            {!rincian.length ? <div className="empty">Belum ada setoran tercatat pada periode ini.</div> : (
              <div className="tw">
                <table>
                  <thead><tr><th>No</th><th>Tanggal</th><th>Status</th><th>Materi</th></tr></thead>
                  <tbody>
                    {rincian.map((r, i) => (
                      <tr key={r.tgl}>
                        <td>{i + 1}</td><td>{fmt(r.tgl)}</td>
                        <td><span className={`tanda ${r.status === 'Setor' ? 'ok' : 'bad'}`}>{r.status}</span>{r.kosong && <small className="hint"> (tidak ada catatan)</small>}</td>
                        <td>{r.materi || '-'}</td>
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
        <div className="stat hl"><b>{persenAll}</b><span>rata-rata setor</span></div>
        <div className="stat"><b>{hari}</b><span>hari setoran tercatat</span></div>
        <div className="stat"><b>{totalSetor}</b><span>setor</span></div>
        <div className="stat"><b>{totalBelum}</b><span>belum setor</span></div>
      </div>

      <section className="sheet">
        <h2>Rekap per siswa</h2>
        {!agregat.length ? <div className="empty">Belum ada data.</div> : (
          <div className="tw">
            <table>
              <thead><tr><th>No</th>{!kelasAktif && <th>Kelas</th>}<th>Nama</th><th>Setor</th><th>Belum setor</th><th>% setor</th></tr></thead>
              <tbody>
                {agregat.map((a, i) => (
                  <tr key={a.id}>
                    <td>{i + 1}</td>{!kelasAktif && <td>{a.kelas}</td>}<td><button className="linknama" type="button" title="Lihat rincian per tanggal" onClick={() => setSid(String(a.id))}>{a.nama}</button></td><td>{a.setor}</td><td>{a.belum}</td><td>{persen(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {agregat.length > 0 && <p className="hint noprint" style={{ marginTop: 10 }}>Ketuk nama siswa untuk melihat rincian per tanggal.</p>}
      </section>
      </>)}
      <div className="printonly">
        <TandaTangan kelas={kl || (me.peran === 'wali_kelas' ? me.kelas_wali : '')} kolom={[{ jabatan: 'Wali Kelas', nama: me.peran === 'wali_kelas' ? me.nama : '' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
    </>
  )
}

export default function SetoranMufrodat({ siswa, kelas, me }) {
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
