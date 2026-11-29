# Checklist Go-Live SIGAP DPUPR PBD

Status per tanggal 2026-11-29. Urutan = prioritas. Jangan lanjut ke tahap berikutnya sebelum tahap sebelumnya selesai.

## Tahap 0: Kredensial (wajib sebelum apa pun)
- [ ] Rotasi password database Neon (OAP). Kredensial lama ada di history git repo publik.
- [ ] Rotasi `AUTH_SECRET` (OAP).
- [ ] Reset password tiga akun di `apps/web/.data/users.json` (history git).
- [ ] Pastikan `SIPRO_API_KEY` sudah diset di Vercel OAP. Jika sudah, set `VITE_OAP_API_KEY` di SIGAP dengan kunci read-only yang bisa dirotasi.
- [ ] Pertimbangkan `git filter-repo` untuk menghapus file dan literal dari history, atau anggap sudah bocor.

## Tahap 1: Kode (PR #1 dan #2)
- [ ] Review dan merge PR #1 (`security/hardening-2026-11`).
- [ ] Review dan merge PR #2 (`security/react-router-7`), atau retarget base ke `master` setelah PR #1 di-merge.
- [ ] Jalankan `node_modules/.bin/vite build` dan pastikan exit 0.
- [ ] Jalankan `node_modules/.bin/tsc -p tsconfig.app.json --noEmit` dan pastikan exit 0.
- [ ] `npm audit`: sisa 2 moderate (dev-only, false positive) harus terdokumentasi.
- [ ] Tes ekspor dan impor Excel (template DKH, ekspor, impor ulang) di browser.

## Tahap 2: Database (Supabase)
- [ ] Terapkan `supabase/migrations/20241201_sigap_harden_rls.sql` di staging dulu.
- [ ] Jalankan query verifikasi di bagian bawah file migrasi.
- [ ] Pastikan RLS aktif untuk: `sigap_daily_reports`, `sigap_daily_report_items`, `sigap_pengawasan`, `sigap_dkh_items`, `profiles`.
- [ ] Uji sebagai role berbeda (ADMIN, PPK, PPTK, STAF_DINAS) bahwa UPDATE dan DELETE hanya diizinkan sesuai aturan.
- [ ] Pastikan `profiles.role` tidak bisa diubah user biasa lewat API.

## Tahap 3: Perilaku aplikasi
- [ ] Hapus atau nonaktifkan fallback localStorage di `Verification.tsx` (`sipro_reports_v1`). Status "terverifikasi" hanya boleh tampil setelah update server berhasil.
- [ ] Role gating di client hanya tampilan. Pastikan setiap aksi tulis juga dibatasi di RLS (lihat tahap 2).
- [ ] Tes manual: login, logout, navigasi, halaman verifikasi, halaman yang memakai `useParams`.

## Tahap 4: Integrasi OAP
- [ ] Konfirmasi `/api/integration/contractors/:id` tidak membocorkan field sensitif (NPWP, alamat, telepon, email, nama direktur).
- [ ] Pastikan CORS OAP hanya mengizinkan origin SIGAP (`ALLOWED_ORIGINS`).
- [ ] Pastikan `/api/integration/debug-status` tidak aktif di produksi (saat ini 404).
- [ ] Tinjau route `/integrations/*` yang meneruskan ke `create.xyz`.

## Tahap 5: Generator kontrak (Streamlit)
- [ ] Tambahkan autentikasi atau batasi akses jaringan (generator tidak punya login sendiri).
- [ ] Jalankan hanya di jaringan internal dinas.

## Tahap 6: Infrastruktur dan operasional
- [ ] Tambahkan CSP di `vercel.json` (SIGAP dan OAP). Saat ini belum ada.
- [ ] Aktifkan backup otomatis Supabase dan uji restore.
- [ ] Tentukan siapa yang punya akses admin Supabase, Vercel, dan GitHub.
- [ ] Aktifkan 2FA untuk akun GitHub, Vercel, dan Supabase.
- [ ] Pastikan repo yang berisi data atau konfigurasi tidak publik, atau pisahkan kode dari data.

## Tahap 7: Tata kelola (di luar kode)
- [ ] Review keamanan pihak ketiga (pentest) sebelum data nyata dimasukkan.
- [ ] Kesesuaian dengan kebijakan internal dinas dan UU PDP untuk data kontraktor dan pihak ketiga.
- [ ] Prosedur insiden dan kontak penanggung jawab.

## Urutan deploy repo OAP (DATA-KONTRAKTOR-OAP)
Repo OAP bersifat publik. Urutan ini wajib diikuti:
1. Rotasi kredensial (Tahap 0) selesai dulu: password Neon, `AUTH_SECRET`, reset tiga akun, `SIPRO_API_KEY`.
2. Merge PR #3 (`security-fix-rebased`): role lock, OTP kripto, batas percobaan OTP, hapus static migrate key, batasi postMessage expo. Bundle `api/index.js` sudah dibuat ulang dari sumber, build lolos, tapi belum ada tes fungsi.
3. Jalankan migrasi `apps/web/migrate-password-reset.js` sekali terhadap database OAP.
4. Pastikan di Vercel sudah ada `AUTH_SECRET`, `SMTP_USER`, dan `SMTP_PASS`.
5. Merge PR #2 (`security/password-reset-email-otp`): reset password lewat OTP email.
6. Tes alur di akun uji: minta kode, reset, login dengan password baru, dan coba OTP salah sampai terkunci.
7. Tutup PR #1 (sudah ditutup, digantikan #3).

Catatan: PR #3 dan #2 belum di-merge. Jangan merge sebelum langkah 1 dan 4 selesai.

## Yang belum diverifikasi oleh audit ini
- `vite build` untuk PR #1 dan #2 di sesi ini (diblokir guard).
- Tes manual di browser.
- Migrasi RLS di database hidup.
- Pentest eksternal.
