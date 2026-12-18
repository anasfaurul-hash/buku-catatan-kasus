import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import { registerSW } from 'virtual:pwa-register'

// Pembaruan otomatis: begitu ada versi baru di server, aplikasi langsung memuat ulang
// sehingga pengguna tidak tertahan di versi lama yang tersimpan di perangkat.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() { updateSW(true) },
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const cek = () => { if (navigator.onLine) reg.update().catch(() => {}) }
    setInterval(cek, 5 * 60 * 1000)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cek() })
    window.addEventListener('online', cek)
  },
})

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
