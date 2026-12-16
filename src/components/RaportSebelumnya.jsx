import { useCallback, useEffect, useMemo, useState } from 'react'
import { byNama } from '../lib/util'
import { sb } from '../supabase'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'

/** Semester sebelum (th, smt): Genap → Ganjil tahun yang sama; Ganjil → Genap tahun sebelumnya. */
export function semesterSebelum(th, smt) {
  if (smt === 'Genap') return { tahun: th, semester: 'Ganjil' }
  const m = String(th).match(/^(\d{4})\s*\/\s*(\d{4})$/)
  return { tahun: m ? `${+m[1] - 1}/${+m[2] - 1}` : th, semester: 'Genap' }
}

/** Tab "Raport semester sebelumnya": cukup status Kembali / Belum per siswa, dengan tahun & semester sendiri. */
export default function RaportSebelumnya({ siswa, boleh, daftarTahun, thAwal, smtAwal, me, bisaCatat }) {
  const awal = semesterSebelum(thAwal, smtAwal)
  const [th, setTh] = useState(awal.tahun)
  const [smt, setSmt] = useState(awal.semester)
  const [kl, setKl] = useState('')
  const [diubah, setDiubah] = useState(false)
  // Selama belum diubah sendiri, ikut menyesuaikan saat tahun pelajaran aktif termuat
  useEffect(() => { if (!diubah) { setTh(awal.tahun); setSmt(awal.semester) } }, [awal.tahun, awal.semester, diubah])
  const lalu = { tahun: th, semester: smt }
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])
  const tahunPilihan = useMemo(() => [...new Set([...daftarTahun, awal.tahun, th])].sort().reverse(), [daftarTahun, awal.tahun, th])
  const [data, setData] = useState({})
  const [saring, setSaring] = useState('semua')
  const [cari, setCari] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [ket, setKet] = useState({}) // isian keterangan yang sedang diketik

  const pesanTabel = 'Tabel raport semester sebelumnya belum ada. Jalankan sql/19-raport-semester-lalu.sql sekali di Supabase SQL Editor.'

  const muat = useCallback(async () => {
    if (!kelasAktif) { setData({}); return }
    const { data: rows, error } = await sb.from('raport_semester_lalu').select('*')
      .eq('tahun', lalu.tahun).eq('semester', lalu.semester).eq('kelas', kelasAktif)
    if (error) { setErr(/raport_semester_lalu|schema cache/i.test(error.message) ? pesanTabel : 'Gagal memuat: ' + error.message); setData({}); return }
    setErr('')
    setData(Object.fromEntries(rows.map((r) => [r.nama, r])))
    setKet({})
  }, [lalu.tahun, lalu.semester, kelasAktif])
  useEffect(() => { muat() }, [muat])

  const kembali = (s) => !!data[s.nama]?.sudah

  async function simpan(s, ubah) {
    const lama = data[s.nama]
    const baris = {
      tahun: lalu.tahun, semester: lalu.semester, kelas: kelasAktif, nama: s.nama, nis: s.nis || null,
      sudah: lama?.sudah ?? false, keterangan: lama?.keterangan ?? null, ...ubah, updated_at: new Date().toISOString(),
    }
    setBusy(s.id); setMsg('')
    const { error } = await sb.from('raport_semester_lalu').upsert(baris, { onConflict: 'tahun,semester,kelas,nama' })
    setBusy('')
    if (error) {
      setMsg(/keterangan/i.test(error.message)
        ? 'Kolom keterangan belum ada. Jalankan ulang sql/19-raport-semester-lalu.sql di Supabase SQL Editor.'
        : /raport_semester_lalu|schema cache/i.test(error.message) ? pesanTabel : 'Gagal menyimpan: ' + error.message)
      return false
    }
    setData((d) => ({ ...d, [s.nama]: { ...d[s.nama], ...baris } }))
    return true
  }

  async function setStatus(s, v) {
    if (kembali(s) === v && data[s.nama]) return
    if (await simpan(s, { sudah: v })) setMsg(`${s.nama}: ${v ? 'Kembali' : 'Belum'}.`)
  }

  async function simpanKet(s) {
    if (!(s.nama in ket)) return
    const v = ket[s.nama].trim() || null
    const buang = () => setKet(({ [s.nama]: _, ...r }) => r)
    if (v === (data[s.nama]?.keterangan ?? null)) { buang(); return }
    if (await simpan(s, { keterangan: v })) { buang(); setMsg(`Keterangan ${s.nama} disimpan.`) }
  }

  const nKembali = murid.filter(kembali).length
  const nBelum = murid.length - nKembali
  const tampil = murid.filter((s) => (saring === 'semua' || (saring === 'kembali') === kembali(s))
    && (!cari.trim() || s.nama.toLowerCase().includes(cari.trim().toLowerCase())))
  const sub = `Raport Semester ${lalu.semester} ${lalu.tahun} · Kelas ${kelasAktif}`

  const unduh = () => unduhXlsx(`raport-semester-lalu-${lalu.tahun.replace('/', '-')}-${lalu.semester}-${kelasAktif}.xlsx`, [{
    judul: 'Raport sem. sebelumnya',
    baris: [
      ['Pengembalian Raport Semester Sebelumnya', sub], [],
      ['Kembali', nKembali], ['Belum', nBelum], [],
      ['No', 'Nama', 'NIS', 'Status', 'Keterangan'],
      ...murid.map((s, i) => [i + 1, s.nama, s.nis || '', kembali(s) ? 'Kembali' : 'Belum', data[s.nama]?.keterangan || '']),
    ],
    lebar: [6, 34, 14, 12, 36],
  }])

  return (
    <>
      <section className="sheet noprint">
        <h2>Raport semester sebelumnya</h2>
        <div className="row">
          <div>
            <label htmlFor="rlTh">Tahun pelajaran raport</label>
            <select id="rlTh" value={th} onChange={(e) => { setTh(e.target.value); setDiubah(true) }}>{tahunPilihan.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label htmlFor="rlSmt">Semester raport</label>
            <select id="rlSmt" value={smt} onChange={(e) => { setSmt(e.target.value); setDiubah(true) }}><option>Ganjil</option><option>Genap</option></select>
          </div>
          {boleh.length > 1 && (
            <div>
              <label htmlFor="rlKelas">Kelas</label>
              <select id="rlKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>{boleh.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn ghost" type="button" onClick={() => cetakHalaman('raport-semester-sebelumnya')}>Cetak daftar / PDF</button>
          <PilihanTtd />
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel</button>
        </div>
        {!bisaCatat && <p className="hint" style={{ marginTop: 10 }}>Anda dapat melihat daftar ini. Pencatatan dilakukan oleh wali kelas atau Admin.</p>}
      </section>

      <KepalaCetak judul="Pengembalian Raport Semester Sebelumnya" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{murid.length ? Math.round((nKembali / murid.length) * 100) : 0}%</b><span>kembali</span></div>
        <div className="stat"><b>{murid.length}</b><span>siswa</span></div>
        <div className="stat"><b>{nKembali}</b><span>kembali</span></div>
        <div className="stat"><b>{nBelum}</b><span>belum</span></div>
      </div>

      <section className="sheet">
        <div className="noprint">
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[['semua', `Semua (${murid.length})`], ['kembali', `Kembali (${nKembali})`], ['belum', `Belum (${nBelum})`]].map(([v, l]) => (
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
                  const ok = kembali(s)
                  return (
                    <tr key={s.id}>
                      <td>{murid.indexOf(s) + 1}</td>
                      <td><div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div></td>
                      <td>
                        {bisaCatat ? (
                          <div className="kartu-pilih" role="group" aria-label={`Status ${s.nama}`}>
                            <button type="button" className={'pill' + (ok ? ' on-ok' : '')} aria-pressed={ok} disabled={busy === s.id} onClick={() => setStatus(s, true)}>Kembali</button>
                            <button type="button" className={'pill' + (!ok ? ' on-bad' : '')} aria-pressed={!ok} disabled={busy === s.id} onClick={() => setStatus(s, false)}>Belum</button>
                          </div>
                        ) : <span className={`tanda ${ok ? 'ok' : 'bad'}`}>{ok ? 'Kembali' : 'Belum'}</span>}
                      </td>
                      <td>
                        {bisaCatat ? (
                          <input aria-label={`Keterangan ${s.nama}`} placeholder="—" value={s.nama in ket ? ket[s.nama] : data[s.nama]?.keterangan || ''}
                            onChange={(e) => setKet((p) => ({ ...p, [s.nama]: e.target.value }))}
                            onBlur={() => simpanKet(s)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
                        ) : <span className="hint">{data[s.nama]?.keterangan || ''}</span>}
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
                  <tr key={s.id}><td>{i + 1}</td><td>{s.nama}</td><td>{s.nis || ''}</td><td>{kembali(s) ? 'Kembali' : 'Belum'}</td><td>{data[s.nama]?.keterangan || ''}</td></tr>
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
