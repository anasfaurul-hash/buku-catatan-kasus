import { useEffect, useState } from 'react'
import { Kop, TandaTangan } from './Kop'
import { SEKOLAH } from '../config/sekolah'
import { LABEL, fmt } from '../lib/util'

/** Isi dokumen (tanpa logika cetak) agar mudah diuji. */
export function IsiDokumen({ dok }) {
  if (dok.tipe === 'kasus') {
    const { k, oleh } = dok
    const baris = [
      ['Hari / tanggal', fmt(k.tgl)], ['Nama siswa', k.nama], ['Kelas', k.kelas || '-'], ['Jenis kasus', k.jenis],
      ['Tingkat', k.lv], ['Status', k.selesai ? 'Selesai' : 'Belum selesai'],
      ['Kronologi', k.deskripsi || '-'], ['Tindak lanjut', k.tindak_lanjut || '-'], ['Dicatat oleh', oleh || '-'],
    ]
    return (
      <>
        <h3 className="dok-judul">LEMBAR CATATAN KASUS SISWA</h3>
        <table className="dok-info">
          <tbody>
            {baris.map(([a, b]) => <tr key={a}><td>{a}</td><td>:</td><td style={{ whiteSpace: 'pre-wrap' }}>{b}</td></tr>)}
          </tbody>
        </table>
        <TandaTangan kolom={[
          { jabatan: 'Guru Pencatat', nama: oleh }, { jabatan: 'Wali Kelas' }, { jabatan: 'Guru BK' },
          { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala },
        ]} />
      </>
    )
  }
  if (dok.tipe === 'siswa') {
    const L = dok.siswa.filter((s) => s.jk === 'L').length
    const P = dok.siswa.filter((s) => s.jk === 'P').length
    return (
      <>
        <h3 className="dok-judul">DAFTAR SISWA KELAS {dok.kelas}</h3>
        <table className="dok-tbl">
          <thead><tr><th style={{ width: '8%' }}>No</th><th style={{ width: '24%' }}>NIS</th><th>Nama</th><th style={{ width: '10%' }}>JK</th></tr></thead>
          <tbody>
            {dok.siswa.map((s, i) => <tr key={s.id}><td>{i + 1}</td><td>{s.nis || '-'}</td><td>{s.nama}</td><td>{s.jk || '-'}</td></tr>)}
          </tbody>
        </table>
        <p>Jumlah: {dok.siswa.length} siswa (Laki-laki {L}, Perempuan {P})</p>
        <TandaTangan kolom={[{ jabatan: 'Wali Kelas' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </>
    )
  }
  if (dok.tipe === 'guru') {
    return (
      <>
        <h3 className="dok-judul">DAFTAR GURU</h3>
        <table className="dok-tbl">
          <thead><tr><th>No</th><th>Nama</th><th>NIP</th><th>Mata pelajaran</th><th>Peran</th><th>Kelas wali</th><th>No. HP</th></tr></thead>
          <tbody>
            {dok.guru.map((g, i) => (
              <tr key={g.id}>
                <td>{i + 1}</td><td>{g.nama || g.email}</td><td>{g.nip || '-'}</td><td>{g.mapel || '-'}</td>
                <td>{LABEL[g.peran] || g.peran}</td><td>{g.kelas_wali || '-'}</td><td>{g.no_hp || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <TandaTangan kolom={[{ jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </>
    )
  }
  return null
}

/** Dipasang sekali di App. Mendengarkan permintaan cetak, lalu membuka dialog cetak. */
export default function DokumenCetak() {
  const [dok, setDok] = useState(null)

  useEffect(() => {
    const h = (e) => setDok(e.detail)
    window.addEventListener('cetak-dokumen', h)
    return () => window.removeEventListener('cetak-dokumen', h)
  }, [])

  useEffect(() => {
    if (!dok) return undefined
    const selesai = () => document.body.classList.remove('cetak-dokumen')
    document.body.classList.add('cetak-dokumen')
    window.addEventListener('afterprint', selesai, { once: true })
    const t = setTimeout(() => window.print(), 200)
    return () => { clearTimeout(t); window.removeEventListener('afterprint', selesai) }
  }, [dok])

  if (!dok) return null
  return (
    <div className="dokumen">
      <Kop />
      <IsiDokumen dok={dok} />
    </div>
  )
}
