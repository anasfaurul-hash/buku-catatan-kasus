import { useEffect } from 'react'

/** Jendela dialog rounded. Menutup lewat tombol ✕, klik di luar, atau Esc. */
export default function Modal({ judul, onTutup, children }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onTutup() }
    document.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [onTutup])

  return (
    <div className="modal-latar noprint" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onTutup() }}>
      <div className="modal sheet" role="dialog" aria-modal="true" aria-label={judul}>
        <div className="modal-kepala">
          <h2>{judul}</h2>
          <button className="circ kecil" type="button" aria-label="Tutup" onClick={onTutup}>✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}
