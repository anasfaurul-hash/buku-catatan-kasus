import { useCallback, useEffect, useRef, useState } from 'react'
import { sb } from '../supabase'
import { LABEL, urutKelas, pesanDb } from '../lib/util'
import { bacaFileGuru } from '../lib/excel'

const kosong = { nama: '', email: '', nip: '', no_hp: '', mapel: '', peran: 'guru', kelas_wali: '' }

export default function TambahGuru({ onDone }) {
  const [kelas, setKelas] = useState([])
  const [f, setF] = useState(kosong)
  const [msg, setMsg] = useState('')
  const [pending, setPending] = useState(null)
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [undangan, setUndangan] = useState([])
  const fileRef = useRef(null)
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))

  const muatUndangan = useCallback(async () => {
    const { data } = await sb.from('guru_undangan').select('*').order('created_at', { ascending: false })
    setUndangan(data || [])
  }, [])

  useEffect(() => {
    sb.from('kelas').select('nama').then(({ data }) => setKelas((data || []).map((k) => k.nama).sort(urutKelas)))
    muatUndangan()
  }, [muatUndangan])

  async function kirim(rows) {
    const { data, error } = await sb.rpc('tambah_data_guru', { p_rows: rows })
    if (error) throw new Error(pesanDb(error))
    await muatUndangan()
    onDone()
    return `${data.menunggu} guru menunggu mendaftar, ${data.diperbarui} guru yang sudah punya akun diperbarui.`
  }

  async function tambah() {
    if (!f.nama.trim() || !f.email.trim()) { setMsg('Nama dan email wajib diisi.'); return }
    setBusy(true)
    try {
      const peran = f.kelas_wali && f.peran === 'guru' ? 'wali_kelas' : f.peran
      setMsg(await kirim([{ ...f, nama: f.nama.trim(), email: f.email.trim().toLowerCase(), peran }]))
      setF(kosong)
    } catch (e) { setMsg('Gagal menambah: ' + e.message) }
    setBusy(false)
  }

  async function pilihFile(e) {
    const file = e.target.files[0]
    setPending(null)
    if (!file) { setInfo(''); return }
    setInfo('Membaca file…')
    try {
      const p = await bacaFileGuru(file)
      if (!p.rows.length) { setInfo('Tidak ada baris yang valid. Nama dan Email wajib diisi.'); return }
      setPending(p.rows)
      setInfo(`Ditemukan ${p.rows.length} guru` + (p.skip ? ` (${p.skip} baris dilewati karena nama atau email tidak valid)` : '') + '.')
    } catch (ex) { setInfo('Gagal membaca file: ' + ex.message) }
  }

  async function simpanImpor() {
    setBusy(true)
    try {
      setInfo(await kirim(pending))
      setPending(null)
      if (fileRef.current) fileRef.current.value = ''
    } catch (ex) { setInfo('Gagal menyimpan: ' + ex.message) }
    setBusy(false)
  }

  async function hapusUndangan(email) {
    if (!confirm(`Hapus data ${email} dari daftar yang menunggu mendaftar?`)) return
    await sb.from('guru_undangan').delete().eq('email', email)
    muatUndangan()
  }

  return (
    <section className="sheet">
      <h2>Tambah data guru</h2>
      <p className="hint">
        Guru yang ditambahkan perlu <b>mendaftar di halaman login dengan email yang sama</b>; datanya (peran, kelas wali, dan lainnya)
        terpasang otomatis. Jika emailnya sudah punya akun, datanya langsung diperbarui.
      </p>
      <div className="row">
        <div><label htmlFor="tNama">Nama lengkap</label><input id="tNama" value={f.nama} onChange={set('nama')} /></div>
        <div><label htmlFor="tEmail">Email</label><input id="tEmail" type="email" value={f.email} onChange={set('email')} /></div>
        <div><label htmlFor="tNip">NIP</label><input id="tNip" inputMode="numeric" value={f.nip} onChange={set('nip')} /></div>
        <div><label htmlFor="tHp">No. HP</label><input id="tHp" type="tel" value={f.no_hp} onChange={set('no_hp')} /></div>
        <div><label htmlFor="tMapel">Mata pelajaran</label><input id="tMapel" value={f.mapel} onChange={set('mapel')} /></div>
        <div>
          <label htmlFor="tPeran">Peran</label>
          <select id="tPeran" value={f.peran} onChange={set('peran')}>
            {Object.entries(LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="tKelas">Kelas yang diwalikan</label>
          <select id="tKelas" value={f.kelas_wali} onChange={set('kelas_wali')}>
            <option value="">(bukan wali kelas)</option>
            {kelas.map((k) => <option key={k}>{k}</option>)}
          </select>
        </div>
      </div>
      <button className="btn" type="button" disabled={busy} onClick={tambah}>Tambah guru</button>
      {msg && <div role="status" className="hint" style={{ marginTop: 10 }}>{msg}</div>}

      <details style={{ marginTop: 22 }}>
        <summary>Impor banyak guru dari Excel</summary>
        <p className="hint" style={{ marginTop: 10 }}>
          Kolom: <b>Nama</b>, <b>Email</b>, NIP, No HP, Mapel, Peran, Kelas Wali. <a href="/template-data-guru.xlsx" download>Unduh template Excel</a>.
        </p>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" aria-label="Pilih file Excel guru" onChange={pilihFile} />
        <div role="status" className="hint" style={{ marginTop: 12 }}>{info}</div>
        {pending && (
          <button className="btn" type="button" disabled={busy} onClick={simpanImpor}>Simpan {pending.length} guru</button>
        )}
      </details>

      {undangan.length > 0 && (
        <>
          <h2 style={{ marginTop: 26 }}>Menunggu mendaftar ({undangan.length})</h2>
          {undangan.map((u) => (
            <div className="gitem" key={u.email}>
              <div className="top">
                <strong>{u.nama || u.email}</strong>
                <button className="btn ghost" type="button" onClick={() => hapusUndangan(u.email)}>Hapus</button>
              </div>
              <div className="meta">
                {u.email} · {LABEL[u.peran]}{u.kelas_wali ? ` ${u.kelas_wali}` : ''}{u.mapel ? ` · ${u.mapel}` : ''}
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  )
}
