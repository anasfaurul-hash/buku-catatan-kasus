import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { kelasBoleh, byNama } from '../lib/util'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'

const TAB = {
  ambil: { label: 'Pengambilan', ya: 'Ambil', judul: 'Daftar Pengambilan Kartu' },
  kembali: { label: 'Pengembalian', ya: 'Kembali', judul: 'Daftar Pengembalian Kartu' },
}

/** Tahun pelajaran & semester bawaan: Juli–Desember = Ganjil, Januari–Juni = Genap. */
const tahunBawaan = () => {
  const d = new Date(); const y = d.getFullYear()
  return d.getMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}
const semesterBawaan = () => (new Date().getMonth() >= 6 ? 'Ganjil' : 'Genap')

export default function PengambilanKartu({ siswa, kelas, me, tahun = [] }) {
  const bisaCatat = me.peran === 'admin' || me.peran === 'wali_kelas'
  const boleh = me.peran === 'sekpim' || me.peran === 'bk' ? kelas.map((k) => k.nama) : kelasBoleh(kelas, me)
  const daftarTahun = useMemo(() => {
    const s = new Set([...tahun.map((t) => t.nama).filter(Boolean), tahunBawaan()])
    return [...s].sort().reverse()
  }, [tahun])
  const [tab, setTab] = useState('ambil')
  const [th, setTh] = useState(tahun.find((t) => t.aktif)?.nama || tahunBawaan())
  const [smt, setSmt] = useState(semesterBawaan())
  const [kl, setKl] = useState('')
  const [saring, setSaring] = useState('semua') // semua | sudah | belum
  const [cari, setCari] = useState('')
  const [data, setData] = useState({}) // kunci: `${jenis}|${nama}`
  const [ket, setKet] = useState({}) // isian keterangan yang sedang diketik
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const T = TAB[tab]

  useEffect(() => { const a = tahun.find((t) => t.aktif)?.nama; if (a) setTh(a) }, [tahun])

  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setData({}); return }
    const { data: rows, error } = await sb.from('pengambilan_kartu').select('*')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    if (error) {
      setErr(/pengambilan_kartu|schema cache/i.test(error.message)
        ? 'Tabel pengambilan kartu belum ada. Jalankan sql/18-pengambilan-kartu.sql sekali di Supabase SQL Editor.'
        : 'Gagal memuat: ' + error.message)
      setData({}); return
    }
    setErr('')
    setData(Object.fromEntries(rows.map((r) => [`${r.jenis}|${r.nama}`, r])))
    setKet({})
  }, [th, smt, kelasAktif])
  useEffect(() => { muat() }, [muat])

  const rec = (s, j = tab) => data[`${j}|${s.nama}`]
  const sudah = (s, j = tab) => !!rec(s, j)?.sudah

  async function simpan(s, ubah) {
    const lama = rec(s)
    const baris = {
      tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, nis: s.nis || null, jenis: tab,
      sudah: lama?.sudah ?? false, keterangan: lama?.keterangan ?? null, ...ubah, updated_at: new Date().toISOString(),
    }
    setBusy(s.id); setMsg('')
    const { data: hasil, error } = await sb.from('pengambilan_kartu')
      .upsert(baris, { onConflict: 'tahun,semester,kelas,nama,jenis' }).select().maybeSingle()
    setBusy('')
    if (error) {
      setMsg(/pengambilan_kartu|schema cache/i.test(error.message)
        ? 'Tabel pengambilan kartu belum ada. Jalankan sql/18-pengambilan-kartu.sql sekali di Supabase SQL Editor.'
        : 'Gagal menyimpan: ' + error.message)
      return false
    }
    setData((d) => ({ ...d, [`${tab}|${s.nama}`]: hasil || baris }))
    return true
  }

  const setStatus = async (s, v) => {
    if (sudah(s) === v && rec(s)) return
    if (await simpan(s, { sudah: v })) setMsg(`${s.nama}: ${v ? T.ya : 'Belum'}.`)
  }
  const simpanKet = async (s) => {
    const k = `${tab}|${s.nama}`
    if (!(k in ket)) return
    const v = ket[k].trim() || null
    if (v === (rec(s)?.keterangan ?? null)) { setKet(({ [k]: _, ...r }) => r); return }
    if (await simpan(s, { keterangan: v })) { setKet(({ [k]: _, ...r }) => r); setMsg(`Keterangan ${s.nama} disimpan.`) }
  }

  const nSudah = murid.filter((s) => sudah(s)).length
  const nBelum = murid.length - nSudah
  const tampil = murid.filter((s) => (saring === 'semua' || (saring === 'sudah') === sudah(s))
    && (!cari.trim() || s.nama.toLowerCase().includes(cari.trim().toLowerCase())))
  const sub = `Tahun Pelajaran ${th} · Semester ${smt} · Kelas ${kelasAktif}`

  const unduh = () => unduhXlsx(`kartu-${tab === 'ambil' ? 'pengambilan' : 'pengembalian'}-${th.replace('/', '-')}-${smt}-${kelasAktif}.xlsx`, [{
    judul: T.label,
    baris: [
      [T.judul, sub], [],
      [T.ya, nSudah], ['Belum', nBelum], [],
      ['No', 'Nama', 'NIS', 'Status', 'Keterangan'],
      ...murid.map((s, i) => [i + 1, s.nama, s.nis || '', sudah(s) ? T.ya : 'Belum', rec(s)?.keterangan || '']),
    ],
    lebar: [6, 34, 14, 12, 36],
  }])

  if (!boleh.length) {
    return <section className="sheet"><p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p></section>
  }

  return (
    <>
      <div className="tabs noprint" role="tablist">
        {Object.entries(TAB).map(([id, t]) => (
          <button key={id} className="tab" role="tab" type="button" aria-selected={tab === id}
            onClick={() => { setTab(id); setSaring('semua'); setMsg('') }}>{t.label}</button>
        ))}
      </div>

      <section className="sheet noprint">
        <h2>{T.label} kartu</h2>
        <div className="row">
          <div>
            <label htmlFor="kaTh">Tahun pelajaran</label>
            <select id="kaTh" value={th} onChange={(e) => setTh(e.target.value)}>{daftarTahun.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label htmlFor="kaSmt">Semester</label>
            <select id="kaSmt" value={smt} onChange={(e) => setSmt(e.target.value)}><option>Ganjil</option><option>Genap</option></select>
          </div>
          {boleh.length > 1 && (
            <div>
              <label htmlFor="kaKelas">Kelas</label>
              <select id="kaKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>{boleh.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn ghost" type="button" onClick={() => cetakHalaman(`kartu-${tab}`)}>Cetak daftar / PDF</button>
          <PilihanTtd />
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel</button>
        </div>
        {!bisaCatat && <p className="hint" style={{ marginTop: 10 }}>Anda dapat melihat daftar ini. Pencatatan dilakukan oleh wali kelas atau Admin.</p>}
      </section>

      <KepalaCetak judul={T.judul} sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{murid.length ? Math.round((nSudah / murid.length) * 100) : 0}%</b><span>{T.ya.toLowerCase()}</span></div>
        <div className="stat"><b>{murid.length}</b><span>siswa</span></div>
        <div className="stat"><b>{nSudah}</b><span>{T.ya.toLowerCase()}</span></div>
        <div className="stat"><b>{nBelum}</b><span>belum</span></div>
      </div>

      <section className="sheet">
        <div className="noprint">
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[['semua', `Semua (${murid.length})`], ['sudah', `${T.ya} (${nSudah})`], ['belum', `Belum (${nBelum})`]].map(([v, l]) => (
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
              <thead><tr><th>No</th><th>Siswa</th><th>Status</th><th>Keterangan (opsional)</th></tr></thead>
              <tbody>
                {tampil.map((s) => {
                  const ok = sudah(s)
                  const k = `${tab}|${s.nama}`
                  return (
                    <tr key={s.id}>
                      <td>{murid.indexOf(s) + 1}</td>
                      <td>
                        <div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div>
                        {tab === 'kembali' && !sudah(s, 'ambil') && <div className="hint">Belum tercatat mengambil</div>}
                      </td>
                      <td>
                        {bisaCatat ? (
                          <div className="kartu-pilih" role="group" aria-label={`Status ${s.nama}`}>
                            <button type="button" className={'pill' + (ok ? ' on-ok' : '')} aria-pressed={ok} disabled={busy === s.id} onClick={() => setStatus(s, true)}>{T.ya}</button>
                            <button type="button" className={'pill' + (!ok ? ' on-bad' : '')} aria-pressed={!ok} disabled={busy === s.id} onClick={() => setStatus(s, false)}>Belum</button>
                          </div>
                        ) : <span className={`tanda ${ok ? 'ok' : 'bad'}`}>{ok ? T.ya : 'Belum'}</span>}
                      </td>
                      <td>
                        {bisaCatat ? (
                          <input aria-label={`Keterangan ${s.nama}`} placeholder="—" value={k in ket ? ket[k] : rec(s)?.keterangan || ''}
                            onChange={(e) => setKet((p) => ({ ...p, [k]: e.target.value }))}
                            onBlur={() => simpanKet(s)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
                        ) : <span className="hint">{rec(s)?.keterangan || ''}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!tampil.length && <div className="empty">Tidak ada siswa yang cocok.</div>}
          </div>

          <div className="tw printonly">
            <table>
              <thead><tr><th>No</th><th>Nama siswa</th><th>NIS</th><th>Status</th><th>Keterangan</th></tr></thead>
              <tbody>
                {murid.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td><td>{s.nama}</td><td>{s.nis || ''}</td><td>{sudah(s) ? T.ya : 'Belum'}</td><td>{rec(s)?.keterangan || ''}</td>
                  </tr>
                ))}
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
