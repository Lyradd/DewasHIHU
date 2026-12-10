export type PeranPengguna = 'admin_utama' | 'admin_editor' | 'admin_viewer' | 'auditor';

export type UnsurDewas =
  | 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi'
  | 'Kementerian Keuangan'
  | 'Tenaga Ahli';

export type TipeKursi = 'ex_officio' | 'personal';

export type StatusSk = 'proses' | 'terbit';

export type StatusMasaJabatan = 'active' | 'soon' | 'expired' | 'unknown';

export type TipePenggantian =
  | 'ex_officio_pemegang'
  | 'ex_officio_jabatan'
  | 'non_ex_officio_diganti'
  | 'pemberhentian'
  | 'perpanjangan';

export interface PenggunaProfile {
  id: string;
  username: string;
  email: string;
  peran: PeranPengguna;
  aktif: boolean;
  login_terakhir: string | null;
  wajib_ganti_sandi: boolean;
  created_at: string;
}

export interface PtnBlu {
  id: number;
  nama: string;
  singkatan: string | null;
  status_remunerasi: 'Sudah' | 'Belum';
  tanggal_berlaku_remunerasi: string | null;
  aktif: boolean;
}

export interface Orang {
  id: number;
  nama_lengkap: string;
  gelar_depan: string | null;
  gelar_belakang: string | null;
  nip: string | null;
  kontak: string | null;
  skor?: number;
}

export interface PenugasanView {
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
  blu_id: number;
  nama_blu: string;
  singkatan_blu: string | null;
  status_remunerasi: 'Sudah' | 'Belum';
  unsur: UnsurDewas;
  jabatan: string;
  tipe_kursi: TipeKursi;
  nama_orang: string | null;
  gelar_depan: string | null;
  gelar_belakang: string | null;
  nip: string | null;
  nomor_sk: string | null;
  tanggal_sk: string | null;
  tanggal_berlaku_sk: string | null;
  status_sk: StatusSk | null;
  link_sk: string | null;
  sk_dokumen_id: string | null;
  link_kontrak_kinerja: string | null;
  kontrak_dokumen_id: string | null;
  status_masa_jabatan: StatusMasaJabatan;
  sisa_hari: number | null;
}

export interface RiwayatPenggantian {
  id: number;
  kursi_id: number;
  penugasan_lama_id: number | null;
  penugasan_baru_id: number | null;
  tipe: TipePenggantian;
  tanggal: string;
  sk_id: number | null;
  catatan: string | null;
  dibuat_pada: string;
  orang_lama?: string | null;
  orang_baru?: string | null;
  nomor_sk?: string | null;
}

export interface AuditLogEntry {
  id: number;
  waktu: string;
  pengguna_id: string | null;
  peran: PeranPengguna | null;
  aksi: string;
  objek_tabel: string;
  objek_id: string | null;
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
  ip: string | null;
  user_agent: string | null;
}

export interface NotifikasiItem {
  id: number;
  pengguna_id: string;
  jenis: string;
  objek_id: string | null;
  judul: string;
  pesan: string;
  dibaca: boolean;
  dibuat_pada: string;
}

export interface DashboardStats {
  summary: {
    total_penugasan: number;
    total_blu_terisi: number;
    total_blu_master: number;
    blu_dengan_kontrak: number;
    sk_terbit: number;
    sk_proses: number;
    dengan_dokumen_sk: number;
    ex_officio_count: number;
    personal_count: number;
    status_aktif: number;
    status_segera_berakhir: number;
    status_berakhir: number;
    status_tanpa_tanggal: number;
    ambang_hari: number;
  };
  unsur_breakdown: Array<{
    unsur: UnsurDewas;
    total: number;
    sk_proses: number;
    ex_officio: number;
  }>;
  end_years: Array<{ tahun: string; jumlah: number }>;
  people: Array<{
    orang_id: number;
    nama: string;
    jumlah_blu: number;
    daftar_blu: Array<{ blu_id: number; nama_blu: string; unsur: string }>;
  }>;
  kursi_kosong: Array<{
    kursi_id: number;
    nama_blu: string;
    unsur: UnsurDewas;
    jabatan: string;
    tipe: TipeKursi;
  }>;
}

export interface SearchFilterParams {
  search: string;
  bluId: number | null;
  unsur: UnsurDewas | '';
  statusSk: StatusSk | '';
  tahunMulai: number | null;
  tahunAkhir: number | null;
  statusMasa: StatusMasaJabatan | '';
  statusRemunerasi: 'Sudah' | 'Belum' | '';
  tipeKursi: TipeKursi | '';
  includeArchived: boolean;
  sortBy: 'nama_blu' | 'nama_orang' | 'akhir';
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}
