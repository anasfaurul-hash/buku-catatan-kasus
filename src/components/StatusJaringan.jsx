import { useEffect, useState } from 'react'

// Pita kecil di atas layar saat perangkat offline atau jaringan sangat lambat.
export default function StatusJaringan() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [lambat, setLambat] = useState(false)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    const c = navigator.connection
    const cek = () => setLambat(Boolean(c && (c.saveData || ['slow-2g', '2g'].includes(c.effectiveType))))
    cek(); c?.addEventListener?.('change', cek)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      c?.removeEventListener?.('change', cek)
    }
  }, [])

  if (online && !lambat) return null
  return (
    <div className="status-jaringan noprint" role="status">
      {online
        ? '🐢 Internet lambat — data terakhir yang tersimpan ditampilkan lebih dulu.'
        : '📴 Offline — menampilkan data terakhir yang tersimpan. Menyimpan/mengubah data perlu internet.'}
    </div>
  )
}
