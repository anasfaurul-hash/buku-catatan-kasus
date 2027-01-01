import { useCallback, useEffect, useState } from 'react'
import { sb } from '../supabase'
import { LABEL } from '../lib/util'
import { cetakDokumen } from '../lib/cetak'
import TambahGuru from './TambahGuru'
import GantiSandi from './GantiSandi'

function BarisGuru({ g, reload, meId, onImpersonate }) {
  const [v, setV] = useState({ peran: g.peran, kelas_wali: g.kelas_wali || '', aktif: g.aktif })
  const [teks, setTeks] = useState('Simpan')

  async function simpan() {
    const { error } = await sb.from('guru')
      .update({ peran: v.peran, kelas_wali: v.kelas_wali.trim().toUpperCase().replace(/\s+/g, '') || null, aktif: v.aktif })
      .eq('id', g.id)
    setTeks(error ? 'Gagal: ' + error.message : 'Tersimpan')
    setTimeout(() => setTeks('Simpan'), 2000)
    if (!error) reload()
  }

  return (
    <div className="gitem">
      <strong>{g.nama || g.email || 'Tanpa nama'}</strong>
      <div className="meta">{g.email}{g.mapel ? ` · ${g.mapel}` : ''}{g.nip ? ` · NIP ${g.nip}` : ''}</div>
      <div className="row">
        <div>
          <label>Peran</label>
          <select value={v.peran} onChange={(e) => setV({ ...v, peran: e.target.value })}>
            {Object.entries(LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label>Kelas yang diwalikan</label>
          <input placeholder="mis. 8B" value={v.kelas_wali} onChange={(e) => setV({ ...v, kelas_wali: e.target.value })} />
        </div>
      </div>
      <label><input type="checkbox" checked={v.aktif} onChange={(e) => setV({ ...v, aktif: e.target.checked })} />Akun aktif</label>
      <div className="acts" style={{ marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn ghost" type="button" onClick={simpan}>{teks}</button>
        {onImpersonate && g.id !== meId && (
          <button className="btn ghost" type="button" title="Lihat aplikasi seperti yang dilihat akun ini" onClick={() => onImpersonate(g)}>👁️ Impersonate</button>
        )}
      </div>
    </div>
  )
}

export default function GuruView({ me, reloadMe, kelas = [], onImpersonate }) {
  const [p, setP] = useState({ nama: '', nip: '', no_hp: '', mapel: '' })
  const [msg, setMsg] = useState('')
  const [daftar, setDaftar] = useState([])
  const [err, setErr] = useState('')

  useEffect(() => {
    setP({ nama: me.nama || '', nip: me.nip || '', no_hp: me.no_hp || '', mapel: me.mapel || '' })
  }, [me])

  const muatDaftar = useCallback(async () => {
    const { data, error } = await sb.from('guru').select('*').order('nama')
    if (error) setErr('Gagal memuat: ' + error.message)
    else setDaftar(data)
  }, [])

  useEffect(() => { if (me.peran === 'admin') muatDaftar() }, [me.peran, muatDaftar])

  async function simpan() {
    const { error } = await sb.from('guru').update({
      nama: p.nama.trim(), nip: p.nip.trim() || null, no_hp: p.no_hp.trim() || null, mapel: p.mapel.trim() || null,
    }).eq('id', me.id)
    setMsg(error ? 'Gagal menyimpan: ' + error.message : 'Profil tersimpan.')
    if (!error) reloadMe()
  }

  const set = (k) => (e) => setP({ ...p, [k]: e.target.value })

  return (
    <>
      <section className="sheet">
        <h2>Profil saya</h2>
        <div className="row">
          <div><label htmlFor="pNama">Nama lengkap</label><input id="pNama" autoComplete="name" value={p.nama} onChange={set('nama')} /></div>
          <div><label htmlFor="pNip">NIP</label><input id="pNip" inputMode="numeric" value={p.nip} onChange={set('nip')} /></div>
          <div><label htmlFor="pHp">No. HP</label><input id="pHp" type="tel" value={p.no_hp} onChange={set('no_hp')} /></div>
          <div><label htmlFor="pMapel">Mata pelajaran</label><input id="pMapel" value={p.mapel} onChange={set('mapel')} /></div>
        </div>
        <button className="btn" type="button" onClick={simpan}>Simpan profil</button>
        <div role="status" className="hint" style={{ marginTop: 8 }}>{msg}</div>
      </section>

      <GantiSandi />

      {me.peran === 'admin' && <TambahGuru onDone={muatDaftar} />}

      {me.peran === 'admin' && (
        <section className="sheet">
          <h2>Data guru</h2>
          <button className="btn ghost" type="button" style={{ marginBottom: 12 }} onClick={() => cetakDokumen({ tipe: 'guru', guru: daftar })}>Cetak daftar guru</button>
          <p className="hint">
            Atur peran dan kelas perwalian. Wali kelas melihat kasus kelasnya, guru BK dan admin melihat semua kasus.
            Tombol 👁️ Impersonate menampilkan aplikasi persis seperti yang dilihat akun tersebut (menu, kelas, dan data).
          </p>
          {err && <div role="alert" style={{ color: 'var(--bad)' }}>{err}</div>}
          {daftar.map((g) => <BarisGuru key={g.id + g.peran + g.aktif + g.kelas_wali} g={g} reload={muatDaftar} meId={me.id} onImpersonate={onImpersonate} />)}
        </section>
      )}
    </>
  )
}
