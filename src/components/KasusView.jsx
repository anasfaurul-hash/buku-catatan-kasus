import { useMemo, useRef, useState } from 'react'
import { sb } from '../supabase'
import { cetakDokumen } from '../lib/cetak'
import { JENIS, fmt, today, normKelas, jenisUtama, jenisLainnya } from '../lib/util'

const TINGKAT = ['Ringan', 'Sedang', 'Berat']
const kosong = () => ({ tgl: today(), kelas: '', nama: '', jenis: JENIS[0], jenisLain: '', lv: 'Ringan', deskripsi: '', tindak_lanjut: '' })

export default function KasusView({ kasus, siswa, kelas, me, user, reload }) {
  const [f, setF] = useState(kosong)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [fs, setFs] = useState('')
  const [editId, setEditId] = useState(null)
  const formRef = useRef(null)

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))
  const kelasList = useMemo(() => kelas.map((k) => k.nama), [kelas])
  const namaList = useMemo(
    () => siswa.filter((s) => !f.kelas || s.kelas === normKelas(f.kelas)).map((s) => s.nama),
    [siswa, f.kelas]
  )
  const staf = me.peran === 'bk' || me.peran === 'admin'

  const bolehUbah = (k) =>
    k.user_id === user.id || staf || (me.peran === 'wali_kelas' && k.kelas && k.kelas === me.kelas_wali)

  function mulaiUbah(k) {
    setF({
      tgl: k.tgl, kelas: k.kelas || '', nama: k.nama, jenis: jenisUtama(k.jenis), jenisLain: jenisLainnya(k.jenis), lv: k.lv,
      deskripsi: k.deskripsi || '', tindak_lanjut: k.tindak_lanjut || '',
    })
    setEditId(k.id); setErr('')
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function batalUbah() {
    setEditId(null); setErr(''); setF(kosong())
  }

  async function simpan() {
    if (!f.nama.trim()) { setErr('Nama siswa wajib diisi.'); return }
    if (f.jenis === 'Lainnya' && !f.jenisLain.trim()) { setErr('Isi jenis pelanggaran untuk kategori Lainnya.'); return }
    setBusy(true); setErr('')
    const isi = {
      tgl: f.tgl || today(), kelas: normKelas(f.kelas), nama: f.nama.trim(),
      jenis: f.jenis === 'Lainnya' ? `Lainnya: ${f.jenisLain.trim()}` : f.jenis, lv: f.lv,
      deskripsi: f.deskripsi.trim(), tindak_lanjut: f.tindak_lanjut.trim(),
    }
    if (editId) {
      const { data, error } = await sb.from('kasus').update(isi).eq('id', editId).select('id')
      if (error) setErr('Gagal menyimpan perubahan: ' + error.message)
      else if (!data?.length) setErr('Perubahan tidak disimpan: Anda tidak memiliki izin mengubah catatan ini.')
      else { setEditId(null); setF(kosong()); await reload() }
    } else {
      const { error } = await sb.from('kasus').insert(isi)
      if (error) setErr('Gagal menyimpan: ' + error.message)
      else { setF((p) => ({ ...p, nama: '', deskripsi: '', tindak_lanjut: '' })); await reload() }
    }
    setBusy(false)
  }

  async function toggle(k) {
    await sb.from('kasus').update({ selesai: !k.selesai }).eq('id', k.id)
    reload()
  }

  async function hapus(k) {
    if (!confirm('Hapus catatan ini?')) return
    await sb.from('kasus').delete().eq('id', k.id)
    reload()
  }

  const needle = q.toLowerCase().trim()
  const rows = kasus.filter((k) => {
    if (fs === 'buka' && k.selesai) return false
    if (fs === 'selesai' && !k.selesai) return false
    return !needle || `${k.nama} ${k.deskripsi} ${k.jenis} ${k.kelas}`.toLowerCase().includes(needle)
  })

  return (
    <>
      <section className="sheet" ref={formRef}>
        <h2>{editId ? 'Ubah catatan kasus' : 'Catat kasus baru'}</h2>
        {editId && <p className="hint">Anda sedang mengubah catatan untuk <b>{f.nama || 'siswa'}</b>.</p>}
        <div className="row">
          <div><label htmlFor="fTgl">Tanggal</label><input id="fTgl" type="date" value={f.tgl} onChange={set('tgl')} /></div>
          <div>
            <label htmlFor="fKelas">Kelas</label>
            <input id="fKelas" list="dlKelas" placeholder="mis. 8B" autoComplete="off" value={f.kelas} onChange={set('kelas')} />
            <datalist id="dlKelas">{kelasList.map((k) => <option key={k} value={k} />)}</datalist>
          </div>
        </div>
        <label htmlFor="fNama">Nama siswa</label>
        <input id="fNama" list="dlNama" placeholder="Nama lengkap" autoComplete="off" value={f.nama} onChange={set('nama')} />
        <datalist id="dlNama">{namaList.map((n, i) => <option key={n + i} value={n} />)}</datalist>
        <label htmlFor="fJenis">Jenis kasus</label>
        <select id="fJenis" value={f.jenis} onChange={set('jenis')}>
          {(JENIS.includes(f.jenis) ? JENIS : [f.jenis, ...JENIS]).map((j) => <option key={j}>{j}</option>)}
        </select>
        {f.jenis === 'Lainnya' && (
          <>
            <label htmlFor="fJenisLain">Jenis pelanggaran (wajib diisi)</label>
            <input id="fJenisLain" required placeholder="Tuliskan jenis pelanggaran" autoFocus value={f.jenisLain} onChange={set('jenisLain')} />
          </>
        )}
        <label>Tingkat</label>
        <div className="seg" role="radiogroup">
          {TINGKAT.map((t) => (
            <label key={t}>
              <input type="radio" name="lv" value={t} checked={f.lv === t} onChange={set('lv')} /><span>{t}</span>
            </label>
          ))}
        </div>
        <label htmlFor="fDesk">Kronologi singkat</label>
        <textarea id="fDesk" placeholder="Apa yang terjadi, kapan, dan di mana?" value={f.deskripsi} onChange={set('deskripsi')} />
        <label htmlFor="fTL">Tindak lanjut</label>
        <input id="fTL" placeholder="mis. Teguran lisan, panggil orang tua" value={f.tindak_lanjut} onChange={set('tindak_lanjut')} />
        <button className="btn" type="button" disabled={busy} onClick={simpan}>{editId ? 'Simpan perubahan' : 'Simpan catatan'}</button>
        {editId && <button className="btn ghost" type="button" style={{ marginTop: 12 }} onClick={batalUbah}>Batal</button>}
        <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 8 }}>{err}</div>
      </section>

      <section className="list">
        <div className="bar">
          <input type="search" placeholder="Cari nama atau isi catatan" aria-label="Cari" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Filter status" value={fs} onChange={(e) => setFs(e.target.value)}>
            <option value="">Semua</option><option value="buka">Belum selesai</option><option value="selesai">Selesai</option>
          </select>
        </div>
        {!rows.length && (
          <div className="empty">
            {kasus.length ? 'Tidak ada catatan yang cocok dengan pencarian.' : 'Belum ada catatan. Isi formulir di atas untuk mencatat kasus pertama.'}
          </div>
        )}
        {rows.map((k) => {
          const mine = k.user_id === user.id
          return (
            <article key={k.id} className={'item' + (k.selesai ? ' done' : '') + (k.id === editId ? ' editing' : '')}>
              <div className="top"><strong>{k.nama}</strong><span className={'tag ' + k.lv}>{k.lv}</span></div>
              <div className="meta">
                {fmt(k.tgl)}{k.kelas ? ` · Kelas ${k.kelas}` : ''} · {k.jenis}
                {!mine && ` · oleh ${k.guru?.nama || k.guru?.email || 'guru lain'}`}
              </div>
              {k.deskripsi && <p>{k.deskripsi}</p>}
              {k.tindak_lanjut && <div className="fu">Tindak lanjut: {k.tindak_lanjut}</div>}
              <div className="acts">
                {(mine || staf || (me.peran === 'wali_kelas' && k.kelas && k.kelas === me.kelas_wali)) && (
                  <button className="btn ghost" type="button" onClick={() => toggle(k)}>
                    {k.selesai ? 'Buka kembali' : 'Tandai selesai'}
                  </button>
                )}
                <button className="btn ghost" type="button" onClick={() => cetakDokumen({ tipe: 'kasus', k, oleh: mine ? me.nama || user.email : k.guru?.nama || k.guru?.email || '' })}>Cetak</button>
                {bolehUbah(k) && <button className="btn ghost" type="button" onClick={() => mulaiUbah(k)}>Ubah</button>}
                {mine && <button className="btn ghost" type="button" onClick={() => hapus(k)}>Hapus</button>}
              </div>
            </article>
          )
        })}
      </section>
    </>
  )
}
