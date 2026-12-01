// Antrian laporan harian: disimpan di HP (IndexedDB), dikirim ke Supabase saat online.
import { supabase } from "@/lib/supabase";
import { idb, STORE_ANTRIAN } from "./db";

export const BUCKET_FOTO = "sigap-foto";

export interface LaporanAntrian {
  id: string; // uuid laporan (dipakai juga sebagai id di server, agar kirim ulang tidak dobel)
  projectId: string | number;
  namaPaket?: string;
  reportDate: string;
  weather: string;
  manpower: number;
  findings: string | null;
  coords: string | null;
  items: { dkhId: string | number; dayVol: number }[];
  photos: Blob[];
  createdBy: string;
  createdAt: number;
  error?: string;
  attempts?: number;
}

type Listener = (jumlah: number) => void;
const listeners = new Set<Listener>();
let sedangKirim = false;

async function beritahu() {
  const n = await idb.count(STORE_ANTRIAN).catch(() => 0);
  listeners.forEach((l) => l(n));
}

export const antrian = {
  onChange(l: Listener) {
    listeners.add(l);
    beritahu();
    return () => listeners.delete(l);
  },

  async tambah(item: LaporanAntrian) {
    await idb.put(STORE_ANTRIAN, item);
    await beritahu();
  },

  async semua(): Promise<LaporanAntrian[]> {
    const list = await idb.getAll<LaporanAntrian>(STORE_ANTRIAN).catch(() => []);
    return list.sort((a, b) => a.createdAt - b.createdAt);
  },

  async hapus(id: string) {
    await idb.delete(STORE_ANTRIAN, id);
    await beritahu();
  },

  /** Kirim semua laporan dalam antrian. Mengembalikan jumlah terkirim dan gagal. */
  async kirimSemua(): Promise<{ terkirim: number; gagal: number; pesan?: string }> {
    if (sedangKirim) return { terkirim: 0, gagal: 0 };
    if (typeof navigator !== "undefined" && !navigator.onLine) return { terkirim: 0, gagal: 0, pesan: "offline" };
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) return { terkirim: 0, gagal: 0, pesan: "Belum login" };

    sedangKirim = true;
    let terkirim = 0;
    let gagal = 0;
    let pesan: string | undefined;
    try {
      for (const item of await antrian.semua()) {
        // Hanya kirim laporan milik user yang sedang login
        if (item.createdBy !== sess.session.user.id) continue;
        try {
          await kirimSatu(item);
          await antrian.hapus(item.id);
          terkirim++;
        } catch (err: any) {
          gagal++;
          pesan = err?.message || String(err);
          await idb.put(STORE_ANTRIAN, { ...item, error: pesan, attempts: (item.attempts || 0) + 1 });
        }
      }
    } finally {
      sedangKirim = false;
      await beritahu();
    }
    return { terkirim, gagal, pesan };
  },
};

async function kirimSatu(item: LaporanAntrian) {
  // 1. Upload foto (upsert: aman diulang)
  const paths: string[] = [];
  for (let i = 0; i < item.photos.length; i++) {
    const path = `${item.projectId}/${item.id}/${i + 1}.jpg`;
    const { error } = await supabase.storage
      .from(BUCKET_FOTO)
      .upload(path, item.photos[i], { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error(`Upload foto gagal: ${error.message}`);
    paths.push(path);
  }

  // 2. Simpan laporan dengan id dari HP (duplikat = sudah pernah terkirim)
  const { error: reportError } = await supabase.from("sigap_daily_reports").insert({
    id: item.id,
    project_id: item.projectId,
    report_date: item.reportDate,
    weather: item.weather,
    manpower: item.manpower,
    findings: item.findings,
    coords: item.coords,
    photo_urls: paths,
    is_verified: false,
    created_by: item.createdBy,
  });
  if (reportError && reportError.code !== "23505") throw new Error(reportError.message);

  // 3. Item volume (lewati jika sudah ada dari percobaan sebelumnya)
  if (item.items.length > 0) {
    const { count } = await supabase
      .from("sigap_daily_report_items")
      .select("id", { count: "exact", head: true })
      .eq("report_id", item.id);
    if (!count) {
      const { error: itemsError } = await supabase.from("sigap_daily_report_items").insert(
        item.items.map((it) => ({ report_id: item.id, dkh_item_id: it.dkhId, day_vol: it.dayVol })),
      );
      if (itemsError) throw new Error(`Simpan volume gagal: ${itemsError.message}`);
    }
  }
}

/**
 * Ubah isi photo_urls dari server menjadi URL yang bisa ditampilkan.
 * - path Storage ("<proyek>/<laporan>/1.jpg") -> signed URL (berlaku 1 hari)
 * - URL http/data tetap
 * - URL "blob:" lama (dari versi sebelumnya, tidak pernah ter-upload) dibuang
 */
export async function resolveFotoUrls(urls: string[] | null | undefined): Promise<string[]> {
  const list = (urls || []).filter(Boolean);
  const paths = list.filter((u) => !/^(https?:|data:|blob:)/.test(u));
  let signed: Record<string, string> = {};
  if (paths.length > 0) {
    const { data } = await supabase.storage.from(BUCKET_FOTO).createSignedUrls(paths, 60 * 60 * 24);
    signed = Object.fromEntries((data || []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
  }
  return list
    .map((u) => (/^(https?:|data:)/.test(u) ? u : u.startsWith("blob:") ? "" : signed[u] || ""))
    .filter(Boolean);
}
