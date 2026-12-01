-- ============================================================
-- SIGAP DPUPR PBD — RLS untuk tabel proyek dan DKH
-- - sigap_pengawasan: RLS sudah aktif tetapi belum ada policy
--   (semua akses ditolak).
-- - sigap_dkh_items : RLS belum aktif (terbuka untuk siapa saja).
-- Aturan:
--   * Baca  : semua user yang login.
--   * Tulis : hanya ADMIN, PPK, PPTK (sesuai halaman Buat/Kelola Proyek).
-- Aman dijalankan ulang.
-- ============================================================

ALTER TABLE sigap_pengawasan ENABLE ROW LEVEL SECURITY;
ALTER TABLE sigap_dkh_items  ENABLE ROW LEVEL SECURITY;

-- Fungsi bantu: apakah user saat ini boleh mengelola proyek?
CREATE OR REPLACE FUNCTION sigap_is_pengelola_proyek()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = auth.uid()
      AND p.role IN ('ADMIN', 'PPK', 'PPTK')
  );
$$;

-- ---------- sigap_pengawasan ----------
DROP POLICY IF EXISTS "Proyek: baca untuk user login"   ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: tambah oleh pengelola"   ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: ubah oleh pengelola"     ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: hapus oleh pengelola"    ON sigap_pengawasan;

CREATE POLICY "Proyek: baca untuk user login" ON sigap_pengawasan
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Proyek: tambah oleh pengelola" ON sigap_pengawasan
  FOR INSERT TO authenticated WITH CHECK (sigap_is_pengelola_proyek());
CREATE POLICY "Proyek: ubah oleh pengelola" ON sigap_pengawasan
  FOR UPDATE TO authenticated USING (sigap_is_pengelola_proyek()) WITH CHECK (sigap_is_pengelola_proyek());
CREATE POLICY "Proyek: hapus oleh pengelola" ON sigap_pengawasan
  FOR DELETE TO authenticated USING (sigap_is_pengelola_proyek());

-- ---------- sigap_dkh_items ----------
DROP POLICY IF EXISTS "DKH: baca untuk user login"   ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: tambah oleh pengelola"   ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: ubah oleh pengelola"     ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: hapus oleh pengelola"    ON sigap_dkh_items;

CREATE POLICY "DKH: baca untuk user login" ON sigap_dkh_items
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "DKH: tambah oleh pengelola" ON sigap_dkh_items
  FOR INSERT TO authenticated WITH CHECK (sigap_is_pengelola_proyek());
CREATE POLICY "DKH: ubah oleh pengelola" ON sigap_dkh_items
  FOR UPDATE TO authenticated USING (sigap_is_pengelola_proyek()) WITH CHECK (sigap_is_pengelola_proyek());
CREATE POLICY "DKH: hapus oleh pengelola" ON sigap_dkh_items
  FOR DELETE TO authenticated USING (sigap_is_pengelola_proyek());

-- ---------- profiles ----------
-- Aplikasi membaca profil user yang sedang login untuk menentukan role.
-- Tambahkan policy baca-profil-sendiri hanya jika belum ada policy SELECT.
DO $p$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'profiles' AND cmd IN ('SELECT', 'ALL')
  ) THEN
    EXECUTE $q$CREATE POLICY "Profil: baca milik sendiri" ON profiles
      FOR SELECT TO authenticated USING (id = auth.uid())$q$;
  END IF;
END
$p$;

-- Cek hasil:
--   SELECT tablename, policyname, cmd FROM pg_policies
--   WHERE tablename IN ('sigap_pengawasan','sigap_dkh_items','profiles');
