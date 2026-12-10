import { useState } from 'react'
import { sb } from '../supabase'
import Ilustrasi from './Ilustrasi'

export default function Auth() {
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function masuk(e) {
    e.preventDefault()
    setBusy(true); setMsg('')
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass })
    if (error) setMsg('Gagal masuk: ' + error.message)
    setBusy(false)
  }

  async function daftar() {
    setBusy(true); setMsg('')
    const { data, error } = await sb.auth.signUp({ email: email.trim(), password: pass })
    if (error) setMsg('Gagal daftar: ' + error.message)
    else if (!data.session) setMsg('Pendaftaran berhasil. Cek email untuk konfirmasi, lalu masuk.')
    setBusy(false)
  }

  return (
    <section className="sheet">
      <div className="authgrid">
        <div className="art">
          <Ilustrasi />
          <p>Catat, pantau, dan tindak lanjuti kasus kelas secara digital.</p>
        </div>
        <form onSubmit={masuk}>
          <h2>Masuk ke Jurnal Wali Kelas</h2>
          <label htmlFor="aEmail">Username</label>
          <input id="aEmail" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="aPass">Kata sandi</label>
          <input id="aPass" type="password" autoComplete="current-password" required minLength={6} value={pass} onChange={(e) => setPass(e.target.value)} />
          <button className="btn" type="submit" disabled={busy}>Masuk</button>
          <button className="btn ghost" type="button" style={{ marginTop: 10 }} disabled={busy} onClick={daftar}>
            Daftar akun baru
          </button>
          <div role="alert" style={{ color: 'var(--bad)', fontSize: 13, marginTop: 8 }}>{msg}</div>
          <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)', marginTop: 16, marginBottom: 0 }}>
            dikembangkan oleh : anasmediatec
          </p>
        </form>
      </div>
    </section>
  )
}
