/** Meminta aplikasi mencetak dokumen berkop. Contoh: cetakDokumen({ tipe: 'kasus', k, oleh }) */
export const cetakDokumen = (dok) => window.dispatchEvent(new CustomEvent('cetak-dokumen', { detail: dok }))

/**
 * Cetak halaman. Bila browser tidak membuka dialog cetak (mis. dibuka dari WhatsApp/aplikasi lain
 * atau Chrome sedang memblokir cetak berulang), halaman otomatis dibuat menjadi file PDF dan diunduh.
 */
export function cetakHalaman(namaFile = 'cetak') {
  let terbuka = false
  const tandai = () => { terbuka = true }
  window.addEventListener('beforeprint', tandai, { once: true })
  const mq = window.matchMedia && window.matchMedia('print')
  const dengar = (e) => { if (e.matches) terbuka = true }
  mq?.addEventListener?.('change', dengar)
  try { window.print() } catch { /* diabaikan, pakai cadangan PDF */ }
  setTimeout(() => {
    window.removeEventListener('beforeprint', tandai)
    mq?.removeEventListener?.('change', dengar)
    if (!terbuka) simpanPdf(namaFile)
  }, 1200)
}

function aturanCetak() {
  let css = ''
  for (const sheet of Array.from(document.styleSheets)) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    for (const r of Array.from(rules || [])) {
      if (r.media && Array.from(r.media).some((m) => m.includes('print'))) {
        for (const d of Array.from(r.cssRules)) if (!(window.CSSPageRule && d instanceof CSSPageRule)) css += d.cssText + '\n'
      }
    }
  }
  return css
}

function pesan(teks) {
  const el = document.createElement('div')
  el.textContent = teks
  el.setAttribute('role', 'status')
  el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;background:#222;color:#fff;padding:10px 18px;border-radius:999px;font:600 14px/1.3 sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)'
  document.body.appendChild(el)
  return el
}

export async function simpanPdf(namaFile = 'cetak') {
  const info = pesan('Menyiapkan PDF…')
  const gaya = document.createElement('style')
  gaya.setAttribute('data-paksa-cetak', '')
  try {
    const { default: html2pdf } = await import('html2pdf.js')
    gaya.textContent = aturanCetak()
    document.head.appendChild(gaya)
    const akar = document.getElementById('root')
    const nama = String(namaFile).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'cetak'
    info.remove()
    const opsi = {
      margin: [12, 14, 12, 14],
      filename: nama + '.pdf',
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, windowWidth: 760, backgroundColor: '#ffffff', ignoreElements: (el) => el.getAttribute?.('role') === 'status' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.ttd', '.kop'] },
    }
    pesan('Membuat PDF…')
    await html2pdf().set(opsi).from(akar).save()
  } catch (e) {
    alert('Gagal membuat PDF: ' + (e?.message || e) + '\nCoba buka aplikasi langsung di Chrome.')
  } finally {
    gaya.remove()
    document.querySelectorAll('div[role=status]').forEach((d) => { if (/PDF/.test(d.textContent)) d.remove() })
  }
}
