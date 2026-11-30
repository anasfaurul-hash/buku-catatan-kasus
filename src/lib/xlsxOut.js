/** Unduh Excel. lembar: [{ judul, baris: [[...]], lebar?: [..] }] */
export async function unduhXlsx(namaFile, lembar) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  lembar.forEach((l) => {
    const ws = XLSX.utils.aoa_to_sheet(l.baris)
    if (l.lebar) ws['!cols'] = l.lebar.map((wch) => ({ wch }))
    XLSX.utils.book_append_sheet(wb, ws, l.judul)
  })
  XLSX.writeFile(wb, namaFile)
}
