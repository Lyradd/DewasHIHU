import {
  computeTermStatus,
  formatFullPersonName,
  normalizePersonName,
} from '@/lib/businessRules';
import type {
  AuditLogEntry,
  DashboardStats,
  NotifikasiItem,
  Orang,
  PenugasanView,
  PenggunaProfile,
  PeranPengguna,
  PtnBlu,
  RiwayatPenggantian,
  SearchFilterParams,
  TipeKursi,
  UnsurDewas,
} from '@/types/database';
import type { GantiPejabatPayload, SavePenugasanPayload } from '@/services/dataService';

const PTN_BLU_SEED: Array<[string, 'Sudah' | 'Belum']> = [
  ['Institut Seni Indonesia Padangpanjang', 'Belum'],
  ['Institut Seni Indonesia Surakarta', 'Belum'],
  ['Politeknik Elektronika Negeri Surabaya', 'Belum'],
  ['Politeknik Manufaktur Negeri Bandung', 'Sudah'],
  ['Politeknik Negeri Bali', 'Belum'],
  ['Politeknik Negeri Bandung', 'Belum'],
  ['Politeknik Negeri Batam', 'Belum'],
  ['Politeknik Negeri Jakarta', 'Belum'],
  ['Politeknik Negeri Jember', 'Belum'],
  ['Politeknik Negeri Lampung', 'Belum'],
  ['Politeknik Negeri Malang', 'Sudah'],
  ['Politeknik Negeri Medan', 'Belum'],
  ['Politeknik Negeri Padang', 'Belum'],
  ['Politeknik Negeri Pontianak', 'Belum'],
  ['Politeknik Negeri Semarang', 'Belum'],
  ['Politeknik Negeri Sriwijaya', 'Belum'],
  ['Politeknik Negeri Ujung Pandang', 'Belum'],
  ['Politeknik Perkapalan Negeri Surabaya', 'Belum'],
  ['Universitas Bangka Belitung', 'Belum'],
  ['Universitas Bengkulu', 'Sudah'],
  ['Universitas Cenderawasih', 'Belum'],
  ['Universitas Halu Oleo', 'Sudah'],
  ['Universitas Jambi', 'Sudah'],
  ['Universitas Jember', 'Sudah'],
  ['Universitas Jenderal Soedirman', 'Sudah'],
  ['Universitas Khairun', 'Belum'],
  ['Universitas Lambung Mangkurat', 'Belum'],
  ['Universitas Lampung', 'Sudah'],
  ['Universitas Malikussaleh', 'Belum'],
  ['Universitas Mataram', 'Sudah'],
  ['Universitas Mulawarman', 'Sudah'],
  ['Universitas Musamus', 'Belum'],
  ['Universitas Negeri Gorontalo', 'Sudah'],
  ['Universitas Negeri Makassar', 'Sudah'],
  ['Universitas Negeri Manado', 'Belum'],
  ['Universitas Negeri Medan', 'Sudah'],
  ['Universitas Nusa Cendana', 'Sudah'],
  ['Universitas Palangka Raya', 'Belum'],
  ['Universitas Pattimura', 'Sudah'],
  ['Universitas Pembangunan Nasional "Veteran" Jakarta', 'Sudah'],
  ['Universitas Pembangunan Nasional "Veteran" Jawa Timur', 'Sudah'],
  ['Universitas Pembangunan Nasional "Veteran" Yogyakarta', 'Belum'],
  ['Universitas Pendidikan Ganesha', 'Sudah'],
  ['Universitas Riau', 'Sudah'],
  ['Universitas Sam Ratulangi', 'Sudah'],
  ['Universitas Siliwangi', 'Belum'],
  ['Universitas Singaperbangsa Karawang', 'Belum'],
  ['Universitas Sultan Ageng Tirtayasa', 'Sudah'],
  ['Universitas Tadulako', 'Sudah'],
  ['Universitas Tanjungpura', 'Sudah'],
  ['Universitas Tidar', 'Belum'],
  ['Universitas Trunojoyo Madura', 'Belum'],
  ['Universitas Udayana', 'Sudah'],
];

export const DEMO_USERS: PenggunaProfile[] = [
  {
    id: 'demo-admin-utama',
    username: 'admin_utama',
    email: 'admin.utama@kemdiktisaintek.go.id',
    peran: 'admin_utama',
    aktif: true,
    login_terakhir: new Date().toISOString(),
    wajib_ganti_sandi: false,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'demo-admin-editor',
    username: 'staf_editor',
    email: 'editor@kemdiktisaintek.go.id',
    peran: 'admin_editor',
    aktif: true,
    login_terakhir: '2026-12-08T09:15:00Z',
    wajib_ganti_sandi: false,
    created_at: '2026-01-02T00:00:00Z',
  },
  {
    id: 'demo-admin-viewer',
    username: 'pimpinan_viewer',
    email: 'viewer@kemdiktisaintek.go.id',
    peran: 'admin_viewer',
    aktif: true,
    login_terakhir: '2026-12-07T14:20:00Z',
    wajib_ganti_sandi: false,
    created_at: '2026-01-03T00:00:00Z',
  },
  {
    id: 'demo-auditor',
    username: 'inspektorat_auditor',
    email: 'auditor@kemdiktisaintek.go.id',
    peran: 'auditor',
    aktif: true,
    login_terakhir: null,
    wajib_ganti_sandi: false,
    created_at: '2026-01-04T00:00:00Z',
  },
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface InternalPenugasan {
  id: number;
  kursi_id: number;
  orang_id: number | null;
  sk_id: number | null;
  periode_tahun: string | null;
  mulai: string | null;
  akhir: string | null;
  aktif: boolean;
  catatan: string | null;
  versi: number;
  diarsipkan: boolean;
  alasan_arsip: string | null;
}

interface InternalKursi {
  id: number;
  blu_id: number;
  unsur: UnsurDewas;
  jabatan: string;
  tipe: TipeKursi;
}

interface InternalSk {
  id: number;
  nomor: string | null;
  tanggal_sk: string | null;
  tanggal_berlaku: string | null;
  status: 'proses' | 'terbit';
  dokumen_id: string | null;
  url: string | null;
}

class DemoDatabase {
  currentUser: PenggunaProfile | null = null;
  ptnBlu: PtnBlu[] = PTN_BLU_SEED.map(([nama, status_remunerasi], idx) => ({
    id: idx + 1,
    nama,
    singkatan: null,
    status_remunerasi,
    tanggal_berlaku_remunerasi: status_remunerasi === 'Sudah' ? '2024-01-01' : null,
    aktif: true,
  }));

  kontrakByBlu = new Map<number, { tahun: number; url: string | null; dokumen_id: string | null }>([
    [53, { tahun: 2026, url: 'https://kemdiktisaintek.go.id/contoh-kontrak-unud.pdf', dokumen_id: null }],
    [40, { tahun: 2026, url: 'https://kemdiktisaintek.go.id/contoh-kontrak-upnvj.pdf', dokumen_id: null }],
  ]);

  orang: Orang[] = [
    { id: 1, nama_lengkap: 'Andi Wijaya', gelar_depan: 'Prof. Dr. Ir.', gelar_belakang: 'M.Sc.', nip: '197001011995031001', kontak: null },
    { id: 2, nama_lengkap: 'Siti Rahmawati', gelar_depan: 'Dra.', gelar_belakang: 'M.M.', nip: '197505122000122001', kontak: null },
    { id: 3, nama_lengkap: 'Bambang Santoso', gelar_depan: 'Dr.', gelar_belakang: 'S.E., M.Si.', nip: null, kontak: null },
    { id: 4, nama_lengkap: 'Rina Kusuma', gelar_depan: null, gelar_belakang: 'S.H., M.H.', nip: '198003152005012002', kontak: null },
    { id: 5, nama_lengkap: 'Hendra Pratama', gelar_depan: null, gelar_belakang: 'M.B.A.', nip: null, kontak: null },
  ];

  kursi: InternalKursi[] = [
    { id: 1, blu_id: 53, unsur: 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi', jabatan: 'Ketua Dewan Pengawas', tipe: 'personal' },
    { id: 2, blu_id: 53, unsur: 'Kementerian Keuangan', jabatan: 'Kepala Kanwil DJPb Provinsi Bali', tipe: 'ex_officio' },
    { id: 3, blu_id: 53, unsur: 'Tenaga Ahli', jabatan: 'Anggota Tenaga Ahli', tipe: 'personal' },
    { id: 4, blu_id: 40, unsur: 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi', jabatan: 'Ketua Dewan Pengawas', tipe: 'personal' },
    { id: 5, blu_id: 24, unsur: 'Kementerian Keuangan', jabatan: 'Kepala KPPN Jember', tipe: 'ex_officio' },
    { id: 6, blu_id: 11, unsur: 'Tenaga Ahli', jabatan: 'Anggota Tenaga Ahli', tipe: 'personal' },
  ];

  sk: InternalSk[] = [
    { id: 1, nomor: '101/M/KPT/2023', tanggal_sk: '2023-06-01', tanggal_berlaku: '2023-06-01', status: 'terbit', dokumen_id: null, url: 'https://kemdiktisaintek.go.id/sk-101.pdf' },
    { id: 2, nomor: '202/KMK.05/2022', tanggal_sk: '2022-04-15', tanggal_berlaku: '2022-04-15', status: 'terbit', dokumen_id: null, url: 'https://kemdiktisaintek.go.id/sk-202.pdf' },
    { id: 3, nomor: null, tanggal_sk: null, tanggal_berlaku: null, status: 'proses', dokumen_id: null, url: null },
    { id: 4, nomor: '088/M/KPT/2024', tanggal_sk: '2024-02-10', tanggal_berlaku: '2024-02-10', status: 'terbit', dokumen_id: null, url: 'https://kemdiktisaintek.go.id/sk-088.pdf' },
    { id: 5, nomor: '015/KMK.05/2021', tanggal_sk: '2021-10-01', tanggal_berlaku: '2021-10-01', status: 'terbit', dokumen_id: null, url: null },
  ];

  penugasan: InternalPenugasan[] = [
    { id: 1, kursi_id: 1, orang_id: 1, sk_id: 1, periode_tahun: '2023-2028', mulai: '2023-06-01', akhir: addDaysIso(420), aktif: true, catatan: 'Aktif menjabat', versi: 1, diarsipkan: false, alasan_arsip: null },
    { id: 2, kursi_id: 2, orang_id: 2, sk_id: 2, periode_tahun: '2022-2027', mulai: '2022-04-15', akhir: addDaysIso(85), aktif: true, catatan: 'Kursi Ex Officio Kanwil DJPb', versi: 1, diarsipkan: false, alasan_arsip: null },
    { id: 3, kursi_id: 3, orang_id: 3, sk_id: 3, periode_tahun: '2026-2031', mulai: '2026-10-01', akhir: null, aktif: true, catatan: 'Menunggu penerbitan SK definitif', versi: 1, diarsipkan: false, alasan_arsip: null },
    { id: 4, kursi_id: 4, orang_id: 1, sk_id: 4, periode_tahun: '2024-2029', mulai: '2024-02-10', akhir: addDaysIso(700), aktif: true, catatan: 'Rangkap jabatan di 2 PTN BLU', versi: 1, diarsipkan: false, alasan_arsip: null },
    { id: 5, kursi_id: 5, orang_id: 4, sk_id: 5, periode_tahun: '2021-2026', mulai: '2021-10-01', akhir: addDaysIso(-30), aktif: true, catatan: 'Masa jabatan baru berakhir', versi: 1, diarsipkan: false, alasan_arsip: null },
    { id: 6, kursi_id: 6, orang_id: null, sk_id: 3, periode_tahun: '2026-2031', mulai: null, akhir: null, aktif: true, catatan: 'Kursi kosong menunggu penetapan', versi: 1, diarsipkan: false, alasan_arsip: null },
  ];

  riwayat: RiwayatPenggantian[] = [
    {
      id: 1,
      kursi_id: 2,
      penugasan_lama_id: null,
      penugasan_baru_id: 2,
      tipe: 'ex_officio_pemegang',
      tanggal: '2024-07-01',
      sk_id: 2,
      catatan: 'Pergantian pejabat Kepala Kanwil DJPb',
      dibuat_pada: '2024-07-01T08:00:00Z',
      orang_lama: 'Drs. Agung Nugroho',
      orang_baru: 'Siti Rahmawati',
      nomor_sk: '202/KMK.05/2022',
    },
  ];

  users: PenggunaProfile[] = [...DEMO_USERS];
  auditLogs: AuditLogEntry[] = [
    {
      id: 1,
      waktu: new Date().toISOString(),
      pengguna_id: 'demo-admin-utama',
      peran: 'admin_utama',
      aksi: 'INISIALISASI_DEMO',
      objek_tabel: 'pengaturan_sistem',
      objek_id: '1',
      sebelum: null,
      sesudah: { mode: 'local_demo', ptn_blu: 53 },
      ip: '127.0.0.1',
      user_agent: 'Local Browser',
    },
  ];

  notifications: NotifikasiItem[] = [
    {
      id: 1,
      pengguna_id: 'demo-admin-utama',
      jenis: 'MASA_JABATAN_90',
      objek_id: '2',
      judul: 'Masa Jabatan Berakhir dalam < 90 Hari',
      pesan: 'Dra. Siti Rahmawati, M.M. (Kepala Kanwil DJPb Provinsi Bali - Universitas Udayana) segera berakhir.',
      dibaca: false,
      dibuat_pada: new Date().toISOString(),
    },
    {
      id: 2,
      pengguna_id: 'demo-admin-utama',
      jenis: 'SK_DALAM_PROSES',
      objek_id: '3',
      judul: 'SK Masih Dalam Proses Penerbitan',
      pesan: 'Dr. Bambang Santoso, S.E., M.Si. (Universitas Udayana) berstatus SK Dalam Proses.',
      dibaca: false,
      dibuat_pada: new Date().toISOString(),
    },
  ];

  blobDocs = new Map<string, string>();
  private nextId = 100;
  genId() {
    this.nextId += 1;
    return this.nextId;
  }

  writeAudit(aksi: string, objek_tabel: string, objek_id: string | null, sebelum: Record<string, unknown> | null, sesudah: Record<string, unknown> | null) {
    this.auditLogs.unshift({
      id: this.genId(),
      waktu: new Date().toISOString(),
      pengguna_id: this.currentUser?.id ?? null,
      peran: this.currentUser?.peran ?? null,
      aksi,
      objek_tabel,
      objek_id,
      sebelum,
      sesudah,
      ip: '127.0.0.1',
      user_agent: navigator.userAgent,
    });
  }

  buildViews(includeArchived: boolean): PenugasanView[] {
    return this.penugasan
      .filter((pn) => pn.aktif || (includeArchived && pn.diarsipkan))
      .filter((pn) => includeArchived || !pn.diarsipkan)
      .map((pn) => {
        const kursi = this.kursi.find((k) => k.id === pn.kursi_id)!;
        const blu = this.ptnBlu.find((b) => b.id === kursi.blu_id)!;
        const org = pn.orang_id ? this.orang.find((o) => o.id === pn.orang_id) ?? null : null;
        const skObj = pn.sk_id ? this.sk.find((s) => s.id === pn.sk_id) ?? null : null;
        const kk = this.kontrakByBlu.get(blu.id);
        const term = computeTermStatus(pn.akhir, 180);

        return {
          id: pn.id,
          kursi_id: pn.kursi_id,
          orang_id: pn.orang_id,
          sk_id: pn.sk_id,
          periode_tahun: pn.periode_tahun,
          mulai: pn.mulai,
          akhir: pn.akhir,
          aktif: pn.aktif,
          catatan: pn.catatan,
          versi: pn.versi,
          diarsipkan: pn.diarsipkan,
          alasan_arsip: pn.alasan_arsip,
          blu_id: blu.id,
          nama_blu: blu.nama,
          singkatan_blu: blu.singkatan,
          status_remunerasi: blu.status_remunerasi,
          unsur: kursi.unsur,
          jabatan: kursi.jabatan,
          tipe_kursi: kursi.tipe,
          nama_orang: org?.nama_lengkap ?? null,
          gelar_depan: org?.gelar_depan ?? null,
          gelar_belakang: org?.gelar_belakang ?? null,
          nip: org?.nip ?? null,
          nomor_sk: skObj?.nomor ?? null,
          tanggal_sk: skObj?.tanggal_sk ?? null,
          tanggal_berlaku_sk: skObj?.tanggal_berlaku ?? null,
          status_sk: skObj?.status ?? 'proses',
          link_sk: skObj?.url ?? null,
          sk_dokumen_id: skObj?.dokumen_id ?? null,
          link_kontrak_kinerja: kk?.url ?? null,
          kontrak_dokumen_id: kk?.dokumen_id ?? null,
          status_masa_jabatan: term.code,
          sisa_hari: term.sisaHari,
        };
      });
  }

  search(params: SearchFilterParams) {
    const q = params.search.trim().toLowerCase();
    const qNorm = normalizePersonName(params.search);
    const filtered = this.buildViews(params.includeArchived).filter((r) => {
      if (params.bluId && r.blu_id !== params.bluId) return false;
      if (params.unsur && r.unsur !== params.unsur) return false;
      if (params.statusSk && r.status_sk !== params.statusSk) return false;
      if (params.tahunMulai && (!r.mulai || Number(r.mulai.slice(0, 4)) !== params.tahunMulai)) return false;
      if (params.tahunAkhir && (!r.akhir || Number(r.akhir.slice(0, 4)) !== params.tahunAkhir)) return false;
      if (params.statusMasa && r.status_masa_jabatan !== params.statusMasa) return false;
      if (params.statusRemunerasi && r.status_remunerasi !== params.statusRemunerasi) return false;
      if (params.tipeKursi && r.tipe_kursi !== params.tipeKursi) return false;
      if (q) {
        const hay = `${r.nama_blu} ${r.jabatan} ${r.nomor_sk ?? ''} ${formatFullPersonName(r)}`.toLowerCase();
        const hayNorm = normalizePersonName(r.nama_orang ?? '');
        if (!hay.includes(q) && (!qNorm || !hayNorm.includes(qNorm))) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const dir = params.sortDir === 'asc' ? 1 : -1;
      if (params.sortBy === 'nama_blu') return a.nama_blu.localeCompare(b.nama_blu) * dir;
      if (params.sortBy === 'nama_orang') return (a.nama_orang ?? '').localeCompare(b.nama_orang ?? '') * dir;
      return (a.akhir ?? '9999-12-31').localeCompare(b.akhir ?? '9999-12-31') * dir;
    });

    const start = (params.page - 1) * params.pageSize;
    return {
      items: filtered.slice(start, start + params.pageSize),
      total_count: filtered.length,
      ambang_hari: 180,
    };
  }

  stats(): DashboardStats {
    const active = this.buildViews(false);
    const unsurMap = new Map<UnsurDewas, { total: number; sk_proses: number; ex_officio: number }>();
    const endYearMap = new Map<string, number>();
    const peopleMap = new Map<number, { orang_id: number; nama: string; blus: Map<number, { blu_id: number; nama_blu: string; unsur: string }> }>();

    for (const r of active) {
      const u = unsurMap.get(r.unsur) ?? { total: 0, sk_proses: 0, ex_officio: 0 };
      u.total += 1;
      if (r.status_sk === 'proses') u.sk_proses += 1;
      if (r.tipe_kursi === 'ex_officio') u.ex_officio += 1;
      unsurMap.set(r.unsur, u);

      const yr = r.akhir ? r.akhir.slice(0, 4) : 'Tidak Ada';
      endYearMap.set(yr, (endYearMap.get(yr) ?? 0) + 1);

      if (r.orang_id) {
        if (!peopleMap.has(r.orang_id)) {
          peopleMap.set(r.orang_id, {
            orang_id: r.orang_id,
            nama: formatFullPersonName(r),
            blus: new Map(),
          });
        }
        peopleMap.get(r.orang_id)!.blus.set(r.blu_id, {
          blu_id: r.blu_id,
          nama_blu: r.nama_blu,
          unsur: r.unsur,
        });
      }
    }

    const people = Array.from(peopleMap.values())
      .map((p) => ({
        orang_id: p.orang_id,
        nama: p.nama,
        jumlah_blu: p.blus.size,
        daftar_blu: Array.from(p.blus.values()),
      }))
      .sort((a, b) => b.jumlah_blu - a.jumlah_blu || a.nama.localeCompare(b.nama));

    const kursi_kosong = active
      .filter((r) => !r.orang_id)
      .map((r) => ({
        kursi_id: r.kursi_id,
        nama_blu: r.nama_blu,
        unsur: r.unsur,
        jabatan: r.jabatan,
        tipe: r.tipe_kursi,
      }));

    return {
      summary: {
        total_penugasan: active.length,
        total_blu_terisi: new Set(active.map((r) => r.blu_id)).size,
        total_blu_master: this.ptnBlu.filter((b) => b.aktif).length,
        blu_dengan_kontrak: this.kontrakByBlu.size,
        sk_terbit: active.filter((r) => r.status_sk === 'terbit').length,
        sk_proses: active.filter((r) => r.status_sk === 'proses').length,
        dengan_dokumen_sk: active.filter((r) => Boolean(r.link_sk || r.sk_dokumen_id)).length,
        ex_officio_count: active.filter((r) => r.tipe_kursi === 'ex_officio').length,
        personal_count: active.filter((r) => r.tipe_kursi === 'personal').length,
        status_aktif: active.filter((r) => r.status_masa_jabatan === 'active').length,
        status_segera_berakhir: active.filter((r) => r.status_masa_jabatan === 'soon').length,
        status_berakhir: active.filter((r) => r.status_masa_jabatan === 'expired').length,
        status_tanpa_tanggal: active.filter((r) => r.status_masa_jabatan === 'unknown').length,
        ambang_hari: 180,
      },
      unsur_breakdown: Array.from(unsurMap.entries()).map(([unsur, v]) => ({ unsur, ...v })),
      end_years: Array.from(endYearMap.entries())
        .map(([tahun, jumlah]) => ({ tahun, jumlah }))
        .sort((a, b) => a.tahun.localeCompare(b.tahun)),
      people,
      kursi_kosong,
    };
  }

  savePenugasan(payload: SavePenugasanPayload): { penugasan: unknown; warning: string | null } {
    if (!this.currentUser || !['admin_utama', 'admin_editor'].includes(this.currentUser.peran)) {
      throw new Error('Anda tidak memiliki hak untuk menambah atau mengubah data Dewas.');
    }

    let orangId = payload.orangId ?? null;
    if (!orangId && payload.orangBaruNama) {
      const id = this.genId();
      this.orang.push({
        id,
        nama_lengkap: payload.orangBaruNama,
        gelar_depan: payload.orangBaruGelarDepan ?? null,
        gelar_belakang: payload.orangBaruGelarBelakang ?? null,
        nip: payload.orangBaruNip ?? null,
        kontak: null,
      });
      orangId = id;
    }

    if (!payload.penugasanId) {
      const kursiId = this.genId();
      this.kursi.push({
        id: kursiId,
        blu_id: payload.bluId,
        unsur: payload.unsur,
        jabatan: payload.jabatan,
        tipe: payload.tipeKursi,
      });
      const skId = this.genId();
      this.sk.push({
        id: skId,
        nomor: payload.nomorSk ?? null,
        tanggal_sk: payload.tanggalSk ?? null,
        tanggal_berlaku: payload.tanggalBerlaku ?? null,
        status: payload.statusSk,
        dokumen_id: payload.skDokumenId ?? null,
        url: payload.skUrl ?? null,
      });
      const pn: InternalPenugasan = {
        id: this.genId(),
        kursi_id: kursiId,
        orang_id: orangId,
        sk_id: skId,
        periode_tahun: payload.periodeTahun ?? null,
        mulai: payload.mulai ?? null,
        akhir: payload.akhir ?? null,
        aktif: true,
        catatan: payload.catatan ?? null,
        versi: 1,
        diarsipkan: false,
        alasan_arsip: null,
      };
      this.penugasan.push(pn);
      this.writeAudit('TAMBAH_PENUGASAN', 'penugasan', String(pn.id), null, { ...pn });
      return { penugasan: pn, warning: null };
    }

    const existing = this.penugasan.find((p) => p.id === payload.penugasanId);
    if (!existing) throw new Error('Penugasan tidak ditemukan.');
    if (payload.expectedVersi && existing.versi !== payload.expectedVersi) {
      throw new Error('CONFLICT_VERSI: Data telah diubah oleh pengguna lain.');
    }

    const before = { ...existing };
    const kursi = this.kursi.find((k) => k.id === existing.kursi_id)!;
    kursi.unsur = payload.unsur;
    kursi.jabatan = payload.jabatan;
    kursi.tipe = payload.tipeKursi;

    const skObj = this.sk.find((s) => s.id === existing.sk_id);
    if (skObj) {
      skObj.status = payload.statusSk;
      skObj.nomor = payload.nomorSk ?? null;
      skObj.tanggal_sk = payload.tanggalSk ?? null;
      skObj.tanggal_berlaku = payload.tanggalBerlaku ?? null;
      skObj.dokumen_id = payload.skDokumenId ?? skObj.dokumen_id;
      skObj.url = payload.skUrl ?? null;
    }

    // FR-HIS-05: Penggantian melalui Edit menutup yang lama & mencatat riwayat
    if (existing.orang_id && orangId && existing.orang_id !== orangId) {
      const oldPerson = this.orang.find((o) => o.id === existing.orang_id);
      const newPerson = this.orang.find((o) => o.id === orangId);
      existing.aktif = false;
      existing.akhir = payload.mulai ?? new Date().toISOString().slice(0, 10);
      existing.versi += 1;

      const nextPn: InternalPenugasan = {
        id: this.genId(),
        kursi_id: existing.kursi_id,
        orang_id: orangId,
        sk_id: existing.sk_id,
        periode_tahun: payload.periodeTahun ?? existing.periode_tahun,
        mulai: payload.mulai ?? new Date().toISOString().slice(0, 10),
        akhir: payload.akhir ?? null,
        aktif: true,
        catatan: payload.catatan ?? null,
        versi: 1,
        diarsipkan: false,
        alasan_arsip: null,
      };
      this.penugasan.push(nextPn);
      this.riwayat.unshift({
        id: this.genId(),
        kursi_id: existing.kursi_id,
        penugasan_lama_id: existing.id,
        penugasan_baru_id: nextPn.id,
        tipe: payload.tipeKursi === 'ex_officio' ? 'ex_officio_pemegang' : 'non_ex_officio_diganti',
        tanggal: nextPn.mulai ?? new Date().toISOString().slice(0, 10),
        sk_id: existing.sk_id,
        catatan: payload.catatan ?? 'Penggantian melalui menu Edit',
        dibuat_pada: new Date().toISOString(),
        orang_lama: oldPerson?.nama_lengkap ?? null,
        orang_baru: newPerson?.nama_lengkap ?? null,
        nomor_sk: skObj?.nomor ?? null,
      });
      this.writeAudit('GANTI_PEJABAT_EDIT', 'penugasan', String(nextPn.id), before, { ...nextPn });
      return { penugasan: nextPn, warning: null };
    }

    existing.orang_id = orangId;
    existing.periode_tahun = payload.periodeTahun ?? null;
    existing.mulai = payload.mulai ?? null;
    existing.akhir = payload.akhir ?? null;
    existing.catatan = payload.catatan ?? null;
    existing.versi += 1;
    this.writeAudit('UBAH_PENUGASAN', 'penugasan', String(existing.id), before, { ...existing });
    return { penugasan: existing, warning: null };
  }

  gantiPejabat(payload: GantiPejabatPayload) {
    if (!this.currentUser || !['admin_utama', 'admin_editor'].includes(this.currentUser.peran)) {
      throw new Error('Anda tidak memiliki hak untuk mengganti pejabat.');
    }
    const old = this.penugasan.find((p) => p.id === payload.penugasanLamaId);
    if (!old) throw new Error('Penugasan sebelumnya tidak ditemukan.');
    const kursi = this.kursi.find((k) => k.id === old.kursi_id)!;
    const oldPerson = old.orang_id ? this.orang.find((o) => o.id === old.orang_id) : null;

    let newOrangId = payload.orangBaruId ?? null;
    if (payload.tipe !== 'pemberhentian' && !newOrangId && payload.orangBaruNama) {
      newOrangId = this.genId();
      this.orang.push({
        id: newOrangId,
        nama_lengkap: payload.orangBaruNama,
        gelar_depan: null,
        gelar_belakang: null,
        nip: null,
        kontak: null,
      });
    }

    old.aktif = false;
    old.akhir = payload.tanggal;
    old.versi += 1;

    if (payload.jabatanBaru) kursi.jabatan = payload.jabatanBaru;
    if (payload.tipe === 'ex_officio_jabatan') kursi.tipe = 'ex_officio';

    let skId = old.sk_id;
    if (payload.nomorSk || payload.skUrl || payload.skDokumenId) {
      skId = this.genId();
      this.sk.push({
        id: skId,
        nomor: payload.nomorSk ?? null,
        tanggal_sk: payload.tanggalSk ?? null,
        tanggal_berlaku: payload.tanggal,
        status: payload.nomorSk && payload.tanggalSk ? 'terbit' : 'proses',
        dokumen_id: payload.skDokumenId ?? null,
        url: payload.skUrl ?? null,
      });
    }

    let newPn: InternalPenugasan | null = null;
    if (payload.tipe !== 'pemberhentian') {
      newPn = {
        id: this.genId(),
        kursi_id: old.kursi_id,
        orang_id: newOrangId,
        sk_id: skId,
        periode_tahun: old.periode_tahun,
        mulai: payload.tanggal,
        akhir: payload.tipe === 'perpanjangan' ? null : old.akhir,
        aktif: true,
        catatan: payload.catatan ?? null,
        versi: 1,
        diarsipkan: false,
        alasan_arsip: null,
      };
      this.penugasan.push(newPn);
    }

    const newPerson = newOrangId ? this.orang.find((o) => o.id === newOrangId) : null;
    this.riwayat.unshift({
      id: this.genId(),
      kursi_id: old.kursi_id,
      penugasan_lama_id: old.id,
      penugasan_baru_id: newPn?.id ?? null,
      tipe: payload.tipe,
      tanggal: payload.tanggal,
      sk_id: skId,
      catatan: payload.catatan ?? null,
      dibuat_pada: new Date().toISOString(),
      orang_lama: oldPerson?.nama_lengkap ?? null,
      orang_baru: newPerson?.nama_lengkap ?? null,
      nomor_sk: payload.nomorSk ?? null,
    });

    this.writeAudit('GANTI_PEJABAT', 'riwayat_penggantian', String(old.kursi_id), { ...old }, { tipe: payload.tipe });
  }

  adminUsers(body: Record<string, unknown>) {
    if (!this.currentUser || this.currentUser.peran !== 'admin_utama') {
      throw new Error('Hanya Admin Utama yang dapat mengelola akun.');
    }
    const action = String(body.action ?? '');
    if (action === 'list') return { users: [...this.users] };
    if (action === 'create') {
      const u: PenggunaProfile = {
        id: `demo-${this.genId()}`,
        username: String(body.username),
        email: String(body.email),
        peran: body.peran as PeranPengguna,
        aktif: true,
        login_terakhir: null,
        wajib_ganti_sandi: true,
        created_at: new Date().toISOString(),
      };
      this.users.push(u);
      this.writeAudit('BUAT_AKUN', 'pengguna', u.id, null, { username: u.username, peran: u.peran });
      return { user: u };
    }
    if (action === 'update_role' || action === 'toggle_active') {
      const target = this.users.find((u) => u.id === body.userId);
      if (!target) throw new Error('Pengguna tidak ditemukan.');
      const nextRole = action === 'update_role' ? (body.peran as PeranPengguna) : target.peran;
      const nextActive = action === 'toggle_active' ? Boolean(body.aktif) : target.aktif;
      if (target.peran === 'admin_utama' && (nextRole !== 'admin_utama' || !nextActive)) {
        const activeAdmins = this.users.filter((u) => u.peran === 'admin_utama' && u.aktif).length;
        if (activeAdmins <= 1) {
          throw new Error('Tidak dapat menonaktifkan atau menurunkan Admin Utama terakhir.');
        }
      }
      const before = { peran: target.peran, aktif: target.aktif };
      target.peran = nextRole;
      target.aktif = nextActive;
      this.writeAudit(action === 'update_role' ? 'UBAH_PERAN' : 'UBAH_STATUS_AKUN', 'pengguna', target.id, before, { peran: target.peran, aktif: target.aktif });
      return { user: target };
    }
    return {};
  }
}

export const demoDb = new DemoDatabase();
