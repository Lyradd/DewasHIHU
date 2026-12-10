# DEWAS-HIHU

Portal internal untuk pencatatan, pemantauan masa jabatan, dan riwayat Dewan Pengawas PTN BLU.

## Prasyarat

- Node.js 22
- npm

## Menjalankan mode demo lokal

Mode demo memakai data simulasi di memori browser dan tidak terhubung ke Supabase. Tidak perlu akun atau kredensial.

1. Pasang dependensi:

   ```powershell
   npm ci
   ```

2. Buat konfigurasi development demo dari templat:

   ```powershell
   Copy-Item .env.example .env.development.local
   Add-Content .env.development.local 'VITE_DEMO_MODE=true'
   ```

   File `.env.development.local` diabaikan Git. Pastikan URL dan key Supabase di dalamnya tetap berupa placeholder dari `.env.example`; jangan aktifkan mode demo dengan konfigurasi produksi.

3. Jalankan aplikasi:

   ```powershell
   npm run dev
   ```

4. Buka URL lokal yang ditampilkan Vite (biasanya `http://localhost:5173`), lalu pilih salah satu tombol peran demo pada halaman login. Perubahan data demo hanya ada di memori browser dan hilang setelah halaman dimuat ulang.

## Menjalankan dengan Supabase

1. Salin `.env.example` ke `.env`:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dengan URL proyek dan anon/publishable key publik dari Supabase. Jangan pernah memakai `service_role` atau secret key pada frontend, dan jangan commit file `.env`.
3. Jika `.env.development.local` dari mode demo masih ada, ganti namanya agar konfigurasi Supabase di `.env` digunakan. Ini mempertahankan konfigurasi demo lokal jika ingin memakainya lagi:

   ```powershell
   Rename-Item .env.development.local .env.development.demo.local
   ```

4. Mulai ulang server development dengan `npm run dev`, lalu masuk menggunakan akun yang telah dibuat di Supabase Auth dan didaftarkan pada tabel `public.pengguna`.

> Konfigurasi Supabase lama yang pernah ada di prototipe belum dikonfirmasi sebagai target staging atau produksi. Pastikan URL proyek benar dan migrasi database sudah diterapkan sebelum memakai koneksi tersebut.

## Pemeriksaan lokal

```powershell
npm run lint
npm test
npm run build
```

Build produksi dihasilkan pada folder `dist/`. Atur environment variables Supabase pada platform hosting; file `.env` lokal tidak ikut Git. Lihat [panduan deploy dan migrasi](docs/DEPLOY_DAN_MIGRASI.md) untuk penerapan database, fungsi, dan persiapan rilis.