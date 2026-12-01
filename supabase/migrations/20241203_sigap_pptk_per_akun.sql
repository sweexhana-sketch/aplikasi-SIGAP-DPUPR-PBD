-- ============================================================
-- SIGAP DPUPR PBD — Paket pekerjaan per akun PPTK
-- Setiap PPTK punya akun sendiri dan hanya mengelola paket yang dia input.
--   * ADMIN, PPK          : lihat & kelola semua paket.
--   * PPTK                : lihat & kelola paket miliknya (created_by = dirinya).
--   * Role lain (PIMPINAN, STAF_DINAS, KONSULTAN, KONTRAKTOR): lihat semua, tidak bisa mengubah.
-- Jalankan SETELAH 20241202_sigap_rls_proyek_dkh.sql. Aman dijalankan ulang.
-- ============================================================

-- 1. Kolom pemilik paket
ALTER TABLE sigap_pengawasan
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) DEFAULT auth.uid();
CREATE INDEX IF NOT EXISTS idx_sigap_pengawasan_created_by ON sigap_pengawasan(created_by);

-- 2. Fungsi bantu
CREATE OR REPLACE FUNCTION sigap_current_role()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT role FROM profiles WHERE id = auth.uid() $$;

-- Boleh mengelola paket tertentu? (ADMIN/PPK semua, PPTK hanya miliknya)
CREATE OR REPLACE FUNCTION sigap_boleh_kelola_paket(pemilik uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE sigap_current_role()
    WHEN 'ADMIN' THEN true
    WHEN 'PPK'   THEN true
    WHEN 'PPTK'  THEN pemilik = auth.uid()
    ELSE false
  END
$$;

-- Boleh melihat paket tertentu? (PPTK hanya miliknya, role lain semua)
CREATE OR REPLACE FUNCTION sigap_boleh_lihat_paket(pemilik uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN sigap_current_role() = 'PPTK' THEN pemilik = auth.uid()
    ELSE true
  END
$$;

-- 3. Policy sigap_pengawasan
DROP POLICY IF EXISTS "Proyek: baca untuk user login" ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: tambah oleh pengelola" ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: ubah oleh pengelola"   ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: hapus oleh pengelola"  ON sigap_pengawasan;

CREATE POLICY "Proyek: baca untuk user login" ON sigap_pengawasan
  FOR SELECT TO authenticated USING (sigap_boleh_lihat_paket(created_by));
-- Paket baru selalu tercatat atas nama penginput (kecuali ADMIN/PPK boleh mengisi pemilik lain).
CREATE POLICY "Proyek: tambah oleh pengelola" ON sigap_pengawasan
  FOR INSERT TO authenticated WITH CHECK (
    sigap_current_role() IN ('ADMIN', 'PPK')
    OR (sigap_current_role() = 'PPTK' AND created_by = auth.uid())
  );
CREATE POLICY "Proyek: ubah oleh pengelola" ON sigap_pengawasan
  FOR UPDATE TO authenticated
  USING (sigap_boleh_kelola_paket(created_by))
  WITH CHECK (sigap_boleh_kelola_paket(created_by));
CREATE POLICY "Proyek: hapus oleh pengelola" ON sigap_pengawasan
  FOR DELETE TO authenticated USING (sigap_boleh_kelola_paket(created_by));

-- 4. Policy sigap_dkh_items: ikut hak atas paket induknya
DROP POLICY IF EXISTS "DKH: baca untuk user login" ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: tambah oleh pengelola" ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: ubah oleh pengelola"   ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: hapus oleh pengelola"  ON sigap_dkh_items;

CREATE POLICY "DKH: baca untuk user login" ON sigap_dkh_items
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = sigap_dkh_items.project_id AND sigap_boleh_lihat_paket(p.created_by)));
CREATE POLICY "DKH: tambah oleh pengelola" ON sigap_dkh_items
  FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = sigap_dkh_items.project_id AND sigap_boleh_kelola_paket(p.created_by)));
CREATE POLICY "DKH: ubah oleh pengelola" ON sigap_dkh_items
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = sigap_dkh_items.project_id AND sigap_boleh_kelola_paket(p.created_by)))
  WITH CHECK (EXISTS (SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = sigap_dkh_items.project_id AND sigap_boleh_kelola_paket(p.created_by)));
CREATE POLICY "DKH: hapus oleh pengelola" ON sigap_dkh_items
  FOR DELETE TO authenticated USING (EXISTS (
    SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = sigap_dkh_items.project_id AND sigap_boleh_kelola_paket(p.created_by)));

-- ============================================================
-- Paket lama belum punya pemilik (created_by kosong): hanya ADMIN/PPK yang bisa
-- mengelolanya. Untuk menyerahkan paket lama ke PPTK tertentu:
--   UPDATE sigap_pengawasan
--   SET created_by = (SELECT id FROM auth.users WHERE email = 'pptk1@contoh.go.id')
--   WHERE id IN (1, 2, 3);
-- ============================================================
