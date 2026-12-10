#!/usr/bin/env node
/**
 * Skrip Konsolidasi & Rekonsiliasi Data Prototipe DEWAS-HIHU (Fase 5 Action Plan)
 *
 * Cara pakai:
 *   node scripts/consolidate_prototype_data.mjs <path-dewas-blu.json> [path-riwayat.json]
 *
 * Menghasilkan:
 *   - migration_output/consolidated.json (ringkasan dan kandidat master)
 *   - migration_output/penugasan_import.xlsx (pemetaan awal sesuai templat impor aplikasi)
 *   - migration_output/legacy_history.json (riwayat sumber yang dipertahankan apa adanya)
 *   - migration_output/reconciliation_report.md (peringatan untuk tinjauan manual)
 */
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

function normalizeName(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(
      /\b(prof|dr|drs|dra|ir|h|hj|sh|mh|se|mm|msi|mba|msc|phd|ph\.d|sp|m\.pd|s\.pd|m\.si|s\.e|m\.m|s\.h|m\.h|ak|ca|cpa|st|mt|m\.t|s\.t|kom|m\.kom|s\.kom|apt|drg|kes|m\.kes)\b\.?/gi,
      ' ',
    )
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function similarity(a, b) {
  if (!a && !b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (!maxLen) return 0;
  return 1 - levenshtein(a, b) / maxLen;
}

function normalizeUnsur(raw) {
  const value = String(raw ?? '').trim().toLowerCase();
  if (value.includes('pendidikan tinggi') || value === 'kemdiktisaintek') {
    return 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi';
  }
  if (value.includes('keuangan') || value === 'kemenkeu') return 'Kementerian Keuangan';
  if (value === 'tenaga ahli') return 'Tenaga Ahli';
  return String(raw ?? '').trim();
}

const [, , dewasPath, historyPath] = process.argv;
if (!dewasPath) {
  console.error('Pemakaian: node scripts/consolidate_prototype_data.mjs <dewas_blu.json> [riwayat.json]');
  process.exit(1);
}

const dewasRows = JSON.parse(fs.readFileSync(dewasPath, 'utf8'));
const historyRows = historyPath ? JSON.parse(fs.readFileSync(historyPath, 'utf8')) : [];
if (!Array.isArray(dewasRows) || !Array.isArray(historyRows)) {
  throw new Error('Berkas sumber harus berisi array JSON.');
}

const historiesByDewasId = new Map();
for (const history of historyRows) {
  const key = String(history.dewas_blu_id ?? '');
  const historyList = historiesByDewasId.get(key) ?? [];
  historyList.push(history);
  historiesByDewasId.set(key, historyList);
}
for (const historyList of historiesByDewasId.values()) {
  historyList.sort((a, b) => {
    if (Boolean(a.is_aktif) !== Boolean(b.is_aktif)) return a.is_aktif ? -1 : 1;
    return String(b.mulai_menjabat ?? '').localeCompare(String(a.mulai_menjabat ?? ''));
  });
}

const peopleByNorm = new Map();
const fuzzyWarnings = [];
const mappingWarnings = [];
const bluSet = new Map();
const importRows = [];

function addPerson(rawName) {
  const name = String(rawName ?? '').trim();
  if (!name || /^ex\s*officio$/i.test(name)) return;
  const norm = normalizeName(name);
  if (!norm) return;

  if (!peopleByNorm.has(norm)) {
    for (const [existingNorm, existingObj] of peopleByNorm.entries()) {
      const sim = similarity(norm, existingNorm);
      if (sim >= 0.82 && sim < 1) {
        fuzzyWarnings.push({
          nama_a: existingObj.contoh_nama,
          nama_b: name,
          skor: Number(sim.toFixed(2)),
        });
      }
    }
    peopleByNorm.set(norm, {
      nama_normalisasi: norm,
      contoh_nama: name,
      variasi_penulisan: new Set([name]),
      kemunculan: 1,
    });
  } else {
    const entry = peopleByNorm.get(norm);
    entry.variasi_penulisan.add(name);
    entry.kemunculan += 1;
  }
}

for (const row of dewasRows) {
  const bluName = (row.nama_blu || '').trim();
  if (bluName && !bluSet.has(bluName)) {
    bluSet.set(bluName, {
      nama: bluName,
      status_remunerasi: row.status_remunerasi || 'Belum',
      link_kontrak_kinerja: row.link_kontrak_kinerja || null,
    });
  }

  const isExOfficio = /^ex\s*officio$/i.test(String(row.nama_dewas ?? '').trim());
  const matchingHistory = historiesByDewasId.get(String(row.id ?? '')) ?? [];
  const activeHistory = matchingHistory.find((history) => history.is_aktif);
  const personName = isExOfficio
    ? String(row.nama_tanpa_ex_officio || activeHistory?.nama_pejabat || '').trim()
    : String(row.nama_dewas || row.nama_tanpa_ex_officio || '').trim();
  addPerson(personName);

  const unsur = normalizeUnsur(row.unsur_dewas);
  const validUnsurs = new Set([
    'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
    'Kementerian Keuangan',
    'Tenaga Ahli',
  ]);
  if (!validUnsurs.has(unsur)) {
    mappingWarnings.push(`Baris sumber ${row.id ?? '?'}: unsur "${unsur || '(kosong)'}" perlu dipetakan.`);
  }
  if (!bluName) mappingWarnings.push(`Baris sumber ${row.id ?? '?'}: nama PTN BLU kosong.`);

  const skNumber = String(row.no_sk_pengangkatan ?? '').trim();
  const isSkProcess = !skNumber || /proses/i.test(skNumber);
  const tanggalSk = row.tanggal_sk_pengangkatan || '';
  const tanggalMulai = row.tanggal_sk_mulai_berlaku || '';
  const akhir = row.akhir_masa_jabatan || '';
  if (!isSkProcess && (!tanggalSk || !tanggalMulai)) {
    mappingWarnings.push(`Baris sumber ${row.id ?? '?'}: SK terbit belum memiliki tanggal lengkap.`);
  }
  if (isExOfficio && !personName) {
    mappingWarnings.push(`Baris sumber ${row.id ?? '?'}: pemegang Ex Officio belum teridentifikasi.`);
  }

  importRows.push({
    nama_blu: bluName,
    unsur,
    jabatan: String(row.jabatan_dewas ?? '').trim(),
    tipe_kursi: isExOfficio ? 'ex_officio' : 'personal',
    nama_orang: personName,
    periode_tahun: String(row.periode_tahun ?? '').trim(),
    status_sk: isSkProcess ? 'proses' : 'terbit',
    nomor_sk: isSkProcess ? '' : skNumber,
    tanggal_sk: isSkProcess ? '' : tanggalSk,
    mulai: tanggalMulai,
    akhir,
    link_sk: String(row.link_dokumen_sk_penetapan ?? '').trim(),
  });
}

for (const history of historyRows) addPerson(history.nama_pejabat);

const outDir = path.resolve('migration_output');
fs.mkdirSync(outDir, { recursive: true });

const consolidated = {
  ringkasan: {
    total_baris_dewas_blu: dewasRows.length,
    total_baris_riwayat: historyRows.length,
    total_ptn_blu: bluSet.size,
    total_orang_unik_terkonsolidasi: peopleByNorm.size,
    peringatan_kemiripan_nama: fuzzyWarnings.length,
    peringatan_pemetaan: mappingWarnings.length,
    total_baris_pemetaan_penugasan: importRows.length,
  },
  ptn_blu: Array.from(bluSet.values()),
  orang: Array.from(peopleByNorm.values()).map((o) => ({
    ...o,
    variasi_penulisan: Array.from(o.variasi_penulisan),
  })),
  penugasan_import: importRows,
  riwayat_sumber_file: 'legacy_history.json',
  fuzzy_warnings: fuzzyWarnings,
  mapping_warnings: mappingWarnings,
};

fs.writeFileSync(path.join(outDir, 'consolidated.json'), JSON.stringify(consolidated, null, 2));
fs.writeFileSync(path.join(outDir, 'legacy_history.json'), JSON.stringify(historyRows, null, 2));

const workbook = new ExcelJS.Workbook();
const worksheet = workbook.addWorksheet('Template Impor Dewas');
const importColumns = [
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
];
worksheet.addRow(importColumns);
for (const row of importRows) {
  worksheet.addRow(importColumns.map((column) => row[column]));
}
await workbook.xlsx.writeFile(path.join(outDir, 'penugasan_import.xlsx'));

const reportLines = [
  '# Laporan Rekonsiliasi & Konsolidasi Migrasi DEWAS-HIHU',
  '',
  `- Total baris \`dewas_blu\` sumber: **${dewasRows.length}**`,
  `- Total baris \`riwayat_pejabat_ex_officio\` sumber: **${historyRows.length}**`,
  `- Total PTN BLU unik: **${bluSet.size}**`,
  `- Total entitas orang unik terkonsolidasi: **${peopleByNorm.size}**`,
  `- Total baris pemetaan awal penugasan: **${importRows.length}**`,
  `- Peringatan pemetaan yang perlu ditinjau: **${mappingWarnings.length}**`,
  '',
  '> Pemetaan ini bersifat awal. Verifikasi setiap baris sebelum impor; riwayat lama disimpan mentah dan belum dikonversi menjadi relasi riwayat produksi.',
  '',
  '## Potensi Duplikat Nama (Perlu Verifikasi Manual)',
  ...(fuzzyWarnings.length
    ? fuzzyWarnings.map((w) => `- "${w.nama_a}" vs "${w.nama_b}" (skor kemiripan: ${w.skor})`)
    : ['- Tidak ditemukan kandidat kemiripan di atas ambang 0.82.']),
  '',
  '## Peringatan Pemetaan (Perlu Verifikasi Manual)',
  ...(mappingWarnings.length ? mappingWarnings.map((warning) => `- ${warning}`) : ['- Tidak ada.']),
];

fs.writeFileSync(path.join(outDir, 'reconciliation_report.md'), reportLines.join('\n'));
console.log(`Selesai. Output tersimpan di ${outDir}`);
