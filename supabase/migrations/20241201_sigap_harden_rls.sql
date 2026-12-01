-- ============================================================
-- SIGAP DPUPR PBD — Hardening RLS untuk verifikasi laporan
-- Jalankan di Supabase SQL Editor SETELAH 20241102_sigap_daily_reports.sql.
-- Belum diuji terhadap database hidup; cek hasil dengan query di bagian akhir.
-- ============================================================

-- 1. Policy UPDATE lama tidak punya WITH CHECK, sehingga verifikator
--    bisa mengubah kolom apa pun (project_id, created_by, findings, dst).
DROP POLICY IF EXISTS "Verifikator bisa update status laporan" ON sigap_daily_reports;

CREATE POLICY "Verifikator bisa update status laporan"
  ON sigap_daily_reports FOR UPDATE
  USING (
    auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.role IN ('PPK', 'PPTK', 'ADMIN', 'STAF_DINAS', 'PIMPINAN')
    )
  )
  WITH CHECK (
    auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
      AND p.role IN ('PPK', 'PPTK', 'ADMIN', 'STAF_DINAS', 'PIMPINAN')
    )
  );

-- 2. Batasi kolom yang boleh diubah verifikator lewat trigger:
--    hanya is_verified, verified_by, verified_at yang boleh berubah.
--    Kolom lain dikunci ke nilai lama.
CREATE OR REPLACE FUNCTION sigap_lock_report_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.project_id   IS DISTINCT FROM OLD.project_id
  OR NEW.report_date  IS DISTINCT FROM OLD.report_date
  OR NEW.weather      IS DISTINCT FROM OLD.weather
  OR NEW.manpower     IS DISTINCT FROM OLD.manpower
  OR NEW.findings     IS DISTINCT FROM OLD.findings
  OR NEW.coords       IS DISTINCT FROM OLD.coords
  OR NEW.photo_urls   IS DISTINCT FROM OLD.photo_urls
  OR NEW.created_by   IS DISTINCT FROM OLD.created_by
  OR NEW.created_at   IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Hanya status verifikasi yang boleh diubah'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sigap_lock_report_columns ON sigap_daily_reports;
CREATE TRIGGER trg_sigap_lock_report_columns
  BEFORE UPDATE ON sigap_daily_reports
  FOR EACH ROW
  EXECUTE FUNCTION sigap_lock_report_columns();

-- 3. Pastikan tidak ada policy DELETE terbuka untuk tabel laporan.
--    (Tidak ada policy DELETE di migrasi awal, RLS aktif => DELETE ditolak.)

-- ============================================================
-- Query verifikasi (jalankan manual setelah migrasi):
--   SELECT tablename, policyname, cmd, qual, with_check
--   FROM pg_policies WHERE tablename LIKE 'sigap_%';
--   SELECT relname, relrowsecurity FROM pg_class
--   WHERE relname IN ('sigap_daily_reports','sigap_daily_report_items',
--                     'sigap_pengawasan','sigap_dkh_items','profiles');
-- ============================================================
