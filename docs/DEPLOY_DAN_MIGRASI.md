# Panduan Setup, Deploy & Migrasi DEWAS-HIHU v1.0

Dokumen ini melengkapi `ACTION_PLAN.md` untuk langkah teknis pada lingkungan Supabase dan deployment frontend.

---

## 1. Setup Basis Data & RLS Supabase (Fase 1)

Jalankan seluruh migrasi pada folder `supabase/migrations/` secara berurutan melalui **Supabase CLI** (`supabase db push`) atau **SQL Editor** Supabase:

1. `supabase/migrations/0001_initial_schema.sql` — Membuat tabel ternormalisasi (`ptn_blu`, `kontrak_kinerja`, `orang`, `kursi_dewas`, `sk`, `penugasan`, `riwayat_penggantian`, `dokumen`, `pengguna`, `audit_log`, `notifikasi`, `pengaturan_sistem`), index `BR-01`, dan helper normalisasi nama.
2. `supabase/migrations/0002_rls_and_auth.sql` — Mengaktifkan RLS di semua tabel, menerapkan RBAC 4 peran (`admin_utama`, `admin_editor`, `admin_viewer`, `auditor`), serta membuat bucket privat `dokumen-dewas`.
3. `supabase/migrations/0003_atomic_transactions_and_audit.sql` — Membuat fungsi RPC server-side atomik (`save_penugasan`, `ganti_pejabat`, `arsip_penugasan`, `pulihkan_penugasan`, `upsert_ptn_blu`, `search_penugasan`, `get_dashboard_stats`, `generate_term_notifications`).
4. `supabase/migrations/0004_seed_ptn_blu.sql` — Mengisi master awal 53 PTN BLU.
5. `supabase/migrations/0005_restrict_security_definer_functions.sql` — Membatasi pemanggilan helper audit dan generator notifikasi; hanya `service_role` yang dapat menjalankan generator notifikasi.

Setelah migrasi diterapkan, verifikasi hak `EXECUTE` fungsi tersebut pada proyek Supabase target. Keberadaan file migrasi di repo tidak berarti migrasi sudah diterapkan ke proyek aktif.

---

## 2. Deploy Edge Functions & Penjadwal Notifikasi

```bash
supabase functions deploy admin-users
supabase functions deploy send-term-notifications
```

Variabel lingkungan yang diperlukan oleh Edge Functions (diatur melalui `supabase secrets set`):
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (otomatis tersedia di Supabase Edge Functions).
- Opsional untuk pengiriman email notifikasi (`FR-NTF-01`): `RESEND_API_KEY` dan `MAIL_FROM`.

Jadwalkan `send-term-notifications` setiap hari (misal pukul 07:00 WIB) melalui Supabase Scheduled Functions / `pg_cron`.

---

## 3. Membuat Akun `Admin Utama` Pertama

1. Buat user melalui **Supabase Dashboard -> Authentication -> Users -> Add User** (email + kata sandi minimal 10 karakter kombinasi huruf dan angka).
2. Catat `UUID` user tersebut, lalu jalankan SQL berikut satu kali untuk mendaftarkannya ke tabel `public.pengguna`:

```sql
INSERT INTO public.pengguna (id, username, email, peran, aktif, wajib_ganti_sandi)
VALUES ('<USER_UUID>', 'admin_utama', '<EMAIL_ADMIN>', 'admin_utama', true, false);
```

Setelah itu, penambahan/pengelolaan akun lain dilakukan langsung lewat tab **Kelola Akun** di dalam aplikasi.

---

## 4. Konfigurasi & Menjalankan Frontend

1. Salin `.env.example` menjadi `.env` dan isi `VITE_SUPABASE_URL` serta `VITE_SUPABASE_ANON_KEY` (gunakan **Anon Key publik**, bukan Service Role Key).
2. Untuk demo lokal saja, gunakan nilai placeholder Supabase dan `VITE_DEMO_MODE=true` dalam `.env.development.local`; file ini diabaikan Git dan tidak boleh dipakai untuk produksi. Jika URL/key Supabase valid, mode demo otomatis nonaktif.
3. Atur `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` sebagai environment variables pada platform hosting. File `.env` lokal diabaikan Git dan tidak tersedia otomatis pada build CI/hosting. Jangan atur `VITE_DEMO_MODE=true` pada produksi.
4. Jalankan pemeriksaan dan build yang dapat direproduksi:

```bash
npm ci
npm run lint
npm test
npm run build
```

Hasil build berada di folder `dist/` dan siap di-deploy ke server static/container dengan security headers pada `public/_headers`.

> **Penting:** `.env` pada workspace ini diambil dari konfigurasi prototipe lama dan belum diverifikasi sebagai proyek staging atau produksi. Jangan salin URL/key tersebut ke hosting sampai pemilik proyek mengonfirmasi target Supabase yang benar.

### Gate akun sebelum UAT/produksi

Login produksi memakai Supabase Auth dengan alamat email. Setiap akun harus memiliki email valid pada `auth.users` dan email yang sama pada `public.pengguna`; kolom `username` tidak dapat langsung menggantikan email pada form login. Jika akun sumber hanya memiliki username atau email yang tidak valid, pemilik harus menyetujui pemetaan identitas dan desain autentikasi yang aman sebelum akun dimigrasikan. Jangan menghapus validasi `type="email"` sebagai jalan pintas.

### Gate hosting sebelum go-live

- Pastikan provider menyajikan aplikasi SPA dengan fallback route ke `index.html` dan menerapkan `public/_headers`.
- Setelah deploy staging, periksa respons header HTTPS/HSTS, CSP, `X-Content-Type-Options`, `Referrer-Policy`, serta koneksi Supabase dari browser.
- File `_headers` adalah konfigurasi sumber; keberadaannya di repo tidak membuktikan provider hosting telah menerapkannya.

---

## 5. Konsolidasi & Migrasi Data Prototipe (Fase 5)

1. Ekspor tabel `dewas_blu` dan `riwayat_pejabat_ex_officio` dari proyek prototipe dalam format JSON.
2. Jalankan skrip konsolidasi untuk mendeteksi duplikasi entitas `orang`:

```bash
node scripts/consolidate_prototype_data.mjs dewas_blu.json riwayat.json
```

3. Tinjau `migration_output/reconciliation_report.md` bersama Biro Keuangan dan BMN sebelum melakukan impor ke produksi melalui fitur **Master PTN BLU -> Impor Data Awal Excel**.

> **Batasan saat ini:** skrip membuat `penugasan_import.xlsx` sebagai pemetaan awal sesuai kolom templat impor dan menyimpan seluruh `riwayat.json` apa adanya di `legacy_history.json`. Riwayat belum dikonversi ke relasi `riwayat_penggantian`, dan status remunerasi/kontrak membutuhkan rekonsiliasi terhadap master PTN BLU. Periksa `mapping_warnings` dan rekonsiliasi setiap baris; jangan gunakan output sebagai migrasi lengkap atau impor produksi sebelum dukungan riwayat dan verifikasi pemilik data selesai.
