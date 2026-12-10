-- DEWAS-HIHU v1.0 RLS, RBAC & Storage Security (NFR-SEC-01, NFR-SEC-02, Bagian 9)

-- Fungsi bantu untuk membaca peran & status aktif pengguna terautentikasi
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS public.peran_pengguna
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT peran
  FROM public.pengguna
  WHERE id = auth.uid() AND aktif = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_app_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pengguna
    WHERE id = auth.uid() AND aktif = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(VARIADIC allowed public.peran_pengguna[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(public.current_app_role() = ANY(allowed), false);
$$;

-- Aktifkan RLS di seluruh tabel
ALTER TABLE public.pengguna ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ptn_blu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riwayat_remunerasi_blu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kontrak_kinerja ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kursi_dewas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sk ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.penugasan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riwayat_penggantian ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dokumen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifikasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengaturan_sistem ENABLE ROW LEVEL SECURITY;

-- Catatan keamanan:
-- Penulisan data inti dilakukan lewat PostgreSQL RPC SECURITY DEFINER agar transaksi atomik & audit log selalu konsisten.
-- Namun kebijakan RLS tetap diterapkan per tabel sebagai pertahanan berlapis (defense-in-depth).

-- 1. pengguna
DROP POLICY IF EXISTS pengguna_select ON public.pengguna;
CREATE POLICY pengguna_select ON public.pengguna
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.has_any_role('admin_utama')
  );

-- Pengguna boleh update profil dasar sendiri? Tidak boleh ubah peran/aktif; kelola akun lewat Edge Function/RPC Admin Utama.
DROP POLICY IF EXISTS pengguna_update_self_password_flag ON public.pengguna;
CREATE POLICY pengguna_update_self_password_flag ON public.pengguna
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND peran = (SELECT p.peran FROM public.pengguna p WHERE p.id = auth.uid())
    AND aktif = (SELECT p.aktif FROM public.pengguna p WHERE p.id = auth.uid())
  );

-- 2. ptn_blu & riwayat_remunerasi_blu (semua user aktif baca; hanya admin_utama tulis)
DROP POLICY IF EXISTS ptn_blu_select ON public.ptn_blu;
CREATE POLICY ptn_blu_select ON public.ptn_blu
  FOR SELECT TO authenticated
  USING (public.is_active_app_user());

DROP POLICY IF EXISTS ptn_blu_write_admin ON public.ptn_blu;
CREATE POLICY ptn_blu_write_admin ON public.ptn_blu
  FOR ALL TO authenticated
  USING (public.has_any_role('admin_utama'))
  WITH CHECK (public.has_any_role('admin_utama'));

DROP POLICY IF EXISTS riwayat_remun_select ON public.riwayat_remunerasi_blu;
CREATE POLICY riwayat_remun_select ON public.riwayat_remunerasi_blu
  FOR SELECT TO authenticated
  USING (public.is_active_app_user());

-- 3. kontrak_kinerja, orang, kursi_dewas, sk, penugasan, riwayat_penggantian, dokumen
-- Semua pengguna aktif boleh baca; hanya admin_editor & admin_utama boleh tulis langsung (penugasan tidak boleh DELETE permanen)
DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['kontrak_kinerja', 'orang', 'kursi_dewas', 'sk', 'riwayat_penggantian', 'dokumen']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT TO authenticated USING (public.is_active_app_user())', tbl, tbl);

    EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_any_role(''admin_utama'', ''admin_editor''))', tbl, tbl);

    EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I', tbl, tbl);
    EXECUTE format('CREATE POLICY %I_update ON public.%I FOR UPDATE TO authenticated USING (public.has_any_role(''admin_utama'', ''admin_editor'')) WITH CHECK (public.has_any_role(''admin_utama'', ''admin_editor''))', tbl, tbl);
  END LOOP;
END $$;

-- penugasan: baca oleh semua user aktif, insert/update oleh admin_editor/admin_utama, tanpa DELETE (FR-DEW-08)
DROP POLICY IF EXISTS penugasan_select ON public.penugasan;
CREATE POLICY penugasan_select ON public.penugasan
  FOR SELECT TO authenticated
  USING (public.is_active_app_user());

DROP POLICY IF EXISTS penugasan_insert ON public.penugasan;
CREATE POLICY penugasan_insert ON public.penugasan
  FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('admin_utama', 'admin_editor'));

DROP POLICY IF EXISTS penugasan_update ON public.penugasan;
CREATE POLICY penugasan_update ON public.penugasan
  FOR UPDATE TO authenticated
  USING (public.has_any_role('admin_utama', 'admin_editor'))
  WITH CHECK (public.has_any_role('admin_utama', 'admin_editor'));

-- 4. audit_log: hanya admin_utama dan auditor boleh membaca; klien tidak pernah bisa INSERT/UPDATE/DELETE langsung (FR-AUD-01, FR-AUD-03)
DROP POLICY IF EXISTS audit_log_select ON public.audit_log;
CREATE POLICY audit_log_select ON public.audit_log
  FOR SELECT TO authenticated
  USING (public.has_any_role('admin_utama', 'auditor'));

-- 5. notifikasi: hanya melihat dan menandai baca milik sendiri
DROP POLICY IF EXISTS notifikasi_select_own ON public.notifikasi;
CREATE POLICY notifikasi_select_own ON public.notifikasi
  FOR SELECT TO authenticated
  USING (pengguna_id = auth.uid() AND public.is_active_app_user());

DROP POLICY IF EXISTS notifikasi_update_own ON public.notifikasi;
CREATE POLICY notifikasi_update_own ON public.notifikasi
  FOR UPDATE TO authenticated
  USING (pengguna_id = auth.uid() AND public.is_active_app_user())
  WITH CHECK (pengguna_id = auth.uid());

-- 6. pengaturan_sistem: semua user aktif baca, hanya admin_utama ubah
DROP POLICY IF EXISTS pengaturan_select ON public.pengaturan_sistem;
CREATE POLICY pengaturan_select ON public.pengaturan_sistem
  FOR SELECT TO authenticated
  USING (public.is_active_app_user());

DROP POLICY IF EXISTS pengaturan_write_admin ON public.pengaturan_sistem;
CREATE POLICY pengaturan_write_admin ON public.pengaturan_sistem
  FOR ALL TO authenticated
  USING (public.has_any_role('admin_utama'))
  WITH CHECK (public.has_any_role('admin_utama'));

-- 7. Supabase Storage bucket privat untuk dokumen SK dan Kontrak Kinerja (FR-DOC-01)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('dokumen-dewas', 'dokumen-dewas', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

DROP POLICY IF EXISTS storage_dokumen_select ON storage.objects;
CREATE POLICY storage_dokumen_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'dokumen-dewas' AND public.is_active_app_user());

DROP POLICY IF EXISTS storage_dokumen_insert ON storage.objects;
CREATE POLICY storage_dokumen_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'dokumen-dewas'
    AND public.has_any_role('admin_utama', 'admin_editor')
  );

DROP POLICY IF EXISTS storage_dokumen_update ON storage.objects;
CREATE POLICY storage_dokumen_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'dokumen-dewas'
    AND public.has_any_role('admin_utama', 'admin_editor')
  );
