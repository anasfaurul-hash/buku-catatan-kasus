import { useEffect, useState } from 'react'
import { sb } from '../supabase'
import { Kop, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { SEKOLAH } from '../config/sekolah'
import { cetakHalaman } from '../lib/cetak'
import { LABEL, fmt, fmtPendek } from '../lib/util'

/**
 * Pengesah lembar kasus mengikuti tingkat pelanggaran:
 *  - Ringan          : Wali Kelas dan Guru BK
 *  - Sedang / Berat  : Wali Kelas, Guru BK, Sekpim, dan Kepala Madrasah
 */
export function kolomPengesah(tingkat, p = {}) {
  const dasar = [
    { jabatan: 'Wali Kelas', nama: p.wali || '' },
    { jabatan: 'Guru BK', nama: p.bk || SEKOLAH.bk || '' },
  ]
  if (tingkat === 'Ringan') return dasar
  return [
    ...dasar,
    { jabatan: 'Sekpim', nama: p.sekpim || SEKOLAH.sekpim || '' },
    { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala },
  ]
}

/** Isi dokumen (tanpa logika cetak) agar mudah diuji. */
export function IsiDokumen({ dok, pengesah = {} }) {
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
            {baris.map(([a, b]) => <tr key={a}><td>{a}</td><td style={{ whiteSpace: 'pre-wrap' }}>{b}</td></tr>)}
          </tbody>
        </table>
        <TandaTangan kolom={kolomPengesah(k.lv, pengesah)} kelas={k.kelas} />
      </>
    )
  }
  if (dok.tipe === 'induk') {
    const s = dok.s
    const lahir = [s.tempat_lahir, s.tgl_lahir ? fmtPendek(s.tgl_lahir) : ''].filter(Boolean).join(', ')
    const baris = [
      ['Nomor Induk Siswa (NIS)', s.nis || '-'], ['NISN', s.nisn || '-'], ['Nama lengkap', s.nama],
      ['Jenis kelamin', s.jk === 'L' ? 'Laki-laki' : s.jk === 'P' ? 'Perempuan' : '-'],
      ['Tempat, tanggal lahir', lahir || '-'], ['Alamat', s.alamat || '-'],
      ['Nama ayah', s.nama_ayah || '-'], ['Nama ibu', s.nama_ibu || '-'], ['Nama wali', s.nama_wali || '-'],
      ['No. HP orang tua / wali', s.no_hp_ortu || '-'], ['Kelas', s.kelas || '-'],
      ['Tanggal masuk', s.tgl_masuk ? fmtPendek(s.tgl_masuk) : '-'], ['Status', s.status || 'Aktif'],
    ]
    return (
      <>
        <h3 className="dok-judul">BUKU INDUK SISWA</h3>
        <table className="dok-info">
          <tbody>
            {baris.map(([a, b]) => <tr key={a}><td>{a}</td><td style={{ whiteSpace: 'pre-wrap' }}>{b}</td></tr>)}
          </tbody>
        </table>
        <TandaTangan kelas={s.kelas} kolom={[{ jabatan: 'Wali Kelas' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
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
        <TandaTangan kelas={dok.kelas} kolom={[{ jabatan: 'Wali Kelas' }, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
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

/** Halaman pratinjau dokumen. Selama tampil, aplikasi disembunyikan sehingga yang tercetak hanya dokumen. */
export default function DokumenCetak({ dok, onTutup }) {
  const [pengesah, setPengesah] = useState({})
  useEffect(() => { window.scrollTo(0, 0) }, [])
  // Nama wali kelas, Guru BK, dan Sekpim diambil otomatis untuk kolom tanda tangan lembar kasus
  useEffect(() => {
    if (dok.tipe !== 'kasus') return undefined
    let batal = false
    sb.rpc('nama_pengesah', { p_kelas: dok.k.kelas || '' }).then(({ data, error }) => {
      if (!batal && !error && data) setPengesah(data)
    })
    return () => { batal = true }
  }, [dok])
  return (
    <div className="dok-halaman">
      <div className="dok-bar noprint">
        <button className="btn ghost" type="button" onClick={onTutup}>← Kembali</button>
        <PilihanTtd />
        <button className="btn" type="button" onClick={() => cetakHalaman('dokumen')}>Cetak / simpan PDF</button>
      </div>
      <div className="dokumen">
        <Kop />
        <IsiDokumen dok={dok} pengesah={pengesah} />
      </div>
    </div>
  )
}
