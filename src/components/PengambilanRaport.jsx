import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, fmtPendek, kelasBoleh, byNama } from '../lib/util'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { SEKOLAH } from '../config/sekolah'

const HUBUNGAN = ['Ayah', 'Ibu', 'Wali', 'Siswa sendiri', 'Lainnya']

/** Tahun pelajaran & semester bawaan: Juli–Desember = Ganjil, Januari–Juni = Genap. */
const tahunBawaan = () => {
  const d = new Date(); const y = d.getFullYear()
  return d.getMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}
const semesterBawaan = () => (new Date().getMonth() >= 6 ? 'Ganjil' : 'Genap')

function FormAmbil({ s, onSimpan, onBatal, busy }) {
  const [f, setF] = useState({ tgl: today(), pengambil: '', hubungan: 'Ayah', catatan: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="raport-form">
      <div className="row">
        <div><label htmlFor={`rp-n-${s.id}`}>Nama pengambil</label>
          <input id={`rp-n-${s.id}`} autoFocus placeholder="mis. Bpk. Ahmad" value={f.pengambil} onChange={set('pengambil')} /></div>
        <div><label htmlFor={`rp-h-${s.id}`}>Hubungan</label>
          <select id={`rp-h-${s.id}`} value={f.hubungan} onChange={set('hubungan')}>{HUBUNGAN.map((h) => <option key={h}>{h}</option>)}</select></div>
        <div><label htmlFor={`rp-t-${s.id}`}>Tanggal</label>
          <input id={`rp-t-${s.id}`} type="date" value={f.tgl} onChange={set('tgl')} /></div>
        <div><label htmlFor={`rp-c-${s.id}`}>Catatan (opsional)</label>
          <input id={`rp-c-${s.id}`} value={f.catatan} onChange={set('catatan')} /></div>
      </div>
      <div className="acts" style={{ flexWrap: 'wrap' }}>
        <button className="btn" type="button" disabled={busy || !f.pengambil.trim() || !f.tgl} onClick={() => onSimpan(f)}>Simpan</button>
        <button className="btn ghost" type="button" onClick={onBatal}>Batal</button>
      </div>
    </div>
  )
}

export default function PengambilanRaport({ siswa, kelas, me, tahun = [] }) {
  const bisaCatat = me.peran === 'admin' || me.peran === 'wali_kelas'
  const boleh = me.peran === 'sekpim' || me.peran === 'bk' ? kelas.map((k) => k.nama) : kelasBoleh(kelas, me)
  const daftarTahun = useMemo(() => {
    const s = new Set([...tahun.map((t) => t.nama).filter(Boolean), tahunBawaan()])
    return [...s].sort().reverse()
  }, [tahun])
  const [th, setTh] = useState(tahun.find((t) => t.aktif)?.nama || tahunBawaan())
  const [smt, setSmt] = useState(semesterBawaan())
  const [kl, setKl] = useState('')
  const [saring, setSaring] = useState('semua') // semua | sudah | belum
  const [cari, setCari] = useState('')
  const [data, setData] = useState({})
  const [buka, setBuka] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''

  useEffect(() => { const a = tahun.find((t) => t.aktif)?.nama; if (a) setTh(a) }, [tahun])

  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setData({}); return }
    const { data: rows, error } = await sb.from('pengambilan_raport').select('*')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    if (error) {
      setErr(/pengambilan_raport|schema cache/i.test(error.message)
        ? 'Tabel pengambilan raport belum ada. Jalankan sql/15-pengambilan-raport.sql sekali di Supabase SQL Editor.'
        : 'Gagal memuat: ' + error.message)
      setData({}); return
    }
    setErr('')
    setData(Object.fromEntries(rows.map((r) => [r.nama, r])))
  }, [th, smt, kelasAktif])
  useEffect(() => { muat(); setBuka(null) }, [muat])

  async function simpan(s, f) {
    setBusy(true); setMsg('')
    const { error } = await sb.from('pengambilan_raport').upsert({
      tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, nis: s.nis || null,
      tgl: f.tgl, pengambil: f.pengambil.trim(), hubungan: f.hubungan, catatan: f.catatan.trim() || null,
    }, { onConflict: 'tahun,semester,kelas,nama' })
    setBusy(false)
    if (error) { setMsg('Gagal menyimpan: ' + error.message); return }
    setMsg(`Raport ${s.nama} tercatat sudah diambil.`); setBuka(null); muat()
  }

  async function batal(s) {
    if (!window.confirm(`Batalkan catatan pengambilan raport ${s.nama}?`)) return
    setBusy(true)
    const { error } = await sb.from('pengambilan_raport').delete().eq('id', data[s.nama].id)
    setBusy(false)
    if (error) { setMsg('Gagal membatalkan: ' + error.message); return }
    setMsg(`Catatan pengambilan raport ${s.nama} dibatalkan.`); muat()
  }

  const nSudah = murid.filter((s) => data[s.nama]).length
  const tampil = murid.filter((s) => (saring === 'semua' || (saring === 'sudah') === !!data[s.nama])
    && (!cari.trim() || s.nama.toLowerCase().includes(cari.trim().toLowerCase())))
  const sub = `Tahun Pelajaran ${th} · Semester ${smt} · Kelas ${kelasAktif}`

  const unduh = () => unduhXlsx(`pengambilan-raport-${th.replace('/', '-')}-${smt}-${kelasAktif}.xlsx`, [{
    judul: 'Pengambilan Raport',
    baris: [
      ['Daftar Pengambilan Raport', sub], [],
      ['Sudah diambil', nSudah], ['Belum diambil', murid.length - nSudah], [],
      ['No', 'Nama', 'NIS', 'Status', 'Tanggal', 'Pengambil', 'Hubungan', 'Catatan'],
      ...murid.map((s, i) => {
        const r = data[s.nama]
        return [i + 1, s.nama, s.nis || '', r ? 'Sudah diambil' : 'Belum diambil', r ? fmtPendek(r.tgl) : '', r?.pengambil || '', r?.hubungan || '', r?.catatan || '']
      }),
    ],
    lebar: [6, 34, 14, 16, 20, 26, 14, 24],
  }])

  if (!boleh.length) {
    return <section className="sheet"><p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p></section>
  }

  return (
    <>
      <section className="sheet noprint">
        <h2>Pengambilan raport</h2>
        <div className="row">
          <div>
            <label htmlFor="rpTh">Tahun pelajaran</label>
            <select id="rpTh" value={th} onChange={(e) => setTh(e.target.value)}>{daftarTahun.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label htmlFor="rpSmt">Semester</label>
            <select id="rpSmt" value={smt} onChange={(e) => setSmt(e.target.value)}><option>Ganjil</option><option>Genap</option></select>
          </div>
          {boleh.length > 1 && (
            <div>
              <label htmlFor="rpKelas">Kelas</label>
              <select id="rpKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>{boleh.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn ghost" type="button" onClick={() => window.print()}>Cetak daftar / PDF</button>
          <PilihanTtd />
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel</button>
        </div>
        {!bisaCatat && <p className="hint" style={{ marginTop: 10 }}>Anda dapat melihat daftar ini. Pencatatan dilakukan oleh wali kelas atau Admin.</p>}
      </section>

      <KepalaCetak judul="Daftar Pengambilan Raport" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{murid.length ? Math.round((nSudah / murid.length) * 100) : 0}%</b><span>sudah diambil</span></div>
        <div className="stat"><b>{murid.length}</b><span>siswa</span></div>
        <div className="stat"><b>{nSudah}</b><span>sudah diambil</span></div>
        <div className="stat"><b>{murid.length - nSudah}</b><span>belum diambil</span></div>
      </div>

      <section className="sheet">
        <div className="noprint">
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[['semua', `Semua (${murid.length})`], ['sudah', `Sudah (${nSudah})`], ['belum', `Belum (${murid.length - nSudah})`]].map(([v, l]) => (
              <button key={v} type="button" className="pill" aria-pressed={saring === v} onClick={() => setSaring(v)}
                style={saring === v ? { boxShadow: 'var(--inset)', color: 'var(--accent)' } : undefined}>{l}</button>
            ))}
          </div>
          <input style={{ marginTop: 12 }} aria-label="Cari nama siswa" placeholder="Cari nama siswa…" value={cari} onChange={(e) => setCari(e.target.value)} />
          {msg && <div role="status" className="hint" style={{ marginTop: 8 }}>{msg}</div>}
        </div>

        {!murid.length ? <div className="empty">Belum ada siswa di kelas {kelasAktif}.</div> : (<>
          <div className="tw noprint">
            <table>
              <thead><tr><th>No</th><th>Siswa</th><th>Pengambilan</th></tr></thead>
              <tbody>
                {tampil.map((s) => {
                  const r = data[s.nama]
                  return (
                    <tr key={s.id}>
                      <td>{murid.indexOf(s) + 1}</td>
                      <td><div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div></td>
                      <td>
                        {r ? (
                          <>
                            <span className="tanda ok">Sudah diambil</span>
                            <div className="hint" style={{ marginTop: 4 }}>{fmtPendek(r.tgl)} · {r.pengambil}{r.hubungan ? ` (${r.hubungan})` : ''}{r.catatan ? ` · ${r.catatan}` : ''}</div>
                            {bisaCatat && <button className="btn ghost" type="button" style={{ marginTop: 6 }} disabled={busy} onClick={() => batal(s)}>Batalkan</button>}
                          </>
                        ) : buka === s.id ? (
                          <FormAmbil s={s} busy={busy} onSimpan={(f) => simpan(s, f)} onBatal={() => setBuka(null)} />
                        ) : (
                          <>
                            <span className="tanda bad">Belum diambil</span>
                            {bisaCatat && <div><button className="btn ghost" type="button" style={{ marginTop: 6 }} onClick={() => setBuka(s.id)}>Catat pengambilan</button></div>}
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!tampil.length && <div className="empty">Tidak ada siswa yang cocok.</div>}
          </div>

          {/* Versi cetak: kolom tanda tangan pengambil untuk ditandatangani langsung */}
          <div className="tw printonly">
            <table>
              <thead><tr><th>No</th><th>Nama siswa</th><th>Tanggal</th><th>Pengambil</th><th>Hubungan</th><th style={{ width: '22%' }}>Tanda tangan</th></tr></thead>
              <tbody>
                {murid.map((s, i) => {
                  const r = data[s.nama]
                  return (
                    <tr key={s.id} style={{ height: 34 }}>
                      <td>{i + 1}</td><td>{s.nama}</td><td>{r ? fmtPendek(r.tgl) : ''}</td><td>{r?.pengambil || ''}</td><td>{r?.hubungan || ''}</td><td></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>)}
      </section>

      <div className="printonly">
        <TandaTangan kelas={kelasAktif} kolom={[{ jabatan: 'Wali Kelas', nama: me.peran === 'wali_kelas' ? me.nama : '' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
    </>
  )
}
