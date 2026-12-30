import { useCallback, useEffect, useMemo, useState } from 'react'
import { byNama } from '../lib/util'
import { sb } from '../supabase'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'

/** "85,5" / "85.5" → 85.5; kosong → null; bukan angka → NaN */
const keAngka = (v) => {
  const t = String(v ?? '').trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}
const fmt = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 }))

/** Tab "Nilai raport & rangking": jumlah nilai, rata-rata, rangking otomatis per kelas, dengan tahun & semester sendiri. */
export default function NilaiRangking({ siswa, boleh, daftarTahun, thAwal, smtAwal, me, bisaCatat }) {
  const [th, setTh] = useState(thAwal)
  const [smt, setSmt] = useState(smtAwal)
  const [diubah, setDiubah] = useState(false)
  useEffect(() => { if (!diubah) { setTh(thAwal); setSmt(smtAwal) } }, [thAwal, smtAwal, diubah])
  const [kl, setKl] = useState('')
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''
  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])
  const tahunPilihan = useMemo(() => [...new Set([...daftarTahun, th])].sort().reverse(), [daftarTahun, th])
  const [dasar, setDasar] = useState('jumlah') // jumlah | rata — dasar rangking
  const [urut, setUrut] = useState('abjad') // abjad | rangking
  const [saring, setSaring] = useState('semua') // semua | isi | kosong
  const [cari, setCari] = useState('')
  const [data, setData] = useState({})
  const [isian, setIsian] = useState({}) // `${nama}|kolom` → teks yang sedang diketik
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')

  const pesanTabel = 'Tabel nilai raport belum ada. Jalankan sql/22-nilai-rangking.sql sekali di Supabase SQL Editor.'

  const muat = useCallback(async () => {
    if (!kelasAktif) { setData({}); return }
    const { data: rows, error } = await sb.from('nilai_raport').select('*')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    if (error) { setErr(/nilai_raport|schema cache/i.test(error.message) ? pesanTabel : 'Gagal memuat: ' + error.message); setData({}); return }
    setErr('')
    setData(Object.fromEntries(rows.map((r) => [r.nama, r])))
    setIsian({})
  }, [th, smt, kelasAktif])
  useEffect(() => { muat() }, [muat])

  const nilai = (s) => { const r = data[s.nama]; const v = r?.[dasar]; return v == null ? null : Number(v) }
  // Rangking: nilai tertinggi = 1; nilai sama = rangking sama (1, 2, 2, 4…)
  const rangking = useMemo(() => {
    const ada = murid.filter((s) => nilai(s) != null).sort((a, b) => nilai(b) - nilai(a))
    const m = {}
    ada.forEach((s, i) => { m[s.nama] = i > 0 && nilai(s) === nilai(ada[i - 1]) ? m[ada[i - 1].nama] : i + 1 })
    return m
  }, [murid, data, dasar]) // eslint-disable-line react-hooks/exhaustive-deps

  async function simpan(s, kolom) {
    const key = `${s.nama}|${kolom}`
    if (!(key in isian)) return
    const teks = isian[key]
    const buang = () => setIsian(({ [key]: _, ...r }) => r)
    let v
    if (kolom === 'keterangan') v = teks.trim() || null
    else {
      v = keAngka(teks)
      if (Number.isNaN(v)) { setMsg(`${kolom === 'jumlah' ? 'Jumlah nilai' : 'Rata-rata'} ${s.nama} harus berupa angka.`); return }
    }
    const lama = data[s.nama]
    if (v === (lama?.[kolom] == null ? null : kolom === 'keterangan' ? lama[kolom] : Number(lama[kolom]))) { buang(); return }
    const baris = {
      tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, nis: s.nis || null,
      jumlah: lama?.jumlah ?? null, rata: lama?.rata ?? null, keterangan: lama?.keterangan ?? null,
      [kolom]: v, updated_at: new Date().toISOString(),
    }
    setBusy(s.id); setMsg('')
    const { error } = await sb.from('nilai_raport').upsert(baris, { onConflict: 'tahun,semester,kelas,nama' })
    setBusy('')
    if (error) { setMsg(/nilai_raport|schema cache/i.test(error.message) ? pesanTabel : 'Gagal menyimpan: ' + error.message); return }
    setData((d) => ({ ...d, [s.nama]: { ...d[s.nama], ...baris } }))
    buang(); setMsg(`Nilai ${s.nama} disimpan.`)
  }

  const terisi = (s) => data[s.nama]?.jumlah != null || data[s.nama]?.rata != null
  const nIsi = murid.filter(terisi).length
  const nilaiAda = murid.map(nilai).filter((v) => v != null)
  const tertinggi = nilaiAda.length ? Math.max(...nilaiAda) : null
  const rataKelas = nilaiAda.length ? nilaiAda.reduce((a, b) => a + b, 0) / nilaiAda.length : null
  const urutkan = (list) => (urut === 'rangking'
    ? [...list].sort((a, b) => (rangking[a.nama] ?? 1e9) - (rangking[b.nama] ?? 1e9) || byNama(a, b))
    : [...list].sort(byNama))
  const tampil = urutkan(murid.filter((s) => (saring === 'semua' || (saring === 'isi') === terisi(s))
    && (!cari.trim() || s.nama.toLowerCase().includes(cari.trim().toLowerCase()))))
  const cetakList = urutkan(murid)
  const labelDasar = dasar === 'jumlah' ? 'jumlah nilai' : 'rata-rata'
  const sub = `Tahun Pelajaran ${th} · Semester ${smt} · Kelas ${kelasAktif}`

  const unduh = () => unduhXlsx(`nilai-rangking-${th.replace('/', '-')}-${smt}-${kelasAktif}.xlsx`, [{
    judul: 'Nilai & Rangking',
    baris: [
      ['Nilai Raport dan Rangking', sub], [`Rangking berdasarkan ${labelDasar}`], [],
      ['No', 'Nama', 'NIS', 'Jumlah nilai', 'Rata-rata', 'Rangking', 'Keterangan'],
      ...cetakList.map((s, i) => {
        const r = data[s.nama]
        return [i + 1, s.nama, s.nis || '', r?.jumlah != null ? Number(r.jumlah) : '', r?.rata != null ? Number(r.rata) : '', rangking[s.nama] ?? '', r?.keterangan || '']
      }),
    ],
    lebar: [6, 34, 14, 14, 12, 10, 30],
  }])

  const Isian = ({ s, kolom, angka }) => {
    const key = `${s.nama}|${kolom}`
    const asli = data[s.nama]?.[kolom]
    const label = { jumlah: 'Jumlah nilai', rata: 'Rata-rata', keterangan: 'Keterangan' }[kolom]
    return (
      <input aria-label={`${label} ${s.nama}`} placeholder="—" disabled={busy === s.id}
        inputMode={angka ? 'decimal' : undefined} style={angka ? { width: 90, textAlign: 'right' } : undefined}
        value={key in isian ? isian[key] : asli == null ? '' : angka ? fmt(asli).replace(/\./g, '') : asli}
        onChange={(e) => setIsian((p) => ({ ...p, [key]: e.target.value }))}
        onBlur={() => simpan(s, kolom)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    )
  }

  return (
    <>
      <section className="sheet noprint">
        <h2>Nilai raport dan rangking</h2>
        <div className="row">
          <div>
            <label htmlFor="nrTh">Tahun pelajaran</label>
            <select id="nrTh" value={th} onChange={(e) => { setTh(e.target.value); setDiubah(true) }}>{tahunPilihan.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label htmlFor="nrSmt">Semester</label>
            <select id="nrSmt" value={smt} onChange={(e) => { setSmt(e.target.value); setDiubah(true) }}><option>Ganjil</option><option>Genap</option></select>
          </div>
          {boleh.length > 1 && (
            <div>
              <label htmlFor="nrKelas">Kelas</label>
              <select id="nrKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>{boleh.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          )}
          <div>
            <label htmlFor="nrDasar">Rangking berdasarkan</label>
            <select id="nrDasar" value={dasar} onChange={(e) => setDasar(e.target.value)}><option value="jumlah">Jumlah nilai</option><option value="rata">Rata-rata</option></select>
          </div>
          <div>
            <label htmlFor="nrUrut">Urutan daftar</label>
            <select id="nrUrut" value={urut} onChange={(e) => setUrut(e.target.value)}><option value="abjad">Abjad</option><option value="rangking">Rangking</option></select>
          </div>
        </div>
        <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn ghost" type="button" onClick={() => cetakHalaman('nilai-rangking')}>Cetak daftar / PDF</button>
          <PilihanTtd />
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel</button>
        </div>
        {bisaCatat
          ? <p className="hint" style={{ marginTop: 10 }}>Isi jumlah nilai dan rata-rata tiap siswa; tersimpan otomatis saat pindah kolom atau Enter. Rangking dihitung otomatis (nilai sama = rangking sama).</p>
          : <p className="hint" style={{ marginTop: 10 }}>Anda dapat melihat daftar ini. Pengisian dilakukan oleh wali kelas atau Admin.</p>}
      </section>

      <KepalaCetak judul="Nilai Raport dan Rangking" sub={`${sub} · Rangking berdasarkan ${labelDasar}`} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{nIsi}/{murid.length}</b><span>nilai terisi</span></div>
        <div className="stat"><b>{tertinggi == null ? '-' : fmt(tertinggi)}</b><span>{labelDasar} tertinggi</span></div>
        <div className="stat"><b>{rataKelas == null ? '-' : fmt(rataKelas)}</b><span>rata-rata kelas ({labelDasar})</span></div>
      </div>

      <section className="sheet">
        <div className="noprint">
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[['semua', `Semua (${murid.length})`], ['isi', `Sudah diisi (${nIsi})`], ['kosong', `Belum diisi (${murid.length - nIsi})`]].map(([v, l]) => (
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
              <thead><tr><th>No</th><th>Siswa</th><th>Jumlah nilai</th><th>Rata-rata</th><th>Rangking</th><th>Keterangan (opsional)</th></tr></thead>
              <tbody>
                {tampil.map((s, i) => {
                  const r = data[s.nama]
                  const rk = rangking[s.nama]
                  return (
                    <tr key={s.id}>
                      <td>{i + 1}</td>
                      <td><div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div></td>
                      <td>{bisaCatat ? Isian({ s, kolom: 'jumlah', angka: true }) : fmt(r?.jumlah)}</td>
                      <td>{bisaCatat ? Isian({ s, kolom: 'rata', angka: true }) : fmt(r?.rata)}</td>
                      <td>{rk ? <span className={rk <= 3 ? 'tanda ok' : ''}><b>{rk}</b></span> : <span className="hint">-</span>}</td>
                      <td>{bisaCatat ? Isian({ s, kolom: 'keterangan' }) : <span className="hint">{r?.keterangan || ''}</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!tampil.length && <div className="empty">Tidak ada siswa yang cocok.</div>}
          </div>

          <div className="tw printonly">
            <table>
              <thead><tr><th>No</th><th>Nama siswa</th><th>NIS</th><th>Jumlah nilai</th><th>Rata-rata</th><th>Rangking</th><th>Keterangan</th></tr></thead>
              <tbody>
                {cetakList.map((s, i) => {
                  const r = data[s.nama]
                  return <tr key={s.id}><td>{i + 1}</td><td>{s.nama}</td><td>{s.nis || ''}</td><td>{fmt(r?.jumlah)}</td><td>{fmt(r?.rata)}</td><td>{rangking[s.nama] ?? ''}</td><td>{r?.keterangan || ''}</td></tr>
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
