# Audit Teknis Prototipe DEWAS-HIHU (Sumber Legacy)

Hasil ekstraksi dari prototipe single-file HTML (2.603 baris) sebelum sumbernya dihapus dari working tree. Dokumen ini mempertahankan informasi penting sebagai acuan migrasi skema, logika bisnis, dan antarmuka sesuai `ACTION_PLAN.md`; data transaksi sendiri tersimpan di Supabase, bukan di HTML.

---

## 1. Lingkungan & Toolchain Terdeteksi
- **Node.js**: `v22.17.1`
- **npm**: `11.6.2`
- **Git**: `2.50.1.windows.1`
- **Library prototipe (CDN)**:
  - Tailwind Play CDN `3.4.17` (harus diganti Tailwind terkompilasi per `NFR-SEC-05`).
  - `exceljs@4.4.0` (harus dibundel atau dipindah ke server).

---

## 2. Temuan Keamanan Kritis pada Prototipe
1. **Kunci & URL Supabase tertanam di klien** (baris 823–824 pada sumber sebelum dihapus): URL proyek dan `sb_publishable` key (kunci publik) dikirim bersama `apikey` dan `Authorization: Bearer` di setiap request REST. Nilai untuk konfigurasi lokal workspace dipindahkan ke `.env` yang diabaikan Git; jangan gunakan `service_role` atau secret key di klien.
2. **Autentikasi RPC & Sesi di `localStorage`** (baris 825, 1192, 2586):
   - Login memakai RPC `padawas_login`; pengelolaan user memakai `padawas_list_users`, `padawas_create_user`, `padawas_update_role`.
   - Sesi disimpan di `localStorage` (`padawas_auth_session`), bukan cookie `HttpOnly` & `Secure` (`NFR-SEC-07`).
3. **Log aktivitas ditulis oleh klien** (baris 1220): klien menembak langsung `POST /rest/v1/activity_logs`, sehingga dapat dilewati atau dipalsukan (`FR-AUD-01`).
4. **Operasi multi-tabel tidak atomik** (baris 2268–2328 & 2381–2458): simpan `dewas_blu`, sinkronisasi `link_kontrak_kinerja`/`status_remunerasi` per BLU, dan pembaruan `riwayat_pejabat_ex_officio` dilakukan sebagai beberapa request REST terpisah tanpa transaksi atomik (`FR-DEW-09`).
5. **Polling penuh setiap interval** (`startRealtimeSync`, baris 2182): melakukan fetch seluruh tabel alih-alih langganan perubahan realtime/WebSocket (Bagian 7.2).

---

## 3. Skema Data Aktual pada Prototipe

### 3.1 Tabel `dewas_blu`
Kolom yang dipakai oleh prototipe:
- `id`
- `nama_blu`
- `periode_tahun` (format string `"YYYY-YYYY"`)
- `unsur_dewas`:
  - `"Kementerian Pendidikan Tinggi, Sains, dan Teknologi"` -> disingkat `Kemdiktisaintek`
  - `"Kementerian Keuangan"` -> disingkat `Kemenkeu`
  - `"Tenaga Ahli"` -> tetap `Tenaga Ahli`
- `nama_dewas` (berisi `"Ex Officio"` bila kursi ex officio)
- `nama_tanpa_ex_officio` (berisi nama pejabat aktif saat kursi ex officio, atau sama dengan `nama_dewas`)
- `jabatan_dewas`
- `no_sk_pengangkatan` (status `Proses` dideteksi dari teks `"proses"` atau kosong)
- `tanggal_sk_pengangkatan` (ISO date)
- `tanggal_sk_mulai_berlaku` (ISO date)
- `akhir_masa_jabatan` (ISO date)
- `link_dokumen_sk_penetapan` (URL)
- `link_kontrak_kinerja` (URL — di-PATCH massal ke semua baris `nama_blu` yang sama)
- `status_remunerasi` (`"Sudah"` / `"Belum"` — di-PATCH massal ke semua baris `nama_blu` yang sama, dengan fallback ke `DEFAULT_REMUN_MAP`)

### 3.2 Tabel `riwayat_pejabat_ex_officio`
Kolom yang dipakai oleh prototipe:
- `id`
- `dewas_blu_id` (FK ke `dewas_blu.id`)
- `nama_pejabat`
- `mulai_menjabat` (ISO date)
- `selesai_menjabat` (ISO date)
- `is_aktif` (boolean)
- `catatan` (text; menyimpan fallback URL SK jika kolom `link_sk` tidak tersedia)
- `link_sk` (URL, opsional dengan fallback)

### 3.3 Tabel & RPC Lain
- `activity_logs`: log aktivitas (ditulis dari klien).
- RPC: `padawas_login`, `padawas_list_users`, `padawas_create_user`, `padawas_update_role`.

---

## 4. Daftar 53 PTN BLU & Status Remunerasi Awal (`DEFAULT_REMUN_MAP`, baris 826)

| No | Nama PTN BLU | Status Awal |
| --- | --- | --- |
| 1 | Institut Seni Indonesia Padangpanjang | Belum |
| 2 | Institut Seni Indonesia Surakarta | Belum |
| 3 | Politeknik Elektronika Negeri Surabaya | Belum |
| 4 | Politeknik Manufaktur Negeri Bandung | Sudah |
| 5 | Politeknik Negeri Bali | Belum |
| 6 | Politeknik Negeri Bandung | Belum |
| 7 | Politeknik Negeri Batam | Belum |
| 8 | Politeknik Negeri Jakarta | Belum |
| 9 | Politeknik Negeri Jember | Belum |
| 10 | Politeknik Negeri Lampung | Belum |
| 11 | Politeknik Negeri Malang | Sudah |
| 12 | Politeknik Negeri Medan | Belum |
| 13 | Politeknik Negeri Padang | Belum |
| 14 | Politeknik Negeri Pontianak | Belum |
| 15 | Politeknik Negeri Semarang | Belum |
| 16 | Politeknik Negeri Sriwijaya | Belum |
| 17 | Politeknik Negeri Ujung Pandang | Belum |
| 18 | Politeknik Perkapalan Negeri Surabaya | Belum |
| 19 | Universitas Bangka Belitung | Belum |
| 20 | Universitas Bengkulu | Sudah |
| 21 | Universitas Cenderawasih | Belum |
| 22 | Universitas Halu Oleo | Sudah |
| 23 | Universitas Jambi | Sudah |
| 24 | Universitas Jember | Sudah |
| 25 | Universitas Jenderal Soedirman | Sudah |
| 26 | Universitas Khairun | Belum |
| 27 | Universitas Lambung Mangkurat | Belum |
| 28 | Universitas Lampung | Sudah |
| 29 | Universitas Malikussaleh | Belum |
| 30 | Universitas Mataram | Sudah |
| 31 | Universitas Mulawarman | Sudah |
| 32 | Universitas Musamus | Belum |
| 33 | Universitas Negeri Gorontalo | Sudah |
| 34 | Universitas Negeri Makassar | Sudah |
| 35 | Universitas Negeri Manado | Belum |
| 36 | Universitas Negeri Medan | Sudah |
| 37 | Universitas Nusa Cendana | Sudah |
| 38 | Universitas Palangka Raya | Belum |
| 39 | Universitas Pattimura | Sudah |
| 40 | Universitas Pembangunan Nasional "Veteran" Jakarta | Sudah |
| 41 | Universitas Pembangunan Nasional "Veteran" Jawa Timur | Sudah |
| 42 | Universitas Pembangunan Nasional "Veteran" Yogyakarta | Belum |
| 43 | Universitas Pendidikan Ganesha | Sudah |
| 44 | Universitas Riau | Sudah |
| 45 | Universitas Sam Ratulangi | Sudah |
| 46 | Universitas Siliwangi | Belum |
| 47 | Universitas Singaperbangsa Karawang | Belum |
| 48 | Universitas Sultan Ageng Tirtayasa | Sudah |
| 49 | Universitas Tadulako | Sudah |
| 50 | Universitas Tanjungpura | Sudah |
| 51 | Universitas Tidar | Belum |
| 52 | Universitas Trunojoyo Madura | Belum |
| 53 | Universitas Udayana | Sudah |

---

## 5. Logika Bisnis, Statistik & Format Ekspor Excel

### 5.1 Status Masa Jabatan (`getTermStatus`, baris 1097)
- `akhir_masa_jabatan` kosong -> `Belum ada tanggal` (`unknown`)
- Sisa hari `< 0` -> `Sudah Berakhir` (`expired`)
- Sisa hari `<= 180` -> `Segera Berakhir` (`<n> hari lagi`, `soon`)
- Sisa hari `> 180` -> `Aktif` (`active`)

### 5.2 Statistik Utama (`renderStatisticsView`, baris 1505)
- **Orang unik & rangkap jabatan**: prototipe mengelompokkan baris non-Ex Officio berdasarkan `rawName.toLowerCase()` (rentan salah jika ada perbedaan gelar/ejaan; pada v1.0 diganti relasi ke tabel `orang`).
- **Sebaran akhir masa jabatan per tahun**: dikelompokkan per tahun 4 digit atau `"Tidak Ada"`.
- **Sebaran unsur & status SK**: total kursi, jumlah `Ex Officio`, jumlah `SK Proses` per unsur, serta rasio link SK & link Kontrak Kinerja.

### 5.3 Struktur Ekspor Excel (`exportFilteredExcel`, baris 1988)
- Nama file: `dewas_hihu_rekap_dewas_blu.xlsx`, worksheet: `Data Dewas BLU` (baris 1 *frozen*).
- 15 kolom berurutan:
  1. `No` (penomoran per PTN BLU unik)
  2. `Nama BLU`
  3. `Periode`
  4. `Nama Dewas`
  5. `Pejabat Aktif (Ex Officio)`
  6. `Jabatan Dewas`
  7. `Unsur Dewas`
  8. `Status SK`
  9. `No. SK`
  10. `Awal Masa Jabatan`
  11. `Akhir Masa Jabatan`
  12. `Status Jabatan`
  13. `Link SK Penetapan` (hyperlink `"Buka SK"`)
  14. `Status Remunerasi`
  15. `Link Kontrak Kinerja` (hyperlink `"Buka Kontrak"`)
- Sel vertikal pada kolom 1, 2, 3, 11, 12, 14, dan 15 di-merge untuk baris berurutan dengan `Nama BLU` yang sama.

### 5.4 Identitas Visual Prototipe
- Warna utama: gradien `emerald-800` / `emerald-700` / `teal-700` dengan latar `slate-50`.
- Status badge: `emerald` (Aktif / SK Terbit), `amber` (Segera Berakhir / Proses SK), `rose` (Berakhir), `slate` (Belum ada tanggal).
- Logo Kemdiktisaintek tersedia sebagai PNG base64 pada sumber lama; aset yang sama digunakan oleh aplikasi baru di `public/logo-kemdiktisaintek.png`.

### 5.5 Navigasi dan Pilihan Antarmuka Penting
- Tab prototipe: Data Dewas, Statistik, Daftar Akun, dan Log Aktivitas.
- Role yang dapat dipilih: `admin_viewer` (lihat/cari), `admin_editor` (tambah/edit data), dan `admin_utama` (akses penuh); tab akun dan log dibatasi untuk admin utama.
- Filter utama: BLU, unsur, status SK (`Sudah Terbit` / `Proses`), rentang tahun, status masa jabatan (`Aktif` / `Segera Berakhir` / `Sudah Berakhir`), dan remunerasi.
- Jenis pencatatan pergantian: pejabat baru Ex Officio, Ex Officio jabatan lain, dan non-Ex Officio.
- Aksi yang dicatat pada log: edit data, tambah data, pergantian pejabat Ex Officio, pembuatan akun, dan perubahan role.

## 6. Informasi yang Dipertahankan Setelah Penghapusan Sumber
- Pemetaan field, RPC, risiko, aturan bisnis, daftar 53 PTN BLU/status remunerasi, pilihan UI, format ekspor, dan identitas visual dicatat dalam audit ini.
- Daftar 53 PTN BLU juga tersedia pada seed `supabase/migrations/0004_seed_ptn_blu.sql` dan seed mode demo aplikasi.
- Logo dari prototipe sudah tersedia sebagai aset aplikasi baru di `public/logo-kemdiktisaintek.png`.
- HTML lama mengambil baris data melalui REST API Supabase; tidak ada snapshot transaksi Dewas yang perlu diekstrak dari file tersebut. Penghapusan file tidak menghapus data di proyek Supabase.
- URL dan publishable key untuk workspace ini disimpan dalam `.env` lokal yang diabaikan Git. Sesi browser lama bersifat sementara dan tidak dipindahkan ke autentikasi aplikasi baru.
- Implementasi UI/JavaScript lama telah digantikan oleh aplikasi React/TypeScript; mempertahankan kode duplikatnya tidak diperlukan untuk menjalankan aplikasi baru.
