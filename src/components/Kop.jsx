import { SEKOLAH } from '../config/sekolah'
import { today, fmtPendek, fmt } from '../lib/util'
import { useTtd, usePakaiTtd, kunciWali, KUNCI_JABATAN } from '../lib/ttd'

/** Kop surat madrasah (logo + identitas + garis ganda). Hanya tampil saat dicetak. */
export function Kop() {
  return (
    <div className="kop">
      <img className="kop-logo" src="/logo.png" alt="Logo madrasah" />
      <div className="kop-teks">
        <div className="kop-yayasan">{SEKOLAH.yayasan}</div>
        <div className="kop-nama">{SEKOLAH.nama}</div>
        <div className="kop-alamat">{SEKOLAH.alamat}</div>
        <div className="kop-alamat">Telepon {SEKOLAH.telepon}</div>
        <div className="kop-email">E-mail : <u>{SEKOLAH.email}</u></div>
      </div>
    </div>
  )
}

/**
 * Blok tanggal dan tanda tangan. kolom: [{ jabatan, nama?, kunci? }]
 * kelas: dipakai untuk mengambil tanda tangan wali kelas. Stempel ditempel pada kolom Kepala Madrasah.
 */
export function TandaTangan({ kolom, tanggal = today(), kelas = '' }) {
  const [pakai] = usePakaiTtd()
  const kunciKolom = (k) => k.kunci || (/^wali kelas/i.test(k.jabatan) ? kunciWali(kelas) : KUNCI_JABATAN[k.jabatan] || '')
  const adaKepala = kolom.some((k) => k.jabatan === 'Kepala Madrasah')
  const ambil = useTtd(pakai ? [...kolom.map(kunciKolom), adaKepala ? 'stempel' : ''] : [])
  const stempel = pakai && adaKepala ? ambil('stempel') : null
  return (
    <div className="ttd">
      <div className="ttd-tgl">{SEKOLAH.kota}, {fmtPendek(tanggal)}</div>
      <div className="ttd-baris">
        {kolom.map((k) => {
          const g = pakai ? ambil(kunciKolom(k)) : null
          const nama = k.nama || g?.nama || ''
          return (
            <div key={k.jabatan}>
              <div>{k.jabatan}</div>
              <div className="ttd-ruang">
                {stempel && k.jabatan === 'Kepala Madrasah' && <img className="ttd-stempel" src={stempel.gambar} alt="" />}
                {g?.gambar && <img className="ttd-img" src={g.gambar} alt="" />}
              </div>
              <div className="ttd-nama">{nama ? <u>{nama}</u> : '(.............................)'}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Kepala laporan yang hanya tampil saat dicetak: kop + judul + keterangan. */
export function KepalaCetak({ judul, sub, pencetak }) {
  return (
    <div className="printonly">
      <Kop />
      <h2 className="dok-judul">{judul}</h2>
      {sub && <p style={{ textAlign: 'center', margin: '0 0 8px' }}>{sub}</p>}
      <p>Dicetak oleh {pencetak} pada {fmt(today())}</p>
    </div>
  )
}
