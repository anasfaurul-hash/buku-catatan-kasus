import { useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { urutKelas, pesanDb } from '../lib/util'
import { cetakDokumen } from '../lib/cetak'
import Modal from './Modal'
import { IkonMata, IkonCetak } from './Ikon'

const STATUS = ['Aktif', 'Mutasi', 'Lulus', 'Keluar']
const KOLOM = ['nis', 'nisn', 'nama', 'jk', 'kelas', 'status', 'tempat_lahir', 'tgl_lahir', 'alamat', 'nama_ayah', 'nama_ibu', 'nama_wali', 'no_hp_ortu', 'tgl_masuk']
const TEKS = ['nis', 'nisn', 'tempat_lahir', 'alamat', 'nama_ayah', 'nama_ibu', 'nama_wali', 'no_hp_ortu']
const TGL = ['tgl_lahir', 'tgl_masuk']

export default function BukuInduk({ siswa, kelas, me, reload }) {
  const admin = me.peran === 'admin'
  const [q, setQ] = useState('')
  const [kf, setKf] = useState('')
  const [st, setSt] = useState('Aktif')
  const [batas, setBatas] = useState(50)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { setBatas(50) }, [q, kf, st])

  const kelasList = useMemo(() => [...new Set([...kelas.map((k) => k.nama), ...siswa.map((s) => s.kelas)])].sort(urutKelas), [kelas, siswa])
  const needle = q.toLowerCase().trim()
  const daftar = useMemo(() => siswa
    .filter((s) => (!kf || s.kelas === kf) && (!st || (s.status || 'Aktif') === st)
      && (!needle || `${s.nama} ${s.nis || ''} ${s.nisn || ''}`.toLowerCase().includes(needle)))
    .sort((a, b) => urutKelas(a.kelas, b.kelas) || a.nama.localeCompare(b.nama, 'id')), [siswa, kf, st, needle])

  const buka = (s) => {
    const f = { id: s.id, err: '' }
    KOLOM.forEach((k) => { f[k] = s[k] ?? '' })
    f.status = s.status || 'Aktif'
    setForm(f)
  }

  async function simpan() {
    if (!form.nama.trim()) { setForm({ ...form, err: 'Nama wajib diisi.' }); return }
    setBusy(true)
    const isi = {}
    TEKS.forEach((k) => { isi[k] = form[k].trim() || null })
    TGL.forEach((k) => { isi[k] = form[k] || null })
    Object.assign(isi, { nama: form.nama.trim(), jk: form.jk || null, kelas: form.kelas, status: form.status })
    const { error } = await sb.from('siswa').update(isi).eq('id', form.id)
    setBusy(false)
    if (error) {
      setForm({ ...form, err: error.code === '23505' ? 'NIS sudah dipakai siswa lain.' : 'Gagal menyimpan: ' + pesanDb(error) })
      return
    }
    setForm(null)
    await reload()
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const ro = !admin

  return (
    <>
      <section className="sheet">
        <h2>Buku induk</h2>
        <p className="hint">Data lengkap siswa. {admin ? 'Klik ikon mata untuk melihat atau mengubah, ikon printer untuk mencetak.' : 'Hanya Admin yang dapat mengubah data.'}</p>
        <div className="bar">
          <input type="search" placeholder="Cari nama, NIS, atau NISN" aria-label="Cari siswa" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="row" style={{ marginBottom: 12 }}>
          <select aria-label="Filter kelas" value={kf} onChange={(e) => setKf(e.target.value)}>
            <option value="">Semua kelas</option>{kelasList.map((k) => <option key={k}>{k}</option>)}
          </select>
          <select aria-label="Filter status" value={st} onChange={(e) => setSt(e.target.value)}>
            <option value="">Semua status</option>{STATUS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="hint">{daftar.length} siswa</div>
        {!daftar.length ? <div className="empty">Tidak ada siswa yang cocok.</div> : (
          <div className="tw tabel-kelas">
            <table>
              <thead><tr><th>No</th><th>Nama</th><th>NIS</th><th>Kelas</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {daftar.slice(0, batas).map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    <td><b>{s.nama}</b></td>
                    <td>{s.nis || '-'}</td>
                    <td>{s.kelas}</td>
                    <td><span className={'badge ' + ((s.status || 'Aktif') === 'Aktif' ? 'on' : 'off')}>{s.status || 'Aktif'}</span></td>
                    <td>
                      <div className="aksi-ikon">
                        <button className="circ kecil" type="button" title={admin ? 'Lihat / ubah' : 'Lihat'} aria-label={`Buka buku induk ${s.nama}`} onClick={() => buka(s)}><IkonMata /></button>
                        <button className="circ kecil" type="button" title="Cetak buku induk" aria-label={`Cetak buku induk ${s.nama}`} onClick={() => cetakDokumen({ tipe: 'induk', s })}><IkonCetak /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {daftar.length > batas && (
          <button className="btn ghost" type="button" style={{ marginTop: 14 }} onClick={() => setBatas((b) => b + 50)}>Tampilkan 50 lagi</button>
        )}
      </section>

      {form && (
        <Modal judul={`Buku induk — ${form.nama}`} onTutup={() => setForm(null)}>
          <div className="row">
            <div><label htmlFor="biNis">NIS</label><input id="biNis" disabled={ro} value={form.nis} onChange={set('nis')} /></div>
            <div><label htmlFor="biNisn">NISN</label><input id="biNisn" disabled={ro} value={form.nisn} onChange={set('nisn')} /></div>
          </div>
          <label htmlFor="biNama">Nama lengkap</label>
          <input id="biNama" disabled={ro} value={form.nama} onChange={set('nama')} />
          <div className="row">
            <div>
              <label htmlFor="biJk">Jenis kelamin</label>
              <select id="biJk" disabled={ro} value={form.jk} onChange={set('jk')}>
                <option value="">-</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
              </select>
            </div>
            <div>
              <label htmlFor="biKelas">Kelas</label>
              <select id="biKelas" disabled={ro} value={form.kelas} onChange={set('kelas')}>
                {kelasList.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
          </div>
          <div className="row">
            <div><label htmlFor="biTempat">Tempat lahir</label><input id="biTempat" disabled={ro} value={form.tempat_lahir} onChange={set('tempat_lahir')} /></div>
            <div><label htmlFor="biLahir">Tanggal lahir</label><input id="biLahir" type="date" disabled={ro} value={form.tgl_lahir} onChange={set('tgl_lahir')} /></div>
          </div>
          <label htmlFor="biAlamat">Alamat</label>
          <textarea id="biAlamat" disabled={ro} style={{ minHeight: 64 }} value={form.alamat} onChange={set('alamat')} />
          <div className="row">
            <div><label htmlFor="biAyah">Nama ayah</label><input id="biAyah" disabled={ro} value={form.nama_ayah} onChange={set('nama_ayah')} /></div>
            <div><label htmlFor="biIbu">Nama ibu</label><input id="biIbu" disabled={ro} value={form.nama_ibu} onChange={set('nama_ibu')} /></div>
          </div>
          <div className="row">
            <div><label htmlFor="biWali">Nama wali</label><input id="biWali" disabled={ro} value={form.nama_wali} onChange={set('nama_wali')} /></div>
            <div><label htmlFor="biHp">No. HP orang tua / wali</label><input id="biHp" type="tel" disabled={ro} value={form.no_hp_ortu} onChange={set('no_hp_ortu')} /></div>
          </div>
          <div className="row">
            <div><label htmlFor="biMasuk">Tanggal masuk</label><input id="biMasuk" type="date" disabled={ro} value={form.tgl_masuk} onChange={set('tgl_masuk')} /></div>
            <div>
              <label htmlFor="biStatus">Status</label>
              <select id="biStatus" disabled={ro} value={form.status} onChange={set('status')}>
                {STATUS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          {form.err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 10 }}>{form.err}</div>}
          {admin && <button className="btn" type="button" disabled={busy} onClick={simpan}>Simpan</button>}
          <button className="btn ghost aksi" type="button" style={{ marginTop: 12 }} onClick={() => cetakDokumen({ tipe: 'induk', s: { ...form } })}><IkonCetak /> Cetak</button>
        </Modal>
      )}
    </>
  )
}
