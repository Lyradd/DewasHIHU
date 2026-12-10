import { isDemoMode, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { normalizePersonName } from '@/lib/businessRules';
import { demoDb } from '@/services/demoStore';
import type {
  AuditLogEntry,
  DashboardStats,
  NotifikasiItem,
  Orang,
  PenugasanView,
  PeranPengguna,
  PtnBlu,
  RiwayatPenggantian,
  SearchFilterParams,
  TipeKursi,
  TipePenggantian,
  UnsurDewas,
} from '@/types/database';

export interface SavePenugasanPayload {
  penugasanId?: number | null;
  expectedVersi?: number | null;
  bluId: number;
  unsur: UnsurDewas;
  jabatan: string;
  tipeKursi: TipeKursi;
  orangId?: number | null;
  orangBaruNama?: string | null;
  orangBaruGelarDepan?: string | null;
  orangBaruGelarBelakang?: string | null;
  orangBaruNip?: string | null;
  statusSk: 'proses' | 'terbit';
  nomorSk?: string | null;
  tanggalSk?: string | null;
  tanggalBerlaku?: string | null;
  skDokumenId?: string | null;
  skUrl?: string | null;
  periodeTahun?: string | null;
  mulai?: string | null;
  akhir?: string | null;
  catatan?: string | null;
}

export interface GantiPejabatPayload {
  penugasanLamaId: number;
  tipe: TipePenggantian;
  tanggal: string;
  orangBaruId?: number | null;
  orangBaruNama?: string | null;
  jabatanBaru?: string | null;
  nomorSk?: string | null;
  tanggalSk?: string | null;
  skUrl?: string | null;
  skDokumenId?: string | null;
  catatan?: string | null;
}

function requireClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Koneksi Supabase belum dikonfigurasi pada file .env.');
  }
  return supabase;
}

export async function fetchPtnBluList(): Promise<PtnBlu[]> {
  if (isDemoMode) return [...demoDb.ptnBlu].sort((a, b) => a.nama.localeCompare(b.nama));
  const client = requireClient();
  const { data, error } = await client
    .from('ptn_blu')
    .select('id, nama, singkatan, status_remunerasi, tanggal_berlaku_remunerasi, aktif')
    .order('nama', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as PtnBlu[];
}

export async function upsertPtnBlu(payload: {
  id?: number | null;
  nama: string;
  singkatan?: string | null;
  statusRemunerasi: 'Sudah' | 'Belum';
  tanggalBerlaku?: string | null;
  aktif: boolean;
  catatanRemunerasi?: string | null;
}): Promise<PtnBlu> {
  if (isDemoMode) {
    if (demoDb.currentUser?.peran !== 'admin_utama') {
      throw new Error('Hanya Admin Utama yang dapat mengelola master PTN BLU.');
    }
    if (payload.id) {
      const target = demoDb.ptnBlu.find((b) => b.id === payload.id);
      if (!target) throw new Error('PTN BLU tidak ditemukan.');
      target.nama = payload.nama;
      target.singkatan = payload.singkatan ?? null;
      target.status_remunerasi = payload.statusRemunerasi;
      target.tanggal_berlaku_remunerasi = payload.tanggalBerlaku ?? null;
      target.aktif = payload.aktif;
      demoDb.writeAudit('UBAH_PTN_BLU', 'ptn_blu', String(target.id), null, { ...target });
      return target;
    }
    const created: PtnBlu = {
      id: demoDb.genId(),
      nama: payload.nama,
      singkatan: payload.singkatan ?? null,
      status_remunerasi: payload.statusRemunerasi,
      tanggal_berlaku_remunerasi: payload.tanggalBerlaku ?? null,
      aktif: payload.aktif,
    };
    demoDb.ptnBlu.push(created);
    demoDb.writeAudit('TAMBAH_PTN_BLU', 'ptn_blu', String(created.id), null, { ...created });
    return created;
  }

  const client = requireClient();
  const { data, error } = await client.rpc('upsert_ptn_blu', {
    p_id: payload.id ?? null,
    p_nama: payload.nama,
    p_singkatan: payload.singkatan ?? null,
    p_status_remunerasi: payload.statusRemunerasi,
    p_tanggal_berlaku: payload.tanggalBerlaku ?? null,
    p_aktif: payload.aktif,
    p_catatan_remunerasi: payload.catatanRemunerasi ?? null,
  });
  if (error) throw new Error(error.message);
  return data as PtnBlu;
}

export async function upsertKontrakKinerja(payload: {
  bluId: number;
  tahun: number;
  dokumenId?: string | null;
  url?: string | null;
}): Promise<void> {
  if (isDemoMode) {
    demoDb.kontrakByBlu.set(payload.bluId, {
      tahun: payload.tahun,
      url: payload.url ?? null,
      dokumen_id: payload.dokumenId ?? null,
    });
    demoDb.writeAudit('UBAH_KONTRAK_KINERJA', 'kontrak_kinerja', String(payload.bluId), null, payload);
    return;
  }
  const client = requireClient();
  const { error } = await client.rpc('upsert_kontrak_kinerja', {
    p_blu_id: payload.bluId,
    p_tahun: payload.tahun,
    p_dokumen_id: payload.dokumenId ?? null,
    p_url: payload.url ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function searchPenugasan(
  params: SearchFilterParams,
): Promise<{ items: PenugasanView[]; total_count: number; ambang_hari: number }> {
  if (isDemoMode) return demoDb.search(params);
  const client = requireClient();
  const { data, error } = await client.rpc('search_penugasan', {
    p_search: params.search || null,
    p_blu_id: params.bluId,
    p_unsur: params.unsur || null,
    p_status_sk: params.statusSk || null,
    p_tahun_mulai: params.tahunMulai,
    p_tahun_akhir: params.tahunAkhir,
    p_status_masa: params.statusMasa || null,
    p_status_remunerasi: params.statusRemunerasi || null,
    p_tipe_kursi: params.tipeKursi || null,
    p_include_archived: params.includeArchived,
    p_sort_by: params.sortBy,
    p_sort_dir: params.sortDir,
    p_page: params.page,
    p_page_size: params.pageSize,
  });
  if (error) throw new Error(error.message);
  return data as { items: PenugasanView[]; total_count: number; ambang_hari: number };
}

export async function fetchAllPages<T>(
  loadPage: (page: number, pageSize: number) => Promise<{ items: T[]; total_count: number }>,
): Promise<T[]> {
  const pageSize = 200;
  const items: T[] = [];
  let totalCount = Number.POSITIVE_INFINITY;
  let page = 1;

  while (items.length < totalCount) {
    const result = await loadPage(page, pageSize);
    items.push(...result.items);
    totalCount = result.total_count;
    if (result.items.length === 0) break;
    page += 1;
  }

  return items;
}

export async function searchAllPenugasan(params: SearchFilterParams): Promise<PenugasanView[]> {
  return fetchAllPages((page, pageSize) =>
    searchPenugasan({ ...params, page, pageSize }),
  );
}

export async function fetchDashboardStats(): Promise<DashboardStats> {
  if (isDemoMode) return demoDb.stats();
  const client = requireClient();
  const { data, error } = await client.rpc('get_dashboard_stats');
  if (error) throw new Error(error.message);
  return data as DashboardStats;
}

export async function findSimilarOrang(nama: string): Promise<Orang[]> {
  if (nama.trim().length < 2) return [];
  if (isDemoMode) {
    const q = normalizePersonName(nama);
    if (!q) return [];
    return demoDb.orang.filter((o) => normalizePersonName(o.nama_lengkap).includes(q));
  }
  const client = requireClient();
  const { data, error } = await client.rpc('find_similar_orang', { p_nama: nama });
  if (error) throw new Error(error.message);
  return (data ?? []) as Orang[];
}

export async function savePenugasan(
  payload: SavePenugasanPayload,
): Promise<{ penugasan: unknown; warning: string | null }> {
  if (isDemoMode) return demoDb.savePenugasan(payload);
  const client = requireClient();
  const { data, error } = await client.rpc('save_penugasan', {
    p_penugasan_id: payload.penugasanId ?? null,
    p_expected_versi: payload.expectedVersi ?? null,
    p_blu_id: payload.bluId,
    p_unsur: payload.unsur,
    p_jabatan: payload.jabatan,
    p_tipe_kursi: payload.tipeKursi,
    p_orang_id: payload.orangId ?? null,
    p_orang_baru_nama: payload.orangBaruNama ?? null,
    p_orang_baru_gelar_depan: payload.orangBaruGelarDepan ?? null,
    p_orang_baru_gelar_belakang: payload.orangBaruGelarBelakang ?? null,
    p_orang_baru_nip: payload.orangBaruNip ?? null,
    p_status_sk: payload.statusSk,
    p_nomor_sk: payload.nomorSk ?? null,
    p_tanggal_sk: payload.tanggalSk ?? null,
    p_tanggal_berlaku: payload.tanggalBerlaku ?? null,
    p_sk_dokumen_id: payload.skDokumenId ?? null,
    p_sk_url: payload.skUrl ?? null,
    p_periode_tahun: payload.periodeTahun ?? null,
    p_mulai: payload.mulai ?? null,
    p_akhir: payload.akhir ?? null,
    p_catatan: payload.catatan ?? null,
  });
  if (error) throw new Error(error.message);
  return data as { penugasan: unknown; warning: string | null };
}

export async function gantiPejabat(payload: GantiPejabatPayload): Promise<void> {
  if (isDemoMode) {
    demoDb.gantiPejabat(payload);
    return;
  }
  const client = requireClient();
  const { error } = await client.rpc('ganti_pejabat', {
    p_penugasan_lama_id: payload.penugasanLamaId,
    p_tipe: payload.tipe,
    p_tanggal: payload.tanggal,
    p_orang_baru_id: payload.orangBaruId ?? null,
    p_orang_baru_nama: payload.orangBaruNama ?? null,
    p_jabatan_baru: payload.jabatanBaru ?? null,
    p_nomor_sk: payload.nomorSk ?? null,
    p_tanggal_sk: payload.tanggalSk ?? null,
    p_sk_url: payload.skUrl ?? null,
    p_sk_dokumen_id: payload.skDokumenId ?? null,
    p_catatan: payload.catatan ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function arsipPenugasan(id: number, alasan: string): Promise<void> {
  if (isDemoMode) {
    const target = demoDb.penugasan.find((p) => p.id === id);
    if (!target) throw new Error('Penugasan tidak ditemukan.');
    target.diarsipkan = true;
    target.aktif = false;
    target.alasan_arsip = alasan;
    demoDb.writeAudit('ARSIP_PENUGASAN', 'penugasan', String(id), null, { alasan });
    return;
  }
  const client = requireClient();
  const { error } = await client.rpc('arsip_penugasan', { p_id: id, p_alasan: alasan });
  if (error) throw new Error(error.message);
}

export async function pulihkanPenugasan(id: number): Promise<void> {
  if (isDemoMode) {
    if (demoDb.currentUser?.peran !== 'admin_utama') {
      throw new Error('Hanya Admin Utama yang dapat memulihkan data terarsip.');
    }
    const target = demoDb.penugasan.find((p) => p.id === id);
    if (!target) throw new Error('Penugasan tidak ditemukan.');
    target.diarsipkan = false;
    target.aktif = true;
    target.alasan_arsip = null;
    demoDb.writeAudit('PULIHKAN_PENUGASAN', 'penugasan', String(id), null, { dipulihkan: true });
    return;
  }
  const client = requireClient();
  const { error } = await client.rpc('pulihkan_penugasan', { p_id: id });
  if (error) throw new Error(error.message);
}

export async function fetchRiwayatKursi(kursiId: number): Promise<RiwayatPenggantian[]> {
  if (isDemoMode) return demoDb.riwayat.filter((r) => r.kursi_id === kursiId);
  const client = requireClient();
  const { data, error } = await client
    .from('riwayat_penggantian')
    .select(`
      id, kursi_id, penugasan_lama_id, penugasan_baru_id, tipe, tanggal, sk_id, catatan, dibuat_pada,
      sk:sk_id(nomor),
      lama:penugasan_lama_id(orang:orang_id(nama_lengkap)),
      baru:penugasan_baru_id(orang:orang_id(nama_lengkap))
    `)
    .eq('kursi_id', kursiId)
    .order('tanggal', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: row.id as number,
    kursi_id: row.kursi_id as number,
    penugasan_lama_id: row.penugasan_lama_id as number | null,
    penugasan_baru_id: row.penugasan_baru_id as number | null,
    tipe: row.tipe as TipePenggantian,
    tanggal: row.tanggal as string,
    sk_id: row.sk_id as number | null,
    catatan: row.catatan as string | null,
    dibuat_pada: row.dibuat_pada as string,
    nomor_sk: (row.sk as { nomor?: string } | null)?.nomor ?? null,
    orang_lama:
      (row.lama as { orang?: { nama_lengkap?: string } } | null)?.orang?.nama_lengkap ?? null,
    orang_baru:
      (row.baru as { orang?: { nama_lengkap?: string } } | null)?.orang?.nama_lengkap ?? null,
  }));
}

export async function uploadPdfDocument(
  file: File,
  folder: 'sk' | 'kontrak',
): Promise<{ dokumenId: string; path: string }> {
  if (file.type !== 'application/pdf') {
    throw new Error('Berkas wajib berformat PDF.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran berkas maksimal 10 MB.');
  }

  if (isDemoMode) {
    const id = `demo-doc-${demoDb.genId()}`;
    const blobUrl = URL.createObjectURL(file);
    demoDb.blobDocs.set(id, blobUrl);
    demoDb.writeAudit('UNGGAH_DOKUMEN', 'dokumen', id, null, { nama_berkas: file.name, ukuran: file.size });
    return { dokumenId: id, path: `${folder}/${file.name}` };
  }

  const client = requireClient();
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const checksum = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${folder}/${Date.now()}_${safeName}`;

  const { error: uploadErr } = await client.storage
    .from('dokumen-dewas')
    .upload(storagePath, file, { contentType: 'application/pdf', upsert: false });
  if (uploadErr) throw new Error(uploadErr.message);

  const { data: docRow, error: docErr } = await client
    .from('dokumen')
    .insert({
      nama_berkas: file.name,
      tipe: 'application/pdf',
      ukuran: file.size,
      checksum,
      versi: 1,
      path_penyimpanan: storagePath,
    })
    .select('id, path_penyimpanan')
    .single();
  if (docErr) throw new Error(docErr.message);

  await logAuditEvent('UNGGAH_DOKUMEN', 'dokumen', docRow.id as string, {
    nama_berkas: file.name,
    ukuran: file.size,
  });

  return { dokumenId: docRow.id as string, path: docRow.path_penyimpanan as string };
}

export async function getSignedDocumentUrl(dokumenId: string): Promise<string> {
  if (isDemoMode) {
    const u = demoDb.blobDocs.get(dokumenId);
    if (!u) throw new Error('Berkas demo tidak ditemukan.');
    return u;
  }
  const client = requireClient();
  const { data: doc, error: docErr } = await client
    .from('dokumen')
    .select('path_penyimpanan')
    .eq('id', dokumenId)
    .single();
  if (docErr || !doc) throw new Error('Metadata dokumen tidak ditemukan.');

  const { data, error } = await client.storage
    .from('dokumen-dewas')
    .createSignedUrl(doc.path_penyimpanan as string, 300);
  if (error || !data?.signedUrl) throw new Error('Gagal membuat tautan unduhan dokumen.');
  return data.signedUrl;
}

export async function fetchAuditLogs(params: {
  aksi?: string;
  objekTabel?: string;
  page: number;
  pageSize: number;
}): Promise<{ items: AuditLogEntry[]; total: number }> {
  if (isDemoMode) {
    if (!['admin_utama', 'auditor'].includes(demoDb.currentUser?.peran ?? '')) {
      throw new Error('Akses audit log ditolak.');
    }
    const filtered = demoDb.auditLogs.filter((l) => {
      if (params.aksi && l.aksi !== params.aksi) return false;
      if (params.objekTabel && l.objek_tabel !== params.objekTabel) return false;
      return true;
    });
    const start = (params.page - 1) * params.pageSize;
    return { items: filtered.slice(start, start + params.pageSize), total: filtered.length };
  }

  const client = requireClient();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;
  let query = client
    .from('audit_log')
    .select('*', { count: 'exact' })
    .order('waktu', { ascending: false })
    .range(from, to);

  if (params.aksi) query = query.eq('aksi', params.aksi);
  if (params.objekTabel) query = query.eq('objek_tabel', params.objekTabel);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { items: (data ?? []) as AuditLogEntry[], total: count ?? 0 };
}

export async function fetchNotifications(): Promise<NotifikasiItem[]> {
  if (isDemoMode) return [...demoDb.notifications];
  const client = requireClient();
  const { data, error } = await client
    .from('notifikasi')
    .select('*')
    .order('dibuat_pada', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as NotifikasiItem[];
}

export async function markNotificationRead(id: number): Promise<void> {
  if (isDemoMode) {
    const n = demoDb.notifications.find((item) => item.id === id);
    if (n) n.dibaca = true;
    return;
  }
  const client = requireClient();
  const { error } = await client.from('notifikasi').update({ dibaca: true }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function logAuditEvent(
  aksi: string,
  objekTabel: string,
  objekId?: string | null,
  sesudah?: Record<string, unknown> | null,
): Promise<void> {
  if (isDemoMode) {
    demoDb.writeAudit(aksi, objekTabel, objekId ?? null, null, sesudah ?? null);
    return;
  }
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.rpc('log_audit_event', {
    p_aksi: aksi,
    p_objek_tabel: objekTabel,
    p_objek_id: objekId ?? null,
    p_sesudah: sesudah ?? null,
  });
}

export async function invokeAdminUsers(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (isDemoMode) return demoDb.adminUsers(body);
  const client = requireClient();
  const { data, error } = await client.functions.invoke('admin-users', { body });
  if (error) throw new Error(error.message);
  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error(String((data as { error: string }).error));
  }
  return (data ?? {}) as Record<string, unknown>;
}

export async function updateOwnRoleLabelCheck(): Promise<PeranPengguna | null> {
  if (isDemoMode) return demoDb.currentUser?.peran ?? null;
  if (!isSupabaseConfigured || !supabase) return null;
  const { data } = await supabase.rpc('current_app_role');
  return (data as PeranPengguna | null) ?? null;
}
