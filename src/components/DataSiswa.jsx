import { useState } from 'react'
import SiswaView from './SiswaView'
import KelasView from './KelasView'
import TahunPelajaran from './TahunPelajaran'
import BukuInduk from './BukuInduk'

const SUB = [['siswa', 'Data siswa'], ['kelas', 'Kelas'], ['tahun', 'Tahun pelajaran'], ['induk', 'Buku induk']]

export default function DataSiswa({ siswa, siswaSemua, kelas, kelasSemua, me, reloadSiswa, reloadKelas, reloadMe, tahun, reloadTahun }) {
  const [sub, setSub] = useState('siswa')
  const [kf, setKf] = useState('')

  return (
    <>
      <div className="subbar noprint" role="tablist" aria-label="Bagian data siswa">
        {SUB.map(([id, l]) => (
          <button key={id} className="subbtn" role="tab" type="button" aria-selected={sub === id} onClick={() => setSub(id)}>{l}</button>
        ))}
      </div>
      {sub === 'siswa' && <SiswaView siswa={siswa} me={me} reload={reloadSiswa} kelasAwal={kf} />}
      {sub === 'kelas' && (
        <KelasView kelas={kelasSemua} siswa={siswa} me={me} reload={reloadKelas} reloadSiswa={reloadSiswa} reloadMe={reloadMe}
          onKelola={(k) => { setKf(k); setSub('siswa') }} />
      )}
      {sub === 'tahun' && <TahunPelajaran tahun={tahun} me={me} reload={reloadTahun} />}
      {sub === 'induk' && <BukuInduk siswa={siswaSemua} kelas={kelasSemua} me={me} reload={reloadSiswa} />}
    </>
  )
}{sub === 'siswa' && <SiswaView siswa={siswa} me={me} reload={reloadSiswa} kelasAwal={kf} daftarKelas={kelas} />}
