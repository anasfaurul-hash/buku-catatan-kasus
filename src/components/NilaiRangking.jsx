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
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  let t = String(v ?? '').trim().replace(/\s/g, '')
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '').replace(',', '.') // 1.234,5
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '') // 1.050 = seribu lima puluh
  else t = t.replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}
const nk = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '')
const normNama = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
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

  // Lembar "Nilai" diawali baris judul kolom agar file hasil unduhan bisa langsung diisi lalu diimpor kembali
  const unduh = () => unduhXlsx(`nilai-rangking-${th.replace('/', '-')}-${smt}-${kelasAktif}.xlsx`, [{
    judul: 'Nilai',
    baris: [
      ['No', 'NIS', 'Nama', 'Jumlah nilai', 'Rata-rata', 'Keterangan', 'Rangking'],
      ...cetakList.map((s, i) => {
        const r = data[s.nama]
        return [i + 1, s.nis || '', s.nama, r?.jumlah != null ? Number(r.jumlah) : '', r?.rata != null ? Number(r.rata) : '', r?.keterangan || '', rangking[s.nama] ?? '']
      }),
    ],
    lebar: [6, 14, 34, 14, 12, 30, 10],
  }, {
    judul: 'Info',
    baris: [
      ['Nilai Raport dan Rangking'], ['Tahun pelajaran', th], ['Semester', smt], ['Kelas', kelasAktif],
      ['Rangking berdasarkan', labelDasar], ['Nilai terisi', `${nIsi} dari ${murid.length} siswa`], [],
      ['Cara impor: isi kolom Jumlah nilai, Rata-rata dan Keterangan di lembar "Nilai", lalu pilih Impor Excel di tab ini.'],
      ['Siswa dicocokkan menurut NIS, lalu nama. Sel kosong tidak mengubah nilai yang sudah ada. Kolom Rangking dihitung otomatis.'],
    ],
    lebar: [24, 60],
  }])

  async function impor(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMsg(''); setBusy('impor')
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
      const nama1 = wb.SheetNames.find((n) => nk(n) === 'nilai') || wb.SheetNames[0]
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[nama1], { header: 1, defval: '', raw: true })
      // Cari baris judul kolom (berisi "Nama")
      const iHead = aoa.findIndex((r) => r.some((c) => ['nama', 'namasiswa', 'namalengkap'].includes(nk(c))))
      if (iHead < 0) throw new Error('kolom Nama tidak ditemukan. Gunakan file dari tombol Unduh Excel / template.')
      const head = aoa[iHead].map(nk)
      const col = (...alias) => head.findIndex((h) => alias.includes(h))
      const c = {
        nis: col('nis', 'nisn', 'noinduk'), nama: col('nama', 'namasiswa', 'namalengkap'),
        jumlah: col('jumlahnilai', 'jumlah', 'total', 'totalnilai'), rata: col('ratarata', 'rata', 'nilairatarata', 'rerata'),
        ket: col('keterangan', 'ket', 'catatan'),
      }
      if (c.jumlah < 0 && c.rata < 0) throw new Error('kolom "Jumlah nilai" atau "Rata-rata" tidak ditemukan.')
      const perNis = new Map(murid.filter((s) => s.nis).map((s) => [String(s.nis).trim(), s]))
      const perNama = new Map(murid.map((s) => [normNama(s.nama), s]))
      const baris = []; const tidakCocok = []; const salah = []; const sudah = new Set()
      for (const r of aoa.slice(iHead + 1)) {
        const nis = c.nis >= 0 ? String(r[c.nis] ?? '').trim() : ''
        const nm = String(r[c.nama] ?? '').trim()
        if (!nis && !nm) continue
        const s = (nis && perNis.get(nis)) || perNama.get(normNama(nm))
        if (!s) { tidakCocok.push(nm || nis); continue }
        const ubah = {}
        for (const k of ['jumlah', 'rata']) {
          if (c[k] < 0) continue
          const v = keAngka(r[c[k]])
          if (v == null) continue
          if (Number.isNaN(v)) { salah.push(`${s.nama} (${k === 'jumlah' ? 'jumlah nilai' : 'rata-rata'})`); continue }
          ubah[k] = v
        }
        if (c.ket >= 0 && String(r[c.ket] ?? '').trim()) ubah.keterangan = String(r[c.ket]).trim()
        if (!Object.keys(ubah).length || sudah.has(s.nama)) continue
        sudah.add(s.nama)
        const lama = data[s.nama]
        baris.push({
          tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, nis: s.nis || null,
          jumlah: lama?.jumlah ?? null, rata: lama?.rata ?? null, keterangan: lama?.keterangan ?? null,
          ...ubah, updated_at: new Date().toISOString(),
        })
      }
      if (!baris.length) {
        setMsg(`Tidak ada nilai yang bisa diimpor.${tidakCocok.length ? ` Nama tidak ditemukan di kelas ${kelasAktif}: ${tidakCocok.join(', ')}.` : ''}${salah.length ? ` Bukan angka: ${salah.join(', ')}.` : ''}`)
        return
      }
      const ok = window.confirm(`Impor nilai ${baris.length} siswa ke kelas ${kelasAktif}, Semester ${smt} ${th}?`
        + (tidakCocok.length ? `\n\n${tidakCocok.length} nama tidak ditemukan dan dilewati: ${tidakCocok.slice(0, 10).join(', ')}${tidakCocok.length > 10 ? '…' : ''}` : '')
        + (salah.length ? `\n\nBukan angka (dilewati): ${salah.slice(0, 10).join(', ')}` : ''))
      if (!ok) return
      const { error } = await sb.from('nilai_raport').upsert(baris, { onConflict: 'tahun,semester,kelas,nama' })
      if (error) { setMsg(/nilai_raport|schema cache/i.test(error.message) ? pesanTabel : 'Gagal mengimpor: ' + error.message); return }
      await muat()
      setMsg(`Berhasil mengimpor nilai ${baris.length} siswa.${tidakCocok.length ? ` ${tidakCocok.length} nama tidak ditemukan: ${tidakCocok.join(', ')}.` : ''}${salah.length ? ` Bukan angka: ${salah.join(', ')}.` : ''}`)
    } catch (ex) {
      setMsg('Gagal membaca file: ' + (ex?.message || ex))
    } finally { setBusy('') }
  }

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
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel / template</button>
          {bisaCatat && (
            <label className="btn ghost" style={{ margin: 0, cursor: busy === 'impor' || !murid.length ? 'default' : 'pointer', opacity: busy === 'impor' || !murid.length ? 0.6 : 1 }}>
              {busy === 'impor' ? 'Mengimpor…' : 'Impor Excel'}
              <input type="file" accept=".xlsx,.xls,.csv" hidden disabled={busy === 'impor' || !murid.length || !!err} onChange={impor} />
            </label>
          )}
        </div>
        {bisaCatat
          ? <p className="hint" style={{ marginTop: 10 }}>Isi jumlah nilai dan rata-rata tiap siswa; tersimpan otomatis saat pindah kolom atau Enter. Rangking dihitung otomatis (nilai sama = rangking sama). Untuk mengisi sekaligus: Unduh Excel / template, isi nilainya, lalu Impor Excel.</p>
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
