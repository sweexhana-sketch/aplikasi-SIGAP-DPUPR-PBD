-- =====================================================================
-- SIGAP: penyimpanan foto laporan lapangan (Supabase Storage)
-- Jalankan SETELAH 20241203_sigap_pptk_per_akun.sql
--
-- Bucket "sigap-foto" bersifat PRIVAT. Foto hanya bisa dilihat oleh akun
-- yang berhak melihat paketnya (lewat URL bertanda tangan dari aplikasi).
-- Struktur path: <id_paket>/<id_laporan>/<nomor>.jpg
-- =====================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('sigap-foto', 'sigap-foto', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Cek hak akses paket dari nama folder (teks) di Storage
CREATE OR REPLACE FUNCTION public.sigap_boleh_lihat_paket_teks(p_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM sigap_pengawasan p
    WHERE p.id::text = p_id
      AND sigap_boleh_lihat_paket(p.pptk_id, p.kontraktor_id, p.konsultan_id, p.kontraktor_oap_id)
  )
$$;

DROP POLICY IF EXISTS "Foto SIGAP: baca sesuai paket"        ON storage.objects;
DROP POLICY IF EXISTS "Foto SIGAP: unggah penyedia paket"    ON storage.objects;
DROP POLICY IF EXISTS "Foto SIGAP: timpa milik sendiri"      ON storage.objects;

CREATE POLICY "Foto SIGAP: baca sesuai paket" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'sigap-foto'
    AND public.sigap_boleh_lihat_paket_teks((storage.foldername(name))[1])
  );

CREATE POLICY "Foto SIGAP: unggah penyedia paket" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'sigap-foto'
    AND public.sigap_current_role() IN ('KONTRAKTOR', 'KONTRAKTOR_UMUM', 'KONSULTAN', 'ADMIN')
    AND public.sigap_boleh_lihat_paket_teks((storage.foldername(name))[1])
  );

-- Kirim ulang dari HP memakai upsert: hanya boleh menimpa file yang diunggah sendiri
CREATE POLICY "Foto SIGAP: timpa milik sendiri" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'sigap-foto' AND owner_id = auth.uid()::text)
  WITH CHECK (
    bucket_id = 'sigap-foto'
    AND public.sigap_boleh_lihat_paket_teks((storage.foldername(name))[1])
  );
