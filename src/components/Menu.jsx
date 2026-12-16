import { useEffect, useRef, useState } from 'react'

/** Simbol tiap sub menu (berdasarkan id halaman). */
const IKON_SUB = {
  kasus: '📝', mufrodat: '📖', khulasoh: '🕌',
  raport: '📘', tanggungan: '💳', kartu: '🪪',
  guru: '👤', ttd: '✍️', libur: '📅',
}

/** Menu mengambang berbentuk rounded: tombol bulat di pojok, panel meluncur keluar-masuk. */
export default function Menu({ tree, aktif, onPilih }) {
  const [buka, setBuka] = useState(false)
  const [grup, setGrup] = useState({})
  const ref = useRef(null)

  useEffect(() => {
    if (!buka) return undefined
    const luar = (e) => { if (ref.current && !ref.current.contains(e.target)) setBuka(false) }
    const esc = (e) => { if (e.key === 'Escape') setBuka(false) }
    document.addEventListener('pointerdown', luar)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', luar); document.removeEventListener('keydown', esc) }
  }, [buka])

  const terbuka = (g) => grup[g.label] ?? g.anak.some((a) => a.id === aktif)
  const pilih = (id) => { onPilih(id); setBuka(false) }

  return (
    <div className="fmenu noprint" ref={ref}>
      <nav id="menu-utama" className={'fmenu-panel' + (buka ? ' open' : '')} aria-label="Menu utama">
        {tree.map((it) =>
          it.anak ? (
            <div key={it.label}>
              <button className="fm-item" type="button" aria-expanded={terbuka(it)}
                onClick={() => setGrup((g) => ({ ...g, [it.label]: !terbuka(it) }))}>
                <span>{it.ikon} {it.label}</span><span aria-hidden="true">{terbuka(it) ? '▴' : '▾'}</span>
              </button>
              {terbuka(it) && (
                <div className="fm-anak">
                  {it.anak.map((a) => (
                    <button key={a.id} className="fm-item fm-sub" type="button" aria-current={aktif === a.id ? 'page' : undefined} onClick={() => pilih(a.id)}>
                      <span aria-hidden="true">{a.ikon || IKON_SUB[a.id] || '•'}</span> {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button key={it.id} className="fm-item" type="button" aria-current={aktif === it.id ? 'page' : undefined} onClick={() => pilih(it.id)}>
              <span>{it.ikon} {it.label}</span>
            </button>
          )
        )}
      </nav>
      <button className="fmenu-fab" type="button" aria-label={buka ? 'Tutup menu' : 'Buka menu'} aria-expanded={buka} aria-controls="menu-utama"
        onClick={() => setBuka((v) => !v)}>
        {buka ? '✕' : '☰'}
      </button>
    </div>
  )
}
