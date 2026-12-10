import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DataDewasPanel } from './DataDewasPanel';
import type { PenugasanView, SearchFilterParams } from '@/types/database';

const SAMPLE_ROW: PenugasanView = {
  id: 1,
  kursi_id: 10,
  orang_id: 100,
  sk_id: 50,
  periode_tahun: '2024-2029',
  mulai: '2024-01-01',
  akhir: '2029-01-01',
  aktif: true,
  catatan: null,
  versi: 1,
  diarsipkan: false,
  alasan_arsip: null,
  blu_id: 1,
  nama_blu: 'Universitas Udayana',
  singkatan_blu: 'UNUD',
  status_remunerasi: 'Sudah',
  unsur: 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
  jabatan: 'Ketua Dewan Pengawas',
  tipe_kursi: 'personal',
  nama_orang: 'Budi Santoso',
  gelar_depan: 'Dr.',
  gelar_belakang: null,
  nip: null,
  nomor_sk: 'SK-01/2024',
  tanggal_sk: '2024-01-01',
  tanggal_berlaku_sk: '2024-01-01',
  status_sk: 'terbit',
  link_sk: null,
  sk_dokumen_id: null,
  link_kontrak_kinerja: null,
  kontrak_dokumen_id: null,
  status_masa_jabatan: 'active',
  sisa_hari: 750,
};

const FILTERS: SearchFilterParams = {
  search: '',
  bluId: null,
  unsur: '',
  statusSk: '',
  tahunMulai: null,
  tahunAkhir: null,
  statusMasa: '',
  statusRemunerasi: '',
  tipeKursi: '',
  includeArchived: false,
  sortBy: 'nama_blu',
  sortDir: 'asc',
  page: 1,
  pageSize: 25,
};

describe('DataDewasPanel RBAC UI', () => {
  it('menyembunyikan tombol Edit & Ganti Pejabat untuk Admin Viewer', () => {
    render(
      <DataDewasPanel
        role="admin_viewer"
        bluList={[]}
        items={[SAMPLE_ROW]}
        totalCount={1}
        loading={false}
        filters={FILTERS}
        onChangeFilters={vi.fn()}
        onResetFilters={vi.fn()}
        onViewDetail={vi.fn()}
        onEditRow={vi.fn()}
        onGantiPejabat={vi.fn()}
      />,
    );

    expect(screen.getAllByText('Universitas Udayana').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Edit /i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ganti Pejabat /i })).not.toBeInTheDocument();
  });

  it('menampilkan tombol Edit & Ganti Pejabat untuk Admin Editor', () => {
    render(
      <DataDewasPanel
        role="admin_editor"
        bluList={[]}
        items={[SAMPLE_ROW]}
        totalCount={1}
        loading={false}
        filters={FILTERS}
        onChangeFilters={vi.fn()}
        onResetFilters={vi.fn()}
        onViewDetail={vi.fn()}
        onEditRow={vi.fn()}
        onGantiPejabat={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Edit Dr\. Budi Santoso/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Ganti Pejabat Dr\. Budi Santoso/i }),
    ).toBeInTheDocument();
  });
});
