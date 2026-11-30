/** Mengambil seluruh baris (Supabase membatasi 1000 baris per permintaan). buat() harus mengembalikan query berurutan stabil. */
export async function ambilSemua(buat) {
  let all = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await buat().range(from, from + 999)
    if (error) throw new Error(error.message)
    all = all.concat(data)
    if (data.length < 1000) break
  }
  return all
}
