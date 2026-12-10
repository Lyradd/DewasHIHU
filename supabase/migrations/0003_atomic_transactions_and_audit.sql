-- DEWAS-HIHU v1.0 Server-Side Atomic Transactions, Search, Stats & Audit Log

-- 1. Helper internal pencatatan audit log (tidak di-expose langsung ke anon/client write)
CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_aksi TEXT,
  p_objek_tabel TEXT,
  p_objek_id TEXT,
  p_sebelum JSONB DEFAULT NULL,
  p_sesudah JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role public.peran_pengguna;
  v_headers JSONB;
  v_ip INET;
  v_ua TEXT;
BEGIN
  SELECT peran INTO v_role FROM public.pengguna WHERE id = v_uid;

  BEGIN
    v_headers := coalesce(current_setting('request.headers', true)::jsonb, '{}'::jsonb);
    v_ip := nullif(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1), '')::inet;
    v_ua := v_headers->>'user-agent';
  EXCEPTION WHEN OTHERS THEN
    v_ip := NULL;
    v_ua := NULL;
  END;

  INSERT INTO public.audit_log (
    pengguna_id, peran, aksi, objek_tabel, objek_id, sebelum, sesudah, ip, user_agent
  ) VALUES (
    v_uid, v_role, p_aksi, p_objek_tabel, p_objek_id, p_sebelum, p_sesudah, v_ip, v_ua
  );
END;
$$;

-- Pencatatan event terotorisasi (login, logout, ekspor, unggah dokumen)
CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_aksi TEXT,
  p_objek_tabel TEXT,
  p_objek_id TEXT DEFAULT NULL,
  p_sesudah JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_app_user() THEN
    RAISE EXCEPTION 'Akses ditolak: pengguna tidak aktif.';
  END IF;

  IF p_aksi NOT IN ('MASUK', 'KELUAR', 'EKSPOR_EXCEL', 'EKSPOR_CSV', 'EKSPOR_JSON', 'EKSPOR_PDF', 'UNGGAH_DOKUMEN', 'GANTI_DOKUMEN') THEN
    RAISE EXCEPTION 'Jenis aksi audit tidak diizinkan melalui RPC ini.';
  END IF;

  PERFORM public.write_audit_log(p_aksi, p_objek_tabel, p_objek_id, NULL, p_sesudah);
END;
$$;

-- 2. Pencarian kemiripan nama orang (FR-DEW-02)
CREATE OR REPLACE FUNCTION public.find_similar_orang(p_nama TEXT)
RETURNS TABLE (
  id BIGINT,
  nama_lengkap TEXT,
  gelar_depan TEXT,
  gelar_belakang TEXT,
  nip TEXT,
  skor REAL
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm TEXT := public.normalize_person_name(p_nama);
BEGIN
  IF NOT public.is_active_app_user() THEN
    RAISE EXCEPTION 'Akses ditolak.';
  END IF;

  IF length(v_norm) < 2 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    o.id,
    o.nama_lengkap,
    o.gelar_depan,
    o.gelar_belakang,
    o.nip,
    similarity(o.nama_normalisasi, v_norm) AS skor
  FROM public.orang o
  WHERE o.nama_normalisasi % v_norm
     OR o.nama_normalisasi ILIKE '%' || v_norm || '%'
  ORDER BY similarity(o.nama_normalisasi, v_norm) DESC, o.nama_lengkap ASC
  LIMIT 10;
END;
$$;

-- 3. Kelola Master PTN BLU (Admin Utama saja, FR-BLU-01, FR-BLU-03, BR-06)
CREATE OR REPLACE FUNCTION public.upsert_ptn_blu(
  p_id BIGINT DEFAULT NULL,
  p_nama TEXT DEFAULT NULL,
  p_singkatan TEXT DEFAULT NULL,
  p_status_remunerasi TEXT DEFAULT 'Belum',
  p_tanggal_berlaku DATE DEFAULT CURRENT_DATE,
  p_aktif BOOLEAN DEFAULT true,
  p_catatan_remunerasi TEXT DEFAULT NULL
)
RETURNS public.ptn_blu
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.ptn_blu;
  v_after public.ptn_blu;
BEGIN
  IF NOT public.has_any_role('admin_utama') THEN
    RAISE EXCEPTION 'Hanya Admin Utama yang dapat mengelola master PTN BLU.';
  END IF;

  IF p_nama IS NULL OR length(trim(p_nama)) = 0 THEN
    RAISE EXCEPTION 'Nama PTN BLU wajib diisi.';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT * INTO v_before FROM public.ptn_blu WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'PTN BLU tidak ditemukan.';
    END IF;

    UPDATE public.ptn_blu
    SET nama = trim(p_nama),
        singkatan = nullif(trim(coalesce(p_singkatan, '')), ''),
        status_remunerasi = p_status_remunerasi,
        tanggal_berlaku_remunerasi = CASE
          WHEN status_remunerasi IS DISTINCT FROM p_status_remunerasi THEN coalesce(p_tanggal_berlaku, CURRENT_DATE)
          ELSE coalesce(p_tanggal_berlaku, tanggal_berlaku_remunerasi)
        END,
        aktif = coalesce(p_aktif, true)
    WHERE id = p_id
    RETURNING * INTO v_after;

    IF v_before.status_remunerasi IS DISTINCT FROM v_after.status_remunerasi THEN
      INSERT INTO public.riwayat_remunerasi_blu (blu_id, status_remunerasi, tanggal_berlaku, catatan, diubah_oleh)
      VALUES (v_after.id, v_after.status_remunerasi, coalesce(p_tanggal_berlaku, CURRENT_DATE), p_catatan_remunerasi, auth.uid());
    END IF;

    PERFORM public.write_audit_log('UBAH_PTN_BLU', 'ptn_blu', v_after.id::TEXT, to_jsonb(v_before), to_jsonb(v_after));
  ELSE
    INSERT INTO public.ptn_blu (nama, singkatan, status_remunerasi, tanggal_berlaku_remunerasi, aktif)
    VALUES (trim(p_nama), nullif(trim(coalesce(p_singkatan, '')), ''), p_status_remunerasi, p_tanggal_berlaku, coalesce(p_aktif, true))
    RETURNING * INTO v_after;

    INSERT INTO public.riwayat_remunerasi_blu (blu_id, status_remunerasi, tanggal_berlaku, catatan, diubah_oleh)
    VALUES (v_after.id, v_after.status_remunerasi, coalesce(p_tanggal_berlaku, CURRENT_DATE), coalesce(p_catatan_remunerasi, 'Inisialisasi master'), auth.uid());

    PERFORM public.write_audit_log('TAMBAH_PTN_BLU', 'ptn_blu', v_after.id::TEXT, NULL, to_jsonb(v_after));
  END IF;

  RETURN v_after;
END;
$$;

-- 4. Simpan / Perbarui Kontrak Kinerja PTN BLU (BR-04)
CREATE OR REPLACE FUNCTION public.upsert_kontrak_kinerja(
  p_blu_id BIGINT,
  p_tahun INTEGER,
  p_dokumen_id UUID DEFAULT NULL,
  p_url TEXT DEFAULT NULL
)
RETURNS public.kontrak_kinerja
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.kontrak_kinerja;
  v_after public.kontrak_kinerja;
BEGIN
  IF NOT public.has_any_role('admin_utama', 'admin_editor') THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengubah kontrak kinerja.';
  END IF;

  IF p_dokumen_id IS NULL AND nullif(trim(coalesce(p_url, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Kontrak kinerja harus memiliki berkas atau URL.';
  END IF;

  SELECT * INTO v_before FROM public.kontrak_kinerja WHERE blu_id = p_blu_id AND tahun = p_tahun;

  INSERT INTO public.kontrak_kinerja (blu_id, tahun, dokumen_id, url, diunggah_oleh)
  VALUES (p_blu_id, p_tahun, p_dokumen_id, nullif(trim(coalesce(p_url, '')), ''), auth.uid())
  ON CONFLICT (blu_id, tahun) DO UPDATE
  SET dokumen_id = coalesce(EXCLUDED.dokumen_id, kontrak_kinerja.dokumen_id),
      url = EXCLUDED.url,
      diunggah_oleh = auth.uid(),
      diunggah_pada = now()
  RETURNING * INTO v_after;

  PERFORM public.write_audit_log(
    CASE WHEN v_before.id IS NULL THEN 'TAMBAH_KONTRAK_KINERJA' ELSE 'UBAH_KONTRAK_KINERJA' END,
    'kontrak_kinerja',
    v_after.id::TEXT,
    CASE WHEN v_before.id IS NULL THEN NULL ELSE to_jsonb(v_before) END,
    to_jsonb(v_after)
  );

  RETURN v_after;
END;
$$;

-- 5. Transaksi Atomik Simpan Penugasan Baru / Edit Penugasan (FR-DEW-01..09, FR-HIS-05)
CREATE OR REPLACE FUNCTION public.save_penugasan(
  p_penugasan_id BIGINT DEFAULT NULL,
  p_expected_versi INTEGER DEFAULT NULL,
  p_blu_id BIGINT DEFAULT NULL,
  p_unsur public.unsur_dewas DEFAULT NULL,
  p_jabatan TEXT DEFAULT NULL,
  p_tipe_kursi public.tipe_kursi DEFAULT 'personal',
  p_orang_id BIGINT DEFAULT NULL,
  p_orang_baru_nama TEXT DEFAULT NULL,
  p_orang_baru_gelar_depan TEXT DEFAULT NULL,
  p_orang_baru_gelar_belakang TEXT DEFAULT NULL,
  p_orang_baru_nip TEXT DEFAULT NULL,
  p_status_sk public.status_sk DEFAULT 'proses',
  p_nomor_sk TEXT DEFAULT NULL,
  p_tanggal_sk DATE DEFAULT NULL,
  p_tanggal_berlaku DATE DEFAULT NULL,
  p_sk_dokumen_id UUID DEFAULT NULL,
  p_sk_url TEXT DEFAULT NULL,
  p_periode_tahun TEXT DEFAULT NULL,
  p_mulai DATE DEFAULT NULL,
  p_akhir DATE DEFAULT NULL,
  p_catatan TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.penugasan;
  v_after public.penugasan;
  v_kursi_id BIGINT;
  v_orang_id BIGINT := p_orang_id;
  v_sk_id BIGINT;
  v_old_orang_id BIGINT;
  v_new_penugasan public.penugasan;
  v_rangkap_count INTEGER;
  v_batas_rangkap INTEGER := 3;
  v_warning TEXT := NULL;
BEGIN
  IF NOT public.has_any_role('admin_utama', 'admin_editor') THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk menambah atau mengubah data Dewas.';
  END IF;

  IF p_akhir IS NOT NULL AND p_mulai IS NOT NULL AND p_akhir < p_mulai THEN
    RAISE EXCEPTION 'Tanggal akhir masa jabatan tidak boleh sebelum tanggal mulai.';
  END IF;

  -- Selesaikan entitas orang (pilih existing atau buat baru)
  IF v_orang_id IS NULL AND nullif(trim(coalesce(p_orang_baru_nama, '')), '') IS NOT NULL THEN
    INSERT INTO public.orang (nama_lengkap, gelar_depan, gelar_belakang, nip)
    VALUES (
      trim(p_orang_baru_nama),
      nullif(trim(coalesce(p_orang_baru_gelar_depan, '')), ''),
      nullif(trim(coalesce(p_orang_baru_gelar_belakang, '')), ''),
      nullif(trim(coalesce(p_orang_baru_nip, '')), '')
    )
    RETURNING id INTO v_orang_id;
  END IF;

  -- Cek batas rangkap jabatan (BR-05)
  IF v_orang_id IS NOT NULL THEN
    SELECT coalesce(nilai::INTEGER, 3) INTO v_batas_rangkap
    FROM public.pengaturan_sistem WHERE kunci = 'batas_rangkap_jabatan';

    SELECT count(DISTINCT k.blu_id) INTO v_rangkap_count
    FROM public.penugasan pn
    JOIN public.kursi_dewas k ON k.id = pn.kursi_id
    WHERE pn.orang_id = v_orang_id
      AND pn.aktif = true
      AND pn.diarsipkan = false
      AND (p_penugasan_id IS NULL OR pn.id <> p_penugasan_id)
      AND k.blu_id <> p_blu_id;

    IF v_rangkap_count + 1 > v_batas_rangkap THEN
      v_warning := format('Perhatian: orang ini aktif di %s PTN BLU (melebihi batas %s).', v_rangkap_count + 1, v_batas_rangkap);
    END IF;
  END IF;

  IF p_penugasan_id IS NULL THEN
    -- Buat kursi baru
    IF p_blu_id IS NULL OR p_unsur IS NULL OR nullif(trim(coalesce(p_jabatan, '')), '') IS NULL THEN
      RAISE EXCEPTION 'PTN BLU, unsur, dan jabatan Dewas wajib diisi.';
    END IF;

    INSERT INTO public.kursi_dewas (blu_id, unsur, jabatan, tipe)
    VALUES (p_blu_id, p_unsur, trim(p_jabatan), p_tipe_kursi)
    RETURNING id INTO v_kursi_id;

    -- Buat record SK
    INSERT INTO public.sk (nomor, tanggal_sk, tanggal_berlaku, status, dokumen_id, url)
    VALUES (
      nullif(trim(coalesce(p_nomor_sk, '')), ''),
      p_tanggal_sk,
      p_tanggal_berlaku,
      p_status_sk,
      p_sk_dokumen_id,
      nullif(trim(coalesce(p_sk_url, '')), '')
    )
    RETURNING id INTO v_sk_id;

    INSERT INTO public.penugasan (
      kursi_id, orang_id, sk_id, periode_tahun, mulai, akhir, aktif, catatan
    ) VALUES (
      v_kursi_id, v_orang_id, v_sk_id, nullif(trim(coalesce(p_periode_tahun, '')), ''),
      coalesce(p_mulai, p_tanggal_berlaku), p_akhir, true, nullif(trim(coalesce(p_catatan, '')), '')
    )
    RETURNING * INTO v_after;

    PERFORM public.write_audit_log('TAMBAH_PENUGASAN', 'penugasan', v_after.id::TEXT, NULL, to_jsonb(v_after));
    RETURN jsonb_build_object('penugasan', to_jsonb(v_after), 'warning', v_warning);
  ELSE
    -- Mode Edit: periksa optimistic locking (FR-DEW-07)
    SELECT * INTO v_before FROM public.penugasan WHERE id = p_penugasan_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data penugasan tidak ditemukan.';
    END IF;

    IF p_expected_versi IS NOT NULL AND v_before.versi <> p_expected_versi THEN
      RAISE EXCEPTION 'CONFLICT_VERSI: Data telah diubah oleh pengguna lain. Muat ulang data terbaru sebelum menyimpan.';
    END IF;

    v_kursi_id := v_before.kursi_id;
    v_old_orang_id := v_before.orang_id;

    -- Update kursi bila ada perubahan unsur/jabatan/tipe
    UPDATE public.kursi_dewas
    SET unsur = coalesce(p_unsur, unsur),
        jabatan = coalesce(nullif(trim(coalesce(p_jabatan, '')), ''), jabatan),
        tipe = coalesce(p_tipe_kursi, tipe)
    WHERE id = v_kursi_id;

    -- Update atau buat SK baru
    IF v_before.sk_id IS NOT NULL THEN
      UPDATE public.sk
      SET status = p_status_sk,
          nomor = nullif(trim(coalesce(p_nomor_sk, '')), ''),
          tanggal_sk = p_tanggal_sk,
          tanggal_berlaku = p_tanggal_berlaku,
          dokumen_id = coalesce(p_sk_dokumen_id, dokumen_id),
          url = nullif(trim(coalesce(p_sk_url, '')), '')
      WHERE id = v_before.sk_id
      RETURNING id INTO v_sk_id;
    ELSE
      INSERT INTO public.sk (nomor, tanggal_sk, tanggal_berlaku, status, dokumen_id, url)
      VALUES (
        nullif(trim(coalesce(p_nomor_sk, '')), ''),
        p_tanggal_sk,
        p_tanggal_berlaku,
        p_status_sk,
        p_sk_dokumen_id,
        nullif(trim(coalesce(p_sk_url, '')), '')
      )
      RETURNING id INTO v_sk_id;
    END IF;

    -- FR-HIS-05: Jika pemegang jabatan (orang_id) berubah lewat Edit pada penugasan aktif, tutup penugasan lama & buat baru + riwayat
    IF v_before.aktif = true AND v_old_orang_id IS NOT NULL AND v_orang_id IS NOT NULL AND v_old_orang_id <> v_orang_id THEN
      UPDATE public.penugasan
      SET aktif = false,
          akhir = coalesce(p_mulai, p_tanggal_berlaku, CURRENT_DATE),
          versi = versi + 1
      WHERE id = v_before.id;

      INSERT INTO public.penugasan (
        kursi_id, orang_id, sk_id, periode_tahun, mulai, akhir, aktif, catatan
      ) VALUES (
        v_kursi_id, v_orang_id, v_sk_id,
        coalesce(nullif(trim(coalesce(p_periode_tahun, '')), ''), v_before.periode_tahun),
        coalesce(p_mulai, p_tanggal_berlaku, CURRENT_DATE),
        p_akhir, true, nullif(trim(coalesce(p_catatan, '')), '')
      )
      RETURNING * INTO v_new_penugasan;

      INSERT INTO public.riwayat_penggantian (
        kursi_id, penugasan_lama_id, penugasan_baru_id, tipe, tanggal, sk_id, catatan, dibuat_oleh
      ) VALUES (
        v_kursi_id,
        v_before.id,
        v_new_penugasan.id,
        CASE WHEN p_tipe_kursi = 'ex_officio' THEN 'ex_officio_pemegang'::public.tipe_penggantian ELSE 'non_ex_officio_diganti'::public.tipe_penggantian END,
        coalesce(p_mulai, p_tanggal_berlaku, CURRENT_DATE),
        v_sk_id,
        coalesce(nullif(trim(coalesce(p_catatan, '')), ''), 'Penggantian melalui menu Edit'),
        auth.uid()
      );

      PERFORM public.write_audit_log('GANTI_PEJABAT_EDIT', 'penugasan', v_new_penugasan.id::TEXT, to_jsonb(v_before), to_jsonb(v_new_penugasan));
      RETURN jsonb_build_object('penugasan', to_jsonb(v_new_penugasan), 'warning', v_warning);
    END IF;

    -- Pembaruan biasa
    UPDATE public.penugasan
    SET orang_id = v_orang_id,
        sk_id = v_sk_id,
        periode_tahun = nullif(trim(coalesce(p_periode_tahun, '')), ''),
        mulai = p_mulai,
        akhir = p_akhir,
        catatan = nullif(trim(coalesce(p_catatan, '')), ''),
        versi = versi + 1
    WHERE id = p_penugasan_id
    RETURNING * INTO v_after;

    PERFORM public.write_audit_log('UBAH_PENUGASAN', 'penugasan', v_after.id::TEXT, to_jsonb(v_before), to_jsonb(v_after));
    RETURN jsonb_build_object('penugasan', to_jsonb(v_after), 'warning', v_warning);
  END IF;
END;
$$;

-- 6. Transaksi Atomik Ganti Pejabat / Riwayat Penggantian (FR-HIS-01..04, BR-03)
CREATE OR REPLACE FUNCTION public.ganti_pejabat(
  p_penugasan_lama_id BIGINT,
  p_tipe public.tipe_penggantian,
  p_tanggal DATE,
  p_orang_baru_id BIGINT DEFAULT NULL,
  p_orang_baru_nama TEXT DEFAULT NULL,
  p_jabatan_baru TEXT DEFAULT NULL,
  p_nomor_sk TEXT DEFAULT NULL,
  p_tanggal_sk DATE DEFAULT NULL,
  p_sk_url TEXT DEFAULT NULL,
  p_sk_dokumen_id UUID DEFAULT NULL,
  p_catatan TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old public.penugasan;
  v_kursi public.kursi_dewas;
  v_orang_id BIGINT := p_orang_baru_id;
  v_sk_id BIGINT;
  v_new public.penugasan;
  v_riwayat public.riwayat_penggantian;
BEGIN
  IF NOT public.has_any_role('admin_utama', 'admin_editor') THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengganti pejabat.';
  END IF;

  SELECT * INTO v_old FROM public.penugasan WHERE id = p_penugasan_lama_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Penugasan sebelumnya tidak ditemukan.';
  END IF;

  SELECT * INTO v_kursi FROM public.kursi_dewas WHERE id = v_old.kursi_id FOR UPDATE;

  IF p_tipe <> 'pemberhentian' THEN
    IF v_orang_id IS NULL AND nullif(trim(coalesce(p_orang_baru_nama, '')), '') IS NOT NULL THEN
      INSERT INTO public.orang (nama_lengkap) VALUES (trim(p_orang_baru_nama)) RETURNING id INTO v_orang_id;
    END IF;
  END IF;

  -- Tutup penugasan lama (FR-HIS-02)
  UPDATE public.penugasan
  SET aktif = false,
      akhir = coalesce(p_tanggal, CURRENT_DATE),
      versi = versi + 1
  WHERE id = v_old.id;

  -- Ubah jabatan/tipe kursi jika tipe penggantian mengubah jabatan
  IF p_tipe = 'ex_officio_jabatan' AND nullif(trim(coalesce(p_jabatan_baru, '')), '') IS NOT NULL THEN
    UPDATE public.kursi_dewas SET tipe = 'ex_officio', jabatan = trim(p_jabatan_baru) WHERE id = v_kursi.id;
  ELSIF p_tipe = 'non_ex_officio_diganti' AND nullif(trim(coalesce(p_jabatan_baru, '')), '') IS NOT NULL THEN
    UPDATE public.kursi_dewas SET jabatan = trim(p_jabatan_baru) WHERE id = v_kursi.id;
  END IF;

  -- BR-03: Penugasan Ex Officio mengikuti SK sebelumnya kecuali ada SK baru
  IF nullif(trim(coalesce(p_nomor_sk, '')), '') IS NOT NULL AND p_tanggal_sk IS NOT NULL THEN
    INSERT INTO public.sk (nomor, tanggal_sk, tanggal_berlaku, status, dokumen_id, url)
    VALUES (trim(p_nomor_sk), p_tanggal_sk, coalesce(p_tanggal, p_tanggal_sk), 'terbit', p_sk_dokumen_id, nullif(trim(coalesce(p_sk_url, '')), ''))
    RETURNING id INTO v_sk_id;
  ELSIF nullif(trim(coalesce(p_sk_url, '')), '') IS NOT NULL OR p_sk_dokumen_id IS NOT NULL THEN
    INSERT INTO public.sk (nomor, tanggal_sk, tanggal_berlaku, status, dokumen_id, url)
    VALUES (nullif(trim(coalesce(p_nomor_sk, '')), ''), p_tanggal_sk, p_tanggal, 'proses', p_sk_dokumen_id, nullif(trim(coalesce(p_sk_url, '')), ''))
    RETURNING id INTO v_sk_id;
  ELSE
    v_sk_id := v_old.sk_id;
  END IF;

  IF p_tipe <> 'pemberhentian' THEN
    INSERT INTO public.penugasan (
      kursi_id, orang_id, sk_id, periode_tahun, mulai, akhir, aktif, catatan
    ) VALUES (
      v_old.kursi_id, v_orang_id, v_sk_id, v_old.periode_tahun,
      coalesce(p_tanggal, CURRENT_DATE),
      CASE WHEN p_tipe = 'perpanjangan' THEN NULL ELSE v_old.akhir END,
      true, nullif(trim(coalesce(p_catatan, '')), '')
    )
    RETURNING * INTO v_new;
  END IF;

  INSERT INTO public.riwayat_penggantian (
    kursi_id, penugasan_lama_id, penugasan_baru_id, tipe, tanggal, sk_id, catatan, dibuat_oleh
  ) VALUES (
    v_old.kursi_id, v_old.id, v_new.id, p_tipe, coalesce(p_tanggal, CURRENT_DATE),
    v_sk_id, nullif(trim(coalesce(p_catatan, '')), ''), auth.uid()
  )
  RETURNING * INTO v_riwayat;

  PERFORM public.write_audit_log(
    'GANTI_PEJABAT',
    'riwayat_penggantian',
    v_riwayat.id::TEXT,
    to_jsonb(v_old),
    jsonb_build_object('penugasan_baru', to_jsonb(v_new), 'riwayat', to_jsonb(v_riwayat))
  );

  RETURN jsonb_build_object('riwayat', to_jsonb(v_riwayat), 'penugasan_baru', to_jsonb(v_new));
END;
$$;

-- 7. Arsip & Pulihkan Penugasan (FR-DEW-08, BR-06)
CREATE OR REPLACE FUNCTION public.arsip_penugasan(p_id BIGINT, p_alasan TEXT)
RETURNS public.penugasan
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.penugasan;
  v_after public.penugasan;
BEGIN
  IF NOT public.has_any_role('admin_utama', 'admin_editor') THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak untuk mengarsipkan penugasan.';
  END IF;

  IF nullif(trim(coalesce(p_alasan, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Alasan pengarsipan wajib diisi.';
  END IF;

  SELECT * INTO v_before FROM public.penugasan WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Penugasan tidak ditemukan.'; END IF;

  UPDATE public.penugasan
  SET diarsipkan = true,
      aktif = false,
      alasan_arsip = trim(p_alasan),
      diarsipkan_pada = now(),
      diarsipkan_oleh = auth.uid(),
      versi = versi + 1
  WHERE id = p_id
  RETURNING * INTO v_after;

  PERFORM public.write_audit_log('ARSIP_PENUGASAN', 'penugasan', p_id::TEXT, to_jsonb(v_before), to_jsonb(v_after));
  RETURN v_after;
END;
$$;

CREATE OR REPLACE FUNCTION public.pulihkan_penugasan(p_id BIGINT)
RETURNS public.penugasan
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.penugasan;
  v_after public.penugasan;
BEGIN
  IF NOT public.has_any_role('admin_utama') THEN
    RAISE EXCEPTION 'Hanya Admin Utama yang dapat memulihkan penugasan terarsip (BR-06).';
  END IF;

  SELECT * INTO v_before FROM public.penugasan WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Penugasan tidak ditemukan.'; END IF;

  UPDATE public.penugasan
  SET diarsipkan = false,
      aktif = true,
      alasan_arsip = NULL,
      diarsipkan_pada = NULL,
      diarsipkan_oleh = NULL,
      versi = versi + 1
  WHERE id = p_id
  RETURNING * INTO v_after;

  PERFORM public.write_audit_log('PULIHKAN_PENUGASAN', 'penugasan', p_id::TEXT, to_jsonb(v_before), to_jsonb(v_after));
  RETURN v_after;
END;
$$;

-- 8. Pencarian, Filter & Paginasi Sisi Server (FR-SRC-01..03, Bagian 7.2)
CREATE OR REPLACE FUNCTION public.search_penugasan(
  p_search TEXT DEFAULT NULL,
  p_blu_id BIGINT DEFAULT NULL,
  p_unsur public.unsur_dewas DEFAULT NULL,
  p_status_sk public.status_sk DEFAULT NULL,
  p_tahun_mulai INTEGER DEFAULT NULL,
  p_tahun_akhir INTEGER DEFAULT NULL,
  p_status_masa TEXT DEFAULT NULL, -- 'active' | 'soon' | 'expired' | 'unknown'
  p_status_remunerasi TEXT DEFAULT NULL, -- 'Sudah' | 'Belum'
  p_tipe_kursi public.tipe_kursi DEFAULT NULL,
  p_include_archived BOOLEAN DEFAULT false,
  p_sort_by TEXT DEFAULT 'nama_blu',
  p_sort_dir TEXT DEFAULT 'asc',
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ambang INTEGER := 180;
  v_offset INTEGER := GREATEST(0, (coalesce(p_page, 1) - 1) * LEAST(200, GREATEST(1, coalesce(p_page_size, 25))));
  v_limit INTEGER := LEAST(200, GREATEST(1, coalesce(p_page_size, 25)));
  v_norm_search TEXT := public.normalize_person_name(p_search);
  v_items JSONB;
  v_total BIGINT;
BEGIN
  IF NOT public.is_active_app_user() THEN
    RAISE EXCEPTION 'Akses ditolak.';
  END IF;

  SELECT coalesce(nilai::INTEGER, 180) INTO v_ambang
  FROM public.pengaturan_sistem WHERE kunci = 'ambang_segera_berakhir_hari';

  WITH base AS (
    SELECT
      pn.id,
      pn.kursi_id,
      pn.orang_id,
      pn.sk_id,
      pn.periode_tahun,
      pn.mulai,
      pn.akhir,
      pn.aktif,
      pn.catatan,
      pn.versi,
      pn.diarsipkan,
      pn.alasan_arsip,
      b.id AS blu_id,
      b.nama AS nama_blu,
      b.singkatan AS singkatan_blu,
      b.status_remunerasi,
      k.unsur::TEXT AS unsur,
      k.jabatan,
      k.tipe::TEXT AS tipe_kursi,
      o.nama_lengkap AS nama_orang,
      o.gelar_depan,
      o.gelar_belakang,
      o.nip,
      s.nomor AS nomor_sk,
      s.tanggal_sk,
      s.tanggal_berlaku AS tanggal_berlaku_sk,
      s.status::TEXT AS status_sk,
      s.url AS link_sk,
      s.dokumen_id AS sk_dokumen_id,
      kk.url AS link_kontrak_kinerja,
      kk.dokumen_id AS kontrak_dokumen_id,
      CASE
        WHEN pn.akhir IS NULL THEN 'unknown'
        WHEN pn.akhir < CURRENT_DATE THEN 'expired'
        WHEN (pn.akhir - CURRENT_DATE) <= v_ambang THEN 'soon'
        ELSE 'active'
      END AS status_masa_jabatan,
      CASE
        WHEN pn.akhir IS NULL THEN NULL
        ELSE (pn.akhir - CURRENT_DATE)
      END AS sisa_hari
    FROM public.penugasan pn
    JOIN public.kursi_dewas k ON k.id = pn.kursi_id
    JOIN public.ptn_blu b ON b.id = k.blu_id
    LEFT JOIN public.orang o ON o.id = pn.orang_id
    LEFT JOIN public.sk s ON s.id = pn.sk_id
    LEFT JOIN LATERAL (
      SELECT url, dokumen_id FROM public.kontrak_kinerja
      WHERE blu_id = b.id ORDER BY tahun DESC LIMIT 1
    ) kk ON true
    WHERE (p_include_archived = true OR pn.diarsipkan = false)
      AND pn.aktif = true
      AND (p_blu_id IS NULL OR b.id = p_blu_id)
      AND (p_unsur IS NULL OR k.unsur = p_unsur)
      AND (p_status_sk IS NULL OR s.status = p_status_sk)
      AND (p_tahun_mulai IS NULL OR EXTRACT(YEAR FROM pn.mulai)::INTEGER = p_tahun_mulai)
      AND (p_tahun_akhir IS NULL OR EXTRACT(YEAR FROM pn.akhir)::INTEGER = p_tahun_akhir)
      AND (p_status_remunerasi IS NULL OR b.status_remunerasi = p_status_remunerasi)
      AND (p_tipe_kursi IS NULL OR k.tipe = p_tipe_kursi)
      AND (
        nullif(trim(coalesce(p_search, '')), '') IS NULL
        OR b.nama ILIKE '%' || trim(p_search) || '%'
        OR coalesce(b.singkatan, '') ILIKE '%' || trim(p_search) || '%'
        OR k.jabatan ILIKE '%' || trim(p_search) || '%'
        OR coalesce(s.nomor, '') ILIKE '%' || trim(p_search) || '%'
        OR coalesce(o.nama_lengkap, '') ILIKE '%' || trim(p_search) || '%'
        OR (length(v_norm_search) >= 2 AND coalesce(o.nama_normalisasi, '') ILIKE '%' || v_norm_search || '%')
      )
  ),
  filtered AS (
    SELECT * FROM base
    WHERE p_status_masa IS NULL OR status_masa_jabatan = p_status_masa
  )
  SELECT
    (SELECT count(*) FROM filtered),
    coalesce((
      SELECT jsonb_agg(t)
      FROM (
        SELECT * FROM filtered
        ORDER BY
          CASE WHEN p_sort_by = 'nama_blu' AND p_sort_dir = 'asc' THEN nama_blu END ASC,
          CASE WHEN p_sort_by = 'nama_blu' AND p_sort_dir = 'desc' THEN nama_blu END DESC,
          CASE WHEN p_sort_by = 'nama_orang' AND p_sort_dir = 'asc' THEN coalesce(nama_orang, '') END ASC,
          CASE WHEN p_sort_by = 'nama_orang' AND p_sort_dir = 'desc' THEN coalesce(nama_orang, '') END DESC,
          CASE WHEN p_sort_by = 'akhir' AND p_sort_dir = 'asc' THEN akhir END ASC NULLS LAST,
          CASE WHEN p_sort_by = 'akhir' AND p_sort_dir = 'desc' THEN akhir END DESC NULLS LAST,
          id ASC
        LIMIT v_limit OFFSET v_offset
      ) t
    ), '[]'::jsonb)
  INTO v_total, v_items;

  RETURN jsonb_build_object('items', v_items, 'total_count', v_total, 'ambang_hari', v_ambang);
END;
$$;

-- 9. Statistik Dasbor Teragregasi di Database (FR-STA-01..05)
CREATE OR REPLACE FUNCTION public.get_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ambang INTEGER := 180;
  v_summary JSONB;
  v_unsur JSONB;
  v_end_years JSONB;
  v_people JSONB;
  v_kursi_kosong JSONB;
BEGIN
  IF NOT public.is_active_app_user() THEN
    RAISE EXCEPTION 'Akses ditolak.';
  END IF;

  SELECT coalesce(nilai::INTEGER, 180) INTO v_ambang
  FROM public.pengaturan_sistem WHERE kunci = 'ambang_segera_berakhir_hari';

  WITH active_rows AS (
    SELECT
      pn.id, pn.kursi_id, pn.orang_id, pn.akhir,
      k.blu_id, k.unsur::TEXT AS unsur, k.tipe::TEXT AS tipe_kursi,
      s.status::TEXT AS status_sk, s.url AS sk_url, s.dokumen_id AS sk_dokumen_id
    FROM public.penugasan pn
    JOIN public.kursi_dewas k ON k.id = pn.kursi_id
    LEFT JOIN public.sk s ON s.id = pn.sk_id
    WHERE pn.aktif = true AND pn.diarsipkan = false
  ),
  blu_kontrak AS (
    SELECT count(DISTINCT b.id) AS total_blu,
           count(DISTINCT kk.blu_id) AS blu_dengan_kontrak
    FROM public.ptn_blu b
    LEFT JOIN public.kontrak_kinerja kk ON kk.blu_id = b.id
    WHERE b.aktif = true
  )
  SELECT jsonb_build_object(
    'total_penugasan', (SELECT count(*) FROM active_rows),
    'total_blu_terisi', (SELECT count(DISTINCT blu_id) FROM active_rows),
    'total_blu_master', (SELECT total_blu FROM blu_kontrak),
    'blu_dengan_kontrak', (SELECT blu_dengan_kontrak FROM blu_kontrak),
    'sk_terbit', (SELECT count(*) FROM active_rows WHERE status_sk = 'terbit'),
    'sk_proses', (SELECT count(*) FROM active_rows WHERE status_sk = 'proses'),
    'dengan_dokumen_sk', (SELECT count(*) FROM active_rows WHERE sk_dokumen_id IS NOT NULL OR nullif(trim(coalesce(sk_url, '')), '') IS NOT NULL),
    'ex_officio_count', (SELECT count(*) FROM active_rows WHERE tipe_kursi = 'ex_officio'),
    'personal_count', (SELECT count(*) FROM active_rows WHERE tipe_kursi = 'personal'),
    'status_aktif', (SELECT count(*) FROM active_rows WHERE akhir IS NOT NULL AND (akhir - CURRENT_DATE) > v_ambang),
    'status_segera_berakhir', (SELECT count(*) FROM active_rows WHERE akhir IS NOT NULL AND akhir >= CURRENT_DATE AND (akhir - CURRENT_DATE) <= v_ambang),
    'status_berakhir', (SELECT count(*) FROM active_rows WHERE akhir IS NOT NULL AND akhir < CURRENT_DATE),
    'status_tanpa_tanggal', (SELECT count(*) FROM active_rows WHERE akhir IS NULL),
    'ambang_hari', v_ambang
  ) INTO v_summary;

  SELECT coalesce(jsonb_agg(u), '[]'::jsonb) INTO v_unsur
  FROM (
    SELECT
      k.unsur::TEXT AS unsur,
      count(*) AS total,
      count(*) FILTER (WHERE s.status = 'proses') AS sk_proses,
      count(*) FILTER (WHERE k.tipe = 'ex_officio') AS ex_officio
    FROM public.penugasan pn
    JOIN public.kursi_dewas k ON k.id = pn.kursi_id
    LEFT JOIN public.sk s ON s.id = pn.sk_id
    WHERE pn.aktif = true AND pn.diarsipkan = false
    GROUP BY k.unsur
    ORDER BY total DESC
  ) u;

  SELECT coalesce(jsonb_agg(y), '[]'::jsonb) INTO v_end_years
  FROM (
    SELECT
      coalesce(EXTRACT(YEAR FROM pn.akhir)::TEXT, 'Tidak Ada') AS tahun,
      count(*) AS jumlah
    FROM public.penugasan pn
    WHERE pn.aktif = true AND pn.diarsipkan = false
    GROUP BY 1
    ORDER BY 1 ASC
  ) y;

  SELECT coalesce(jsonb_agg(p), '[]'::jsonb) INTO v_people
  FROM (
    SELECT
      o.id AS orang_id,
      concat_ws(' ', o.gelar_depan, o.nama_lengkap, o.gelar_belakang) AS nama,
      count(DISTINCT k.blu_id) AS jumlah_blu,
      jsonb_agg(DISTINCT jsonb_build_object('blu_id', b.id, 'nama_blu', b.nama, 'unsur', k.unsur::TEXT)) AS daftar_blu
    FROM public.penugasan pn
    JOIN public.orang o ON o.id = pn.orang_id
    JOIN public.kursi_dewas k ON k.id = pn.kursi_id
    JOIN public.ptn_blu b ON b.id = k.blu_id
    WHERE pn.aktif = true AND pn.diarsipkan = false
    GROUP BY o.id, o.gelar_depan, o.nama_lengkap, o.gelar_belakang
    ORDER BY jumlah_blu DESC, nama ASC
  ) p;

  SELECT coalesce(jsonb_agg(ks), '[]'::jsonb) INTO v_kursi_kosong
  FROM (
    SELECT k.id AS kursi_id, b.nama AS nama_blu, k.unsur::TEXT AS unsur, k.jabatan, k.tipe::TEXT AS tipe
    FROM public.kursi_dewas k
    JOIN public.ptn_blu b ON b.id = k.blu_id
    LEFT JOIN public.penugasan pn ON pn.kursi_id = k.id AND pn.aktif = true AND pn.diarsipkan = false AND pn.orang_id IS NOT NULL
    WHERE k.aktif = true AND pn.id IS NULL
    ORDER BY b.nama ASC, k.urutan ASC
  ) ks;

  RETURN jsonb_build_object(
    'summary', v_summary,
    'unsur_breakdown', v_unsur,
    'end_years', v_end_years,
    'people', v_people,
    'kursi_kosong', v_kursi_kosong
  );
END;
$$;

-- 10. Generator Notifikasi Masa Jabatan (FR-NTF-01, FR-NTF-02)
CREATE OR REPLACE FUNCTION public.generate_term_notifications()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inserted INTEGER := 0;
  v_row RECORD;
  v_user RECORD;
  v_milestone INTEGER;
  v_sk_threshold INTEGER := 60;
BEGIN
  SELECT coalesce(nilai::INTEGER, 60) INTO v_sk_threshold
  FROM public.pengaturan_sistem WHERE kunci = 'ambang_sk_proses_hari';

  FOR v_row IN
    SELECT
      pn.id AS penugasan_id,
      b.nama AS nama_blu,
      k.jabatan,
      coalesce(o.nama_lengkap, 'Ex Officio / Belum Terisi') AS nama_pejabat,
      pn.akhir,
      (pn.akhir - CURRENT_DATE) AS sisa_hari
    FROM public.penugasan pn
    JOIN public.kursi_dewas k ON k.id = pn.kursi_id
    JOIN public.ptn_blu b ON b.id = k.blu_id
    LEFT JOIN public.orang o ON o.id = pn.orang_id
    WHERE pn.aktif = true AND pn.diarsipkan = false AND pn.akhir IS NOT NULL
      AND (pn.akhir - CURRENT_DATE) IN (180, 90, 30)
  LOOP
    v_milestone := v_row.sisa_hari;
    FOR v_user IN
      SELECT id FROM public.pengguna WHERE aktif = true
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.notifikasi
        WHERE pengguna_id = v_user.id
          AND jenis = format('MASA_JABATAN_%s', v_milestone)
          AND objek_id = v_row.penugasan_id::TEXT
          AND dibuat_pada::DATE = CURRENT_DATE
      ) THEN
        INSERT INTO public.notifikasi (pengguna_id, jenis, objek_id, judul, pesan)
        VALUES (
          v_user.id,
          format('MASA_JABATAN_%s', v_milestone),
          v_row.penugasan_id::TEXT,
          format('Masa Jabatan Berakhir dalam %s Hari', v_milestone),
          format('%s (%s - %s) berakhir pada %s.', v_row.nama_pejabat, v_row.jabatan, v_row.nama_blu, to_char(v_row.akhir, 'DD Mon YYYY'))
        );
        v_inserted := v_inserted + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_inserted;
END;
$$;
