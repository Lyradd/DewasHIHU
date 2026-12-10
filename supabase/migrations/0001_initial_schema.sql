-- DEWAS-HIHU v1.0 Initial Schema (SRS Bagian 4 & 5)
-- Ekstensi untuk pencarian cepat dan pencocokan kemiripan nama (FR-DEW-02, FR-SRC-01)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enum terstruktur (SRS Bagian 3.4, 3.5, 4, 9)
DO $$ BEGIN
  CREATE TYPE public.peran_pengguna AS ENUM ('admin_utama', 'admin_editor', 'admin_viewer', 'auditor');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.unsur_dewas AS ENUM (
    'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
    'Kementerian Keuangan',
    'Tenaga Ahli'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.tipe_kursi AS ENUM ('ex_officio', 'personal');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.status_sk AS ENUM ('proses', 'terbit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.tipe_penggantian AS ENUM (
    'ex_officio_pemegang',
    'ex_officio_jabatan',
    'non_ex_officio_diganti',
    'pemberhentian',
    'perpanjangan'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Helper normalisasi nama (menghapus gelar umum & tanda baca untuk fuzzy matching FR-DEW-02 / FR-SRC-01)
CREATE OR REPLACE FUNCTION public.normalize_person_name(raw_name TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(
    regexp_replace(
      regexp_replace(
        lower(coalesce(raw_name, '')),
        '\y(prof|dr|drs|dra|ir|h|hj|sh|mh|se|mm|msi|mba|msc|phd|ph\.d|sp|m\.pd|s\.pd|m\.si|s\.e|m\.m|s\.h|m\.h|ak|ca|cpa|st|mt|m\.t|s\.t|kom|m\.kom|s\.kom|apt|drg|kes|m\.kes)\y\.?',
        ' ',
        'gi'
      ),
      '[^a-z0-9\s]+',
      ' ',
      'g'
    )
  );
$$;

-- 1. Tabel dokumen (metadata penyimpanan objek privat)
CREATE TABLE IF NOT EXISTS public.dokumen (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama_berkas TEXT NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe = 'application/pdf'),
  ukuran INTEGER NOT NULL CHECK (ukuran > 0 AND ukuran <= 10485760), -- maks 10 MB (FR-DOC-01)
  checksum TEXT NOT NULL,
  versi INTEGER NOT NULL DEFAULT 1 CHECK (versi >= 1),
  path_penyimpanan TEXT NOT NULL UNIQUE,
  diunggah_oleh UUID REFERENCES auth.users(id),
  diunggah_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabel pengguna (terhubung 1:1 dengan auth.users Supabase Auth)
CREATE TABLE IF NOT EXISTS public.pengguna (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  peran public.peran_pengguna NOT NULL DEFAULT 'admin_viewer',
  aktif BOOLEAN NOT NULL DEFAULT true,
  login_terakhir TIMESTAMPTZ,
  wajib_ganti_sandi BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Master PTN BLU
CREATE TABLE IF NOT EXISTS public.ptn_blu (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama TEXT NOT NULL UNIQUE,
  singkatan TEXT,
  status_remunerasi TEXT NOT NULL DEFAULT 'Belum' CHECK (status_remunerasi IN ('Sudah', 'Belum')),
  tanggal_berlaku_remunerasi DATE,
  aktif BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Riwayat perubahan status remunerasi PTN BLU (FR-BLU-03)
CREATE TABLE IF NOT EXISTS public.riwayat_remunerasi_blu (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  blu_id BIGINT NOT NULL REFERENCES public.ptn_blu(id) ON DELETE RESTRICT,
  status_remunerasi TEXT NOT NULL CHECK (status_remunerasi IN ('Sudah', 'Belum')),
  tanggal_berlaku DATE NOT NULL DEFAULT CURRENT_DATE,
  catatan TEXT,
  diubah_oleh UUID REFERENCES auth.users(id),
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Kontrak Kinerja (satu aktif per PTN BLU per tahun, BR-04)
CREATE TABLE IF NOT EXISTS public.kontrak_kinerja (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  blu_id BIGINT NOT NULL REFERENCES public.ptn_blu(id) ON DELETE RESTRICT,
  tahun INTEGER NOT NULL CHECK (tahun >= 2000 AND tahun <= 2100),
  dokumen_id UUID REFERENCES public.dokumen(id),
  url TEXT,
  diunggah_oleh UUID REFERENCES auth.users(id),
  diunggah_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_kontrak_sumber CHECK (dokumen_id IS NOT NULL OR url IS NOT NULL),
  CONSTRAINT uq_kontrak_blu_tahun UNIQUE (blu_id, tahun)
);

-- 5. Master Orang (entitas orang terpisah dari kursi, SRS Bagian 4)
CREATE TABLE IF NOT EXISTS public.orang (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_lengkap TEXT NOT NULL,
  gelar_depan TEXT,
  gelar_belakang TEXT,
  nip TEXT,
  kontak TEXT,
  nama_normalisasi TEXT GENERATED ALWAYS AS (
    public.normalize_person_name(
      concat_ws(' ', gelar_depan, nama_lengkap, gelar_belakang)
    )
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orang_nama_trgm ON public.orang USING gin (nama_normalisasi gin_trgm_ops);

-- 6. Master Kursi Dewas (melekat pada PTN BLU dan unsur)
CREATE TABLE IF NOT EXISTS public.kursi_dewas (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  blu_id BIGINT NOT NULL REFERENCES public.ptn_blu(id) ON DELETE RESTRICT,
  unsur public.unsur_dewas NOT NULL,
  jabatan TEXT NOT NULL,
  tipe public.tipe_kursi NOT NULL DEFAULT 'personal',
  urutan INTEGER NOT NULL DEFAULT 1,
  aktif BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kursi_blu_id ON public.kursi_dewas(blu_id);

-- 7. Surat Keputusan (SK)
CREATE TABLE IF NOT EXISTS public.sk (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nomor TEXT,
  tanggal_sk DATE,
  tanggal_berlaku DATE,
  status public.status_sk NOT NULL DEFAULT 'proses',
  dokumen_id UUID REFERENCES public.dokumen(id),
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- FR-DEW-05: SK wajib lengkap bila status Terbit
  CONSTRAINT chk_sk_terbit_lengkap CHECK (
    status = 'proses' OR (
      nomor IS NOT NULL AND length(trim(nomor)) > 0
      AND tanggal_sk IS NOT NULL
      AND tanggal_berlaku IS NOT NULL
    )
  )
);

-- FR-DEW-05: Nomor SK unik per tanggal untuk SK berstatus terbit
CREATE UNIQUE INDEX IF NOT EXISTS uq_sk_nomor_tanggal
  ON public.sk (lower(trim(nomor)), tanggal_sk)
  WHERE status = 'terbit' AND nomor IS NOT NULL;

-- 8. Penugasan Dewas (menghubungkan kursi_dewas, orang, dan sk)
CREATE TABLE IF NOT EXISTS public.penugasan (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kursi_id BIGINT NOT NULL REFERENCES public.kursi_dewas(id) ON DELETE RESTRICT,
  orang_id BIGINT REFERENCES public.orang(id) ON DELETE RESTRICT, -- null bila kursi belum terisi
  sk_id BIGINT REFERENCES public.sk(id) ON DELETE RESTRICT,
  periode_tahun TEXT,
  mulai DATE,
  akhir DATE,
  aktif BOOLEAN NOT NULL DEFAULT true,
  catatan TEXT,
  versi INTEGER NOT NULL DEFAULT 1 CHECK (versi >= 1), -- FR-DEW-07 optimistic locking
  diarsipkan BOOLEAN NOT NULL DEFAULT false,          -- FR-DEW-08 soft archive
  alasan_arsip TEXT,
  diarsipkan_pada TIMESTAMPTZ,
  diarsipkan_oleh UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_penugasan_tanggal CHECK (akhir IS NULL OR mulai IS NULL OR akhir >= mulai)
);

-- BR-01: Satu kursi hanya memiliki satu penugasan aktif (yang tidak diarsipkan) pada satu waktu
CREATE UNIQUE INDEX IF NOT EXISTS uq_penugasan_kursi_aktif
  ON public.penugasan (kursi_id)
  WHERE aktif = true AND diarsipkan = false;

CREATE INDEX IF NOT EXISTS idx_penugasan_orang_aktif
  ON public.penugasan (orang_id)
  WHERE aktif = true AND diarsipkan = false;

CREATE INDEX IF NOT EXISTS idx_penugasan_akhir
  ON public.penugasan (akhir)
  WHERE aktif = true AND diarsipkan = false;

-- 9. Riwayat Penggantian Pejabat
CREATE TABLE IF NOT EXISTS public.riwayat_penggantian (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kursi_id BIGINT NOT NULL REFERENCES public.kursi_dewas(id) ON DELETE RESTRICT,
  penugasan_lama_id BIGINT REFERENCES public.penugasan(id) ON DELETE RESTRICT,
  penugasan_baru_id BIGINT REFERENCES public.penugasan(id) ON DELETE RESTRICT,
  tipe public.tipe_penggantian NOT NULL,
  tanggal DATE NOT NULL,
  sk_id BIGINT REFERENCES public.sk(id) ON DELETE RESTRICT,
  catatan TEXT,
  dibuat_oleh UUID REFERENCES auth.users(id),
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_riwayat_kursi_id ON public.riwayat_penggantian(kursi_id, tanggal DESC);

-- 10. Audit Log (append-only, hanya diisi oleh fungsi server)
CREATE TABLE IF NOT EXISTS public.audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu TIMESTAMPTZ NOT NULL DEFAULT now(),
  pengguna_id UUID REFERENCES auth.users(id),
  peran public.peran_pengguna,
  aksi TEXT NOT NULL,
  objek_tabel TEXT NOT NULL,
  objek_id TEXT,
  sebelum JSONB,
  sesudah JSONB,
  ip INET,
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_waktu ON public.audit_log(waktu DESC);
CREATE INDEX IF NOT EXISTS idx_audit_aksi ON public.audit_log(aksi);
CREATE INDEX IF NOT EXISTS idx_audit_pengguna ON public.audit_log(pengguna_id);

-- 11. Notifikasi dalam aplikasi
CREATE TABLE IF NOT EXISTS public.notifikasi (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pengguna_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL,
  objek_id TEXT,
  judul TEXT NOT NULL,
  pesan TEXT NOT NULL,
  dibaca BOOLEAN NOT NULL DEFAULT false,
  dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifikasi_pengguna ON public.notifikasi(pengguna_id, dibaca, dibuat_pada DESC);

-- 12. Pengaturan Sistem (ambang konfigurabel SRS)
CREATE TABLE IF NOT EXISTS public.pengaturan_sistem (
  kunci TEXT PRIMARY KEY,
  nilai TEXT NOT NULL,
  keterangan TEXT,
  diubah_pada TIMESTAMPTZ NOT NULL DEFAULT now(),
  diubah_oleh UUID REFERENCES auth.users(id)
);

INSERT INTO public.pengaturan_sistem (kunci, nilai, keterangan) VALUES
  ('ambang_segera_berakhir_hari', '180', 'Ambang hari untuk status Segera Berakhir (FR-STA-01)'),
  ('batas_rangkap_jabatan', '3', 'Batas maksimal PTN BLU aktif per orang sesuai BR-05 (dapat disesuaikan pemilik proses bisnis)'),
  ('ambang_sk_proses_hari', '60', 'Ambang hari pengingat SK berstatus Dalam Proses (FR-NTF-02)'),
  ('idle_timeout_menit', '30', 'Batas waktu tidak aktif sebelum sesi berakhir (FR-AUTH-03)')
ON CONFLICT (kunci) DO NOTHING;

-- Trigger pembaruan updated_at otomatis
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['pengguna', 'ptn_blu', 'orang', 'kursi_dewas', 'sk', 'penugasan']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at()', tbl, tbl);
  END LOOP;
END $$;
