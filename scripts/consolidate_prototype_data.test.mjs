import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { afterEach, describe, expect, it } from 'vitest';

const scriptPath = path.resolve(process.cwd(), 'scripts', 'consolidate_prototype_data.mjs');
let tempDir;

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  tempDir = undefined;
});

describe('consolidate_prototype_data', () => {
  it('creates an import workbook and preserves legacy history for review', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dewas-migration-test-'));
    const dewasPath = path.join(tempDir, 'dewas.json');
    const historyPath = path.join(tempDir, 'history.json');
    const history = [
      {
        id: 5,
        dewas_blu_id: 11,
        nama_pejabat: 'Nama Sintetis',
        mulai_menjabat: '2024-01-02',
        selesai_menjabat: null,
        is_aktif: true,
        catatan: null,
        link_sk: null,
      },
    ];
    const rows = [
      {
        id: 11,
        nama_blu: 'Universitas Contoh',
        periode_tahun: '2024-2029',
        unsur_dewas: 'Kemenkeu',
        nama_dewas: 'Ex Officio',
        nama_tanpa_ex_officio: 'Nama Sintetis',
        jabatan_dewas: 'Kepala Kantor Contoh',
        no_sk_pengangkatan: '123/2024',
        tanggal_sk_pengangkatan: '2024-01-01',
        tanggal_sk_mulai_berlaku: '2024-01-02',
        akhir_masa_jabatan: '2029-01-02',
        link_dokumen_sk_penetapan: 'https://example.test/sk.pdf',
        link_kontrak_kinerja: 'https://example.test/kontrak.pdf',
        status_remunerasi: 'Sudah',
      },
      {
        id: 12,
        nama_blu: 'Universitas Contoh',
        periode_tahun: '2024-2029',
        unsur_dewas: 'Tenaga Ahli',
        nama_dewas: 'Nama Orang Sintetis',
        nama_tanpa_ex_officio: 'Nama Orang Sintetis',
        jabatan_dewas: 'Anggota',
        no_sk_pengangkatan: 'Proses',
        status_remunerasi: 'Sudah',
      },
    ];
    fs.writeFileSync(dewasPath, JSON.stringify(rows));
    fs.writeFileSync(historyPath, JSON.stringify(history));

    execFileSync(process.execPath, [scriptPath, dewasPath, historyPath], { cwd: tempDir });

    const outputDir = path.join(tempDir, 'migration_output');
    const consolidated = JSON.parse(
      fs.readFileSync(path.join(outputDir, 'consolidated.json'), 'utf8'),
    );
    const preservedHistory = JSON.parse(
      fs.readFileSync(path.join(outputDir, 'legacy_history.json'), 'utf8'),
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(path.join(outputDir, 'penugasan_import.xlsx'));
    const worksheet = workbook.worksheets[0];

    expect(consolidated.penugasan_import).toHaveLength(2);
    expect(consolidated.penugasan_import[0]).toMatchObject({
      unsur: 'Kementerian Keuangan',
      tipe_kursi: 'ex_officio',
      nama_orang: 'Nama Sintetis',
      status_sk: 'terbit',
    });
    expect(consolidated.penugasan_import[1]).toMatchObject({
      tipe_kursi: 'personal',
      status_sk: 'proses',
      nomor_sk: '',
    });
    expect(preservedHistory).toEqual(history);
    expect(worksheet.getRow(1).values.slice(1)).toEqual([
      'nama_blu',
      'unsur',
      'jabatan',
      'tipe_kursi',
      'nama_orang',
      'periode_tahun',
      'status_sk',
      'nomor_sk',
      'tanggal_sk',
      'mulai',
      'akhir',
      'link_sk',
    ]);
    expect(worksheet.getRow(2).getCell(4).value).toBe('ex_officio');
  });
});
