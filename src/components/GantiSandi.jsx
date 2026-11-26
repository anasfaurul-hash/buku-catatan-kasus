import { useState } from 'react'
import { sb } from '../supabase'

export default function GantiSandi() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function simpan(e) {
    e.preventDefault()
    if (a.length < 8) { setMsg('Kata sandi minimal 8 karakter.'); return }
    if (a === '12345678') { setMsg('Pilih kata sandi yang berbeda dari kata sandi awal.'); return }
    if (a !== b) { setMsg('Pengulangan kata sandi tidak sama.'); return }
    setBusy(true)
    const { error } = await sb.auth.updateUser({ password: a, data: { ganti_sandi: false } })
    setMsg(error ? 'Gagal mengganti kata sandi: ' + error.message : 'Kata sandi berhasil diganti.')
    if (!error) { setA(''); setB('') }
    setBusy(false)
  }

  return (
    <section className="sheet">
      <h2>Ganti kata sandi</h2>
      <form onSubmit={simpan}>
        <div className="row">
          <div>
            <label htmlFor="sBaru">Kata sandi baru</label>
            <input id="sBaru" type="password" autoComplete="new-password" minLength={8} value={a} onChange={(e) => setA(e.target.value)} />
          </div>
          <div>
            <label htmlFor="sUlang">Ulangi kata sandi baru</label>
            <input id="sUlang" type="password" autoComplete="new-password" minLength={8} value={b} onChange={(e) => setB(e.target.value)} />
          </div>
        </div>
        <button className="btn" type="submit" disabled={busy}>Simpan kata sandi</button>
        <div role="status" className="hint" style={{ marginTop: 8 }}>{msg}</div>
      </form>
    </section>
  )
}
