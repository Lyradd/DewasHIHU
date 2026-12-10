# Action Plan Pengembangan DEWAS-HIHU (v1.0)

Dokumen ini adalah rencana eksekusi bertahap berdasarkan **SRS DEWAS-HIHU v1.0** dan hasil audit prototipe lama yang disimpan di [`docs/AUDIT_PROTOTIPE.md`](docs/AUDIT_PROTOTIPE.md). Setiap item dilengkapi penanda eksekutor (`[Agent]` untuk tugas yang bisa langsung dikerjakan di codebase/database, `[Owner/Infra]` untuk keputusan bisnis, kredensial, dan infrastruktur) serta checklist status (`- [ ]`).

---

## Rencana Eksekusi Kesiapan Deploy

Urutan gate sebelum rilis produksi; status kode tidak dianggap sebagai bukti deploy atau validasi sistem aktif.

1. **[x] Validasi repo lokal** — `npm test` (13 tes), `npm run lint`, dan `npm run build` berhasil. Build masih memberi peringatan chunk besar (aplikasi 516 KB, ExcelJS 940 KB sebelum gzip).
2. **[ ] Supabase staging — blocked** — Perlu proyek staging dan otorisasi pemilik untuk menerapkan migrasi `0001–0005`, memeriksa RLS/izin fungsi, membuat Admin Utama, serta deploy Edge Functions dan jadwal notifikasi. CLI `supabase`/`psql` tidak tersedia di workspace. `.env` lokal berasal dari konfigurasi prototipe lama; endpoint itu belum dikonfirmasi sebagai staging maupun produksi.
3. **[ ] Identitas dan data — blocked** — Pemilik harus memastikan akun memakai email valid yang dapat dipetakan ke `auth.users`, atau menyetujui desain autentikasi username yang aman; juga diperlukan ekspor data yang disamarkan, rekonsiliasi riwayat/kontrak/remunerasi, dan UAT.
4. **[ ] Hosting — blocked** — Provider/domain belum ditetapkan atau diverifikasi. Pencarian proyek Netlify dengan nama `dewas` tidak menemukan site; ini tidak membuktikan tidak ada site dengan nama lain/provider lain. Perlu konfigurasi variabel build publik Supabase pada host, HTTPS/security headers, fallback aplikasi, dan smoke test dari deployment.
5. **[ ] Uji operasional — blocked** — E2E/integration, uji keamanan/RLS, WCAG, beban 5.000 penugasan, monitoring, serta backup/restore perlu lulus dan dibuktikan.
6. **[ ] Go-live — blocked** — Hanya dilakukan setelah gate 2–5 disetujui dan hasil migrasi/UAT ditandatangani pemilik data.

Mode demo saat ini hanya untuk development melalui `.env.development.local` (diabaikan Git) dan memakai data sintetis dalam memori. Jangan mengaktifkannya untuk build produksi. Perubahan kode dan konfigurasi lokal belum dipublikasikan ke GitHub.

---

## Ringkasan Prototipe Lama dan Status Sumber

- **Sumber prototipe**: `DEWAS HIHU.html` adalah prototipe single-file HTML 2.603 baris; file sumber telah dihapus dari working tree setelah informasi pentingnya dipindahkan ke aplikasi dan dokumentasi.
- **Temuan pada prototipe sebelum penghapusan**:
  - URL Supabase dan `sb_publishable` key (kunci publik) tertanam di kode; konfigurasi lokal workspace kini berada di `.env` yang diabaikan Git.
  - Klien memanggil REST API Supabase secara langsung dari browser ke tabel `dewas_blu`, `riwayat_pejabat_ex_officio`, `activity_logs`, serta RPC `padawas_login` dan `padawas_list_users`.
  - Belum ada pemisahan entitas `orang`, `kursi_dewas`, `sk`, dan `penugasan`; audit log masih ditulis dari sisi klien.

---

## 0. Tindakan Darurat & Audit Segera (Hari ke-1 / Prioritas Kritis)

> Tujuan: Menutup risiko kebocoran atau manipulasi data pada prototipe aktif sebelum pengembangan dimulai (SRS Bagian 13 & `NFR-SEC-01`, `NFR-SEC-02`).

- [ ] **[Owner/Infra]** Audit konfigurasi **Row Level Security (RLS)** di proyek Supabase aktif untuk tabel `dewas_blu`, `riwayat_pejabat_ex_officio`, `activity_logs`, dan tabel pengguna/RPC terkait.
- [ ] **[Owner/Infra]** Bekukan/cabut izin tulis (`INSERT`/`UPDATE`/`DELETE`) untuk role anonim/publik pada proyek Supabase prototipe.
- [ ] **[Owner/Infra]** Verifikasi RLS dan hak akses untuk kunci publik Supabase prototipe; rotasi hanya jika ditemukan secret/service-role key atau kredensial istimewa yang terpapar.
- [ ] **[Owner/Infra]** Ekspor *snapshot/backup* penuh database prototipe (`dewas_blu`, `riwayat_pejabat_ex_officio`, `activity_logs`, daftar akun) dan simpan secara aman sebagai baseline migrasi.
- [x] **[Agent]** Analisis menyeluruh struktur prototipe lama: ekstrak skema kolom, daftar 53 PTN BLU, pilihan unsur/role, logika statistik, format ekspor Excel, dan aset visual. File HTML tidak lagi diperlukan; informasi referensi dipertahankan di [`docs/AUDIT_PROTOTIPE.md`](docs/AUDIT_PROTOTIPE.md), seed aplikasi, dan aset logo.

**Definition of Done (DoD):** Tidak ada akses tulis publik pada prototipe, backup data mentah tersimpan, dan spesifikasi teknis prototipe terdokumentasi.

---

## 1. Fase 0 — Persiapan, Tata Kelola & Keputusan Arsitektur (~2 Minggu)

> Tujuan: Menyelesaikan blocker keputusan bisnis dan teknis sebelum inisialisasi proyek (SRS Bagian 1.4, 2.4, 2.5, 5, 8, 12, 13).

### 1.1 Keputusan Arsitektur & Lingkungan (Blocker sebelum Fase 1)
- [ ] **[Owner/Infra]** Konfirmasi kebijakan hosting pemerintah (apakah wajib di Pusat Data Nasional / PDN atau diizinkan memakai cloud/Supabase) serta kepatuhan UU Pelindungan Data Pribadi (`NFR-SEC-08`).
- [x] **[Owner/Infra + Agent]** Tetapkan stack backend final:
  - *Dipilih*: **Opsi A — Supabase** (migrasi ke **Supabase Auth** + **RLS per peran** + **PostgreSQL Functions / Edge Functions** + **Supabase Storage**).
- [x] **[Owner/Infra + Agent]** Tetapkan stack frontend: **React + TypeScript + Vite + Tailwind CSS terkompilasi**.

### 1.2 Workshop Pemilik Proses Bisnis (Biro Keuangan dan BMN)
- [ ] **[Owner]** Verifikasi kebenaran daftar awal **53 PTN BLU** (nama resmi, singkatan, status remunerasi, status aktif).
- [ ] **[Owner]** Lengkapi daftar dasar hukum & pedoman Dewas PTN BLU pada SRS Bagian 1.4.
- [ ] **[Owner]** Finalisasi aturan bisnis yang belum dikunci:
  - Kebijakan batas maksimal **rangkap jabatan** (`BR-05`).
  - Aturan detail penugasan kursi *Ex Officio* vs *Personal* (`BR-03`).
  - Kepastian apakah perlu portal baca-saja untuk pihak eksternal, integrasi sistem SDM/BLU lain, dan kebijakan retensi data riwayat.
- [ ] **[Owner]** Tetapkan nama pejabat/staf sebagai **Admin Utama** awal dan susun **SOP pengelolaan akun & serah terima** agar tidak terjadi akun yatim.
- [ ] **[Owner]** Inventarisasi dokumen SK dan Kontrak Kinerja yang masih berada di Google Drive/penyimpanan lain untuk persiapan migrasi.

**Definition of Done (DoD):** Dokumen keputusan arsitektur, daftar 53 PTN BLU terverifikasi, aturan `BR-05`, dan penunjukan Admin Utama disetujui.

---

## 2. Fase 1 — Fondasi Proyek, Database, Auth, RBAC & Audit (~4 Minggu)

> Tujuan: Membangun arsitektur aplikasi modular, skema basis data ternormalisasi, autentikasi aman, RBAC/RLS, dan audit log sisi server (SRS Bagian 3.1, 3.2, 3.11, 4, 7.1, 7.4, 8, 9).

### 2.1 Inisialisasi Repositori & CI/CD
- [x] **[Agent]** Inisialisasi monorepo/proyek frontend (TypeScript, Vite, Tailwind terkompilasi — tanpa Tailwind Play CDN) dan backend sesuai keputusan Fase 0 (`NFR-SEC-05`, Bagian 7.4). -> *Selesai (`package.json`, `vite.config.ts`, `tailwind.config.js`, `src/`).*
- [x] **[Agent]** Siapkan skema migrasi database berversi (mis. Supabase migrations / Prisma / Drizzle / TypeORM / Knex). -> *Selesai (`supabase/migrations/0001..0005.sql`).*
- [x] **[Agent]** Konfigurasi linter, test runner unit, dan CI untuk lint/test/build (`eslint.config.js`, `vitest`, `.github/workflows/ci.yml`). *Formatter terpisah, E2E, dan pipeline deploy `dev`/`staging`/`produksi` belum tersedia.*
- [ ] **[Owner/Infra + Agent]** Terapkan HTTPS (TLS 1.2+, HSTS) dan security headers: `Content-Security-Policy` ketat, `X-Content-Type-Options`, `frame-ancestors`, `Referrer-Policy` (`NFR-SEC-03`, `NFR-SEC-04`). -> *Template `public/_headers` siap, perlu verifikasi pada hosting produksi.*

### 2.2 Skema Basis Data Baru (Bagian 4)
- [x] **[Agent]** Buat migrasi tabel utama sesuai SRS Bagian 4 (`supabase/migrations/0001_initial_schema.sql` & `0004_seed_ptn_blu.sql`):
  - `ptn_blu`, `kontrak_kinerja`, `orang`, `kursi_dewas`, `sk`, `penugasan`, `riwayat_penggantian`, `dokumen`, `pengguna`, `audit_log`, `notifikasi`, serta `riwayat_remunerasi_blu` dan `pengaturan_sistem`.
- [x] **[Agent]** Tambahkan *partial unique index* pada `penugasan` (`kursi_id` WHERE `aktif = true AND diarsipkan = false`) untuk menjamin aturan **BR-01** di level database.
- [x] **[Agent]** Buat database function / stored procedure untuk operasi transaksi bisnis atomik (`FR-DEW-09`, `FR-HIS-02`, `FR-AUD-01`). -> *Selesai (`supabase/migrations/0003_atomic_transactions_and_audit.sql`).*

### 2.3 Autentikasi & Manajemen Sesi (`FR-AUTH`)
- [x] **[Agent]** Implementasikan login server-side melalui **Supabase Auth** (`FR-AUTH-01`, `FR-AUTH-02`, `src/hooks/useAuth.tsx`, `src/components/LoginView.tsx`).
- [x] **[Agent]** Terapkan token berumur pendek + *refresh token* (dikelola Supabase Auth) serta *idle timeout* 30 menit yang dapat dikonfigurasi (`FR-AUTH-03`, `NFR-SEC-07`).
- [x] **[Agent]** Terapkan kebijakan kata sandi (minimal 10 karakter, kombinasi huruf & angka, blokir kata sandi umum) (`FR-AUTH-04`, `src/lib/businessRules.ts` & Edge Function `admin-users`).
- [ ] **[Agent]** Terapkan *rate-limiting* & penguncian server-side setelah 5x gagal masuk selama 15 menit (`FR-AUTH-05`). *Saat ini penghitung/penguncian 5x berada di memori browser (`src/hooks/useAuth.tsx`) dan bukan kontrol server; batas bawaan Supabase perlu diverifikasi.*
- [x] **[Agent]** Implementasikan ganti kata sandi sendiri, reset kata sandi oleh Admin Utama, dan tombol keluar yang mencabut token di server (`FR-AUTH-06`, `FR-AUTH-09`).

### 2.4 RBAC, RLS, Manajemen Pengguna & Audit Log
- [x] **[Agent]** Implementasikan otorisasi server & kebijakan RLS database sesuai **Matriks Hak Akses (Bagian 9)** untuk 4 peran: `Viewer`, `Editor`, `Auditor`, `Admin Utama` (`NFR-SEC-01`, `0002_rls_and_auth.sql`, `src/lib/businessRules.ts`).
- [x] **[Agent]** Bangun halaman & API **Kelola Akun** (`FR-USR-01` s.d. `03`): buat akun, ubah peran, nonaktifkan/aktifkan akun, dan cegah Admin Utama terakhir menonaktifkan/menurunkan dirinya sendiri (`supabase/functions/admin-users/index.ts`, `UsersPanel`).
- [x] **[Agent]** Bangun mekanisme **Audit Log server-side** (`FR-AUD-01` s.d. `05`) yang append-only, otomatis dalam transaksi database, dan halaman **Audit Log** berpaginasi (`AuditLogPanel`).
- [x] **[Agent]** Batasi eksekusi langsung helper `SECURITY DEFINER` untuk audit dan generator notifikasi; hanya `service_role` yang dapat menjalankan generator notifikasi (`0005_restrict_security_definer_functions.sql`). *Migrasi ini harus diterapkan dan diverifikasi pada setiap proyek Supabase sebelum dianggap aktif.*

**Definition of Done (DoD):** Login server-side berjalan, Viewer ditolak saat memanggil API tulis, perubahan data menghasilkan entri audit log atomik, dan CI berjalan hijau.

---

## 3. Fase 2 — Fitur Inti, Data Dewas & Riwayat Penggantian (~5 Minggu)

> Tujuan: Menghadirkan seluruh fitur CRUD bisnis inti, pencarian cepat, dan antarmuka utama (SRS Bagian 3.3, 3.4, 3.5, 3.6, 5, 6.1).

### 3.1 Master PTN BLU (`FR-BLU`)
- [x] **[Agent]** Bangun API & halaman **Master PTN BLU** khusus `Admin Utama` (`FR-BLU-01`, `FR-BLU-02`, `BR-04`, `BR-06`, `MasterBluPanel`).
- [x] **[Agent]** Simpan `status_remunerasi`, `tanggal_berlaku_remunerasi`, dan `kontrak_kinerja` pada level PTN BLU (tidak diduplikasi ke tiap baris Dewas).

### 3.2 Data Dewas, Master Orang & Transaksi Atomik (`FR-DEW`)
- [x] **[Agent]** Bangun API & komponen pemilih **Master Orang** dengan pencarian dan deteksi kemiripan nama (*fuzzy matching warning*) (`FR-DEW-02`, `find_similar_orang`, `FormPenugasanModal`).
- [x] **[Agent]** Dukung pengelolaan **Kursi Dewas** (`Ex Officio` melekat pada jabatan vs `Personal`) (`FR-DEW-03`).
- [x] **[Agent]** Terapkan status SK terstruktur (`Dalam Proses` / `Terbit`) serta validasi ketat (`FR-DEW-04`, `FR-DEW-05`, `FR-DEW-06`).
- [x] **[Agent]** Terapkan *optimistic locking* menggunakan kolom `versi` pada `penugasan` (`FR-DEW-07`, `save_penugasan`).
- [x] **[Agent]** Implementasikan **Arsipkan** (alasan wajib) dan **Pulihkan** (khusus Admin Utama) tanpa penghapusan permanen (`FR-DEW-08`, `BR-06`).

### 3.3 Riwayat Penggantian Pejabat (`FR-HIS`)
- [x] **[Agent]** Bangun alur **Ganti Pejabat** (`ganti_pejabat` & `save_penugasan` lewat Edit) dengan transaksi atomik, 5 tipe penggantian, dan aturan `BR-03` (`FR-HIS-01` s.d. `05`).
- [x] **[Agent]** Tampilkan linimasa riwayat per kursi pada modal detail (`FR-HIS-04`, `DetailPenugasanModal`).

### 3.4 Pencarian, Filter, Paginasi & Antarmuka Responsif (`FR-SRC` & Bagian 6.1)
- [x] **[Agent]** Implementasikan endpoint daftar **Data Dewas** (`search_penugasan`) dengan paginasi sisi server dan pengurutan kolom (`FR-SRC-03`).
- [x] **[Agent]** Implementasikan pencarian teks cepat toleran huruf besar/kecil dan gelar (`FR-SRC-01`).
- [x] **[Agent]** Implementasikan 8 filter lengkap beserta sinkronisasi URL (`FR-SRC-02`, `FR-SRC-05`).
- [x] **[Agent]** Bangun halaman UI utama berbahasa Indonesia, format tanggal Indonesia, responsif mulai lebar `360 px`, serta identitas visual Kemdiktisaintek (status memakai ikon+teks).

**Definition of Done (DoD):** Seluruh `UC-01`, `UC-03`, dan `UC-05` berjalan end-to-end dengan transaksi atomik, *optimistic locking* teruji, dan UI responsif di desktop maupun mobile. Status implementasi kode belum membuktikan DoD ini; uji integrasi dan UAT masih diperlukan.

---

## 4. Fase 3 — Dasbor Statistik, Realtime, Ekspor/Impor & Notifikasi (~4 Minggu)

> Tujuan: Menyediakan kemampuan pemantauan pimpinan, sinkronisasi real-time, pelaporan, impor data massal, dan pengingat masa jabatan (SRS Bagian 3.7, 3.9, 3.10, 7.2, 7.6).

### 4.1 Dasbor Statistik & Sinkronisasi Realtime (`FR-STA` & Bagian 7.2)
- [x] **[Agent]** Buat kueri agregasi di database (`get_dashboard_stats`) & tampilan `StatistikPanel` untuk ringkasan statistik, orang unik/rangkap berbasis `orang_id`, kelengkapan SK/kontrak, dan grafik sebaran (`FR-STA-01` s.d. `06`).
- [x] **[Agent]** Ganti mekanisme *polling* 5 detik dari prototipe menjadi langganan **Supabase Realtime** (`src/App.tsx`).

### 4.2 Ekspor & Impor Data (`FR-EXP` & Bagian 7.6)
- [x] **[Agent]** Bangun fitur **Ekspor Excel** yang memuat seluruh hasil filter lintas halaman, bukan hanya halaman paginasi aktif (`exportFilteredExcel`, format 15 kolom prototipe) (`FR-EXP-01`).
- [x] **[Agent]** Sediakan ekspor format terbuka (**CSV / JSON**) yang memuat seluruh hasil filter lintas halaman (`exportOpenFormat`).
- [x] **[Agent]** Bangun fitur **Impor Data Awal Excel** khusus `Admin Utama` dengan unduh templat, pratinjau, validasi baris, dan laporan kesalahan sebelum commit (`FR-EXP-03`, `MasterBluPanel`).

### 4.3 Notifikasi Masa Jabatan (`FR-NTF`)
- [x] **[Agent]** Siapkan generator & Edge Function notifikasi harian 180/90/30 hari (`generate_term_notifications`, `supabase/functions/send-term-notifications/index.ts`) serta halaman **Notifikasi** (`NotificationsPanel`) (`FR-NTF-01`). *(Jadwal cron & `RESEND_API_KEY` diaktifkan saat deploy).*

**Definition of Done (DoD):** Statistik terhitung akurat dari entitas `orang`, ekspor Excel mengikuti filter aktif, impor Excel memvalidasi baris bermasalah sebelum commit, dan notifikasi 180/90/30 hari terkirim.

---

## 5. Fase 4 — Manajemen Dokumen, Pengujian & Hardening (~3 Minggu)

> Tujuan: Mengamankan unggahan dokumen, memverifikasi kinerja/keamanan/aksesibilitas, dan memastikan kesiapan operasional (SRS Bagian 3.8, 6.1, 7.1–7.5, 11).

### 5.1 Manajemen Dokumen (`FR-DOC-01`)
- [x] **[Agent]** Konfigurasi bucket privat `dokumen-dewas` (PDF, maks. 10 MB) + RLS + signed URL + metadata tabel `dokumen` & audit log (`0002_rls_and_auth.sql`, `uploadPdfDocument`, `getSignedDocumentUrl`).

### 5.2 Pengujian Otomatis, Kinerja & Keamanan
- [ ] **[Agent]** Tulis **Unit & Integration Tests** hingga mencapai cakupan minimal **70%** pada logika bisnis (validasi `BR-01` s.d. `BR-06`, kalkulasi status masa jabatan, transaksi ganti pejabat, hak akses RBAC) (Bagian 7.4). *Saat ini ada tes unit/komponen dasar, tetapi belum ada bukti cakupan 70% atau tes integrasi database.*
- [ ] **[Agent]** Tulis **E2E Tests** untuk 5 *use case* utama (`UC-01` s.d. `UC-05`) (Bagian 10).
- [ ] **[Agent]** Jalankan **Uji Beban / Kinerja** dengan dataset dummy **5.000 penugasan**: verifikasi waktu muat daftar < 2 detik (simulasi 4G) dan operasi baca/tulis < 500 ms pada persentil ke-95 (Bagian 7.2).
- [ ] **[Agent]** Jalankan **Uji Keamanan & Tinjauan RLS** (`NFR-SEC-06`, `NFR-SEC-09`, Bagian 11):
  - Uji penolakan akses tulis API langsung oleh akun `Viewer` & `Auditor`.
  - Uji manipulasi sesi/cookie/localStorage.
  - Uji proteksi XSS, CSRF, SQL Injection, IDOR, dan pastikan nol kredensial tulis pada bundle klien.
- [ ] **[Agent]** Jalankan **Audit Aksesibilitas WCAG 2.1 AA** (kontras, navigasi keyboard, label formulir, fokus terlihat) pada seluruh halaman utama (Bagian 6.1 & 11).

### 5.3 Observabilitas & Pemulihan Bencana
- [ ] **[Agent + Owner/Infra]** Integrasikan *structured logging* dan pemantauan error (mis. Sentry atau setara), pastikan pesan error ke pengguna berbahasa Indonesia tanpa membocorkan detail teknis (Bagian 7.4 & 7.5).
- [ ] **[Owner/Infra]** Konfigurasi pencadangan database & *object storage* harian terenkripsi (retensi 30 hari) serta lakukan 1x simulasi *restore* untuk membuktikan **RPO <= 24 jam** dan **RTO <= 4 jam** (Bagian 7.3).

**Definition of Done (DoD):** Cakupan uji >= 70%, E2E lulus, uji 5.000 baris sesuai target SLA, audit RLS/keamanan & WCAG 2.1 AA lulus tanpa temuan kritis.

---

## 6. Fase 5 — Migrasi Data, UAT, Pelatihan & Go-Live (~3 Minggu)

> Tujuan: Memindahkan data nyata secara utuh dan akurat, mendapatkan persetujuan pemilik bisnis, dan meluncurkan sistem produksi (SRS Bagian 2.5, 11, 12, 13).

- [x] **[Agent]** Buat skrip analisis awal dari snapshot prototipe (`dewas_blu` + `riwayat_pejabat_ex_officio`) untuk normalisasi kandidat nama dan laporan kemiripan (`scripts/consolidate_prototype_data.mjs`).
- [ ] **[Agent]** Lengkapi dan verifikasi migrasi seluruh penugasan, SK, kontrak, dan riwayat. *Skrip kini membuat workbook pemetaan awal penugasan dan mempertahankan riwayat sumber mentah; riwayat belum dikonversi ke relasi produksi dan output masih memerlukan rekonsiliasi.*
- [x] **[Agent]** Dokumentasikan setup dan alur migrasi awal di [`docs/DEPLOY_DAN_MIGRASI.md`](docs/DEPLOY_DAN_MIGRASI.md); prosedur produksi tetap menunggu pemetaan data dan verifikasi.
- [ ] **[Owner]** Verifikasi manual hasil pemetaan konsolidasi orang unik & rangkap jabatan serta lengkapi data yang masih ambigu.
- [ ] **[Agent + Owner]** Eksekusi impor data ke `staging` lalu ke `produksi`, dan migrasikan file SK & Kontrak Kinerja dari Google Drive ke *object storage* sistem.
- [ ] **[Agent + Owner]** Susun **Laporan Rekonsiliasi Migrasi** (jumlah baris sebelum vs sesudah, jumlah orang unik, kursi aktif, kelengkapan dokumen) untuk ditandatangani pemilik data (Bagian 11).
- [ ] **[Owner + Agent]** Laksanakan **User Acceptance Testing (UAT)** bersama Biro Keuangan dan BMN terhadap seluruh kebutuhan prioritas **M** dan Kriteria Penerimaan (Bagian 11).
- [ ] **[Agent + Owner]** Susun buku panduan ringkas / video panduan dan adakan sesi pelatihan untuk `Admin Utama`, `Editor`, `Viewer`, dan `Auditor` (target penguasaan alur inti < 30 menit).
- [ ] **[Owner/Infra + Agent]** **Go-Live Produksi**:
  - Aktifkan domain produksi dan pastikan deployment prototipe lama (jika masih ada di hosting) dinonaktifkan serta tidak menerima akses tulis/publik.
  - Jalankan masa **Hypercare** (pemantauan log error, antrean notifikasi email, dan feedback pengguna awal).

**Definition of Done (DoD):** Laporan rekonsiliasi migrasi disetujui, UAT seluruh fitur prioritas `M` lulus, pengguna terlatih, dan sistem produksi live stabil.

---

## 7. Backlog Iterasi Berikutnya — Prioritas Should (`S`) & Could (`C`)

> Item di bawah ini tidak memblokir rilis v1.0 (prioritas `M`), namun disiapkan setelah Go-Live atau dimasukkan secara selektif bila kapasitas fase memungkinkan:

### Prioritas Should (`S`)
- [ ] `FR-AUTH-07`: Autentikasi dua faktor (TOTP) untuk `Admin Utama` dan `Admin Editor`.
- [ ] `FR-USR-04`: Wajibkan pengguna mengganti sandi sebelum mengakses fitur setelah login pertama/reset; saat ini aplikasi baru menampilkan peringatan.
- [x] `FR-USR-05`: Tampilkan `login_terakhir` pada daftar pengguna.
- [ ] `FR-BLU-03` & `FR-BLU-04`: Riwayat perubahan status remunerasi & halaman profil lengkap per PTN BLU.
- [x] `FR-SRC-05`: Sinkronisasi filter & pencarian pada URL agar dapat dibagikan.
- [ ] `FR-STA-05` & `FR-STA-06`: Daftar kursi kosong tanpa pemegang & angka statistik dasbor yang dapat diklik ke daftar data pembentuknya.
- [ ] `FR-DOC-02` s.d. `04`: Pemeriksaan tautan eksternal rusak berkala, versioning dokumen penuh di UI, dan pemindaian malware file unggahan.
- [ ] `FR-NTF-02`: Notifikasi SK berstatus `Dalam Proses` yang melebihi ambang hari tertentu.
- [ ] `FR-EXP-02` & `FR-EXP-04`: Ekspor laporan PDF rekap per PTN BLU & pencatatan seluruh aktivitas ekspor ke audit log.

### Prioritas Could (`C`)
- [ ] `FR-AUTH-08`: Opsi masuk melalui SSO instansi (OIDC/SAML).
- [ ] `FR-SRC-04`: Simpan kombinasi filter sebagai tampilan favorit pengguna.
- [ ] `FR-NTF-03` & `FR-NTF-04`: Ringkasan notifikasi mingguan untuk Admin Utama & pengaturan preferensi notifikasi per pengguna.
