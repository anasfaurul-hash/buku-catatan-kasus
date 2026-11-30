import { useEffect, useState } from 'react'
import { sb, configured } from './supabase'
import Auth from './components/Auth'
import Main from './components/Main'
import Tema from './components/Tema'
import DokumenCetak from './components/DokumenCetak'

function Setup() {
  return (
    <section className="sheet">
      <h2>Konfigurasi belum lengkap</h2>
      <p className="hint">
        Variabel lingkungan <b>VITE_SUPABASE_URL</b> dan <b>VITE_SUPABASE_ANON_KEY</b> belum diisi.
        Tambahkan di Vercel (Project Settings → Environment Variables) atau di file <b>.env.local</b>,
        lalu build ulang.
      </p>
    </section>
  )
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [dok, setDok] = useState(null)

  useEffect(() => {
    const h = (e) => setDok(e.detail)
    window.addEventListener('cetak-dokumen', h)
    return () => window.removeEventListener('cetak-dokumen', h)
  }, [])

  useEffect(() => {
    if (!sb) { setSession(null); return }
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <>
    <div className="wrap" hidden={Boolean(dok)}>
      <div className="tema-bar noprint"><Tema /></div>
      {!configured ? <Setup />
        : session === undefined ? <p className="hint">Memuat…</p>
        : session ? <Main user={session.user} />
        : <Auth />}
    </div>
    {dok && <DokumenCetak dok={dok} onTutup={() => setDok(null)} />}
    </>
  )
}
