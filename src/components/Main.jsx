import { useCallback, useEffect, useState } from 'react'
import { sb } from '../supabase'
import { LABEL, fmt, today } from '../lib/util'
import { muatSiswa } from '../lib/siswaDb'
import { urutKelas, bulanIni, geserBulan, labelBulan } from '../lib/util'
import KelasView from './KelasView'
import RekapView from './RekapView'
import KasusView from './KasusView'
import SiswaView from './SiswaView'
import GuruView from './GuruView'

// Penanda versi: bila angka ini tampil di bagian bawah halaman, berarti deploy sudah memakai kode terbaru.
const APP_VERSION = '2026-11-27 · kop-cetak'

export default function Main({ user }) {
  const [me, setMe] = useState({ id: user.id, peran: 'guru', nama: '' })
  const [kasus, setKasus] = useState([])
  const [siswa, setSiswa] = useState([])
  const [kelas, setKelas] = useState([])
  const [tab, setTab] = useState('k')
  const [bulanRekap, setBulanRekap] = useState(bulanIni())
  const [menuBuka, setMenuBuka] = useState(false)
  const [errs, setErrs] = useState({})
  const gagal = useCallback((k, m) => setErrs((p) => ({ ...p, [k]: m })), [])

  const loadMe = useCallback(async () => {
    const { data, error } = await sb.from('guru').select('*').eq('id', user.id).maybeSingle()
    gagal('guru', error ? 'Gagal memuat profil guru: ' + error.message : '')
    setMe(data ?? { id: user.id, peran: 'guru', nama: '' })
  }, [user.id, gagal])

  const loadKasus = useCallback(async () => {
    const { data, error } = await sb.from('kasus').select('*, guru(nama,email)')
      .order('tgl', { ascending: false }).order('created_at', { ascending: false })
    if (error) gagal('kasus', 'Gagal memuat catatan: ' + error.message)
    else { setKasus(data); gagal('kasus', '') }
  }, [gagal])

  const loadSiswa = useCallback(async () => {
    try { setSiswa(await muatSiswa()); gagal('siswa', '') } catch (e) { gagal('siswa', 'Gagal memuat siswa: ' + e.message) }
  }, [gagal])

  const loadKelas = useCallback(async () => {
    const { data, error } = await sb.from('kelas').select('*')
    if (error) gagal('kelas', 'Gagal memuat kelas: ' + error.message)
    else { setKelas([...data].sort((a, b) => urutKelas(a.nama, b.nama))); gagal('kelas', '') }
  }, [gagal])

  const reloadSiswa = useCallback(async () => { await loadSiswa(); await loadKelas() }, [loadSiswa, loadKelas])

  useEffect(() => { loadMe(); loadKasus(); loadSiswa(); loadKelas() }, [loadMe, loadKasus, loadSiswa, loadKelas])

  const t = today()
  // Wali kelas hanya mengakses catatan kasus (dan pengaturan akunnya sendiri)
  const tabs = me.peran === 'wali_kelas'
    ? [['k', 'Catatan kasus'], ['r', 'Rekap'], ['g', 'Akun']]
    : [['k', 'Catatan kasus'], ['r', 'Rekap'], ['s', 'Data siswa'], ['c', 'Kelas'], ['g', 'Guru']]
  // Pengingat rekap: 3 hari terakhir bulan berjalan, dan 3 hari pertama bulan berikutnya
  const sekarang = new Date()
  const akhirBulan = new Date(sekarang.getFullYear(), sekarang.getMonth() + 1, 0).getDate()
  const pengingat = sekarang.getDate() >= akhirBulan - 2
    ? { bulan: bulanIni(), teks: `Akhir bulan sudah dekat. Lihat rekap kasus ${labelBulan(bulanIni())}.` }
    : sekarang.getDate() <= 3
      ? { bulan: geserBulan(bulanIni(), -1), teks: `Rekap kasus ${labelBulan(geserBulan(bulanIni(), -1))} sudah bisa dilihat.` }
      : null
  const izin = (id) => tabs.some(([t]) => t === id)
  useEffect(() => { if (!izin(tab)) setTab('k') })

  return (
    <>
      <header>
        <div className="eye">Pencatatan harian</div>
        <h1>Buku Kasus <em>Kelas</em></h1>
        <p>{fmt(t)}</p>
        <div className="acct" role="status">
          <span>
            Masuk sebagai <b>{me.nama || user.email}</b> ({LABEL[me.peran] || 'Guru'}).
          </span>
          <button className="btn ghost" type="button" onClick={() => sb.auth.signOut()}>Keluar</button>
        </div>
      </header>

      {user.user_metadata?.ganti_sandi && (
        <div className="acct" role="alert" style={{ marginBottom: 20 }}>
          <span>Anda masih memakai kata sandi awal.</span>
          <button className="btn ghost" type="button" onClick={() => setTab('g')}>Ganti sekarang</button>
        </div>
      )}

      {pengingat && tab !== 'r' && (
        <div className="acct" role="status" style={{ marginBottom: 20 }}>
          <span>{pengingat.teks}</span>
          <button className="btn ghost" type="button" onClick={() => { setBulanRekap(pengingat.bulan); setTab('r') }}>Buka rekap</button>
        </div>
      )}

      <section className="today" aria-label="Ringkasan hari ini">
        <div className="stat hl"><b>{kasus.filter((k) => k.tgl === t).length}</b><span>kasus hari ini</span></div>
        <div className="stat"><b>{kasus.filter((k) => !k.selesai).length}</b><span>belum selesai</span></div>
        <div className="stat"><b>{kasus.length}</b><span>total tercatat</span></div>
      </section>

      <div className="layout">
        <nav className={'menu' + (menuBuka ? ' open' : '')} aria-label="Menu utama">
          <button className="menu-toggle" type="button" aria-expanded={menuBuka} onClick={() => setMenuBuka((v) => !v)}>
            <span>Menu: <b>{(tabs.find(([id]) => id === tab) || tabs[0])[1]}</b></span>
            <span aria-hidden="true">{menuBuka ? '▴' : '▾'}</span>
          </button>
          <div className="menu-list">
            {tabs.map(([id, label]) => (
              <button key={id} className="mi" type="button" aria-current={tab === id ? 'page' : undefined}
                onClick={() => { setTab(id); setMenuBuka(false) }}>
                {label}
              </button>
            ))}
          </div>
        </nav>

        <div className="isi">
      {Object.values(errs).filter(Boolean).map((m) => (
        <p key={m} role="alert" style={{ color: 'var(--bad)' }}>{m}</p>
      ))}

      {tab === 'k' && <KasusView kasus={kasus} siswa={siswa} kelas={kelas} me={me} user={user} reload={loadKasus} />}
      {tab === 'r' && <RekapView kasus={kasus} me={me} user={user} bulan={bulanRekap} setBulan={setBulanRekap} />}
      {tab === 's' && izin('s') && <SiswaView siswa={siswa} me={me} reload={reloadSiswa} />}
      {tab === 'c' && izin('c') && <KelasView kelas={kelas} siswa={siswa} me={me} reload={loadKelas} reloadSiswa={loadSiswa} reloadMe={loadMe} />}
      {tab === 'g' && <GuruView me={me} reloadMe={loadMe} />}
        </div>
      </div>
      <p className="hint noprint" style={{ marginTop: 32, textAlign: 'center' }}>Versi aplikasi: {APP_VERSION}</p>
    </>
  )
}
