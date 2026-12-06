import KasusView from './KasusView'
import RekapView from './RekapView'

export default function WaliKasus({ tab, setTab, kasus, siswa, kelas, me, user, reload, bulan, setBulan }) {
  // Sekpim hanya melihat rekap
  if (me.peran === 'sekpim') return <RekapView kasus={kasus} kelas={kelas} me={me} user={user} bulan={bulan} setBulan={setBulan} />
  return (
    <>
      <div className="tabs noprint" role="tablist">
        {[['catatan', 'Catatan kasus'], ['rekap', 'Rekap bulanan']].map(([id, l]) => (
          <button key={id} className="tab" role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'catatan'
        ? <KasusView kasus={kasus} siswa={siswa} kelas={kelas} me={me} user={user} reload={reload} />
        : <RekapView kasus={kasus} kelas={kelas} me={me} user={user} bulan={bulan} setBulan={setBulan} />}
    </>
  )
}
