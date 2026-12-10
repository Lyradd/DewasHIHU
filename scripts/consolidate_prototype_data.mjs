#!/usr/bin/env node
/**
 * Skrip Konsolidasi & Rekonsiliasi Data Prototipe DEWAS-HIHU (Fase 5 Action Plan)
 *
 * Cara pakai:
 *   node scripts/consolidate_prototype_data.mjs <path-dewas-blu.json> [path-riwayat.json]
 *
 * Menghasilkan:
 *   - migration_output/consolidated.json  (entitas ternormalisasi siap impor)
 *   - migration_output/reconciliation_report.md (laporan potensi duplikat orang & ringkasan migrasi)
 */
import fs from 'node:fs';
import path from 'node:path';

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

const [, , dewasPath, historyPath] = process.argv;
if (!dewasPath) {
  console.error('Pemakaian: node scripts/consolidate_prototype_data.mjs <dewas_blu.json> [riwayat.json]');
  process.exit(1);
}

const dewasRows = JSON.parse(fs.readFileSync(dewasPath, 'utf8'));
const historyRows = historyPath ? JSON.parse(fs.readFileSync(historyPath, 'utf8')) : [];

const peopleByNorm = new Map();
const fuzzyWarnings = [];
const bluSet = new Map();

for (const row of dewasRows) {
  const bluName = (row.nama_blu || '').trim();
  if (bluName && !bluSet.has(bluName)) {
    bluSet.set(bluName, {
      nama: bluName,
      status_remunerasi: row.status_remunerasi || 'Belum',
      link_kontrak_kinerja: row.link_kontrak_kinerja || null,
    });
  }

  const rawName = (row.nama_tanpa_ex_officio || row.nama_dewas || '').trim();
  if (!rawName || rawName.toLowerCase() === 'ex officio') continue;

  const norm = normalizeName(rawName);
  if (!norm) continue;

  if (!peopleByNorm.has(norm)) {
    // Cek kemiripan dengan entitas yang sudah tercatat
    for (const [existingNorm, existingObj] of peopleByNorm.entries()) {
      const sim = similarity(norm, existingNorm);
      if (sim >= 0.82 && sim < 1) {
        fuzzyWarnings.push({
          nama_a: existingObj.contoh_nama,
          nama_b: rawName,
          skor: Number(sim.toFixed(2)),
        });
      }
    }
    peopleByNorm.set(norm, {
      nama_normalisasi: norm,
      contoh_nama: rawName,
      variasi_penulisan: new Set([rawName]),
      kemunculan: 1,
    });
  } else {
    const entry = peopleByNorm.get(norm);
    entry.variasi_penulisan.add(rawName);
    entry.kemunculan += 1;
  }
}

const outDir = path.resolve('migration_output');
fs.mkdirSync(outDir, { recursive: true });

const consolidated = {
  ringkasan: {
    total_baris_dewas_blu: dewasRows.length,
    total_baris_riwayat: historyRows.length,
    total_ptn_blu: bluSet.size,
    total_orang_unik_terkonsolidasi: peopleByNorm.size,
    peringatan_kemiripan_nama: fuzzyWarnings.length,
  },
  ptn_blu: Array.from(bluSet.values()),
  orang: Array.from(peopleByNorm.values()).map((o) => ({
    ...o,
    variasi_penulisan: Array.from(o.variasi_penulisan),
  })),
  fuzzy_warnings: fuzzyWarnings,
};

fs.writeFileSync(path.join(outDir, 'consolidated.json'), JSON.stringify(consolidated, null, 2));

const reportLines = [
  '# Laporan Rekonsiliasi & Konsolidasi Migrasi DEWAS-HIHU',
  '',
  `- Total baris \`dewas_blu\` sumber: **${dewasRows.length}**`,
  `- Total baris \`riwayat_pejabat_ex_officio\` sumber: **${historyRows.length}**`,
  `- Total PTN BLU unik: **${bluSet.size}**`,
  `- Total entitas orang unik terkonsolidasi: **${peopleByNorm.size}**`,
  '',
  '## Potensi Duplikat Nama (Perlu Verifikasi Manual)',
  ...(fuzzyWarnings.length
    ? fuzzyWarnings.map((w) => `- "${w.nama_a}" vs "${w.nama_b}" (skor kemiripan: ${w.skor})`)
    : ['- Tidak ditemukan kandidat kemiripan di atas ambang 0.82.']),
];

fs.writeFileSync(path.join(outDir, 'reconciliation_report.md'), reportLines.join('\n'));
console.log(`Selesai. Output tersimpan di ${outDir}`);
