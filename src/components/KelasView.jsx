import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { normKelas, tingkatDari, urutKelas, pesanDb } from '../lib/util'

export default function KelasView({ kelas, siswa, me, reload, reloadSiswa, reloadMe }) {
  const admin = me.peran === 'admin'
  const lihatGuru = admin || me.peran === 'bk' || me.peran === 'wali_kelas'
  const [guru, setGuru] = useState([])
  const [nama, setNama] = useState('')
  const [msg, setMsg] = useState('')
  const [dari, setDari] = useState('')
  const [ke, setKe] = useState('')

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

  async function tambah() {
    const n = normKelas(nama)
    if (!n) { setMsg('Nama kelas wajib diisi.'); return }
    const { error } = await sb.from('kelas').insert({ nama: n, tingkat: tingkatDari(n) })
    if (error) { setMsg(error.code === '23505' ? `Kelas ${n} sudah ada.` : 'Gagal menambah: ' + pesanDb(error)); return }
    setNama(''); setMsg(`Kelas ${n} ditambahkan.`)
    await reload()
  }

  async function ganti(k) {
    const baru = normKelas(prompt(`Nama baru untuk kelas ${k.nama}:`, k.nama))
    if (!baru || baru === k.nama) return
    const { error } = await sb.from('kelas').update({ nama: baru, tingkat: tingkatDari(baru) }).eq('nama', k.nama)
    if (error) { setMsg(error.code === '23505' ? `Kelas ${baru} sudah ada.` : 'Gagal mengubah: ' + pesanDb(error)); return }
    setMsg(`Kelas ${k.nama} diubah menjadi ${baru}. Siswa, wali kelas, dan catatan ikut diperbarui.`)
    await Promise.all([reload(), reloadSiswa(), loadGuru(), reloadMe()])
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

  async function pilihWali(k, id) {
    const { error } = await sb.rpc('atur_wali_kelas', { p_kelas: k.nama, p_guru: id || null })
    if (error) { setMsg('Gagal mengatur wali kelas: ' + error.message); return }
    setMsg(id ? `Wali kelas ${k.nama} diperbarui.` : `Wali kelas ${k.nama} dikosongkan.`)
    await Promise.all([loadGuru(), reloadMe()])
  }

  async function pindah() {
    if (!dari || !ke) { setMsg('Pilih kelas asal dan kelas tujuan.'); return }
    if (!confirm(`Pindahkan semua siswa kelas ${dari} ke kelas ${ke}?`)) return
    const { data, error } = await sb.rpc('pindah_siswa_kelas', { p_dari: dari, p_ke: ke })
    if (error) { setMsg('Gagal memindahkan: ' + error.message); return }
    setMsg(`${data} siswa dipindahkan dari ${dari} ke ${ke}.`)
    await reloadSiswa()
  }

  return (
    <>
      {admin && (
        <section className="sheet">
          <h2>Tambah kelas</h2>
          <div className="row">
            <div>
              <label htmlFor="kNama">Nama kelas</label>
              <input id="kNama" placeholder="mis. 8D" value={nama} onChange={(e) => setNama(e.target.value)} />
            </div>
          </div>
          <button className="btn" type="button" onClick={tambah}>Tambah kelas</button>
        </section>
      )}

      {msg && <p role="status" className="hint" style={{ marginTop: 16 }}>{msg}</p>}

      <section className="list">
        <div className="hint">{daftar.length} kelas · {siswa.length} siswa</div>
        {!daftar.length && <div className="empty">Belum ada kelas. {admin ? 'Tambahkan kelas di atas atau impor siswa dari Excel.' : ''}</div>}
        {daftar.map((k) => {
          const w = waliDari(k.nama)
          return (
            <div className="gitem" key={k.nama}>
              <div className="top">
                <strong>Kelas {k.nama}</strong>
                <span className="meta" style={{ margin: 0 }}>{jumlah[k.nama] || 0} siswa{k.tingkat ? ` · Tingkat ${k.tingkat}` : ''}</span>
              </div>
              <label htmlFor={'w' + k.nama}>Wali kelas</label>
              {admin ? (
                <select id={'w' + k.nama} value={w?.id || ''} onChange={(e) => pilihWali(k, e.target.value)}>
                  <option value="">(belum ada)</option>
                  {guru.filter((g) => g.aktif || g.id === w?.id).map((g) => (
                    <option key={g.id} value={g.id}>{g.nama || g.email}</option>
                  ))}
                </select>
              ) : (
                <div>{lihatGuru ? (w ? w.nama || w.email : '-') : '-'}</div>
              )}
              {admin && (
                <div className="acts">
                  <button className="btn ghost" type="button" onClick={() => ganti(k)}>Ubah nama</button>
                  <button className="btn ghost" type="button" onClick={() => hapus(k)}>Hapus</button>
                </div>
              )}
            </div>
          )
        })}
      </section>

      {admin && daftar.length > 1 && (
        <section className="sheet" style={{ marginTop: 26 }}>
          <h2>Pindahkan siswa (kenaikan kelas)</h2>
          <p className="hint">Memindahkan semua siswa dari satu kelas ke kelas lain. Lakukan dari kelas tertinggi lebih dulu.</p>
          <div className="row">
            <div>
              <label htmlFor="pDari">Dari kelas</label>
              <select id="pDari" value={dari} onChange={(e) => setDari(e.target.value)}>
                <option value="">Pilih…</option>
                {daftar.map((k) => <option key={k.nama} value={k.nama}>{k.nama} ({jumlah[k.nama] || 0})</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="pKe">Ke kelas</label>
              <select id="pKe" value={ke} onChange={(e) => setKe(e.target.value)}>
                <option value="">Pilih…</option>
                {daftar.map((k) => <option key={k.nama} value={k.nama}>{k.nama}</option>)}
              </select>
            </div>
          </div>
          <button className="btn" type="button" onClick={pindah}>Pindahkan siswa</button>
        </section>
      )}
    </>
  )
}
