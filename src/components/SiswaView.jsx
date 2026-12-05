import { useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../supabase'
import { bolehKelola, normKelas, urutKelas, pesanDb } from '../lib/util'
import { bacaFile } from '../lib/excel'
import { simpanSiswa, gantiSiswa, hitungTimpa } from '../lib/siswaDb'
import { cetakDokumen } from '../lib/cetak'
import Modal from './Modal'
import { IkonPensil, IkonPanah, IkonSampah } from './Ikon'

export default function SiswaView({ siswa, siswaSemua = null, me, reload, kelasAwal = '', kelasList = [] }) {
  const dasar = siswaSemua || siswa // pencocokan impor memakai semua siswa, termasuk yang tidak aktif
  const boleh = bolehKelola(me)
  const [pending, setPending] = useState(null)
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [ganti, setGanti] = useState(false)
  const [q, setQ] = useState('')
  const [kf, setKf] = useState(kelasAwal)
  useEffect(() => { setKf(kelasAwal) }, [kelasAwal])
  const [n, setN] = useState({ nama: '', nis: '', kelas: '', jk: '' })
  const [err, setErr] = useState('')
  const admin = me.peran === 'admin'
  const [edit, setEdit] = useState(null)
  const [pindah, setPindah] = useState(null)
  const [pesan, setPesan] = useState('')
  const [simpanBusy, setSimpanBusy] = useState(false)
  const fileRef = useRef(null)

  const kelas = useMemo(() => [...new Set(siswa.map((s) => s.kelas))].sort(urutKelas), [siswa])
  const needle = q.toLowerCase().trim()

  async function pilihFile(e) {
    const file = e.target.files[0]
    setPending(null)
    if (!file) { setInfo(''); return }
    setInfo('Membaca file…')
    try {
      const p = await bacaFile(file)
      if (!p.rows.length) { setInfo('Tidak ada baris yang valid. Nama dan Kelas wajib diisi.'); return }
      const jml = new Set(p.rows.map((r) => r.kelas)).size
      const h = hitungTimpa(p.rows, dasar)
      setPending(p.rows)
      setInfo(`Ditemukan ${p.rows.length} siswa di ${jml} kelas` +
        (p.skip ? ` (${p.skip} baris dilewati karena nama atau kelas kosong)` : '') +
        `. ${h.timpa} data yang sama akan ditimpa, ${h.baru} siswa baru.`)
    } catch (ex) { setInfo('Gagal membaca file: ' + ex.message) }
  }

  async function simpanImpor() {
    setBusy(true)
    try {
      if (ganti) {
        if (!confirm(`Hapus semua ${siswa.length} siswa saat ini dan ganti dengan ${pending.length} siswa dari file?`)) { setBusy(false); return }
        setInfo(await gantiSiswa(pending))
      } else setInfo(await simpanSiswa(pending, dasar, me.peran === 'admin'))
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
      await simpanSiswa([r], dasar, me.peran === 'admin')
      setErr(''); setN((p) => ({ ...p, nama: '', nis: '' }))
      await reload()
    } catch (ex) { setErr('Gagal menambah: ' + ex.message) }
  }

  const pilihanKelas = (saatIni) => [...new Set([...kelasList, saatIni].filter(Boolean))].sort(urutKelas)

  async function simpanEdit() {
    const f = edit
    if (!f.nama.trim()) { setEdit({ ...f, err: 'Nama wajib diisi.' }); return }
    setSimpanBusy(true)
    const { error } = await sb.from('siswa').update({ nama: f.nama.trim(), nis: f.nis.trim() || null, jk: f.jk || null, kelas: f.kelas }).eq('id', f.id)
    setSimpanBusy(false)
    if (error) { setEdit({ ...f, err: error.code === '23505' ? 'NIS sudah dipakai siswa lain.' : 'Gagal menyimpan: ' + pesanDb(error) }); return }
    setEdit(null); setPesan(`Data ${f.nama.trim()} disimpan.`)
    await reload()
  }

  async function simpanPindah() {
    const f = pindah
    if (!f.target) { setPindah({ ...f, err: 'Pilih kelas tujuan.' }); return }
    setSimpanBusy(true)
    const { error } = await sb.from('siswa').update({ kelas: f.target }).eq('id', f.id)
    setSimpanBusy(false)
    if (error) { setPindah({ ...f, err: 'Gagal memindahkan: ' + pesanDb(error) }); return }
    setPindah(null); setPesan(`${f.nama} dipindahkan dari kelas ${f.dari} ke kelas ${f.target}.`)
    await reload()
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
              {me.peran === 'admin' && (
                <label style={{ marginTop: 4 }}>
                  <input type="checkbox" checked={ganti} onChange={(e) => setGanti(e.target.checked)} />
                  Ganti seluruh data siswa (hapus data lama)
                </label>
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
        {pesan && <div role="status" className="hint">{pesan}</div>}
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
                <thead><tr><th>No</th><th>NIS</th><th>Nama</th><th>JK</th>{admin && <th>Aksi</th>}</tr></thead>
                <tbody>
                  {arr.map((s, i) => (
                    <tr key={s.id}>
                      <td>{i + 1}</td><td>{s.nis || '-'}</td><td>{s.nama}</td><td>{s.jk || '-'}</td>
                      {admin && (
                        <td>
                          <div className="aksi-ikon">
                            <button className="circ kecil" type="button" title="Edit" aria-label={`Edit ${s.nama}`}
                              onClick={() => setEdit({ id: s.id, nama: s.nama, nis: s.nis || '', jk: s.jk || '', kelas: s.kelas, err: '' })}><IkonPensil /></button>
                            <button className="circ kecil" type="button" title="Pindah kelas" aria-label={`Pindah kelas ${s.nama}`}
                              onClick={() => setPindah({ id: s.id, nama: s.nama, dari: s.kelas, target: '', err: '' })}><IkonPanah /></button>
                            <button className="circ kecil" type="button" title="Hapus" aria-label={`Hapus ${s.nama}`} onClick={() => hapus(s.id)}><IkonSampah /></button>
                          </div>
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

      {edit && (
        <Modal judul={`Edit siswa`} onTutup={() => setEdit(null)}>
          <label htmlFor="esNama">Nama</label>
          <input id="esNama" value={edit.nama} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} />
          <div className="row">
            <div><label htmlFor="esNis">NIS</label><input id="esNis" inputMode="numeric" value={edit.nis} onChange={(e) => setEdit({ ...edit, nis: e.target.value })} /></div>
            <div>
              <label htmlFor="esJk">Jenis kelamin</label>
              <select id="esJk" value={edit.jk} onChange={(e) => setEdit({ ...edit, jk: e.target.value })}>
                <option value="">-</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
              </select>
            </div>
          </div>
          <label htmlFor="esKelas">Kelas</label>
          <select id="esKelas" value={edit.kelas} onChange={(e) => setEdit({ ...edit, kelas: e.target.value })}>
            {pilihanKelas(edit.kelas).map((k) => <option key={k}>{k}</option>)}
          </select>
          {edit.err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 10 }}>{edit.err}</div>}
          <button className="btn" type="button" disabled={simpanBusy} onClick={simpanEdit}>Simpan</button>
        </Modal>
      )}

      {pindah && (
        <Modal judul="Pindah kelas" onTutup={() => setPindah(null)}>
          <p style={{ margin: '4px 0 0' }}><b>{pindah.nama}</b></p>
          <p className="hint">Kelas saat ini: {pindah.dari}</p>
          <label htmlFor="pkTujuan">Pindah ke kelas</label>
          <select id="pkTujuan" value={pindah.target} onChange={(e) => setPindah({ ...pindah, target: e.target.value, err: '' })}>
            <option value="">Pilih…</option>
            {pilihanKelas('').filter((k) => k !== pindah.dari).map((k) => <option key={k}>{k}</option>)}
          </select>
          {pindah.err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 10 }}>{pindah.err}</div>}
          <button className="btn" type="button" disabled={simpanBusy} onClick={simpanPindah}>Pindahkan</button>
        </Modal>
      )}
    </>
  )
}
