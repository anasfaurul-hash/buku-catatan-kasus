import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { LABEL, fmt, today, bulanIni, urutKelas } from '../lib/util'
import { muatSiswa } from '../lib/siswaDb'
import Menu from './Menu'
import Dasbor from './Dasbor'
import WaliKasus from './WaliKasus'
import SetoranMufrodat from './SetoranMufrodat'
import KehadiranAmalan from './KehadiranAmalan'
import DataSiswa from './DataSiswa'
import BukuInduk from './BukuInduk'
import GuruView from './GuruView'
import PengambilanRaport from './PengambilanRaport'
import Tanggungan from './Tanggungan'
import PengambilanKartu from './PengambilanKartu'
import PengaturanTtd from './TtdStempel'
import PengaturanLibur from './PengaturanLibur'

// Penanda versi: bila tulisan ini tampil di bagian bawah halaman, berarti deploy sudah memakai kode terbaru.
const APP_VERSION = '2027-01-01 · impersonate'

// Keluar: hapus juga data tersimpan di perangkat agar akun lain tidak melihatnya.
async function keluar() {
  try { if ('caches' in window) await caches.delete('data-api') } catch (e) {}
  try { localStorage.removeItem('profil-guru'); sessionStorage.removeItem('impersonate') } catch (e) {}
  await sb.auth.signOut()
}

const TREE_SEKPIM = [
  { id: 'dasbor', label: 'Dasbor', ikon: '🏠' },
  {
    label: 'Rekap', ikon: '📊',
    anak: [
      { id: 'kasus', label: 'Rekap catatan kasus' },
      { id: 'mufrodat', label: 'Rekap setoran Vocab / Mufrodat' },
      { id: 'khulasoh', label: 'Rekap kehadiran Khulasoh / Waqiah' },
    ],
  },
  { label: 'Layanan', ikon: '🛎️', anak: [{ id: 'raport', label: 'Pengambilan raport' }, { id: 'tanggungan', label: 'Tanggungan' }, { id: 'kartu', label: 'Pengambilan kartu' }] },
  {
    label: 'Seting', ikon: '⚙️',
    anak: [
      { id: 'guru', label: 'Akun' },
      { id: 'ttd', label: 'Stempel & tanda tangan' },
    ],
  },
]

export default function Main({ user }) {
  const [meAsli, setMe] = useState({ id: user.id, peran: 'guru', nama: '' })
  // Impersonate (khusus Admin): tampilan mengikuti akun guru lain; tersimpan per tab browser
  const [sebagai, setSebagai] = useState(() => { try { return JSON.parse(sessionStorage.getItem('impersonate')) } catch (e) { return null } })
  const impersonate = meAsli.peran === 'admin' && sebagai && sebagai.id !== meAsli.id ? sebagai : null
  const me = impersonate || meAsli
  const userTampil = useMemo(() => (impersonate ? { ...user, id: impersonate.id, email: impersonate.email || '', user_metadata: {} } : user), [user, impersonate])
  const [kasus, setKasus] = useState([])
  const [siswa, setSiswa] = useState([])
  const [kelas, setKelas] = useState([])
  const [tahun, setTahun] = useState([])
  const [halaman, setHalaman] = useState('dasbor')
  const [kasusTab, setKasusTab] = useState('catatan')
  const [bulanRekap, setBulanRekap] = useState(bulanIni())
  const [errs, setErrs] = useState({})
  const gagal = useCallback((k, m) => setErrs((p) => ({ ...p, [k]: m })), [])

  const loadMe = useCallback(async () => {
    const { data, error } = await sb.from('guru').select('*').eq('id', user.id).maybeSingle()
    if (error) {
      // Offline/lemah: pakai profil terakhir agar menu & peran tetap benar.
      let simpan = null
      try { simpan = JSON.parse(localStorage.getItem('profil-guru')) } catch (e) {}
      if (simpan?.id === user.id) { setMe(simpan); gagal('guru', ''); return }
      gagal('guru', 'Gagal memuat profil guru: ' + error.message)
      setMe({ id: user.id, peran: 'guru', nama: '' })
      return
    }
    gagal('guru', '')
    if (data) try { localStorage.setItem('profil-guru', JSON.stringify(data)) } catch (e) {}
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

  const loadTahun = useCallback(async () => {
    const { data, error } = await sb.from('tahun_pelajaran').select('*').order('nama', { ascending: false })
    if (!error) setTahun(data)
  }, [])

  const mulaiSebagai = useCallback((g) => {
    try { sessionStorage.setItem('impersonate', JSON.stringify(g)) } catch (e) {}
    setSebagai(g); setHalaman('dasbor'); window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  const berhentiSebagai = useCallback(() => {
    try { sessionStorage.removeItem('impersonate') } catch (e) {}
    setSebagai(null); setHalaman('guru'); window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  // Muat ulang profil akun yang sedang di-impersonate (mis. setelah profilnya diedit)
  const reloadSebagai = useCallback(async () => {
    if (!sebagai) return
    const { data } = await sb.from('guru').select('*').eq('id', sebagai.id).maybeSingle()
    if (data) { try { sessionStorage.setItem('impersonate', JSON.stringify(data)) } catch (e) {} setSebagai(data) }
  }, [sebagai])

  const reloadSiswa = useCallback(async () => { await loadSiswa(); await loadKelas() }, [loadSiswa, loadKelas])

  useEffect(() => { loadMe(); loadKasus(); loadSiswa(); loadKelas(); loadTahun() }, [loadMe, loadKasus, loadSiswa, loadKelas, loadTahun])

  // Hanya siswa/kelas berstatus aktif yang dipakai di modul lain
  const siswaAktif = useMemo(() => siswa.filter((s) => s.aktif !== false), [siswa])
  const kelasAktif = useMemo(() => kelas.filter((k) => k.aktif !== false), [kelas])
  const tahunAktif = tahun.find((t) => t.aktif)?.nama

  // Struktur menu mengikuti peran
  const peran = me.peran
  const pengelola = peran === 'wali_kelas' || peran === 'bk' || peran === 'admin'
  const tree = useMemo(() => (peran === 'sekpim' ? TREE_SEKPIM : [
    { id: 'dasbor', label: 'Dasbor', ikon: '🏠' },
    {
      label: 'Wali kelas', ikon: '👥',
      anak: [
        { id: 'kasus', label: 'Catatan kasus dan rekap bulanan' },
        ...(pengelola ? [
          { id: 'mufrodat', label: 'Setoran Vocab / Mufrodat dan rekap bulanan' },
          { id: 'khulasoh', label: 'Kehadiran Khulasoh / Waqiah dan rekap bulanan' },
        ] : []),
      ],
    },
    ...(pengelola ? [{ label: 'Layanan', ikon: '🛎️', anak: [{ id: 'raport', label: 'Pengambilan raport' }, { id: 'tanggungan', label: 'Tanggungan' }, { id: 'kartu', label: 'Pengambilan kartu' }] }] : []),
    ...(peran === 'wali_kelas' ? [{ id: 'induk', label: 'Buku induk', ikon: '📒' }] : [
      { id: 'siswa', label: 'Data siswa', ikon: '🎓' },
    ]),
    {
      label: 'Seting', ikon: '⚙️',
      anak: [
        { id: 'guru', label: peran === 'admin' ? 'Akun & data guru' : 'Akun' },
        { id: 'ttd', label: 'Stempel & tanda tangan' },
        ...(peran === 'admin' ? [{ id: 'libur', label: 'Hari libur (rekap mufrodat & kehadiran)' }] : []),
      ],
    },
  ]), [peran, pengelola])

  const semua = tree.flatMap((t) => (t.anak ? t.anak : [t]))
  const izin = (id) => semua.some((m) => m.id === id)
  useEffect(() => { if (!izin(halaman)) setHalaman('dasbor') })
  const judul = semua.find((m) => m.id === halaman)?.label || 'Dasbor'

  const buka = (id, sub) => {
    if (id === 'kasus' && sub) setKasusTab(sub)
    setHalaman(id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <header>
        <div className="eye">Pencatatan harian</div>
        <h1>Jurnal Wali <em>Kelas</em></h1>
        <p>{fmt(today())}</p>
        <div className="acct" role="status">
          <span>Masuk sebagai <b>{meAsli.nama || user.email}</b> ({LABEL[meAsli.peran] || 'Guru'}).</span>
          <button className="btn ghost" type="button" onClick={keluar}>Keluar</button>
        </div>
      </header>

      {impersonate && (
        <div className="acct impersonate noprint" role="alert" style={{ marginTop: 16 }}>
          <span>👁️ Impersonate: Anda melihat aplikasi sebagai <b>{impersonate.nama || impersonate.email}</b> ({LABEL[impersonate.peran] || 'Guru'}{impersonate.kelas_wali ? ` ${impersonate.kelas_wali}` : ''}). Data yang disimpan tetap tercatat atas akun Admin.</span>
          <button className="btn" type="button" onClick={berhentiSebagai}>Kembali ke Admin</button>
        </div>
      )}

      {!impersonate && user.user_metadata?.ganti_sandi && (
        <div className="acct" role="alert" style={{ marginTop: 16 }}>
          <span>Anda masih memakai kata sandi awal.</span>
          <button className="btn ghost" type="button" onClick={() => buka('guru')}>Ganti sekarang</button>
        </div>
      )}

      <h2 className="halaman-judul">{judul}</h2>

      {Object.values(errs).filter(Boolean).map((m) => (
        <p key={m} role="alert" style={{ color: 'var(--bad)' }}>{m}</p>
      ))}

      {halaman === 'dasbor' && (
        <Dasbor kasus={kasus} siswa={siswaAktif} kelas={kelasAktif} me={me} buka={buka} izin={izin} setBulanRekap={setBulanRekap} tahunAktif={tahunAktif} />
      )}
      {halaman === 'kasus' && (
        <WaliKasus tab={kasusTab} setTab={setKasusTab} kasus={kasus} siswa={siswaAktif} kelas={kelasAktif} me={me} user={userTampil}
          reload={loadKasus} bulan={bulanRekap} setBulan={setBulanRekap} />
      )}
      {halaman === 'mufrodat' && izin('mufrodat') && <SetoranMufrodat siswa={siswaAktif} kelas={kelasAktif} me={me} />}
      {halaman === 'khulasoh' && izin('khulasoh') && <KehadiranAmalan siswa={siswaAktif} kelas={kelasAktif} me={me} />}
      {halaman === 'siswa' && izin('siswa') && (
        <DataSiswa siswa={siswaAktif} siswaSemua={siswa} kelas={kelasAktif} kelasSemua={kelas} me={me}
          reloadSiswa={reloadSiswa} reloadKelas={loadKelas} reloadMe={loadMe} tahun={tahun} reloadTahun={loadTahun} />
      )}
      {halaman === 'induk' && izin('induk') && <BukuInduk siswa={siswa} kelas={kelas} me={me} reload={reloadSiswa} />}
      {halaman === 'guru' && <GuruView me={me} reloadMe={impersonate ? reloadSebagai : loadMe} kelas={kelasAktif} onImpersonate={impersonate ? null : mulaiSebagai} />}
      {halaman === 'raport' && izin('raport') && <div className="layanan"><PengambilanRaport siswa={siswaAktif} kelas={kelasAktif} me={me} tahun={tahun} reload={reloadSiswa} /></div>}
      {halaman === 'tanggungan' && izin('tanggungan') && <div className="layanan"><Tanggungan siswa={siswaAktif} kelas={kelasAktif} me={me} tahun={tahun} /></div>}
      {halaman === 'kartu' && izin('kartu') && <div className="layanan"><PengambilanKartu siswa={siswaAktif} kelas={kelasAktif} me={me} tahun={tahun} /></div>}
      {halaman === 'ttd' && izin('ttd') && <PengaturanTtd me={me} kelas={kelasAktif} />}
      {halaman === 'libur' && izin('libur') && <PengaturanLibur />}

      <p className="hint noprint" style={{ marginTop: 32, textAlign: 'center' }}>Versi aplikasi: {APP_VERSION}</p>
      <Menu tree={tree} aktif={halaman} onPilih={buka} />
    </>
  )
}
