import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, fmtPendek, kelasBoleh, byNama } from '../lib/util'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'

const BUCKET = 'bukti-tanggungan'
const MAKS = 5 * 1024 * 1024

/** Tahun pelajaran & semester bawaan: Juli–Desember = Ganjil, Januari–Juni = Genap. */
const tahunBawaan = () => {
  const d = new Date(); const y = d.getFullYear()
  return d.getMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}
const semesterBawaan = () => (new Date().getMonth() >= 6 ? 'Ganjil' : 'Genap')
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'siswa'

/** Foto besar dikecilkan (maks 1600 px, JPEG) supaya hemat kuota dan cepat diunggah. */
async function kecilkan(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600 * 1024) return file
  try {
    const img = await createImageBitmap(file)
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82))
    return blob && blob.size < file.size ? new File([blob], 'bukti.jpg', { type: 'image/jpeg' }) : file
  } catch { return file }
}

function FormTanggungan({ s, awal, onSimpan, onBatal, busy }) {
  const [f, setF] = useState({
    status: awal?.status || 'Lunas',
    tgl_lunas: awal?.tgl_lunas || today(),
    keterangan: awal?.keterangan || '',
  })
  const [file, setFile] = useState(null)
  const [hapusBukti, setHapusBukti] = useState(false)
  const [salah, setSalah] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const pilih = (e) => {
    const x = e.target.files?.[0]; setSalah('')
    if (!x) { setFile(null); return }
    if (!/^image\/|application\/pdf/.test(x.type)) { setSalah('Pilih foto/gambar atau PDF.'); e.target.value = ''; return }
    if (x.size > MAKS * 3) { setSalah('File terlalu besar (maks 5 MB).'); e.target.value = ''; return }
    setFile(x); setHapusBukti(false)
  }
  return (
    <div className="raport-form">
      <div className="row">
        <div><label htmlFor={`tg-s-${s.id}`}>Status</label>
          <select id={`tg-s-${s.id}`} value={f.status} onChange={set('status')}><option>Lunas</option><option>Belum lunas</option></select></div>
        {f.status === 'Lunas' && (
          <div><label htmlFor={`tg-t-${s.id}`}>Tanggal lunas</label>
            <input id={`tg-t-${s.id}`} type="date" value={f.tgl_lunas} onChange={set('tgl_lunas')} /></div>
        )}
        <div><label htmlFor={`tg-k-${s.id}`}>Keterangan (opsional)</label>
          <input id={`tg-k-${s.id}`} placeholder={f.status === 'Lunas' ? 'mis. SPP & uang kegiatan' : 'mis. kurang Rp150.000'} value={f.keterangan} onChange={set('keterangan')} /></div>
        <div><label htmlFor={`tg-b-${s.id}`}>Bukti (foto/PDF)</label>
          <input id={`tg-b-${s.id}`} type="file" accept="image/*,application/pdf" onChange={pilih} />
          {awal?.bukti && !file && (
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 400, marginTop: 4 }}>
              <input type="checkbox" checked={hapusBukti} onChange={(e) => setHapusBukti(e.target.checked)} style={{ width: 'auto' }} />
              Hapus bukti lama
            </label>
          )}
        </div>
      </div>
      {salah && <p className="hint" style={{ color: 'var(--bad)' }}>{salah}</p>}
      <div className="acts" style={{ flexWrap: 'wrap' }}>
        <button className="btn" type="button" disabled={busy || (f.status === 'Lunas' && !f.tgl_lunas)} onClick={() => onSimpan(f, file, hapusBukti)}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
        <button className="btn ghost" type="button" onClick={onBatal}>Batal</button>
      </div>
    </div>
  )
}

export default function Tanggungan({ siswa, kelas, me, tahun = [] }) {
  const bisaCatat = me.peran === 'admin' || me.peran === 'wali_kelas'
  const boleh = me.peran === 'sekpim' || me.peran === 'bk' ? kelas.map((k) => k.nama) : kelasBoleh(kelas, me)
  const daftarTahun = useMemo(() => {
    const s = new Set([...tahun.map((t) => t.nama).filter(Boolean), tahunBawaan()])
    return [...s].sort().reverse()
  }, [tahun])
  const [th, setTh] = useState(tahun.find((t) => t.aktif)?.nama || tahunBawaan())
  const [smt, setSmt] = useState(semesterBawaan())
  const [kl, setKl] = useState('')
  const [saring, setSaring] = useState('semua') // semua | lunas | belum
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
    const { data: rows, error } = await sb.from('tanggungan').select('*')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    if (error) {
      setErr(/tanggungan|schema cache/i.test(error.message)
        ? 'Tabel tanggungan belum ada. Jalankan sql/17-tanggungan.sql sekali di Supabase SQL Editor.'
        : 'Gagal memuat: ' + error.message)
      setData({}); return
    }
    setErr('')
    setData(Object.fromEntries(rows.map((r) => [r.nama, r])))
  }, [th, smt, kelasAktif])
  useEffect(() => { muat(); setBuka(null) }, [muat])

  async function simpan(s, f, file, hapusBukti) {
    setBusy(true); setMsg('')
    const lama = data[s.nama]
    let bukti = hapusBukti ? null : lama?.bukti || null
    if (file) {
      const x = await kecilkan(file)
      if (x.size > MAKS) { setBusy(false); setMsg('File bukti terlalu besar (maks 5 MB). Pilih file lain.'); return }
      const ext = x.type === 'application/pdf' ? 'pdf' : (x.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
      const path = `${kelasAktif}/${th.replace('/', '-')}-${smt}/${slug(s.nama)}-${Date.now()}.${ext}`
      const { error: eu } = await sb.storage.from(BUCKET).upload(path, x, { contentType: x.type, upsert: false })
      if (eu) {
        setBusy(false)
        setMsg(/bucket|not found/i.test(eu.message)
          ? 'Penyimpanan bukti belum siap. Jalankan sql/17-tanggungan.sql sekali di Supabase SQL Editor.'
          : 'Gagal mengunggah bukti: ' + eu.message)
        return
      }
      bukti = path
    }
    const { error } = await sb.from('tanggungan').upsert({
      tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, nis: s.nis || null,
      status: f.status, tgl_lunas: f.status === 'Lunas' ? f.tgl_lunas : null,
      keterangan: f.keterangan.trim() || null, bukti, updated_at: new Date().toISOString(),
    }, { onConflict: 'tahun,semester,kelas,nama' })
    if (error) {
      if (file && bukti) await sb.storage.from(BUCKET).remove([bukti])
      setBusy(false); setMsg('Gagal menyimpan: ' + error.message); return
    }
    if (lama?.bukti && lama.bukti !== bukti) await sb.storage.from(BUCKET).remove([lama.bukti])
    setBusy(false)
    setMsg(`Tanggungan ${s.nama} disimpan: ${f.status}.`); setBuka(null); muat()
  }

  async function hapus(s) {
    if (!window.confirm(`Hapus catatan tanggungan ${s.nama}? Status kembali "Belum lunas" dan buktinya ikut terhapus.`)) return
    setBusy(true)
    const r = data[s.nama]
    const { error } = await sb.from('tanggungan').delete().eq('id', r.id)
    if (!error && r.bukti) await sb.storage.from(BUCKET).remove([r.bukti])
    setBusy(false)
    if (error) { setMsg('Gagal menghapus: ' + error.message); return }
    setMsg(`Catatan tanggungan ${s.nama} dihapus.`); muat()
  }

  async function lihatBukti(path) {
    const w = window.open('', '_blank')
    const { data: d, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 600)
    if (error || !d?.signedUrl) { w?.close(); setMsg('Gagal membuka bukti: ' + (error?.message || '')); return }
    if (w) w.location.href = d.signedUrl; else window.location.href = d.signedUrl
  }

  const lunas = (s) => data[s.nama]?.status === 'Lunas'
  const nLunas = murid.filter(lunas).length
  const nBukti = murid.filter((s) => data[s.nama]?.bukti).length
  const tampil = murid.filter((s) => (saring === 'semua' || (saring === 'lunas') === lunas(s))
    && (!cari.trim() || s.nama.toLowerCase().includes(cari.trim().toLowerCase())))
  const sub = `Tahun Pelajaran ${th} · Semester ${smt} · Kelas ${kelasAktif}`

  const unduh = () => unduhXlsx(`tanggungan-${th.replace('/', '-')}-${smt}-${kelasAktif}.xlsx`, [{
    judul: 'Tanggungan',
    baris: [
      ['Daftar Tanggungan Siswa', sub], [],
      ['Lunas', nLunas], ['Belum lunas', murid.length - nLunas], [],
      ['No', 'Nama', 'NIS', 'Status', 'Tanggal lunas', 'Keterangan', 'Bukti'],
      ...murid.map((s, i) => {
        const r = data[s.nama]
        return [i + 1, s.nama, s.nis || '', r?.status || 'Belum lunas', r?.tgl_lunas ? fmtPendek(r.tgl_lunas) : '', r?.keterangan || '', r?.bukti ? 'Ada' : '']
      }),
    ],
    lebar: [6, 34, 14, 14, 18, 30, 10],
  }])

  if (!boleh.length) {
    return <section className="sheet"><p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p></section>
  }

  return (
    <>
      <section className="sheet noprint">
        <h2>Tanggungan</h2>
        <div className="row">
          <div>
            <label htmlFor="tgTh">Tahun pelajaran</label>
            <select id="tgTh" value={th} onChange={(e) => setTh(e.target.value)}>{daftarTahun.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label htmlFor="tgSmt">Semester</label>
            <select id="tgSmt" value={smt} onChange={(e) => setSmt(e.target.value)}><option>Ganjil</option><option>Genap</option></select>
          </div>
          {boleh.length > 1 && (
            <div>
              <label htmlFor="tgKelas">Kelas</label>
              <select id="tgKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>{boleh.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn ghost" type="button" onClick={() => cetakHalaman('tanggungan')}>Cetak daftar / PDF</button>
          <PilihanTtd />
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel</button>
        </div>
        {!bisaCatat && <p className="hint" style={{ marginTop: 10 }}>Anda dapat melihat daftar ini. Pencatatan dilakukan oleh wali kelas atau Admin.</p>}
      </section>

      <KepalaCetak judul="Daftar Tanggungan Siswa" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{murid.length ? Math.round((nLunas / murid.length) * 100) : 0}%</b><span>lunas</span></div>
        <div className="stat"><b>{murid.length}</b><span>siswa</span></div>
        <div className="stat"><b>{nLunas}</b><span>lunas</span></div>
        <div className="stat"><b>{murid.length - nLunas}</b><span>belum lunas</span></div>
        <div className="stat"><b>{nBukti}</b><span>ada bukti</span></div>
      </div>

      <section className="sheet">
        <div className="noprint">
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[['semua', `Semua (${murid.length})`], ['lunas', `Lunas (${nLunas})`], ['belum', `Belum lunas (${murid.length - nLunas})`]].map(([v, l]) => (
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
              <thead><tr><th>No</th><th>Siswa</th><th>Tanggungan</th></tr></thead>
              <tbody>
                {tampil.map((s) => {
                  const r = data[s.nama]
                  const ok = r?.status === 'Lunas'
                  return (
                    <tr key={s.id}>
                      <td>{murid.indexOf(s) + 1}</td>
                      <td><div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div></td>
                      <td>
                        {buka === s.id ? (
                          <FormTanggungan s={s} awal={r} busy={busy} onSimpan={(f, file, hb) => simpan(s, f, file, hb)} onBatal={() => setBuka(null)} />
                        ) : (
                          <>
                            <span className={`tanda ${ok ? 'ok' : 'bad'}`}>{ok ? 'Lunas' : 'Belum lunas'}</span>
                            {(r?.tgl_lunas || r?.keterangan) && (
                              <div className="hint" style={{ marginTop: 4 }}>
                                {r.tgl_lunas ? `Lunas ${fmtPendek(r.tgl_lunas)}` : ''}{r.tgl_lunas && r.keterangan ? ' · ' : ''}{r.keterangan || ''}
                              </div>
                            )}
                            <div className="acts" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                              {r?.bukti
                                ? <button className="btn ghost" type="button" onClick={() => lihatBukti(r.bukti)}>Lihat bukti</button>
                                : r && <span className="hint">Belum ada bukti</span>}
                              {bisaCatat && <button className="btn ghost" type="button" onClick={() => setBuka(s.id)}>{r ? 'Ubah' : 'Catat / unggah bukti'}</button>}
                              {bisaCatat && r && <button className="btn ghost" type="button" disabled={busy} onClick={() => hapus(s)}>Hapus</button>}
                            </div>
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

          <div className="tw printonly">
            <table>
              <thead><tr><th>No</th><th>Nama siswa</th><th>NIS</th><th>Status</th><th>Tanggal lunas</th><th>Keterangan</th><th>Bukti</th></tr></thead>
              <tbody>
                {murid.map((s, i) => {
                  const r = data[s.nama]
                  return (
                    <tr key={s.id}>
                      <td>{i + 1}</td><td>{s.nama}</td><td>{s.nis || ''}</td><td>{r?.status || 'Belum lunas'}</td>
                      <td>{r?.tgl_lunas ? fmtPendek(r.tgl_lunas) : ''}</td><td>{r?.keterangan || ''}</td><td>{r?.bukti ? 'Ada' : ''}</td>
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
