import type {
  PenugasanView,
  PeranPengguna,
  StatusMasaJabatan,
  TipePenggantian,
  UnsurDewas,
} from '@/types/database';

const COMMON_PASSWORDS = new Set([
  'password123',
  '1234567890',
  'qwerty12345',
  'admin12345',
  'dewas12345',
  'kemdiktisaintek',
]);

export const UNSUR_OPTIONS: UnsurDewas[] = [
  'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
  'Kementerian Keuangan',
  'Tenaga Ahli',
];

export const ROLE_LABELS: Record<PeranPengguna, string> = {
  admin_utama: 'Admin Utama',
  admin_editor: 'Admin Editor',
  admin_viewer: 'Admin Viewer',
  auditor: 'Auditor',
};

export const TIPE_PENGGANTIAN_LABELS: Record<TipePenggantian, string> = {
  ex_officio_pemegang: 'Ex Officio berganti pemegang jabatan',
  ex_officio_jabatan: 'Ex Officio berubah jabatan',
  non_ex_officio_diganti: 'Anggota non Ex Officio diganti',
  pemberhentian: 'Pemberhentian',
  perpanjangan: 'Perpanjangan masa jabatan',
};

/** Matriks Hak Akses (SRS Bagian 9) — UI guard, penegakan utama tetap di server/RLS */
export const PERMISSIONS = {
  canEditData: (role: PeranPengguna) => role === 'admin_utama' || role === 'admin_editor',
  canRestoreArchived: (role: PeranPengguna) => role === 'admin_utama',
  canManageBlu: (role: PeranPengguna) => role === 'admin_utama',
  canManageUsers: (role: PeranPengguna) => role === 'admin_utama',
  canViewAudit: (role: PeranPengguna) => role === 'admin_utama' || role === 'auditor',
  canImportData: (role: PeranPengguna) => role === 'admin_utama',
  canUploadDocument: (role: PeranPengguna) => role === 'admin_utama' || role === 'admin_editor',
};

/** Kebijakan kata sandi (FR-AUTH-04) */
export function validatePasswordPolicy(password: string): string | null {
  if (!password || password.length < 10) {
    return 'Kata sandi minimal 10 karakter.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Kata sandi wajib mengandung kombinasi huruf dan angka.';
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return 'Kata sandi terlalu umum dan tidak diizinkan.';
  }
  return null;
}

/** Validasi URL dokumen (FR-DEW-05) */
export function isValidHttpUrl(value: string): boolean {
  if (!value.trim()) return true;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Validasi aturan penugasan & SK sebelum dikirim ke server (FR-DEW-05, BR-02) */
export function validatePenugasanInput(input: {
  bluId: number | null;
  unsur: string;
  jabatan: string;
  statusSk: 'proses' | 'terbit';
  nomorSk: string;
  tanggalSk: string;
  tanggalBerlaku: string;
  mulai: string;
  akhir: string;
  skUrl: string;
}): string | null {
  if (!input.bluId) return 'PTN BLU wajib dipilih.';
  if (!input.unsur) return 'Unsur Dewas wajib dipilih.';
  if (!input.jabatan.trim()) return 'Jabatan Dewas wajib diisi.';

  if (input.statusSk === 'terbit') {
    if (!input.nomorSk.trim()) return 'Nomor SK wajib diisi jika status SK adalah Terbit.';
    if (!input.tanggalSk) return 'Tanggal SK wajib diisi jika status SK adalah Terbit.';
    if (!input.tanggalBerlaku) return 'Tanggal mulai berlaku SK wajib diisi jika status SK adalah Terbit.';
  }

  if (input.mulai && input.akhir && input.akhir < input.mulai) {
    return 'Tanggal akhir masa jabatan tidak boleh sebelum tanggal mulai.';
  }

  if (input.skUrl && !isValidHttpUrl(input.skUrl)) {
    return 'URL dokumen SK tidak valid (harus diawali http:// atau https://).';
  }

  return null;
}

/** Kalkulasi status masa jabatan sesuai BR-02 */
export function computeTermStatus(
  akhirIso: string | null,
  ambangHari = 180,
  today: Date = new Date(),
): { code: StatusMasaJabatan; label: string; sisaHari: number | null } {
  if (!akhirIso) {
    return { code: 'unknown', label: 'Belum Ada Tanggal', sisaHari: null };
  }
  const baseToday = new Date(today);
  baseToday.setHours(0, 0, 0, 0);
  const end = new Date(`${akhirIso}T00:00:00`);
  if (Number.isNaN(end.getTime())) {
    return { code: 'unknown', label: 'Belum Ada Tanggal', sisaHari: null };
  }
  const diffDays = Math.ceil((end.getTime() - baseToday.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { code: 'expired', label: 'Berakhir', sisaHari: diffDays };
  }
  if (diffDays <= ambangHari) {
    return { code: 'soon', label: `Segera Berakhir (${diffDays} hari)`, sisaHari: diffDays };
  }
  return { code: 'active', label: 'Aktif', sisaHari: diffDays };
}

export function formatDateIndo(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  return `${Number.parseInt(parts[2], 10)} ${bulan[monthIdx] ?? parts[1]} ${parts[0]}`;
}

export function formatDateTimeIndo(isoTs: string | null | undefined): string {
  if (!isoTs) return '-';
  const d = new Date(isoTs);
  if (Number.isNaN(d.getTime())) return isoTs;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export function shortenUnsur(unsur: string | null | undefined): string {
  if (!unsur) return '-';
  const low = unsur.toLowerCase();
  if (low.includes('pendidikan tinggi')) return 'Kemdiktisaintek';
  if (low.includes('keuangan')) return 'Kemenkeu';
  if (low.includes('tenaga ahli')) return 'Tenaga Ahli';
  return unsur;
}

export function formatFullPersonName(row: {
  gelar_depan?: string | null;
  nama_lengkap?: string | null;
  nama_orang?: string | null;
  gelar_belakang?: string | null;
}): string {
  const base = row.nama_lengkap ?? row.nama_orang ?? '';
  if (!base) return '-';
  const front = row.gelar_depan ? `${row.gelar_depan.trim()} ` : '';
  const back = row.gelar_belakang ? `, ${row.gelar_belakang.trim()}` : '';
  return `${front}${base.trim()}${back}`;
}

export function formatDewasDisplayTitle(row: PenugasanView): string {
  if (row.tipe_kursi === 'ex_officio') {
    return `Ex Officio ${row.jabatan}`;
  }
  return formatFullPersonName(row);
}

/** Normalisasi nama untuk deteksi duplikat / pencarian tanpa gelar */
export function normalizePersonName(rawName: string): string {
  return rawName
    .toLowerCase()
    .replace(
      /\b(prof|dr|drs|dra|ir|h|hj|sh|mh|se|mm|msi|mba|msc|phd|ph\.d|sp|m\.pd|s\.pd|m\.si|s\.e|m\.m|s\.h|m\.h|ak|ca|cpa|st|mt|m\.t|s\.t|kom|m\.kom|s\.kom|apt|drg|kes|m\.kes)\b\.?/gi,
      ' ',
    )
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
