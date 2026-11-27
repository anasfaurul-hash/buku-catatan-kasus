import { SEKOLAH } from '../config/sekolah'
import { today, fmtPendek } from '../lib/util'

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

/** Blok tanggal dan tanda tangan. kolom: [{ jabatan, nama? }] */
export function TandaTangan({ kolom, tanggal = today() }) {
  return (
    <div className="ttd">
      <div className="ttd-tgl">{SEKOLAH.kota}, {fmtPendek(tanggal)}</div>
      <div className="ttd-baris">
        {kolom.map((k) => (
          <div key={k.jabatan}>
            <div>{k.jabatan}</div>
            <div className="ttd-ruang" />
            <div className="ttd-nama">{k.nama ? <u>{k.nama}</u> : '(.............................)'}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
