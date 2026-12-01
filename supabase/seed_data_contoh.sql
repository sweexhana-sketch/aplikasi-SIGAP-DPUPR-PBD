-- ============================================================
-- SIGAP DPUPR PBD — Seed Data Contoh (Opsional untuk Supabase)
-- Jalankan di Supabase SQL Editor jika ingin mengisi database cloud
-- dengan data contoh Proyek & RAB DPUPR Papua Barat Daya
-- ============================================================

INSERT INTO sigap_pengawasan (
  nama_proyek, lokasi, penyedia_jasa, nilai_kontrak,
  tanggal_mulai, tanggal_selesai, progress_fisik, status,
  nomor_kontrak, nomor_spmk, durasi
) VALUES
(
  'Peningkatan Jalan Raya Sorong - Klamono (Segmen II)',
  'Kabupaten Sorong',
  'PT. Papua Mandiri Konstruksi',
  11850000000,
  '2026-02-15',
  '2026-08-14',
  45,
  'Berjalan',
  '620/KTR-BM/DPUPR-PBD/II/2026',
  '620/SPMK-BM/DPUPR-PBD/II/2026',
  180
),
(
  'Pembangunan Jembatan Sungai Maruni Kota Sorong',
  'Kota Sorong',
  'PT. Malamoi Karya Utama',
  17900000000,
  '2026-03-05',
  '2026-10-01',
  32,
  'Berjalan',
  '630/KTR-JB/DPUPR-PBD/III/2026',
  '630/SPMK-JB/DPUPR-PBD/III/2026',
  210
),
(
  'Normalisasi Saluran Drainase & Pengendali Banjir Km. 10',
  'Kota Sorong',
  'CV. Cendrawasih Papua Abadi',
  4320000000,
  '2026-01-20',
  '2026-05-20',
  100,
  'Selesai',
  '610/KTR-SDA/DPUPR-PBD/I/2026',
  '610/SPMK-SDA/DPUPR-PBD/I/2026',
  120
),
(
  'Rehabilitasi Jalan Lingkar Raja Ampat (Waisai - Warsambin)',
  'Kabupaten Raja Ampat',
  'PT. Raja Ampat Berkarya',
  8950000000,
  '2026-04-10',
  '2026-09-07',
  19,
  'Berjalan',
  '620/KTR-RA/DPUPR-PBD/IV/2026',
  '620/SPMK-RA/DPUPR-PBD/IV/2026',
  150
),
(
  'Pembangunan Gedung Kantor UPTD Alat Berat DPUPR',
  'Kabupaten Sorong Selatan',
  'CV. Teminabuan Jaya',
  6500000000,
  '2026-03-15',
  '2026-09-11',
  25,
  'Berjalan',
  '640/KTR-CK/DPUPR-PBD/III/2026',
  '640/SPMK-CK/DPUPR-PBD/III/2026',
  180
);
