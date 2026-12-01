/**
 * Mode demo (akun 1-klik dan data contoh lokal) hanya aktif saat:
 * - `npm run dev` (import.meta.env.DEV), atau
 * - VITE_ENABLE_DEMO=true diset secara eksplisit (misalnya untuk server demo terpisah).
 * Pada build produksi biasa, mode demo MATI: tidak ada login tanpa password
 * dan tidak ada data contoh yang ditampilkan sebagai data asli.
 */
export const DEMO_ENABLED: boolean =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === "true";
