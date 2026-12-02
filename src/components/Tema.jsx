import { useEffect, useRef, useState } from 'react'
import { IkonPalet, IkonMatahari, IkonBulan } from './Ikon'

const MODE = [['light', 'Terang'], ['dark', 'Gelap'], ['auto', 'Otomatis']]
const WARNA = [
  ['hijau', 'Hijau', '#2b7a4b'],
  ['biru', 'Biru', '#2a5fa8'],
  ['ungu', 'Ungu', '#6b3fb0'],
  ['oranye', 'Oranye', '#b85a12'],
  ['rose', 'Merah muda', '#b02e5c'],
]

const baca = (k, def) => { try { return localStorage.getItem(k) || def } catch { return def } }
const simpan = (k, v) => { try { localStorage.setItem(k, v) } catch { /* abaikan */ } }

function terapkan(mode, warna) {
  const gelap = mode === 'dark' || (mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const r = document.documentElement
  r.setAttribute('data-theme', gelap ? 'dark' : 'light')
  r.setAttribute('data-warna', warna)
  const meta = document.querySelector('meta[name="theme-color"]')
  const bg = getComputedStyle(r).getPropertyValue('--bg').trim()
  if (meta && bg) meta.setAttribute('content', bg)
  return gelap
}

export default function Tema() {
  const [mode, setMode] = useState(() => baca('tema-mode', 'auto'))
  const [warna, setWarna] = useState(() => baca('tema-warna', 'hijau'))
  const [buka, setBuka] = useState(false)
  const [gelap, setGelap] = useState(false)
  const kotak = useRef(null)

  useEffect(() => {
    setGelap(terapkan(mode, warna))
    simpan('tema-mode', mode)
    simpan('tema-warna', warna)
    if (mode !== 'auto') return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const ubah = () => setGelap(terapkan('auto', warna))
    mq.addEventListener('change', ubah)
    return () => mq.removeEventListener('change', ubah)
  }, [mode, warna])

  useEffect(() => {
    if (!buka) return undefined
    const klik = (e) => { if (kotak.current && !kotak.current.contains(e.target)) setBuka(false) }
    const esc = (e) => { if (e.key === 'Escape') setBuka(false) }
    document.addEventListener('mousedown', klik)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', klik); document.removeEventListener('keydown', esc) }
  }, [buka])

  return (
    <div className="tema" ref={kotak}>
      <div className="tema-ikon">
        <button className="circ" type="button" aria-label="Pengaturan warna dan mode" aria-expanded={buka} aria-haspopup="dialog" onClick={() => setBuka((v) => !v)}>
          <IkonPalet />
        </button>
        <button className="circ" type="button" aria-label={gelap ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'} onClick={() => setMode(gelap ? 'light' : 'dark')}>
          {gelap ? <IkonMatahari /> : <IkonBulan />}
        </button>
      </div>
      {buka && (
        <div className="tema-panel sheet" role="dialog" aria-label="Pengaturan tampilan">
          <label>Mode</label>
          <div className="seg" role="radiogroup" aria-label="Mode tampilan">
            {MODE.map(([k, l]) => (
              <label key={k}>
                <input type="radio" name="mode-tema" value={k} checked={mode === k} onChange={() => setMode(k)} />
                <span>{l}</span>
              </label>
            ))}
          </div>
          <label>Warna tema</label>
          <div className="swatches" role="group" aria-label="Warna tema">
            {WARNA.map(([k, l, c]) => (
              <button key={k} type="button" className="sw" style={{ background: c }} title={l} aria-label={l}
                aria-pressed={warna === k} onClick={() => setWarna(k)} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
