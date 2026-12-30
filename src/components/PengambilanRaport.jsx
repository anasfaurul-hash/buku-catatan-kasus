import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase'
import { today, fmtPendek, kelasBoleh, byNama } from '../lib/util'
import { unduhXlsx } from '../lib/xlsxOut'
import { KepalaCetak, TandaTangan } from './Kop'
import { PilihanTtd } from './TtdStempel'
import { cetakHalaman } from '../lib/cetak'
import { SEKOLAH } from '../config/sekolah'
import RaportSebelumnya from './RaportSebelumnya'
import NilaiRangking from './NilaiRangking'

const HUBUNGAN = ['Ayah', 'Ibu', 'Wali', 'Siswa sendiri', 'Lainnya']
const PENYERAH = ['Wali kelas', 'BK', 'Sekpim']
/** Pilihan bawaan "diserahkan oleh" sesuai peran akun yang mencatat. */
const penyerahBawaan = (peran) => (peran === 'bk' ? 'BK' : peran === 'sekpim' ? 'Sekpim' : 'Wali kelas')
const keteranganSerah = (r) => (r?.diserahkan_oleh ? `${r.diserahkan_oleh}${r.penyerah ? ` – ${r.penyerah}` : ''}` : '')

/** Tahun pelajaran & semester bawaan: Juli–Desember = Ganjil, Januari–Juni = Genap. */
const tahunBawaan = () => {
  const d = new Date(); const y = d.getFullYear()
  return d.getMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}
const semesterBawaan = () => (new Date().getMonth() >= 6 ? 'Ganjil' : 'Genap')

/** Tautan WhatsApp: 08xx / +62xx / 62xx → https://wa.me/62xx */
const linkWa = (hp) => {
  let d = String(hp || '').replace(/\D/g, '')
  if (d.startsWith('0')) d = '62' + d.slice(1)
  return d.length >= 9 ? `https://wa.me/${d}` : ''
}
const NoHp = ({ hp }) => {
  if (!hp) return null
  const u = linkWa(hp)
  return u ? <a href={u} target="_blank" rel="noreferrer">{hp}</a> : <>{hp}</>
}

function FormKembali({ s, onSimpan, onBatal, busy }) {
  const [tgl, setTgl] = useState(today())
  return (
    <div className="raport-form">
      <div className="row">
        <div><label htmlFor={`rp-k-${s.id}`}>Tanggal pengembalian</label>
          <input id={`rp-k-${s.id}`} type="date" autoFocus value={tgl} onChange={(e) => setTgl(e.target.value)} /></div>
      </div>
      <div className="acts" style={{ flexWrap: 'wrap' }}>
        <button className="btn" type="button" disabled={busy || !tgl} onClick={() => onSimpan(tgl)}>Simpan</button>
        <button className="btn ghost" type="button" onClick={onBatal}>Batal</button>
      </div>
    </div>
  )
}

/** No. HP/WA orang tua mengacu ke buku induk (siswa.no_hp_ortu); catatan raport lama dipakai bila buku induk kosong. */
const hpSiswa = (s, r) => s.no_hp_ortu || r?.no_hp || ''

function FormHp({ s, awal, onSimpan, onBatal, busy }) {
  const [hp, setHp] = useState(awal)
  return (
    <div className="raport-form">
      <label htmlFor={`rp-eh-${s.id}`}>No. HP/WA orang tua</label>
      <input id={`rp-eh-${s.id}`} type="tel" inputMode="tel" autoFocus placeholder="mis. 0812xxxxxxxx" value={hp} onChange={(e) => setHp(e.target.value)} />
      <div className="hint" style={{ marginTop: 4 }}>Tersimpan juga di buku induk.</div>
      <div className="acts" style={{ flexWrap: 'wrap' }}>
        <button className="btn" type="button" disabled={busy || hp.trim() === awal} onClick={() => onSimpan(hp)}>Simpan</button>
        <button className="btn ghost" type="button" onClick={onBatal}>Batal</button>
      </div>
    </div>
  )
}

function FormAmbil({ s, me, tugas, onSimpan, onBatal, busy }) {
  const [f, setF] = useState({ tgl: today(), pengambil: '', hubungan: 'Ayah', no_hp: s.no_hp_ortu || '', catatan: '', diserahkan_oleh: tugas || penyerahBawaan(me.peran) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="raport-form">
      <div className="row">
        <div><label htmlFor={`rp-n-${s.id}`}>Nama pengambil</label>
          <input id={`rp-n-${s.id}`} autoFocus placeholder="mis. Bpk. Ahmad" value={f.pengambil} onChange={set('pengambil')} /></div>
        <div><label htmlFor={`rp-h-${s.id}`}>Hubungan</label>
          <select id={`rp-h-${s.id}`} value={f.hubungan} onChange={set('hubungan')}>{HUBUNGAN.map((h) => <option key={h}>{h}</option>)}</select></div>
        <div><label htmlFor={`rp-hp-${s.id}`}>No. HP/WA (buku induk)</label>
          <input id={`rp-hp-${s.id}`} type="tel" inputMode="tel" placeholder="mis. 0812xxxxxxxx" value={f.no_hp} onChange={set('no_hp')} /></div>
        <div><label htmlFor={`rp-s-${s.id}`}>Diserahkan oleh</label>
          <select id={`rp-s-${s.id}`} value={f.diserahkan_oleh} onChange={set('diserahkan_oleh')}>{PENYERAH.map((h) => <option key={h}>{h}</option>)}</select></div>
        <div><label htmlFor={`rp-t-${s.id}`}>Tanggal pengambilan</label>
          <input id={`rp-t-${s.id}`} type="date" value={f.tgl} onChange={set('tgl')} /></div>
        <div><label htmlFor={`rp-c-${s.id}`}>Catatan (opsional)</label>
          <input id={`rp-c-${s.id}`} value={f.catatan} onChange={set('catatan')} /></div>
      </div>
      <div className="acts" style={{ flexWrap: 'wrap' }}>
        <button className="btn" type="button" disabled={busy || !f.pengambil.trim() || !f.tgl} onClick={() => onSimpan(f)}>Simpan</button>
        <button className="btn ghost" type="button" onClick={onBatal}>Batal</button>
      </div>
    </div>
  )
}

export default function PengambilanRaport({ siswa, kelas, me, tahun = [], reload }) {
  const bisaCatat = ['admin', 'wali_kelas', 'bk', 'sekpim'].includes(me.peran)
  const boleh = me.peran === 'sekpim' || me.peran === 'bk' ? kelas.map((k) => k.nama) : kelasBoleh(kelas, me)
  const daftarTahun = useMemo(() => {
    const s = new Set([...tahun.map((t) => t.nama).filter(Boolean), tahunBawaan()])
    return [...s].sort().reverse()
  }, [tahun])
  const [tab, setTab] = useState('ambil') // ambil | lalu | nilai
  const [th, setTh] = useState(tahun.find((t) => t.aktif)?.nama || tahunBawaan())
  const [smt, setSmt] = useState(semesterBawaan())
  const [kl, setKl] = useState('')
  const [saring, setSaring] = useState(me.peran === 'bk' || me.peran === 'sekpim' ? 'bagian' : 'semua') // semua | sudah | belum | blmkembali | kembali
  const [cari, setCari] = useState('')
  const [data, setData] = useState({})
  const [bagi, setBagi] = useState({}) // nama → 'BK' | 'Sekpim' (penugasan dari wali kelas)
  const [errBagi, setErrBagi] = useState('')
  const [tang, setTang] = useState(null) // nama → baris tanggungan; null = modul tanggungan belum tersedia
  const [rekapBagian, setRekapBagian] = useState([]) // BK/Sekpim: kelas yang punya siswa bagiannya
  const bisaTugaskan = me.peran === 'admin' || me.peran === 'wali_kelas'
  const peranSaya = me.peran === 'bk' ? 'BK' : me.peran === 'sekpim' ? 'Sekpim' : ''
  // "Bagian saya": BK/Sekpim = siswa yang ditugaskan kepadanya; wali kelas = siswa yang tidak ditugaskan ke BK/Sekpim
  const bagianSaya = peranSaya || (me.peran === 'wali_kelas' ? 'Wali kelas' : '')
  const [buka, setBuka] = useState(null)
  const [bukaKembali, setBukaKembali] = useState(null)
  const [bukaHp, setBukaHp] = useState(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const kelasAktif = boleh.includes(kl) ? kl : boleh[0] || ''

  useEffect(() => { const a = tahun.find((t) => t.aktif)?.nama; if (a) setTh(a) }, [tahun])

  const murid = useMemo(() => siswa.filter((s) => s.kelas === kelasAktif).sort(byNama), [siswa, kelasAktif])

  const muat = useCallback(async () => {
    if (!kelasAktif) { setData({}); return }
    const { data: rows, error } = await sb.from('pengambilan_raport').select('*')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    if (error) {
      setErr(/pengambilan_raport|schema cache/i.test(error.message)
        ? 'Tabel pengambilan raport belum ada. Jalankan sql/15-pengambilan-raport.sql sekali di Supabase SQL Editor.'
        : 'Gagal memuat: ' + error.message)
      setData({}); return
    }
    setErr('')
    setData(Object.fromEntries(rows.map((r) => [r.nama, r])))
    const { data: bg, error: eb } = await sb.from('pembagian_raport').select('nama,oleh')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    if (eb) {
      setErrBagi(/pembagian_raport|schema cache/i.test(eb.message)
        ? 'Fitur penugasan ke BK/Sekpim belum aktif. Jalankan sql/21-pembagian-raport.sql sekali di Supabase SQL Editor.'
        : 'Gagal memuat penugasan: ' + eb.message)
      setBagi({})
    } else { setErrBagi(''); setBagi(Object.fromEntries(bg.map((b) => [b.nama, b.oleh]))) }
    // Tanggungan (sama dengan menu Layanan → Tanggungan): tanpa catatan = Belum lunas
    const { data: tg, error: et } = await sb.from('tanggungan').select('nama,status,keterangan')
      .eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif)
    setTang(et ? null : Object.fromEntries(tg.map((t) => [t.nama, t])))
    if (peranSaya) {
      const { data: semua } = await sb.from('pembagian_raport').select('kelas').eq('tahun', th).eq('semester', smt).eq('oleh', peranSaya)
      const n = {}; (semua || []).forEach((b) => { n[b.kelas] = (n[b.kelas] || 0) + 1 })
      setRekapBagian(Object.entries(n).sort((a, b) => a[0].localeCompare(b[0])))
    }
  }, [th, smt, kelasAktif, peranSaya])

  /** Wali kelas/Admin menugaskan raport siswa dibagikan oleh BK/Sekpim (atau kembali ke wali kelas). */
  async function tugaskan(s, oleh) {
    setBusy(true); setMsg('')
    const q = oleh === 'Wali kelas'
      ? sb.from('pembagian_raport').delete().eq('tahun', th).eq('semester', smt).eq('kelas', kelasAktif).eq('nama', s.nama)
      : sb.from('pembagian_raport').upsert({ tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, oleh }, { onConflict: 'tahun,semester,kelas,nama' })
    const { error } = await q
    setBusy(false)
    if (error) {
      setMsg(/pembagian_raport|schema cache/i.test(error.message)
        ? 'Fitur penugasan ke BK/Sekpim belum aktif. Jalankan sql/21-pembagian-raport.sql sekali di Supabase SQL Editor.'
        : 'Gagal menyimpan penugasan: ' + error.message)
      return
    }
    setBagi((b) => { const n = { ...b }; if (oleh === 'Wali kelas') delete n[s.nama]; else n[s.nama] = oleh; return n })
    setMsg(`Raport ${s.nama} dibagikan oleh ${oleh}.`)
  }
  const belumLunas = (s) => !!tang && tang[s.nama]?.status !== 'Lunas'
  const ketTang = (s) => tang?.[s.nama]?.keterangan || ''
  const olehSiswa = (s) => data[s.nama]?.diserahkan_oleh || bagi[s.nama] || 'Wali kelas'
  useEffect(() => { muat(); setBuka(null); setBukaKembali(null); setBukaHp(null) }, [muat])

  async function simpan(s, f) {
    setBusy(true); setMsg('')
    const { error } = await sb.from('pengambilan_raport').upsert({
      tahun: th, semester: smt, kelas: kelasAktif, nama: s.nama, nis: s.nis || null,
      tgl: f.tgl, pengambil: f.pengambil.trim(), hubungan: f.hubungan, catatan: f.catatan.trim() || null,
      no_hp: f.no_hp.trim() || null,
      diserahkan_oleh: f.diserahkan_oleh,
      // Nama penyerah otomatis = akun pencatat bila perannya sama dengan pilihan
      penyerah: penyerahBawaan(me.peran) === f.diserahkan_oleh && me.nama ? me.nama : null,
    }, { onConflict: 'tahun,semester,kelas,nama' })
    setBusy(false)
    if (error) { setMsg(gagal('menyimpan', error)); return }
    const hpBaru = f.no_hp.trim()
    let ket = ''
    if (hpBaru && hpBaru !== (s.no_hp_ortu || '')) {
      const { error: eh } = await sb.from('siswa').update({ no_hp_ortu: hpBaru }).eq('id', s.id)
      ket = eh ? ` (No. HP gagal diperbarui di buku induk: ${eh.message})` : ' No. HP/WA di buku induk ikut diperbarui.'
      if (!eh && reload) reload()
    }
    setMsg(`Raport ${s.nama} tercatat sudah diambil.${ket}`); setBuka(null); muat()
  }

  const gagal = (apa, error) => (/diserahkan_oleh|penyerah/i.test(error.message)
    ? 'Kolom "diserahkan oleh" belum ada. Jalankan sql/20-raport-diserahkan-oleh.sql sekali di Supabase SQL Editor.'
    : /row-level security|violates/i.test(error.message) && (me.peran === 'bk' || me.peran === 'sekpim')
    ? 'Akun BK/Sekpim belum diizinkan mencatat. Jalankan sql/20-raport-diserahkan-oleh.sql sekali di Supabase SQL Editor.'
    : /no_hp|tgl_kembali/i.test(error.message)
    ? 'Kolom No. HP/WA atau tanggal pengembalian belum ada. Jalankan sql/16-raport-hp-pengembalian.sql sekali di Supabase SQL Editor.'
    : `Gagal ${apa}: ` + error.message)

  /** Ubah No. HP/WA: disimpan ke buku induk dan ke catatan pengambilan raport siswa tsb. */
  async function simpanHp(s, hp) {
    setBusy(true); setMsg('')
    const nilai = hp.trim() || null
    const { error } = await sb.from('siswa').update({ no_hp_ortu: nilai }).eq('id', s.id)
    if (error) { setBusy(false); setMsg('Gagal menyimpan No. HP/WA: ' + error.message); return }
    await sb.from('pengambilan_raport').update({ no_hp: nilai }).eq('nama', s.nama).eq('kelas', s.kelas)
    setBusy(false)
    setMsg(`No. HP/WA ${s.nama} diperbarui di buku induk dan pengambilan raport.`); setBukaHp(null)
    if (reload) await reload()
    muat()
  }

  async function simpanKembali(s, tgl) {
    setBusy(true); setMsg('')
    const { error } = await sb.from('pengambilan_raport').update({ tgl_kembali: tgl }).eq('id', data[s.nama].id)
    setBusy(false)
    if (error) { setMsg(gagal('menyimpan', error)); return }
    setMsg(`Raport ${s.nama} tercatat sudah dikembalikan.`); setBukaKembali(null); muat()
  }

  async function batalKembali(s) {
    if (!window.confirm(`Batalkan catatan pengembalian raport ${s.nama}?`)) return
    setBusy(true)
    const { error } = await sb.from('pengambilan_raport').update({ tgl_kembali: null }).eq('id', data[s.nama].id)
    setBusy(false)
    if (error) { setMsg(gagal('membatalkan', error)); return }
    setMsg(`Catatan pengembalian raport ${s.nama} dibatalkan.`); muat()
  }

  async function batal(s) {
    if (!window.confirm(`Batalkan catatan pengambilan raport ${s.nama}?`)) return
    setBusy(true)
    const { error } = await sb.from('pengambilan_raport').delete().eq('id', data[s.nama].id)
    setBusy(false)
    if (error) { setMsg('Gagal membatalkan: ' + error.message); return }
    setMsg(`Catatan pengambilan raport ${s.nama} dibatalkan.`); muat()
  }

  const nSudah = murid.filter((s) => data[s.nama]).length
  const nKembali = murid.filter((s) => data[s.nama]?.tgl_kembali).length
  const nSerah = (o) => murid.filter((s) => data[s.nama] && (data[s.nama].diserahkan_oleh || 'Wali kelas') === o).length
  const nBelumLunas = murid.filter(belumLunas).length
  const nTugas = (o) => murid.filter((s) => olehSiswa(s) === o).length
  const cocok = (s) => {
    const r = data[s.nama]
    if (saring === 'sudah') return !!r
    if (saring === 'belum') return !r
    if (saring === 'blmkembali') return !!r && !r.tgl_kembali
    if (saring === 'kembali') return !!r?.tgl_kembali
    if (saring === 'bksekpim') return ['BK', 'Sekpim'].includes(olehSiswa(s))
    if (saring === 'tanggungan') return belumLunas(s)
    if (saring === 'bagian') return olehSiswa(s) === bagianSaya
    return true
  }
  const tampil = murid.filter((s) => cocok(s)
    && (!cari.trim() || s.nama.toLowerCase().includes(cari.trim().toLowerCase())))
  // Cetak/Excel mengikuti filter aktif (mis. "Bagian saya"), diurutkan abjad dan dinomori ulang 1, 2, 3…
  const cetakList = [...tampil].sort(byNama)
  const labelSaring = { sudah: 'Sudah diambil', belum: 'Belum diambil', blmkembali: 'Belum dikembalikan', kembali: 'Sudah dikembalikan', bksekpim: 'Bagian BK/Sekpim', tanggungan: 'Belum lunas tanggungan', bagian: `Bagian ${bagianSaya}` }[saring]
  const sub = `Tahun Pelajaran ${th} · Semester ${smt} · Kelas ${kelasAktif}${labelSaring ? ` · ${labelSaring}` : ''}`
  const ttdPencetak = saring === 'bagian' && peranSaya
    ? { jabatan: peranSaya === 'BK' ? 'Guru BK' : 'Sekpim', nama: me.nama || '' }
    : { jabatan: 'Wali Kelas', nama: me.peran === 'wali_kelas' ? me.nama : '' }

  const unduh = () => unduhXlsx(`pengambilan-raport-${th.replace('/', '-')}-${smt}-${kelasAktif}.xlsx`, [{
    judul: 'Pengambilan Raport',
    baris: [
      ['Daftar Pengambilan Raport', sub], [],
      ['Sudah diambil', nSudah], ['Belum diambil', murid.length - nSudah],
      ['Sudah dikembalikan', nKembali], ['Belum dikembalikan', nSudah - nKembali],
      ...(tang ? [['Belum lunas tanggungan', nBelumLunas]] : []), ['Bagian wali kelas', nTugas('Wali kelas')], ['Bagian BK', nTugas('BK')], ['Bagian Sekpim', nTugas('Sekpim')], [],
      ['No', 'Nama', 'NIS', 'Status', 'Tgl pengambilan', 'Pengambil', 'Hubungan', 'No. HP/WA', 'Diserahkan oleh', 'Tgl pengembalian', 'Catatan', 'Tanggungan'],
      ...cetakList.map((s, i) => {
        const r = data[s.nama]
        const st = !r ? 'Belum diambil' : r.tgl_kembali ? 'Sudah dikembalikan' : 'Diambil, belum kembali'
        return [i + 1, s.nama, s.nis || '', st, r ? fmtPendek(r.tgl) : '', r?.pengambil || '', r?.hubungan || '', hpSiswa(s, r), r ? keteranganSerah(r) : olehSiswa(s), r?.tgl_kembali ? fmtPendek(r.tgl_kembali) : '', r?.catatan || '', !tang ? '' : belumLunas(s) ? `Belum lunas${ketTang(s) ? ` – ${ketTang(s)}` : ''}` : 'Lunas']
      }),
    ],
    lebar: [6, 34, 14, 22, 18, 26, 14, 18, 24, 18, 24, 26],
  }])

  if (!boleh.length) {
    return <section className="sheet"><p className="hint">Akun Anda belum ditetapkan sebagai wali kelas suatu kelas. Hubungi Admin.</p></section>
  }

  return (
    <>
      <div className="tabs noprint" role="tablist">
        {[['ambil', 'Pengambilan raport'], ['lalu', 'Raport semester sebelumnya'], ['nilai', 'Nilai Rapot dan Rangking']].map(([id, l]) => (
          <button key={id} className="tab" role="tab" type="button" aria-selected={tab === id} onClick={() => { setTab(id); setMsg('') }}>{l}</button>
        ))}
      </div>
      {/* Kedua tab tetap terpasang agar pilihan tahun/semester masing-masing tidak hilang saat berpindah tab */}
      <div style={tab === 'lalu' ? undefined : { display: 'none' }}>
        <RaportSebelumnya siswa={siswa} boleh={boleh} daftarTahun={daftarTahun} thAwal={th} smtAwal={smt} me={me} bisaCatat={me.peran === 'admin' || me.peran === 'wali_kelas'} />
      </div>
      <div style={tab === 'nilai' ? undefined : { display: 'none' }}>
        <NilaiRangking siswa={siswa} boleh={boleh} daftarTahun={daftarTahun} thAwal={th} smtAwal={smt} me={me} bisaCatat={me.peran === 'admin' || me.peran === 'wali_kelas'} />
      </div>
      <div style={tab === 'ambil' ? undefined : { display: 'none' }}>
      <section className="sheet noprint">
        <h2>Pengambilan raport</h2>
        <div className="row">
          <div>
            <label htmlFor="rpTh">Tahun pelajaran</label>
            <select id="rpTh" value={th} onChange={(e) => setTh(e.target.value)}>{daftarTahun.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div>
            <label htmlFor="rpSmt">Semester</label>
            <select id="rpSmt" value={smt} onChange={(e) => setSmt(e.target.value)}><option>Ganjil</option><option>Genap</option></select>
          </div>
          {boleh.length > 1 && (
            <div>
              <label htmlFor="rpKelas">Kelas</label>
              <select id="rpKelas" value={kelasAktif} onChange={(e) => setKl(e.target.value)}>{boleh.map((k) => <option key={k}>{k}</option>)}</select>
            </div>
          )}
        </div>
        <div className="acts" style={{ marginTop: 16, flexWrap: 'wrap' }}>
          <button className="btn ghost" type="button" onClick={() => cetakHalaman('pengambilan-raport')}>Cetak daftar / PDF</button>
          <PilihanTtd />
          <button className="btn ghost" type="button" disabled={!murid.length} onClick={unduh}>Unduh Excel</button>
        </div>
        {!bisaCatat && <p className="hint" style={{ marginTop: 10 }}>Anda dapat melihat daftar ini. Pencatatan dilakukan oleh wali kelas, BK, Sekpim atau Admin.</p>}
        {bisaTugaskan && <p className="hint" style={{ marginTop: 10 }}>Tentukan di kolom siswa siapa yang membagikan raport: Wali kelas, BK atau Sekpim. Siswa bagian BK/Sekpim akan muncul di daftar mereka; siswa yang Anda bagikan sendiri tampil di filter "Bagian saya".</p>}
        {peranSaya && (
          <div style={{ marginTop: 10 }}>
            <p className="hint">Siswa yang ditugaskan wali kelas kepada {peranSaya} tampil di filter "Bagian saya". Catat pengambilannya di sini.</p>
            {rekapBagian.length ? (
              <div className="chips" style={{ flexWrap: 'wrap', marginTop: 6 }}>
                {rekapBagian.map(([k, n]) => (
                  <button key={k} type="button" className="pill" aria-pressed={k === kelasAktif} onClick={() => { setKl(k); setSaring('bagian') }}
                    style={k === kelasAktif ? { boxShadow: 'var(--inset)', color: 'var(--accent)' } : undefined}>Kelas {k} ({n})</button>
                ))}
              </div>
            ) : <p className="hint">Belum ada siswa yang ditugaskan kepada {peranSaya} untuk periode ini.</p>}
          </div>
        )}
      </section>


      <KepalaCetak judul="Daftar Pengambilan Raport" sub={sub} pencetak={me.nama || 'guru'} />
      {err && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}
      {!err && errBagi && <p role="alert" className="noprint" style={{ color: 'var(--bad)' }}>{errBagi}</p>}

      <div className="rstats">
        <div className="stat hl"><b>{murid.length ? Math.round((nSudah / murid.length) * 100) : 0}%</b><span>sudah diambil</span></div>
        <div className="stat"><b>{murid.length}</b><span>siswa</span></div>
        <div className="stat"><b>{nSudah}</b><span>sudah diambil</span></div>
        <div className="stat"><b>{murid.length - nSudah}</b><span>belum diambil</span></div>
        <div className="stat"><b>{nKembali}</b><span>sudah dikembalikan</span></div>
        <div className="stat"><b>{nSudah - nKembali}</b><span>belum dikembalikan</span></div>
        {tang && <div className="stat"><b style={nBelumLunas ? { color: 'var(--bad)' } : undefined}>{nBelumLunas}</b><span>belum lunas tanggungan</span></div>}
        <div className="stat"><b>{nTugas('Wali kelas')}</b><span>bagian wali kelas ({nSerah('Wali kelas')} sudah)</span></div>
        <div className="stat"><b>{nTugas('BK')}</b><span>bagian BK ({nSerah('BK')} sudah)</span></div>
        <div className="stat"><b>{nTugas('Sekpim')}</b><span>bagian Sekpim ({nSerah('Sekpim')} sudah)</span></div>
      </div>

      <section className="sheet">
        <div className="noprint">
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[['semua', `Semua (${murid.length})`], ['sudah', `Sudah diambil (${nSudah})`], ['belum', `Belum diambil (${murid.length - nSudah})`], ['blmkembali', `Belum kembali (${nSudah - nKembali})`], ['kembali', `Sudah kembali (${nKembali})`], ['bksekpim', `Bagian BK/Sekpim (${nTugas('BK') + nTugas('Sekpim')})`], ...(tang ? [['tanggungan', `⚠️ Belum lunas tanggungan (${nBelumLunas})`]] : []), ...(bagianSaya ? [['bagian', `Bagian saya (${nTugas(bagianSaya)})`]] : [])].map(([v, l]) => (
              <button key={v} type="button" className="pill" aria-pressed={saring === v} onClick={() => setSaring(v)}
                style={saring === v ? { boxShadow: 'var(--inset)', color: 'var(--accent)' } : undefined}>{l}</button>
            ))}
          </div>
          <input style={{ marginTop: 12 }} aria-label="Cari nama siswa" placeholder="Cari nama siswa…" value={cari} onChange={(e) => setCari(e.target.value)} />
          {msg && <div role="status" className="hint" style={{ marginTop: 8 }}>{msg}</div>}
        </div>

        {!murid.length ? <div className="empty">Belum ada siswa di kelas {kelasAktif}.</div> : (<>
          <div className="tw noprint">
            <table>
              <thead><tr><th>No</th><th>Siswa</th><th>Pengambilan &amp; pengembalian</th></tr></thead>
              <tbody>
                {cetakList.map((s, no) => {
                  const r = data[s.nama]
                  return (
                    <tr key={s.id}>
                      <td>{no + 1}</td>
                      <td>
                        <div className="nm">{s.nama}</div><div className="nis">NIS {s.nis || '-'}</div>
                        {belumLunas(s) && (
                          <div style={{ marginTop: 3 }}>
                            <span className="tanda bad" title="Lihat menu Layanan → Tanggungan">⚠️ Belum lunas tanggungan</span>
                            {ketTang(s) && <div className="nis">{ketTang(s)}</div>}
                          </div>
                        )}
                        {bukaHp === s.id ? (
                          <FormHp s={s} awal={hpSiswa(s, r)} busy={busy} onSimpan={(hp) => simpanHp(s, hp)} onBatal={() => setBukaHp(null)} />
                        ) : (
                          <div className="nis" style={{ marginTop: 2 }}>
                            HP/WA: {hpSiswa(s, r) ? <NoHp hp={hpSiswa(s, r)} /> : '-'}
                            {bisaCatat && <button type="button" className="linkubah" aria-label={`Ubah No. HP/WA ${s.nama}`} onClick={() => setBukaHp(s.id)}>✏️</button>}
                          </div>
                        )}
                        <div className="nis" style={{ marginTop: 4 }}>
                          {bisaTugaskan && !r ? (
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0 }}>Dibagikan oleh:
                              <select aria-label={`Dibagikan oleh untuk ${s.nama}`} value={bagi[s.nama] || 'Wali kelas'} disabled={busy}
                                onChange={(e) => tugaskan(s, e.target.value)} style={{ width: 'auto', padding: '2px 6px' }}>
                                {PENYERAH.map((h) => <option key={h}>{h}</option>)}
                              </select>
                            </label>
                          ) : bagi[s.nama] || r ? (
                            <>Dibagikan oleh: <span className={olehSiswa(s) === 'Wali kelas' ? '' : 'tanda'}>{olehSiswa(s)}</span></>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        {r ? (
                          <>
                            <span className="tanda ok">Sudah diambil</span>
                            <div className="hint" style={{ marginTop: 4 }}>Diambil {fmtPendek(r.tgl)} · {r.pengambil}{r.hubungan ? ` (${r.hubungan})` : ''}</div>
                            <div className="hint">Diserahkan oleh: <b>{keteranganSerah(r) || 'Wali kelas'}</b></div>
                            {r.catatan && <div className="hint">{r.catatan}</div>}
                            <div style={{ marginTop: 6 }}>
                              {r.tgl_kembali ? (
                                <>
                                  <span className="tanda ok">Sudah dikembalikan</span>
                                  <div className="hint" style={{ marginTop: 4 }}>Dikembalikan {fmtPendek(r.tgl_kembali)}</div>
                                </>
                              ) : bukaKembali === s.id ? (
                                <FormKembali s={s} busy={busy} onSimpan={(t) => simpanKembali(s, t)} onBatal={() => setBukaKembali(null)} />
                              ) : (
                                <span className="tanda bad">Belum dikembalikan</span>
                              )}
                            </div>
                            {bisaCatat && bukaKembali !== s.id && (
                              <div className="acts" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                                {r.tgl_kembali
                                  ? <button className="btn ghost" type="button" disabled={busy} onClick={() => batalKembali(s)}>Batalkan pengembalian</button>
                                  : <button className="btn ghost" type="button" onClick={() => setBukaKembali(s.id)}>Catat pengembalian</button>}
                                <button className="btn ghost" type="button" disabled={busy} onClick={() => batal(s)}>Batalkan pengambilan</button>
                              </div>
                            )}
                          </>
                        ) : buka === s.id ? (
                          <FormAmbil s={s} me={me} tugas={bagi[s.nama]} busy={busy} onSimpan={(f) => { if (belumLunas(s) && !window.confirm(`${s.nama} belum lunas tanggungan${ketTang(s) ? ` (${ketTang(s)})` : ''}. Tetap catat pengambilan raport?`)) return; simpan(s, f) }} onBatal={() => setBuka(null)} />
                        ) : (
                          <>
                            <span className="tanda bad">Belum diambil</span>
                            {bisaCatat && <div><button className="btn ghost" type="button" style={{ marginTop: 6 }} onClick={() => setBuka(s.id)}>Catat pengambilan</button></div>}
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!tampil.length && <div className="empty">Tidak ada siswa yang cocok.</div>}
          </div>

          {/* Versi cetak: kolom tanda tangan pengambil untuk ditandatangani langsung */}
          <div className="tw printonly">
            <table>
              <thead>
                <tr><th rowSpan={2}>No</th><th rowSpan={2}>Nama siswa</th><th rowSpan={2}>Pengambil</th><th rowSpan={2}>No. HP/WA</th><th rowSpan={2}>Diserahkan oleh</th><th colSpan={2}>Pengambilan</th><th colSpan={2}>Pengembalian</th></tr>
                <tr><th>Tanggal</th><th style={{ width: '12%' }}>TTD</th><th>Tanggal</th><th style={{ width: '12%' }}>TTD</th></tr>
              </thead>
              <tbody>
                {cetakList.map((s, i) => {
                  const r = data[s.nama]
                  return (
                    <tr key={s.id} style={{ height: 34 }}>
                      <td>{i + 1}</td><td>{s.nama}{belumLunas(s) ? ' *' : ''}</td><td>{r ? `${r.pengambil}${r.hubungan ? ` (${r.hubungan})` : ''}` : ''}</td><td>{hpSiswa(s, r)}</td><td>{olehSiswa(s)}</td>
                      <td>{r ? fmtPendek(r.tgl) : ''}</td><td></td><td>{r?.tgl_kembali ? fmtPendek(r.tgl_kembali) : ''}</td><td></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {tang && cetakList.some(belumLunas) && <p className="hint" style={{ marginTop: 4 }}>* Belum lunas tanggungan</p>}
          </div>
        </>)}
      </section>

      <div className="printonly">
        <TandaTangan kelas={kelasAktif} kolom={[ttdPencetak, { jabatan: 'Kepala Madrasah', nama: SEKOLAH.kepala }]} />
      </div>
      </div>
    </>
  )
}
