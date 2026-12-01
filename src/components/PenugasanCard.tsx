import { useEffect, useState } from "react";
import { toast } from "sonner";
import { UserCheck, Save } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { integrationService, OAPContractor } from "@/lib/integrationService";

interface Pengguna {
  id: string;
  name: string | null;
  role: string | null;
}

interface Penugasan {
  pptk_id: string | null;
  kontraktor_id: string | null;
  kontraktor_oap_id: string | null;
  konsultan_id: string | null;
}

const KOSONG: Penugasan = { pptk_id: null, kontraktor_id: null, kontraktor_oap_id: null, konsultan_id: null };

/**
 * Penugasan paket pekerjaan (khusus Admin): PPTK sesuai SK Kepala Dinas,
 * Kontraktor, dan Konsultan Pengawas. Hak akses dijaga di database (RLS + trigger).
 */
const PenugasanCard = ({ projectId }: { projectId: string | number }) => {
  const [pengguna, setPengguna] = useState<Pengguna[]>([]);
  const [nilai, setNilai] = useState<Penugasan>(KOSONG);
  const [awal, setAwal] = useState<Penugasan>(KOSONG);
  const [oap, setOap] = useState<OAPContractor[]>([]);
  const [oapError, setOapError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [{ data: proj, error: projError }, { data: users, error: usersError }] = await Promise.all([
        supabase.from("sigap_pengawasan").select("pptk_id, kontraktor_id, kontraktor_oap_id, konsultan_id").eq("id", projectId).single(),
        supabase.from("profiles").select("id, name, role").order("name", { ascending: true }),
      ]);
      if (projError) {
        toast.error("Kolom penugasan belum ada. Jalankan migrasi 20241203_sigap_pptk_per_akun.sql di Supabase.");
      } else if (proj) {
        const p = proj as Penugasan;
        setNilai(p);
        setAwal(p);
      }
      if (usersError) {
        toast.error("Gagal memuat daftar pengguna");
      } else {
        setPengguna((users || []) as Pengguna[]);
      }
      setLoading(false);

      // Daftar kontraktor yang DITUNJUK dari aplikasi Pendataan Kontraktor OAP
      try {
        setOap(await integrationService.fetchContractors());
        setOapError(null);
      } catch (err: any) {
        setOapError(err?.message || "Gagal memuat kontraktor OAP");
      }
    };
    load();
  }, [projectId]);

  const opsi = (roles: string[]) => pengguna.filter((u) => u.role && roles.includes(u.role));

  const berubah =
    nilai.pptk_id !== awal.pptk_id ||
    nilai.kontraktor_id !== awal.kontraktor_id ||
    nilai.kontraktor_oap_id !== awal.kontraktor_oap_id ||
    nilai.konsultan_id !== awal.konsultan_id;

  const simpan = async () => {
    setSaving(true);
    const { data, error } = await supabase
      .from("sigap_pengawasan")
      .update({
        pptk_id: nilai.pptk_id,
        kontraktor_id: nilai.kontraktor_id,
        kontraktor_oap_id: nilai.kontraktor_oap_id,
        konsultan_id: nilai.konsultan_id,
      })
      .eq("id", projectId)
      .select("id");
    setSaving(false);

    if (error || !data || data.length === 0) {
      toast.error(`Gagal menyimpan penugasan${error ? `: ${error.message}` : ""}`);
      return;
    }
    setAwal(nilai);
    toast.success("Penugasan paket berhasil disimpan");
  };

  const Pilihan = ({
    label,
    field,
    roles,
    keterangan,
  }: {
    label: string;
    field: keyof Penugasan;
    roles: string[];
    keterangan: string;
  }) => {
    const daftar = opsi(roles);
    return (
      <div className="space-y-1.5">
        <Label>{label}</Label>
        <select
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={nilai[field] ?? ""}
          onChange={(e) => setNilai((prev) => ({ ...prev, [field]: e.target.value || null }))}
          disabled={loading || saving}
        >
          <option value="">— Belum ditetapkan —</option>
          {daftar.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name || u.id}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          {daftar.length === 0 && !loading ? `Belum ada akun dengan role ${roles.join("/")}.` : keterangan}
        </p>
      </div>
    );
  };

  return (
    <Card className="border-emerald-200">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-emerald-600" /> Penugasan Paket
          </CardTitle>
          <CardDescription>
            Tetapkan PPTK sesuai SK Kepala Dinas, serta Kontraktor dan Konsultan Pengawas yang menangani paket ini.
            Mereka hanya akan melihat paket yang ditugaskan kepadanya.
          </CardDescription>
        </div>
        <Button onClick={simpan} disabled={!berubah || saving || loading} className="shrink-0">
          <Save className="h-4 w-4 mr-2" />
          {saving ? "Menyimpan..." : "Simpan Penugasan"}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-3">
        <Pilihan label="PPTK (sesuai SK)" field="pptk_id" roles={["PPTK"]} keterangan="PPTK pengelola paket." />
        <div className="space-y-1.5">
          <Label>Kontraktor Pelaksana (dari Pendataan OAP)</Label>
          <select
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={nilai.kontraktor_oap_id ? `oap:${nilai.kontraktor_oap_id}` : nilai.kontraktor_id ? `sigap:${nilai.kontraktor_id}` : ""}
            onChange={(e) => {
              const v = e.target.value;
              setNilai((prev) => ({
                ...prev,
                kontraktor_oap_id: v.startsWith("oap:") ? v.slice(4) : null,
                kontraktor_id: v.startsWith("sigap:") ? v.slice(6) : null,
              }));
            }}
            disabled={loading || saving}
          >
            <option value="">— Belum ditetapkan —</option>
            {oap.length > 0 && (
              <optgroup label="Kontraktor OAP (ditunjuk)">
                {oap.map((k) => (
                  <option key={k.id} value={`oap:${k.id}`}>
                    {k.name}
                    {k.directorName ? ` — ${k.directorName}` : ""}
                  </option>
                ))}
              </optgroup>
            )}
            {opsi(["KONTRAKTOR", "KONTRAKTOR_UMUM"]).length > 0 && (
              <optgroup label="Akun SIGAP">
                {opsi(["KONTRAKTOR", "KONTRAKTOR_UMUM"]).map((u) => (
                  <option key={u.id} value={`sigap:${u.id}`}>
                    {u.name || u.id}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <p className="text-xs text-muted-foreground">
            {oapError
              ? `Daftar OAP tidak bisa dimuat (${oapError}).`
              : "Kontraktor login di SIGAP memakai akun OAP-nya, lalu mengisi laporan harian paket ini."}
          </p>
        </div>
        <Pilihan label="Konsultan Pengawas" field="konsultan_id" roles={["KONSULTAN"]} keterangan="Mengawasi dan melapor paket ini." />
      </CardContent>
    </Card>
  );
};

export default PenugasanCard;
