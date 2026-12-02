import { useState } from 'react'
import { sb } from '../supabase'
import { fmtPendek, pesanDb } from '../lib/util'
import Modal from './Modal'
import { IkonPlus, IkonPensil, IkonSampah, IkonCek } from './Ikon'

export default function TahunPelajaran({ tahun, me, reload }) {
  const admin = me.peran === 'admin'
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const baru = () => setForm({ id: null, nama: '', mulai: '', selesai: '', err: '' })
  const ubah = (t) => setForm({ id: t.id, nama: t.nama, mulai: t.mulai || '', selesai: t.selesai || '', err: '' })

  async function simpan() {
    const nama = form.nama.trim()
    if (!nama) { setForm({ ...form, err: 'Nama tahun pelajaran wajib diisi, mis. 2026/2027.' }); return }
    setBusy(true)
    const isi = { nama, mulai: form.mulai || null, selesai: form.selesai || null }
    const { error } = form.id
      ? await sb.from('tahun_pelajaran').update(isi).eq('id', form.id)
      : await sb.from('tahun_pelajaran').insert(isi)
    setBusy(false)
    if (error) {
      setForm({ ...form, err: error.code === '23505' ? `Tahun pelajaran ${nama} sudah ada.` : 'Gagal menyimpan: ' + pesanDb(error) })
      return
    }
    setForm(null); setMsg(`Tahun pelajaran ${nama} disimpan.`)
    await reload()
  }

  async function aktifkan(t) {
    const { error } = await sb.rpc('aktifkan_tahun_pelajaran', { p_id: t.id })
    setMsg(error ? 'Gagal mengaktifkan: ' + error.message : `Tahun pelajaran ${t.nama} dijadikan aktif.`)
    await reload()
  }

  async function hapus(t) {
    if (!confirm(`Hapus tahun pelajaran ${t.nama}?`)) return
    const { error } = await sb.from('tahun_pelajaran').delete().eq('id', t.id)
    setMsg(error ? 'Gagal menghapus: ' + error.message : `Tahun pelajaran ${t.nama} dihapus.`)
    await reload()
  }

  return (
    <>
      <section className="sheet">
        <h2>Tahun pelajaran</h2>
        <p className="hint">Daftar tahun pelajaran. Satu tahun pelajaran dapat ditandai aktif.</p>
        {admin && (
          <button className="btn aksi" type="button" style={{ width: 'auto', padding: '13px 26px' }} onClick={baru}>
            <IkonPlus /> Tambah tahun pelajaran
          </button>
        )}
        {msg && <div role="status" className="hint" style={{ marginBottom: 10 }}>{msg}</div>}
        {!tahun.length ? (
          <div className="empty">Belum ada tahun pelajaran.{admin ? '' : ' Hubungi Admin.'}</div>
        ) : (
          <div className="tw tabel-kelas">
            <table>
              <thead><tr><th>Tahun pelajaran</th><th>Mulai</th><th>Selesai</th><th>Status</th>{admin && <th>Aksi</th>}</tr></thead>
              <tbody>
                {tahun.map((t) => (
                  <tr key={t.id}>
                    <td><b>{t.nama}</b></td>
                    <td>{t.mulai ? fmtPendek(t.mulai) : '-'}</td>
                    <td>{t.selesai ? fmtPendek(t.selesai) : '-'}</td>
                    <td><span className={'badge ' + (t.aktif ? 'on' : 'off')}>{t.aktif ? 'Aktif' : 'Tidak aktif'}</span></td>
                    {admin && (
                      <td>
                        <div className="aksi-ikon">
                          {!t.aktif && <button className="circ kecil" type="button" title="Jadikan aktif" aria-label={`Jadikan ${t.nama} aktif`} onClick={() => aktifkan(t)}><IkonCek /></button>}
                          <button className="circ kecil" type="button" title="Ubah" aria-label={`Ubah ${t.nama}`} onClick={() => ubah(t)}><IkonPensil /></button>
                          <button className="circ kecil" type="button" title="Hapus" aria-label={`Hapus ${t.nama}`} onClick={() => hapus(t)}><IkonSampah /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {form && (
        <Modal judul={form.id ? 'Ubah tahun pelajaran' : 'Tambah tahun pelajaran'} onTutup={() => setForm(null)}>
          <label htmlFor="tpNama">Tahun pelajaran</label>
          <input id="tpNama" placeholder="mis. 2026/2027" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
          <div className="row">
            <div><label htmlFor="tpMulai">Mulai</label><input id="tpMulai" type="date" value={form.mulai} onChange={(e) => setForm({ ...form, mulai: e.target.value })} /></div>
            <div><label htmlFor="tpSelesai">Selesai</label><input id="tpSelesai" type="date" value={form.selesai} onChange={(e) => setForm({ ...form, selesai: e.target.value })} /></div>
          </div>
          {form.err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 10 }}>{form.err}</div>}
          <button className="btn" type="button" disabled={busy} onClick={simpan}>Simpan</button>
        </Modal>
      )}
    </>
  )
}
