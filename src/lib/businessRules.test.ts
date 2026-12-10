import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  computeTermStatus,
  formatDateIndo,
  normalizePersonName,
  shortenUnsur,
  validatePasswordPolicy,
  validatePenugasanInput,
} from './businessRules';

describe('businessRules — Auth & Validasi SRS', () => {
  it('menolak kata sandi pendek, tanpa angka, atau umum (FR-AUTH-04)', () => {
    expect(validatePasswordPolicy('abc123')).toMatch(/minimal 10/i);
    expect(validatePasswordPolicy('abcdefghij')).toMatch(/huruf dan angka/i);
    expect(validatePasswordPolicy('password123')).toMatch(/terlalu umum/i);
    expect(validatePasswordPolicy('KemenDiktisaintek2026')).toBeNull();
  });

  it('memvalidasi kelengkapan SK bila status Terbit & urutan tanggal (FR-DEW-05)', () => {
    expect(
      validatePenugasanInput({
        bluId: 1,
        unsur: 'Tenaga Ahli',
        jabatan: 'Anggota',
        statusSk: 'terbit',
        nomorSk: '',
        tanggalSk: '',
        tanggalBerlaku: '',
        mulai: '2025-01-01',
        akhir: '2026-01-01',
        skUrl: '',
      }),
    ).toMatch(/Nomor SK wajib/i);

    expect(
      validatePenugasanInput({
        bluId: 1,
        unsur: 'Tenaga Ahli',
        jabatan: 'Anggota',
        statusSk: 'proses',
        nomorSk: '',
        tanggalSk: '',
        tanggalBerlaku: '',
        mulai: '2026-05-01',
        akhir: '2026-01-01',
        skUrl: '',
      }),
    ).toMatch(/tidak boleh sebelum/i);

    expect(
      validatePenugasanInput({
        bluId: 1,
        unsur: 'Tenaga Ahli',
        jabatan: 'Anggota',
        statusSk: 'terbit',
        nomorSk: '12/SK/2025',
        tanggalSk: '2025-01-01',
        tanggalBerlaku: '2025-01-02',
        mulai: '2025-01-02',
        akhir: '2030-01-02',
        skUrl: 'https://kemdiktisaintek.go.id/sk.pdf',
      }),
    ).toBeNull();
  });

  it('menghitung status masa jabatan sesuai BR-02', () => {
    const today = new Date('2026-12-09T00:00:00');
    expect(computeTermStatus(null, 180, today).code).toBe('unknown');
    expect(computeTermStatus('2026-12-01', 180, today).code).toBe('expired');
    expect(computeTermStatus('2027-03-01', 180, today).code).toBe('soon');
    expect(computeTermStatus('2028-12-09', 180, today).code).toBe('active');
  });

  it('menormalisasi nama orang dengan menghapus gelar umum (FR-DEW-02)', () => {
    expect(normalizePersonName('Prof. Dr. Ir. Budi Santoso, M.Si.')).toBe('budi santoso');
  });

  it('menyingkat unsur dan memformat tanggal Indonesia', () => {
    expect(shortenUnsur('Kementerian Pendidikan Tinggi, Sains, dan Teknologi')).toBe('Kemdiktisaintek');
    expect(formatDateIndo('2026-12-09')).toBe('9 Des 2026');
  });

  it('menegakkan matriks hak akses sesuai Bagian 9', () => {
    expect(PERMISSIONS.canEditData('admin_viewer')).toBe(false);
    expect(PERMISSIONS.canEditData('auditor')).toBe(false);
    expect(PERMISSIONS.canEditData('admin_editor')).toBe(true);
    expect(PERMISSIONS.canManageUsers('admin_editor')).toBe(false);
    expect(PERMISSIONS.canManageUsers('admin_utama')).toBe(true);
    expect(PERMISSIONS.canViewAudit('auditor')).toBe(true);
    expect(PERMISSIONS.canRestoreArchived('admin_editor')).toBe(false);
    expect(PERMISSIONS.canRestoreArchived('admin_utama')).toBe(true);
  });
});
