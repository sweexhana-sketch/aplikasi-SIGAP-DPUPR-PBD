-- ============================================================
-- SIGAP DPUPR PBD — SQL Migration
-- Tabel: sigap_daily_reports & sigap_daily_report_items
-- Jalankan di Supabase SQL Editor.
-- Tipe project_id / dkh_item_id otomatis mengikuti tipe kolom id di
-- sigap_pengawasan dan sigap_dkh_items (bigint atau uuid).
-- Aman dijalankan ulang.
-- ============================================================

DO $mig$
DECLARE
  proj_type text;
  dkh_type  text;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod) INTO proj_type
  FROM pg_attribute a
  WHERE a.attrelid = 'public.sigap_pengawasan'::regclass AND a.attname = 'id';

  SELECT format_type(a.atttypid, a.atttypmod) INTO dkh_type
  FROM pg_attribute a
  WHERE a.attrelid = 'public.sigap_dkh_items'::regclass AND a.attname = 'id';

  -- 1. Tabel Laporan Harian
  EXECUTE format($q$
    CREATE TABLE IF NOT EXISTS public.sigap_daily_reports (
      id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
      project_id    %s REFERENCES public.sigap_pengawasan(id) ON DELETE CASCADE NOT NULL,
      report_date   date NOT NULL,
      weather       text DEFAULT 'Cerah' CHECK (weather IN ('Cerah', 'Hujan', 'Berawan')),
      manpower      integer DEFAULT 0,
      findings      text,
      coords        text,
      photo_urls    text[] DEFAULT '{}',
      is_verified   boolean DEFAULT false,
      verified_by   uuid REFERENCES auth.users(id),
      verified_at   timestamptz,
      created_by    uuid REFERENCES auth.users(id) DEFAULT auth.uid(),
      created_at    timestamptz DEFAULT now()
    )$q$, proj_type);

  -- 2. Tabel Item Per Laporan (Volume Pekerjaan Harian per DKH Item)
  EXECUTE format($q$
    CREATE TABLE IF NOT EXISTS public.sigap_daily_report_items (
      id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
      report_id     uuid REFERENCES public.sigap_daily_reports(id) ON DELETE CASCADE NOT NULL,
      dkh_item_id   %s,
      day_vol       numeric DEFAULT 0
    )$q$, dkh_type);
END
$mig$;

-- 3. Indexes untuk performa
CREATE INDEX IF NOT EXISTS idx_daily_reports_project_id ON sigap_daily_reports(project_id);
CREATE INDEX IF NOT EXISTS idx_daily_reports_date ON sigap_daily_reports(report_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_report_items_report_id ON sigap_daily_report_items(report_id);

-- 4. Enable Row Level Security
ALTER TABLE sigap_daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE sigap_daily_report_items ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies
DROP POLICY IF EXISTS "Semua user login bisa baca laporan harian" ON sigap_daily_reports;
CREATE POLICY "Semua user login bisa baca laporan harian"
  ON sigap_daily_reports FOR SELECT
  USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Semua user login bisa baca item laporan" ON sigap_daily_report_items;
CREATE POLICY "Semua user login bisa baca item laporan"
  ON sigap_daily_report_items FOR SELECT
  USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "User login bisa buat laporan" ON sigap_daily_reports;
CREATE POLICY "User login bisa buat laporan"
  ON sigap_daily_reports FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "User login bisa buat item laporan" ON sigap_daily_report_items;
CREATE POLICY "User login bisa buat item laporan"
  ON sigap_daily_report_items FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- Policy UPDATE untuk verifikator dibuat oleh 20241201_sigap_harden_rls.sql
