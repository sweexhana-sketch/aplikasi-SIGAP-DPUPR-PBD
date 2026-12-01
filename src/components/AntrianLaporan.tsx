import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CloudOff, CloudUpload, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { antrian } from "@/lib/offline/antrian";

export async function kirimAntrian(diam = false) {
  const hasil = await antrian.kirimSemua();
  if (!diam || hasil.terkirim > 0) {
    if (hasil.terkirim > 0) toast.success(`${hasil.terkirim} laporan offline berhasil dikirim ke server`);
    if (hasil.gagal > 0) toast.error(`${hasil.gagal} laporan gagal dikirim: ${hasil.pesan}`);
    if (!diam && hasil.pesan === "offline") toast.info("Belum ada koneksi internet. Laporan tetap aman di HP.");
  }
  return hasil;
}

/** Kirim otomatis saat koneksi kembali dan secara berkala. Dipasang sekali di App. */
export const SinkronOtomatis = () => {
  useEffect(() => {
    const coba = () => {
      if (navigator.onLine) kirimAntrian(true);
    };
    coba();
    window.addEventListener("online", coba);
    const t = window.setInterval(coba, 2 * 60 * 1000);
    return () => {
      window.removeEventListener("online", coba);
      window.clearInterval(t);
    };
  }, []);
  return null;
};

/** Banner status: online/offline + jumlah laporan menunggu dikirim. */
export const BannerAntrian = () => {
  const [jumlah, setJumlah] = useState(0);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [mengirim, setMengirim] = useState(false);

  useEffect(() => {
    const off = antrian.onChange(setJumlah);
    const on1 = () => setOnline(true);
    const on2 = () => setOnline(false);
    window.addEventListener("online", on1);
    window.addEventListener("offline", on2);
    return () => {
      off();
      window.removeEventListener("online", on1);
      window.removeEventListener("offline", on2);
    };
  }, []);

  if (online && jumlah === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm ${
        online ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-slate-100 border-slate-300 text-slate-800"
      }`}
    >
      <div className="flex items-center gap-2">
        {online ? <Wifi className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
        <span>
          {online ? "Online." : "Mode offline: laporan dan foto disimpan di HP."}{" "}
          {jumlah > 0 && (
            <b>
              {jumlah} laporan menunggu dikirim.
            </b>
          )}
        </span>
      </div>
      {jumlah > 0 && (
        <Button
          size="sm"
          variant="outline"
          disabled={!online || mengirim}
          onClick={async () => {
            setMengirim(true);
            await kirimAntrian(false);
            setMengirim(false);
          }}
        >
          <CloudUpload className="h-4 w-4 mr-2" />
          {mengirim ? "Mengirim..." : "Kirim Sekarang"}
        </Button>
      )}
    </div>
  );
};
