/** Meminta aplikasi mencetak dokumen berkop. Contoh: cetakDokumen({ tipe: 'kasus', k, oleh }) */
export const cetakDokumen = (dok) => window.dispatchEvent(new CustomEvent('cetak-dokumen', { detail: dok }))
