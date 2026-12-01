// Ambil lokasi GPS (bekerja tanpa internet) dan beri cap koordinat + waktu + nama paket pada foto.

export interface Lokasi {
  lat: number;
  lng: number;
  akurasi?: number;
}

export function ambilLokasi(timeoutMs = 20000): Promise<Lokasi | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, akurasi: pos.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export function formatKoordinat(l: Lokasi): string {
  return `${l.lat.toFixed(6)}, ${l.lng.toFixed(6)}`;
}

function muatGambar(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

/**
 * Kecilkan foto (sisi terpanjang maks 1600 px, JPEG) lalu cetak keterangan di bagian bawah:
 * nama paket, koordinat (+ akurasi), tanggal & jam pengambilan.
 */
export async function capFoto(file: Blob, opsi: { lokasi: Lokasi | null; namaPaket?: string; waktu?: Date }): Promise<Blob> {
  const img = await muatGambar(file);
  const maks = 1600;
  const skala = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * skala);
  const h = Math.round(img.naturalHeight * skala);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, w, h);

  const waktu = opsi.waktu || new Date();
  const tgl = waktu.toLocaleString("id-ID", {
    day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const baris = [
    opsi.namaPaket ? opsi.namaPaket : "SIGAP DPUPR PBD",
    opsi.lokasi
      ? `Lat ${opsi.lokasi.lat.toFixed(6)}  Long ${opsi.lokasi.lng.toFixed(6)}${opsi.lokasi.akurasi ? `  (±${Math.round(opsi.lokasi.akurasi)} m)` : ""}`
      : "Lokasi GPS tidak tersedia",
    tgl,
  ];

  const fs = Math.max(14, Math.round(w / 45));
  const pad = Math.round(fs * 0.6);
  const tinggi = baris.length * (fs + pad / 2) + pad * 1.5;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, h - tinggi, w, tinggi);
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  baris.forEach((t, i) => {
    ctx.font = `${i === 0 ? "bold " : ""}${fs}px sans-serif`;
    let teks = t;
    while (ctx.measureText(teks).width > w - pad * 2 && teks.length > 4) teks = teks.slice(0, -2);
    if (teks !== t) teks = teks.slice(0, -1) + "…";
    ctx.fillText(teks, pad, h - tinggi + pad + i * (fs + pad / 2));
  });

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), "image/jpeg", 0.82));
}
