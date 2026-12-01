// POST /api/oap-login — Login kontraktor SIGAP memakai akun aplikasi Pendataan Kontraktor OAP.
//
// Alur:
//   1. Verifikasi email + password ke OAP (server-to-server, kunci rahasia OAP_LOGIN_KEY).
//   2. Buat/temukan akun Supabase dengan email yang sama, role KONTRAKTOR,
//      tertaut ke id kontraktor OAP (profiles.oap_contractor_id).
//   3. Kembalikan token sekali pakai; browser menukarnya menjadi sesi Supabase
//      lewat supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }).
//
// Env (Vercel, JANGAN diawali VITE_):
//   SUPABASE_SERVICE_ROLE_KEY  — kunci service_role Supabase (rahasia)
//   OAP_LOGIN_KEY              — sama dengan SIPRO_LOGIN_KEY di project OAP (rahasia)
//   OAP_BASE_URL               — opsional, default https://data-kontraktor-oap-web.vercel.app
//   VITE_SUPABASE_URL          — sudah ada
import { createClient } from "@supabase/supabase-js";

const ROLE_KONTRAKTOR = ["KONTRAKTOR", "KONTRAKTOR_UMUM"];

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const loginKey = process.env.OAP_LOGIN_KEY;
  const oapBase = (process.env.OAP_BASE_URL || "https://data-kontraktor-oap-web.vercel.app").replace(/\/$/, "");
  if (!supabaseUrl || !serviceKey || !loginKey) {
    return res.status(503).json({ error: "Login dengan akun OAP belum dikonfigurasi. Hubungi Admin." });
  }

  const body = typeof req.body === "string" ? safeJson(req.body) : req.body || {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return res.status(400).json({ error: "Email dan password wajib diisi" });
  }

  // 1. Verifikasi ke OAP
  let verified;
  try {
    const r = await fetch(`${oapBase}/api/integration/verify-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": loginKey },
      body: JSON.stringify({ email, password }),
    });
    verified = await r.json().catch(() => ({}));
    if (!r.ok || !verified.ok) {
      const status = r.status === 429 ? 429 : 401;
      return res.status(status).json({ error: verified.error || "Login OAP gagal" });
    }
  } catch (err) {
    console.error("[oap-login] OAP tidak dapat dihubungi:", err);
    return res.status(502).json({ error: "Aplikasi Pendataan OAP tidak dapat dihubungi. Coba lagi nanti." });
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const name = verified.contractor?.company_name || verified.user?.name || email;
  const oapContractorId = String(verified.contractor?.id || "");

  // 2. Pastikan akun Supabase ada (abaikan error "sudah terdaftar")
  const { error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name, source: "oap", oap_contractor_id: oapContractorId },
  });
  if (createError && !/already|registered|exists/i.test(createError.message)) {
    console.error("[oap-login] createUser:", createError);
    return res.status(500).json({ error: "Gagal menyiapkan akun SIGAP" });
  }

  // Token sekali pakai (juga memberi id user)
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError || !link?.user?.id || !link?.properties?.hashed_token) {
    console.error("[oap-login] generateLink:", linkError);
    return res.status(500).json({ error: "Gagal membuat sesi login" });
  }
  const userId = link.user.id;

  // 3. Profil: jangan pernah menimpa akun non-kontraktor (mis. Admin/PPK dengan email sama)
  const { data: existing, error: profileReadError } = await admin
    .from("profiles")
    .select("id, role")
    .eq("id", userId)
    .maybeSingle();
  if (profileReadError) {
    console.error("[oap-login] baca profil:", profileReadError);
    return res.status(500).json({ error: "Gagal membaca profil" });
  }
  if (existing && existing.role && !ROLE_KONTRAKTOR.includes(existing.role)) {
    return res.status(403).json({
      error: "Email ini terdaftar di SIGAP dengan peran lain. Silakan login lewat form biasa.",
    });
  }

  const { error: upsertError } = await admin.from("profiles").upsert(
    {
      id: userId,
      name,
      role: existing?.role || "KONTRAKTOR",
      oap_contractor_id: oapContractorId,
    },
    { onConflict: "id" },
  );
  if (upsertError) {
    console.error("[oap-login] simpan profil:", upsertError);
    return res.status(500).json({ error: "Gagal menyimpan profil kontraktor" });
  }

  return res.status(200).json({ token_hash: link.properties.hashed_token, email });
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
