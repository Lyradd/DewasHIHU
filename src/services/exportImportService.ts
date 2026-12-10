import {
  formatDateIndo,
  formatDewasDisplayTitle,
  formatFullPersonName,
  shortenUnsur,
} from '@/lib/businessRules';
import { logAuditEvent } from '@/services/dataService';
import type { PenugasanView, PtnBlu, UnsurDewas } from '@/types/database';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Ekspor Excel sesuai filter aktif (FR-EXP-01 & format prototipe 15 kolom) */
export async function exportFilteredExcel(rows: PenugasanView[]): Promise<void> {
  if (!rows.length) throw new Error('Tidak ada data untuk diekspor.');

  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DEWAS-HIHU Kemdiktisaintek';
  const ws = wb.addWorksheet('Data Dewas BLU', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Nama BLU', key: 'nama_blu', width: 34 },
    { header: 'Periode', key: 'periode', width: 14 },
    { header: 'Nama Dewas', key: 'nama_dewas', width: 36 },
    { header: 'Pejabat Aktif (Ex Officio)', key: 'pejabat_aktif', width: 28 },
    { header: 'Jabatan Dewas', key: 'jabatan', width: 36 },
    { header: 'Unsur Dewas', key: 'unsur', width: 18 },
    { header: 'Status SK', key: 'status_sk', width: 22 },
    { header: 'No. SK', key: 'no_sk', width: 24 },
    { header: 'Awal Masa Jabatan', key: 'awal_masa', width: 18 },
    { header: 'Akhir Masa Jabatan', key: 'akhir_masa', width: 18 },
    { header: 'Status Jabatan', key: 'status', width: 18 },
    { header: 'Link SK Penetapan', key: 'link_sk', width: 22 },
    { header: 'Status Remunerasi', key: 'status_remun', width: 18 },
    { header: 'Link Kontrak Kinerja', key: 'link_kontrak', width: 22 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  const bluNumMap = new Map<string, number>();
  let nextNum = 1;
  for (const r of rows) {
    if (!bluNumMap.has(r.nama_blu)) bluNumMap.set(r.nama_blu, nextNum++);
  }

  const statusLabels: Record<string, string> = {
    active: 'Aktif',
    soon: 'Segera Berakhir',
    expired: 'Berakhir',
    unknown: 'Belum Ada Tanggal',
  };

  for (const r of rows) {
    const pejabatAktif = r.tipe_kursi === 'ex_officio' ? formatFullPersonName(r) : '-';
    const added = ws.addRow({
      no: bluNumMap.get(r.nama_blu),
      nama_blu: r.nama_blu,
      periode: r.periode_tahun ?? '-',
      nama_dewas: formatDewasDisplayTitle(r),
      pejabat_aktif: pejabatAktif,
      jabatan: r.jabatan,
      unsur: shortenUnsur(r.unsur),
      status_sk: r.status_sk === 'terbit' ? 'Sudah Terbit' : 'Dalam Proses',
      no_sk: r.status_sk === 'terbit' ? r.nomor_sk ?? '-' : '-',
      awal_masa: formatDateIndo(r.mulai),
      akhir_masa: formatDateIndo(r.akhir),
      status: statusLabels[r.status_masa_jabatan] ?? r.status_masa_jabatan,
      link_sk: r.link_sk ? 'Buka SK' : r.sk_dokumen_id ? 'Berkas Tersimpan' : '-',
      status_remun: r.status_remunerasi === 'Sudah' ? 'Remunerasi' : 'Non-Remunerasi',
      link_kontrak: r.link_kontrak_kinerja
        ? 'Buka Kontrak'
        : r.kontrak_dokumen_id
          ? 'Berkas Tersimpan'
          : '-',
    });

    if (r.link_sk) {
      const cell = added.getCell('link_sk');
      cell.value = { text: 'Buka SK', hyperlink: r.link_sk };
      cell.font = { color: { argb: 'FF4338CA' }, underline: true, size: 10 };
    }
    if (r.link_kontrak_kinerja) {
      const cell = added.getCell('link_kontrak');
      cell.value = { text: 'Buka Kontrak', hyperlink: r.link_kontrak_kinerja };
      cell.font = { color: { argb: 'FF0284C7' }, underline: true, size: 10 };
    }
  }

  let groupStart = 0;
  for (let i = 1; i <= rows.length; i++) {
    const currKey = i < rows.length ? rows[i].nama_blu : null;
    const prevKey = rows[i - 1].nama_blu;
    if (i === rows.length || currKey !== prevKey) {
      if (i - 1 > groupStart) {
        for (const col of [1, 2, 3, 14, 15]) {
          ws.mergeCells(groupStart + 2, col, i + 1, col);
        }
      }
      groupStart = i;
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `dewas_hihu_rekap_${new Date().toISOString().slice(0, 10)}.xlsx`,
  );

  await logAuditEvent('EKSPOR_EXCEL', 'penugasan', null, { jumlah_baris: rows.length });
}

/** Ekspor format terbuka CSV & JSON (SRS Bagian 7.6) */
export async function exportOpenFormat(
  rows: PenugasanView[],
  format: 'csv' | 'json',
): Promise<void> {
  if (!rows.length) throw new Error('Tidak ada data untuk diekspor.');
  const dateTag = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `dewas_hihu_export_${dateTag}.json`);
    await logAuditEvent('EKSPOR_JSON', 'penugasan', null, { jumlah_baris: rows.length });
    return;
  }

  const headers = [
    'id',
    'nama_blu',
    'periode_tahun',
    'tipe_kursi',
    'jabatan',
    'unsur',
    'nama_orang',
    'status_sk',
    'nomor_sk',
    'mulai',
    'akhir',
    'status_masa_jabatan',
    'status_remunerasi',
  ];
  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      headers.map((h) => escapeCsv((r as unknown as Record<string, unknown>)[h])).join(','),
    ),
  ];
  triggerDownload(
    new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }),
    `dewas_hihu_export_${dateTag}.csv`,
  );
  await logAuditEvent('EKSPOR_CSV', 'penugasan', null, { jumlah_baris: rows.length });
}

/** Templat impor data awal Excel (FR-EXP-03) */
export async function downloadImportTemplate(): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Template Impor Dewas');
  ws.columns = [
    { header: 'nama_blu', key: 'nama_blu', width: 35 },
    { header: 'unsur', key: 'unsur', width: 38 },
    { header: 'jabatan', key: 'jabatan', width: 32 },
    { header: 'tipe_kursi', key: 'tipe_kursi', width: 15 },
    { header: 'nama_orang', key: 'nama_orang', width: 30 },
    { header: 'periode_tahun', key: 'periode_tahun', width: 15 },
    { header: 'status_sk', key: 'status_sk', width: 14 },
    { header: 'nomor_sk', key: 'nomor_sk', width: 24 },
    { header: 'tanggal_sk', key: 'tanggal_sk', width: 15 },
    { header: 'mulai', key: 'mulai', width: 15 },
    { header: 'akhir', key: 'akhir', width: 15 },
    { header: 'link_sk', key: 'link_sk', width: 30 },
  ];
  ws.addRow({
    nama_blu: 'Universitas Udayana',
    unsur: 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
    jabatan: 'Ketua Dewan Pengawas',
    tipe_kursi: 'personal',
    nama_orang: 'Dr. Contoh Nama',
    periode_tahun: '2024-2029',
    status_sk: 'terbit',
    nomor_sk: '123/KMK.05/2024',
    tanggal_sk: '2024-03-01',
    mulai: '2024-03-01',
    akhir: '2029-03-01',
    link_sk: 'https://contoh.go.id/sk.pdf',
  });
  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    'template_impor_dewas_hihu.xlsx',
  );
}

export interface ParsedImportRow {
  rowNumber: number;
  bluId: number | null;
  namaBlu: string;
  unsur: UnsurDewas | null;
  jabatan: string;
  tipeKursi: 'ex_officio' | 'personal';
  namaOrang: string;
  periodeTahun: string;
  statusSk: 'proses' | 'terbit';
  nomorSk: string;
  tanggalSk: string;
  mulai: string;
  akhir: string;
  linkSk: string;
  errors: string[];
}

function normalizeCellDate(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : s;
}

/** Pratinjau dan validasi baris impor Excel sebelum commit (FR-EXP-03) */
export async function parseAndValidateImportExcel(
  file: File,
  bluList: PtnBlu[],
): Promise<ParsedImportRow[]> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const buffer = await file.arrayBuffer();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('File Excel tidak memiliki worksheet.');

  const bluByName = new Map(bluList.map((b) => [b.nama.trim().toLowerCase(), b]));
  const validUnsur = new Map<string, UnsurDewas>([
    [
      'kementerian pendidikan tinggi, sains, dan teknologi',
      'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
    ],
    ['kemdiktisaintek', 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi'],
    ['kementerian keuangan', 'Kementerian Keuangan'],
    ['kemenkeu', 'Kementerian Keuangan'],
    ['tenaga ahli', 'Tenaga Ahli'],
  ]);

  const parsed: ParsedImportRow[] = [];

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const vals = row.values as unknown[];
    const cell = (idx: number) => String(vals[idx] ?? '').trim();
    const namaBlu = cell(1);
    const unsurRaw = cell(2);
    const jabatan = cell(3);
    const tipeRaw = cell(4).toLowerCase();
    const namaOrang = cell(5);
    const periodeTahun = cell(6);
    const statusSkRaw = cell(7).toLowerCase();
    const nomorSk = cell(8);
    const tanggalSk = normalizeCellDate(vals[9]);
    const mulai = normalizeCellDate(vals[10]);
    const akhir = normalizeCellDate(vals[11]);
    const linkSk = cell(12);

    if (!namaBlu && !jabatan && !namaOrang) return;

    const errors: string[] = [];
    const matchedBlu = bluByName.get(namaBlu.toLowerCase()) ?? null;
    if (!matchedBlu) errors.push(`PTN BLU "${namaBlu}" tidak ditemukan di master.`);

    const unsur = validUnsur.get(unsurRaw.toLowerCase()) ?? null;
    if (!unsur) errors.push(`Unsur "${unsurRaw}" tidak valid.`);

    if (!jabatan) errors.push('Jabatan wajib diisi.');

    const tipeKursi = tipeRaw === 'ex_officio' || tipeRaw === 'ex officio' ? 'ex_officio' : 'personal';
    const statusSk = statusSkRaw === 'terbit' ? 'terbit' : 'proses';

    if (statusSk === 'terbit' && (!nomorSk || !tanggalSk || !mulai)) {
      errors.push('Status SK Terbit mewajibkan nomor_sk, tanggal_sk, dan mulai (YYYY-MM-DD).');
    }
    if (mulai && akhir && akhir < mulai) {
      errors.push('Tanggal akhir sebelum tanggal mulai.');
    }

    parsed.push({
      rowNumber,
      bluId: matchedBlu?.id ?? null,
      namaBlu,
      unsur,
      jabatan,
      tipeKursi,
      namaOrang,
      periodeTahun,
      statusSk,
      nomorSk,
      tanggalSk,
      mulai,
      akhir,
      linkSk,
      errors,
    });
  });

  return parsed;
}
