import { useEffect, useRef, useState } from 'react'
import { SEKOLAH } from '../config/sekolah'
import { useTtd, simpanTtd, hapusTtd, olahFile, rapikanKanvas, kunciWali, usePakaiTtd } from '../lib/ttd'

/** Kotak centang untuk menyertakan/menyembunyikan stempel dan tanda tangan pada cetakan. */
export function PilihanTtd() {
  const [v, ubah] = usePakaiTtd()
  return (
    <label className="pilih-ttd noprint">
      <input type="checkbox" checked={v} onChange={(e) => ubah(e.target.checked)} />
      Pakai stempel &amp; tanda tangan
    </label>
  )
}

/** Papan untuk menggambar tanda tangan langsung dengan jari / mouse. */
function PadTtd({ onPakai, onBatal }) {
  const ref = useRef(null)
  const gores = useRef(false)
  const ada = useRef(false)

  useEffect(() => {
    const c = ref.current
    const r = c.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr)
    const ctx = c.getContext('2d')
    ctx.scale(dpr, dpr)
    ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b1f5c'
  }, [])

  const titik = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const mulai = (e) => {
    e.preventDefault(); ref.current.setPointerCapture(e.pointerId); gores.current = true
    const ctx = ref.current.getContext('2d'); const [x, y] = titik(e)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); ada.current = true
  }
  const gerak = (e) => {
    if (!gores.current) return
    const ctx = ref.current.getContext('2d'); const [x, y] = titik(e)
    ctx.lineTo(x, y); ctx.stroke()
  }
  const selesai = () => { gores.current = false }
  const bersih = () => {
    const c = ref.current; c.getContext('2d').clearRect(0, 0, c.width, c.height); ada.current = false
  }

  return (
    <div className="ttd-pad">
      <canvas ref={ref} onPointerDown={mulai} onPointerMove={gerak} onPointerUp={selesai} onPointerCancel={selesai} aria-label="Area menggambar tanda tangan" />
      <div className="acts" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <button className="btn ghost" type="button" onClick={bersih}>Ulangi</button>
        <button className="btn ghost" type="button" onClick={onBatal}>Batal</button>
        <button className="btn ghost" type="button" onClick={() => { if (ada.current) onPakai(rapikanKanvas(ref.current, false)) }}>Pakai gambar ini</button>
      </div>
    </div>
  )
}

function ItemTtd({ kunci, judul, stempel = false, namaTetap = '', bisaNama = false }) {
  const ambil = useTtd([kunci])
  const ada = ambil(kunci)
  const [baru, setBaru] = useState('')
  const [nama, setNama] = useState('')
  const [hapusLatar, setHapusLatar] = useState(true)
  const [pad, setPad] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef(null)

  useEffect(() => { setBaru(''); setPad(false); setMsg('') }, [kunci])
  useEffect(() => { setNama(ada?.nama || '') }, [kunci, ada?.nama])

  async function pilihFile(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setMsg('')
    try { setBaru(await olahFile(f, hapusLatar)) } catch (er) { setMsg(er.message) }
  }

  async function simpan() {
    const gambar = baru || ada?.gambar
    if (!gambar) return
    setBusy(true); setMsg('')
    try { await simpanTtd(kunci, gambar, bisaNama ? nama.trim() : ''); setBaru(''); setMsg('Tersimpan.') } catch (er) { setMsg('Gagal menyimpan: ' + er.message) }
    setBusy(false)
  }

  async function hapus() {
    if (!window.confirm(`Hapus ${stempel ? 'stempel' : 'tanda tangan'} ini?`)) return
    setBusy(true); setMsg('')
    try { await hapusTtd(kunci); setBaru(''); setMsg('Dihapus.') } catch (er) { setMsg('Gagal menghapus: ' + er.message) }
    setBusy(false)
  }

  const tampil = baru || ada?.gambar
  const namaBerubah = bisaNama && ada && nama.trim() !== (ada.nama || '')

  return (
    <div className="gitem ttd-item">
      <strong>{judul}</strong>
      {namaTetap && <div className="meta">{namaTetap}</div>}
      <div className={`ttd-pratinjau${stempel ? ' bulat' : ''}`}>
        {tampil ? <img src={tampil} alt={`Pratinjau ${judul}`} /> : <span className="hint" style={{ margin: 0 }}>Belum ada {stempel ? 'stempel' : 'tanda tangan'}</span>}
      </div>
      {baru && <p className="hint" style={{ margin: '6px 0 0' }}>Pratinjau baru, belum disimpan.</p>}
      {bisaNama && (
        <>
          <label htmlFor={'nm-' + kunci}>Nama yang tercetak di bawah tanda tangan</label>
          <input id={'nm-' + kunci} placeholder="mis. Ahmad Fauzi, S.Pd." value={nama} onChange={(e) => setNama(e.target.value)} />
        </>
      )}
      {pad ? (
        <PadTtd onBatal={() => setPad(false)} onPakai={(g) => { setBaru(g); setPad(false) }} />
      ) : (
        <>
          <label className="pilih-ttd" style={{ marginTop: 10 }}>
            <input type="checkbox" checked={hapusLatar} onChange={(e) => setHapusLatar(e.target.checked)} />
            Hapus latar putih (untuk foto/scan di kertas putih)
          </label>
          <input ref={file} type="file" accept="image/*" hidden onChange={pilihFile} />
          <div className="acts" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => file.current?.click()}>Unggah gambar</button>
            {!stempel && <button className="btn ghost" type="button" disabled={busy} onClick={() => setPad(true)}>Gambar langsung</button>}
            {(baru || namaBerubah) && <button className="btn ghost" type="button" disabled={busy} onClick={simpan}>Simpan</button>}
            {baru && <button className="btn ghost" type="button" disabled={busy} onClick={() => setBaru('')}>Batal</button>}
            {ada && !baru && <button className="btn ghost" type="button" disabled={busy} onClick={hapus}>Hapus</button>}
          </div>
        </>
      )}
      <div role="status" className="hint" style={{ marginTop: 6 }}>{msg}</div>
    </div>
  )
}

/** Halaman pengaturan stempel & tanda tangan, mengikuti peran akun. */
export default function PengaturanTtd({ me, kelas = [] }) {
  const peran = me.peran
  const [kls, setKls] = useState('')
  const daftarKelas = kelas.map((k) => k.nama).filter(Boolean)
  useEffect(() => { if (!kls && daftarKelas.length) setKls(daftarKelas[0]) }, [kls, daftarKelas.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  const admin = peran === 'admin'
  const punya = admin || peran === 'bk' || peran === 'sekpim' || (peran === 'wali_kelas' && me.kelas_wali)

  return (
    <section className="sheet">
      <h2>Stempel &amp; tanda tangan</h2>
      <p className="hint">
        Gambar di sini ikut tercetak di kolom tanda tangan semua dokumen dan rekap. Stempel madrasah ditempel di samping tanda tangan Kepala Madrasah.
        Pakai foto/scan tanda tangan dengan tinta gelap di kertas putih, atau gambar langsung di layar.
      </p>
      <PilihanTtd />
      {!punya && <p className="hint" style={{ marginTop: 12 }}>Tanda tangan diatur oleh Admin dan wali kelas masing-masing.</p>}
      <div className="ttd-grid">
        {admin && <ItemTtd kunci="stempel" judul="Stempel madrasah" stempel />}
        {admin && <ItemTtd kunci="kepala" judul="Tanda tangan Kepala Madrasah" namaTetap={SEKOLAH.kepala} />}
        {(admin || peran === 'sekpim') && <ItemTtd kunci="sekpim" judul="Tanda tangan Sekpim" namaTetap={SEKOLAH.sekpim} />}
        {(admin || peran === 'bk') && <ItemTtd kunci="bk" judul="Tanda tangan Guru BK" namaTetap={SEKOLAH.bk} />}
        {peran === 'wali_kelas' && me.kelas_wali && (
          <ItemTtd kunci={kunciWali(me.kelas_wali)} judul={`Tanda tangan Wali Kelas ${me.kelas_wali}`} bisaNama />
        )}
      </div>
      {admin && daftarKelas.length > 0 && (
        <>
          <label htmlFor="ttdKelas">Tanda tangan wali kelas</label>
          <select id="ttdKelas" value={kls} onChange={(e) => setKls(e.target.value)}>
            {daftarKelas.map((n) => <option key={n} value={n}>Kelas {n}</option>)}
          </select>
          {kls && <ItemTtd kunci={kunciWali(kls)} judul={`Tanda tangan Wali Kelas ${kls}`} bisaNama />}
        </>
      )}
    </section>
  )
}
