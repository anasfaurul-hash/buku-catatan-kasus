import { useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../supabase'
import { bolehKelola, normKelas, urutKelas, pesanDb } from '../lib/util'
import { bacaFile } from '../lib/excel'
import { simpanSiswa, gantiSiswa } from '../lib/siswaDb'
import { cetakDokumen } from '../lib/cetak'

export default function SiswaView({ siswa, me, reload, kelasAwal = '', daftarKelas = [] }) {
  const boleh = bolehKelola(me)
  const isAdmin = me.peran === 'admin'
  const [pending, setPending] = useState(null)
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [ganti, setGanti] = useState(false)
  const [q, setQ] = useState('')
  const [kf, setKf] = useState(kelasAwal)
  useEffect(() => { setKf(kelasAwal) }, [kelasAwal])
  const [n, setN] = useState({ nama: '', nis: '', kelas: '', jk: '' })
  const [err, setErr] = useState('')
  const fileRef = useRef(null)

  // pindah kelas per siswa
  const [pindah, setPindah] = useState(null) // objek siswa
  const [tujuan, setTujuan] = useState('')
  const [pErr, setPErr] = useState('')
  const [pBusy, setPBusy] = useState(false)

  const kelas = useMemo(() => [...new Set(siswa.map((s) => s.kelas))].sort(urutKelas), [siswa])
  const needle = q.toLowerCase().trim()

  // daftar kelas tujuan: dari tabel kelas (aktif); cadangan: kelas yang sudah ada di data siswa
  const pilihanTujuan = useMemo(() => {
    const nama = daftarKelas.map((k) => (typeof k === 'string' ? k : k.nama)).filter(Boolean)
    const dasar = nama.length ? nama : kelas
    return [...new Set(dasar)].filter((k) => !pindah || k !== pindah.kelas).sort(urutKelas)
  }, [daftarKelas, kelas, pindah])

  function bukaPindah(s) { setPindah(s); setTujuan(''); setPErr('') }
  function tutupPindah() { if (!pBusy) setPindah(null) }

  async function simpanPindah() {
    if (!tujuan) { setPErr('Pilih kelas tujuan dulu.'); return }
    setPBusy(true); setPErr('')
    const { data, error } = await sb.from('siswa').update({ kelas: tujuan }).eq('id', pindah.id).select('id')
    setPBusy(false)
    if (error) { setPErr('Gagal memindahkan: ' + pesanDb(error)); return }
    if (!data || !data.length) {
      setPErr('Tidak ada data yang berubah. Kemungkinan akses ditolak (RLS update siswa). Pastikan akun Admin dan SQL kelas-tahun-induk sudah dijalankan.')
      return
    }
    setPindah(null)
    await reload()
  }

  async function pilihFile(e) {
    const file = e.target.files[0]
    setPending(null)
    if (!file) { setInfo(''); return }
    setInfo('Membaca file…')
    try {
      const p = await bacaFile(file)
      if (!p.rows.length) { setInfo('Tidak ada baris yang valid. Nama dan Kelas wajib diisi.'); return }
      const jml = new Set(p.rows.map((r) => r.kelas)).size
      setPending(p.rows)
      setInfo(`Ditemukan ${p.rows.length} siswa di ${jml} kelas` +
        (p.skip ? ` (${p.skip} baris dilewati karena nama atau kelas kosong)` : '') + '.')
    } catch (ex) { setInfo('Gagal membaca file: ' + ex.message) }
  }

  async function simpanImpor() {
    setBusy(true)
    try {
      if (ganti) {
        if (!confirm(`Hapus semua ${siswa.length} siswa saat ini dan ganti dengan ${pending.length} siswa dari file?\n\nPERINGATAN: data Buku induk yang sudah diisi ikut terhapus.`)) { setBusy(false); return }
        setInfo(await gantiSiswa(pending))
      } else setInfo(await simpanSiswa(pending, siswa, isAdmin))
      setGanti(false)
      setPending(null)
      if (fileRef.current) fileRef.current.value = ''
      await reload()
    } catch (ex) { setInfo('Gagal menyimpan: ' + ex.message) }
    setBusy(false)
  }

  async function tambah() {
    const r = { nis: n.nis.trim(), nama: n.nama.trim(), kelas: normKelas(n.kelas), jk: n.jk }
    if (!r.nama || !r.kelas) { setErr('Nama dan kelas wajib diisi.'); return }
    try {
      await simpanSiswa([r], siswa, isAdmin)
      setErr(''); setN((p) => ({ ...p, nama: '', nis: '' }))
      await reload()
    } catch (ex) { setErr('Gagal menambah: ' + ex.message) }
  }

  async function hapus(id) {
    if (!confirm('Hapus siswa ini dari daftar?')) return
    const { error } = await sb.from('siswa').delete().eq('id', id)
    if (error) alert('Gagal menghapus: ' + pesanDb(error))
    await reload()
  }

  const grup = kelas.filter((k) => !kf || k === kf).map((k) => ({
    k,
    arr: siswa
      .filter((s) => s.kelas === k && (!needle || `${s.nama} ${s.nis || ''}`.toLowerCase().includes(needle)))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
  })).filter((g) => g.arr.length)

  return (
    <>
      {boleh ? (
        <section className="sheet">
          <h2>Impor dari Excel</h2>
          <p className="hint">
            Unggah file Excel (.xlsx, .xls) atau .csv dengan kolom <b>NIS</b>, <b>Nama</b>, <b>Kelas</b>, dan <b>JK</b> (L/P).
            Baris pertama harus berisi judul kolom. Siswa dengan NIS yang sama akan diperbarui.
            Wali kelas hanya bisa mengimpor kelas yang diwalikannya.{' '}
            <a href="/template-data-siswa.xlsx" download>Unduh template Excel</a>.
          </p>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" aria-label="Pilih file Excel" onChange={pilihFile} />
          <div role="status" className="hint" style={{ marginTop: 12 }}>{info}</div>
          {pending && (
            <>
              {isAdmin && (
                <label style={{ marginTop: 4 }}>
                  <input type="checkbox" checked={ganti} onChange={(e) => setGanti(e.target.checked)} />
                  Ganti seluruh data siswa (hapus data lama)
                </label>
              )}
              {isAdmin && ganti && (
                <div className="hint" style={{ color: 'var(--bad)' }}>
                  Peringatan: data Buku induk yang sudah diisi (NISN, orang tua, dll.) ikut terhapus.
                </div>
              )}
              <button className="btn" type="button" disabled={busy} onClick={simpanImpor}>
                {ganti ? `Ganti dengan ${pending.length} siswa` : `Simpan ${pending.length} siswa`}
              </button>
            </>
          )}
          <details style={{ marginTop: 20 }}>
            <summary>Tambah satu siswa</summary>
            <div className="row">
              <div><label htmlFor="sNama">Nama</label><input id="sNama" autoComplete="off" value={n.nama} onChange={(e) => setN({ ...n, nama: e.target.value })} /></div>
              <div><label htmlFor="sNis">NIS</label><input id="sNis" inputMode="numeric" value={n.nis} onChange={(e) => setN({ ...n, nis: e.target.value })} /></div>
              <div><label htmlFor="sKelas">Kelas</label><input id="sKelas" list="dlKelasS" placeholder="mis. 8B" value={n.kelas} onChange={(e) => setN({ ...n, kelas: e.target.value })} />
                <datalist id="dlKelasS">{kelas.map((k) => <option key={k} value={k} />)}</datalist></div>
              <div><label htmlFor="sJk">Jenis kelamin</label>
                <select id="sJk" value={n.jk} onChange={(e) => setN({ ...n, jk: e.target.value })}>
                  <option value="">-</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
                </select></div>
            </div>
            <button className="btn" type="button" onClick={tambah}>Tambah siswa</button>
            <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 8 }}>{err}</div>
          </details>
        </section>
      ) : (
        <p className="hint">Hanya Admin dan wali kelas yang dapat menambah atau mengimpor data siswa.</p>
      )}

      <section className="list">
        <div className="bar">
          <input type="search" placeholder="Cari nama atau NIS" aria-label="Cari siswa" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Filter kelas" value={kf} onChange={(e) => setKf(e.target.value)}>
            <option value="">Semua kelas</option>
            {kelas.map((k) => <option key={k}>{k}</option>)}
          </select>
        </div>
        <div className="hint">{siswa.length} siswa · {kelas.length} kelas</div>
        {!grup.length && (
          <div className="empty">
            {siswa.length ? 'Tidak ada siswa yang cocok.' : 'Belum ada data siswa. Impor dari Excel atau tambahkan satu per satu.'}
          </div>
        )}
        {grup.map(({ k, arr }) => (
          <details key={k} className="kls" open={Boolean(kf || needle)}>
            <summary>
              Kelas {k} <span className="muted">· {arr.length} siswa (L {arr.filter((s) => s.jk === 'L').length}, P {arr.filter((s) => s.jk === 'P').length})</span>
            </summary>
            <div className="acts" style={{ marginTop: 14 }}>
              <button className="btn ghost" type="button" onClick={() => cetakDokumen({ tipe: 'siswa', kelas: k, siswa: arr })}>Cetak daftar kelas {k}</button>
            </div>
            <div className="tw">
              <table>
                <thead><tr><th>No</th><th>NIS</th><th>Nama</th><th>JK</th>{boleh && <th />}</tr></thead>
                <tbody>
                  {arr.map((s, i) => (
                    <tr key={s.id}>
                      <td>{i + 1}</td><td>{s.nis || '-'}</td><td>{s.nama}</td><td>{s.jk || '-'}</td>
                      {boleh && (
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {isAdmin && (
                            <button className="btn ghost" type="button" title="Pindah kelas" aria-label={`Pindah kelas ${s.nama}`} onClick={() => bukaPindah(s)}>
                              Pindah
                            </button>
                          )}{' '}
                          <button className="btn ghost" type="button" onClick={() => hapus(s.id)}>Hapus</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </section>

      {pindah && (
        <div
          role="dialog" aria-modal="true" aria-label="Pindah kelas"
          onClick={tutupPindah}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 1000 }}
        >
          <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 380, margin: 0 }}>
            <h2>Pindah kelas</h2>
            <p><b>{pindah.nama}</b> {pindah.nis ? `(NIS ${pindah.nis})` : ''} saat ini di kelas <b>{pindah.kelas}</b>.</p>
            <label htmlFor="pTujuan">Kelas tujuan</label>
            <select id="pTujuan" value={tujuan} onChange={(e) => setTujuan(e.target.value)}>
              <option value="">— pilih kelas —</option>
              {pilihanTujuan.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 8 }}>{pErr}</div>
            <div className="acts" style={{ marginTop: 14 }}>
              <button className="btn ghost" type="button" disabled={pBusy} onClick={tutupPindah}>Batal</button>
              <button className="btn" type="button" disabled={pBusy || !tujuan} onClick={simpanPindah}>
                {pBusy ? 'Menyimpan…' : 'Pindahkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
