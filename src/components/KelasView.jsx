import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { normKelas, tingkatDari, urutKelas, pesanDb } from '../lib/util'
import Modal from './Modal'
import { IkonPlus, IkonRefresh, IkonOrang, IkonPanah, IkonPensil, IkonSampah } from './Ikon'

export default function KelasView({ kelas, siswa, me, reload, reloadSiswa, reloadMe, onKelola }) {
  const admin = me.peran === 'admin'
  const lihatGuru = admin || me.peran === 'bk' || me.peran === 'wali_kelas'
  const [guru, setGuru] = useState([])
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState(null)
  const [naik, setNaik] = useState(null)
  const [busy, setBusy] = useState(false)

  const loadGuru = useCallback(async () => {
    if (!lihatGuru) return
    const { data } = await sb.from('guru').select('id,nama,email,kelas_wali,peran,aktif').order('nama')
    setGuru(data || [])
  }, [lihatGuru])
  useEffect(() => { loadGuru() }, [loadGuru])

  const jumlah = useMemo(() => {
    const m = {}
    siswa.forEach((s) => { m[s.kelas] = (m[s.kelas] || 0) + 1 })
    return m
  }, [siswa])
  const daftar = useMemo(() => [...kelas].sort((a, b) => urutKelas(a.nama, b.nama)), [kelas])
  const waliDari = (k) => guru.find((g) => g.kelas_wali === k)

  const bukaTambah = () => setForm({ mode: 'tambah', lama: '', nama: '', wali: '', waliAwal: '', aktif: true, err: '' })
  const bukaUbah = (k) => {
    const w = waliDari(k.nama)?.id || ''
    setForm({ mode: 'ubah', lama: k.nama, nama: k.nama, wali: w, waliAwal: w, aktif: k.aktif !== false, err: '' })
  }
  const galat = (f, err) => setForm({ ...f, err })

  async function simpanForm() {
    const f = form
    const n = normKelas(f.nama)
    if (!n) { galat(f, 'Nama kelas wajib diisi.'); return }
    setBusy(true)
    const isi = { nama: n, tingkat: tingkatDari(n), aktif: f.aktif }
    const { error } = f.mode === 'tambah'
      ? await sb.from('kelas').insert(isi)
      : await sb.from('kelas').update(isi).eq('nama', f.lama)
    if (error) {
      galat(f, error.code === '23505' ? `Kelas ${n} sudah ada.` : 'Gagal menyimpan: ' + pesanDb(error))
      setBusy(false); return
    }
    if ((f.wali || '') !== (f.waliAwal || '')) {
      const r = await sb.rpc('atur_wali_kelas', { p_kelas: n, p_guru: f.wali || null })
      if (r.error) {
        galat(f, 'Kelas tersimpan, tetapi wali kelas gagal diatur: ' + r.error.message)
        setBusy(false); await reload(); return
      }
    }
    setForm(null); setMsg(`Kelas ${n} disimpan.`)
    await Promise.all([reload(), reloadSiswa(), loadGuru(), reloadMe()])
    setBusy(false)
  }

  async function hapus(k) {
    if (!confirm(`Hapus kelas ${k.nama}?`)) return
    const { error } = await sb.from('kelas').delete().eq('nama', k.nama)
    if (error) {
      setMsg(error.code === '23503' ? `Kelas ${k.nama} masih memiliki siswa. Pindahkan siswanya dulu.` : 'Gagal menghapus: ' + pesanDb(error))
      return
    }
    setMsg(`Kelas ${k.nama} dihapus.`)
    await Promise.all([reload(), loadGuru(), reloadMe()])
  }

  async function jalankanNaik() {
    const n = naik
    if (!n.target) { setNaik({ ...n, err: 'Pilih kelas tujuan.' }); return }
    const lulus = n.target === '__LULUS__'
    const tanya = lulus ? `Luluskan semua siswa aktif kelas ${n.dari}?` : `Pindahkan semua siswa aktif kelas ${n.dari} ke kelas ${n.target}?`
    if (!confirm(tanya)) return
    setBusy(true)
    const { data, error } = lulus
      ? await sb.rpc('luluskan_kelas', { p_kelas: n.dari })
      : await sb.rpc('pindah_siswa_kelas', { p_dari: n.dari, p_ke: n.target })
    setBusy(false)
    if (error) { setNaik({ ...n, err: 'Gagal: ' + error.message }); return }
    setMsg(lulus ? `${data} siswa kelas ${n.dari} diluluskan.` : `${data} siswa dipindahkan dari ${n.dari} ke ${n.target}.`)
    setNaik(null)
    await reloadSiswa()
  }

  const segarkan = async () => { await Promise.all([reload(), reloadSiswa(), loadGuru()]); setMsg('Data diperbarui.') }

  return (
    <>
      <section className="sheet">
        <h2>Kelas</h2>
        <p className="hint">Atur kelas, wali kelas, dan pindahkan siswa saat kenaikan kelas.</p>
        {admin && (
          <button className="btn aksi" type="button" style={{ width: 'auto', padding: '13px 26px' }} onClick={bukaTambah}>
            <IkonPlus /> Tambah Kelas
          </button>
        )}
        {msg && <div role="status" className="hint" style={{ marginBottom: 10 }}>{msg}</div>}

        <div className="ringkas-baris">
          <span className="hint" style={{ margin: 0 }}>{daftar.length} kelas · {siswa.length} siswa aktif</span>
          <button className="circ kecil" type="button" aria-label="Segarkan data" title="Segarkan" onClick={segarkan}><IkonRefresh /></button>
        </div>

        {!daftar.length ? (
          <div className="empty">Belum ada kelas. {admin ? 'Tambahkan kelas atau impor siswa dari Excel.' : ''}</div>
        ) : (
          <div className="tw tabel-kelas">
            <table>
              <thead><tr><th>Kelas</th><th>Wali Kelas</th><th>Siswa</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {daftar.map((k) => {
                  const w = waliDari(k.nama)
                  const aktif = k.aktif !== false
                  return (
                    <tr key={k.nama}>
                      <td><b>{k.nama}</b></td>
                      <td>{w ? w.nama || w.email : '-'}</td>
                      <td>{jumlah[k.nama] || 0}</td>
                      <td><span className={'badge ' + (aktif ? 'on' : 'off')}>{aktif ? 'Aktif' : 'Nonaktif'}</span></td>
                      <td>
                        <div className="aksi-ikon">
                          <button className="circ kecil" type="button" title="Lihat siswa" aria-label={`Lihat siswa kelas ${k.nama}`} onClick={() => onKelola(k.nama)}><IkonOrang /></button>
                          {admin && (
                            <>
                              <button className="circ kecil" type="button" title="Naik kelas / pindahkan siswa" aria-label={`Pindahkan siswa kelas ${k.nama}`} onClick={() => setNaik({ dari: k.nama, target: '', err: '' })}><IkonPanah /></button>
                              <button className="circ kecil" type="button" title="Ubah kelas" aria-label={`Ubah kelas ${k.nama}`} onClick={() => bukaUbah(k)}><IkonPensil /></button>
                              <button className="circ kecil" type="button" title="Hapus kelas" aria-label={`Hapus kelas ${k.nama}`} onClick={() => hapus(k)}><IkonSampah /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {form && (
        <Modal judul={form.mode === 'tambah' ? 'Tambah kelas' : `Ubah kelas ${form.lama}`} onTutup={() => setForm(null)}>
          <label htmlFor="kfNama">Nama kelas</label>
          <input id="kfNama" placeholder="mis. 8D" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
          <label htmlFor="kfWali">Wali kelas</label>
          <select id="kfWali" value={form.wali} onChange={(e) => setForm({ ...form, wali: e.target.value })}>
            <option value="">(belum ada)</option>
            {guru.filter((g) => g.aktif || g.id === form.waliAwal).map((g) => <option key={g.id} value={g.id}>{g.nama || g.email}</option>)}
          </select>
          <label htmlFor="kfStatus">Status</label>
          <select id="kfStatus" value={form.aktif ? '1' : '0'} onChange={(e) => setForm({ ...form, aktif: e.target.value === '1' })}>
            <option value="1">Aktif</option><option value="0">Nonaktif</option>
          </select>
          {form.err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 10 }}>{form.err}</div>}
          <button className="btn" type="button" disabled={busy} onClick={simpanForm}>Simpan</button>
        </Modal>
      )}

      {naik && (
        <Modal judul={`Naik kelas — ${naik.dari}`} onTutup={() => setNaik(null)}>
          <p className="hint">{jumlah[naik.dari] || 0} siswa aktif di kelas {naik.dari} akan dipindahkan sekaligus.</p>
          <label htmlFor="nkTujuan">Pindahkan ke</label>
          <select id="nkTujuan" value={naik.target} onChange={(e) => setNaik({ ...naik, target: e.target.value, err: '' })}>
            <option value="">Pilih…</option>
            {daftar.filter((k) => k.nama !== naik.dari && k.aktif !== false).map((k) => <option key={k.nama} value={k.nama}>{k.nama}</option>)}
            <option value="__LULUS__">Lulus (keluar dari kelas aktif)</option>
          </select>
          {naik.err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 10 }}>{naik.err}</div>}
          <button className="btn" type="button" disabled={busy} onClick={jalankanNaik}>Pindahkan siswa</button>
        </Modal>
      )}
    </>
  )
}
