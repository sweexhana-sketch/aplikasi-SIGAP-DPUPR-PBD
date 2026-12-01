-- ============================================================
-- SIGAP DPUPR PBD — Penugasan paket pekerjaan per akun
--
-- Alur:
--   1. PPTK login dengan akunnya sendiri dan menginput paket pekerjaan.
--      Paket otomatis tercatat atas nama PPTK tersebut (pptk_id).
--   2. ADMIN menetapkan PPTK (sesuai SK Kepala Dinas), Kontraktor, dan
--      Konsultan Pengawas untuk setiap paket.
--
-- Hak akses paket (dan DKH serta laporannya):
--   ADMIN, PPK, PIMPINAN, STAF_DINAS : lihat semua paket.
--   PPTK                             : hanya paket dengan pptk_id = dirinya.
--   KONTRAKTOR / KONTRAKTOR_UMUM     : hanya paket yang ditugaskan kepadanya, baik lewat
--                                      kontraktor_id (akun SIGAP) maupun kontraktor_oap_id
--                                      (id kontraktor di aplikasi Pendataan OAP; kontraktor
--                                      login dengan akun OAP lewat /api/oap-login).
--   KONSULTAN                        : hanya paket dengan konsultan_id = dirinya.
--   Mengubah paket & DKH             : ADMIN, PPK, atau PPTK pemilik paket.
--   Mengubah penugasan (3 kolom)     : hanya ADMIN.
--   Laporan harian                   : dibuat Kontraktor/Konsultan yang ditugaskan.
--   Verifikasi laporan               : ADMIN, PPK, PIMPINAN, STAF_DINAS, dan PPTK paketnya.
--
-- Jalankan SETELAH 20241202_sigap_rls_proyek_dkh.sql. Aman dijalankan ulang.
-- Dijalankan dari SQL Editor (tanpa login aplikasi) tidak terkena batasan trigger.
-- ============================================================

-- 1. Kolom penugasan
ALTER TABLE sigap_pengawasan
  ADD COLUMN IF NOT EXISTS created_by    uuid REFERENCES auth.users(id) DEFAULT auth.uid(),
  ADD COLUMN IF NOT EXISTS pptk_id       uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS kontraktor_id uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS konsultan_id  uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS kontraktor_oap_id text;
CREATE INDEX IF NOT EXISTS idx_sigap_pengawasan_kontraktor_oap ON sigap_pengawasan(kontraktor_oap_id);

-- Tautan akun SIGAP ke data kontraktor OAP (diisi otomatis saat login dengan akun OAP)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS oap_contractor_id text;
CREATE INDEX IF NOT EXISTS idx_sigap_pengawasan_pptk       ON sigap_pengawasan(pptk_id);
CREATE INDEX IF NOT EXISTS idx_sigap_pengawasan_kontraktor ON sigap_pengawasan(kontraktor_id);
CREATE INDEX IF NOT EXISTS idx_sigap_pengawasan_konsultan  ON sigap_pengawasan(konsultan_id);

-- 2. Fungsi bantu
CREATE OR REPLACE FUNCTION sigap_current_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT role FROM profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION sigap_current_oap_id()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT oap_contractor_id FROM profiles WHERE id = auth.uid() $$;

CREATE OR REPLACE FUNCTION sigap_boleh_lihat_paket(p_pptk uuid, p_kontraktor uuid, p_konsultan uuid, p_kontraktor_oap text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    ELSE CASE sigap_current_role()
      WHEN 'ADMIN'           THEN true
      WHEN 'PPK'             THEN true
      WHEN 'PIMPINAN'        THEN true
      WHEN 'STAF_DINAS'      THEN true
      WHEN 'PPTK'            THEN p_pptk = auth.uid()
      WHEN 'KONTRAKTOR'      THEN p_kontraktor = auth.uid()
                                  OR (p_kontraktor_oap IS NOT NULL AND p_kontraktor_oap = sigap_current_oap_id())
      WHEN 'KONTRAKTOR_UMUM' THEN p_kontraktor = auth.uid()
                                  OR (p_kontraktor_oap IS NOT NULL AND p_kontraktor_oap = sigap_current_oap_id())
      WHEN 'KONSULTAN'       THEN p_konsultan = auth.uid()
      ELSE false
    END
  END
$$;

-- Nama parameter 'pemilik' dipertahankan agar kompatibel dengan versi fungsi sebelumnya.
CREATE OR REPLACE FUNCTION sigap_boleh_kelola_paket(pemilik uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE sigap_current_role()
    WHEN 'ADMIN' THEN true
    WHEN 'PPK'   THEN true
    WHEN 'PPTK'  THEN pemilik = auth.uid()
    ELSE false
  END
$$;

-- Versi berdasarkan id paket (dipakai tabel DKH dan laporan)
CREATE OR REPLACE FUNCTION sigap_boleh_lihat_paket_id(p_id anyelement)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = p_id AND sigap_boleh_lihat_paket(p.pptk_id, p.kontraktor_id, p.konsultan_id, p.kontraktor_oap_id))
$$;

CREATE OR REPLACE FUNCTION sigap_boleh_kelola_paket_id(p_id anyelement)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM sigap_pengawasan p
    WHERE p.id = p_id AND sigap_boleh_kelola_paket(p.pptk_id))
$$;

-- 3. Trigger: isi pemilik otomatis & kunci kolom penugasan untuk non-ADMIN
CREATE OR REPLACE FUNCTION sigap_paket_penugasan_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r text := sigap_current_role();
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW; -- dijalankan dari SQL Editor / service role
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    IF r = 'PPTK' THEN
      NEW.pptk_id := auth.uid();
    END IF;
    IF r IS DISTINCT FROM 'ADMIN' THEN
      NEW.kontraktor_id := NULL;
      NEW.kontraktor_oap_id := NULL;
      NEW.konsultan_id  := NULL;
      IF r IS DISTINCT FROM 'PPTK' THEN NEW.pptk_id := NULL; END IF;
    END IF;
  ELSE
    IF r IS DISTINCT FROM 'ADMIN' AND (
         NEW.pptk_id       IS DISTINCT FROM OLD.pptk_id
      OR NEW.kontraktor_id IS DISTINCT FROM OLD.kontraktor_id
      OR NEW.kontraktor_oap_id IS DISTINCT FROM OLD.kontraktor_oap_id
      OR NEW.konsultan_id  IS DISTINCT FROM OLD.konsultan_id
      OR NEW.created_by    IS DISTINCT FROM OLD.created_by) THEN
      RAISE EXCEPTION 'Hanya Admin yang boleh mengubah penugasan PPTK, Kontraktor, dan Konsultan'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sigap_paket_penugasan ON sigap_pengawasan;
CREATE TRIGGER trg_sigap_paket_penugasan
  BEFORE INSERT OR UPDATE ON sigap_pengawasan
  FOR EACH ROW EXECUTE FUNCTION sigap_paket_penugasan_guard();

-- 4. Policy sigap_pengawasan
DROP POLICY IF EXISTS "Proyek: baca untuk user login" ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: tambah oleh pengelola" ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: ubah oleh pengelola"   ON sigap_pengawasan;
DROP POLICY IF EXISTS "Proyek: hapus oleh pengelola"  ON sigap_pengawasan;

CREATE POLICY "Proyek: baca untuk user login" ON sigap_pengawasan
  FOR SELECT TO authenticated USING (sigap_boleh_lihat_paket(pptk_id, kontraktor_id, konsultan_id, kontraktor_oap_id));
CREATE POLICY "Proyek: tambah oleh pengelola" ON sigap_pengawasan
  FOR INSERT TO authenticated WITH CHECK (sigap_current_role() IN ('ADMIN', 'PPK', 'PPTK'));
CREATE POLICY "Proyek: ubah oleh pengelola" ON sigap_pengawasan
  FOR UPDATE TO authenticated
  USING (sigap_boleh_kelola_paket(pptk_id))
  WITH CHECK (sigap_boleh_kelola_paket(pptk_id) OR sigap_current_role() = 'ADMIN');
CREATE POLICY "Proyek: hapus oleh pengelola" ON sigap_pengawasan
  FOR DELETE TO authenticated USING (sigap_boleh_kelola_paket(pptk_id));

-- 5. Policy sigap_dkh_items (ikut paket induk)
DROP POLICY IF EXISTS "DKH: baca untuk user login" ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: tambah oleh pengelola" ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: ubah oleh pengelola"   ON sigap_dkh_items;
DROP POLICY IF EXISTS "DKH: hapus oleh pengelola"  ON sigap_dkh_items;

CREATE POLICY "DKH: baca untuk user login" ON sigap_dkh_items
  FOR SELECT TO authenticated USING (sigap_boleh_lihat_paket_id(project_id));
CREATE POLICY "DKH: tambah oleh pengelola" ON sigap_dkh_items
  FOR INSERT TO authenticated WITH CHECK (sigap_boleh_kelola_paket_id(project_id));
CREATE POLICY "DKH: ubah oleh pengelola" ON sigap_dkh_items
  FOR UPDATE TO authenticated
  USING (sigap_boleh_kelola_paket_id(project_id))
  WITH CHECK (sigap_boleh_kelola_paket_id(project_id));
CREATE POLICY "DKH: hapus oleh pengelola" ON sigap_dkh_items
  FOR DELETE TO authenticated USING (sigap_boleh_kelola_paket_id(project_id));

-- 6. Policy laporan harian
DROP POLICY IF EXISTS "Semua user login bisa baca laporan harian" ON sigap_daily_reports;
DROP POLICY IF EXISTS "User login bisa buat laporan"              ON sigap_daily_reports;
DROP POLICY IF EXISTS "Verifikator bisa update status laporan"    ON sigap_daily_reports;
DROP POLICY IF EXISTS "Laporan: baca sesuai paket"                ON sigap_daily_reports;
DROP POLICY IF EXISTS "Laporan: dibuat penyedia yang ditugaskan"  ON sigap_daily_reports;
DROP POLICY IF EXISTS "Laporan: verifikasi"                       ON sigap_daily_reports;

CREATE POLICY "Laporan: baca sesuai paket" ON sigap_daily_reports
  FOR SELECT TO authenticated USING (sigap_boleh_lihat_paket_id(project_id));
CREATE POLICY "Laporan: dibuat penyedia yang ditugaskan" ON sigap_daily_reports
  FOR INSERT TO authenticated WITH CHECK (
    created_by = auth.uid()
    AND sigap_current_role() IN ('KONTRAKTOR', 'KONTRAKTOR_UMUM', 'KONSULTAN', 'ADMIN')
    AND sigap_boleh_lihat_paket_id(project_id)
  );
CREATE POLICY "Laporan: verifikasi" ON sigap_daily_reports
  FOR UPDATE TO authenticated
  USING (
    sigap_current_role() IN ('PPK', 'PPTK', 'ADMIN', 'STAF_DINAS', 'PIMPINAN')
    AND sigap_boleh_lihat_paket_id(project_id)
  )
  WITH CHECK (
    sigap_current_role() IN ('PPK', 'PPTK', 'ADMIN', 'STAF_DINAS', 'PIMPINAN')
    AND sigap_boleh_lihat_paket_id(project_id)
  );

DROP POLICY IF EXISTS "Semua user login bisa baca item laporan" ON sigap_daily_report_items;
DROP POLICY IF EXISTS "User login bisa buat item laporan"       ON sigap_daily_report_items;
DROP POLICY IF EXISTS "Item laporan: baca sesuai paket"         ON sigap_daily_report_items;
DROP POLICY IF EXISTS "Item laporan: dibuat pemilik laporan"    ON sigap_daily_report_items;

CREATE POLICY "Item laporan: baca sesuai paket" ON sigap_daily_report_items
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM sigap_daily_reports r
    WHERE r.id = sigap_daily_report_items.report_id AND sigap_boleh_lihat_paket_id(r.project_id)));
CREATE POLICY "Item laporan: dibuat pemilik laporan" ON sigap_daily_report_items
  FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM sigap_daily_reports r
    WHERE r.id = sigap_daily_report_items.report_id AND r.created_by = auth.uid()));

-- 7. Profiles: Admin bisa melihat semua pengguna (untuk memilih penugasan);
--    role hanya boleh diubah Admin.
DROP POLICY IF EXISTS "Profil: admin baca semua" ON profiles;
CREATE POLICY "Profil: admin baca semua" ON profiles
  FOR SELECT TO authenticated USING (sigap_current_role() = 'ADMIN');

CREATE OR REPLACE FUNCTION sigap_profiles_role_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND (NEW.role IS DISTINCT FROM OLD.role
          OR NEW.oap_contractor_id IS DISTINCT FROM OLD.oap_contractor_id)
     AND sigap_current_role() IS DISTINCT FROM 'ADMIN' THEN
    RAISE EXCEPTION 'Hanya Admin yang boleh mengubah role atau tautan OAP pengguna' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_sigap_profiles_role_guard ON profiles;
CREATE TRIGGER trg_sigap_profiles_role_guard
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION sigap_profiles_role_guard();

DROP POLICY IF EXISTS "Profil: admin ubah role" ON profiles;
CREATE POLICY "Profil: admin ubah role" ON profiles
  FOR UPDATE TO authenticated
  USING (sigap_current_role() = 'ADMIN')
  WITH CHECK (sigap_current_role() = 'ADMIN');

-- 8. Bersihkan fungsi versi lama (1 parameter) yang sudah tidak dipakai policy mana pun
DROP FUNCTION IF EXISTS sigap_boleh_lihat_paket(uuid);

-- ============================================================
-- Paket lama belum punya PPTK. Admin bisa menetapkannya lewat halaman
-- Kelola Proyek, atau dari SQL Editor, contoh:
--   UPDATE sigap_pengawasan
--   SET pptk_id = (SELECT id FROM auth.users WHERE email = 'pptk1@contoh.go.id')
--   WHERE id IN (1, 2, 3);
-- ============================================================
