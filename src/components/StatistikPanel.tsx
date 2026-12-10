import { useMemo, useState } from 'react';
import { shortenUnsur } from '@/lib/businessRules';
import type { DashboardStats, SearchFilterParams } from '@/types/database';

interface StatistikPanelProps {
  stats: DashboardStats | null;
  loading: boolean;
  onDrillDown: (filters: Partial<SearchFilterParams>) => void;
}

export function StatistikPanel({ stats, loading, onDrillDown }: StatistikPanelProps) {
  const [personQuery, setPersonQuery] = useState('');
  const [personFilter, setPersonFilter] = useState<'all' | 'multi' | 'single'>('all');

  const filteredPeople = useMemo(() => {
    if (!stats) return [];
    const q = personQuery.trim().toLowerCase();
    return stats.people.filter((p) => {
      if (personFilter === 'multi' && p.jumlah_blu < 2) return false;
      if (personFilter === 'single' && p.jumlah_blu !== 1) return false;
      if (q) {
        const hay = `${p.nama} ${p.daftar_blu.map((b) => b.nama_blu).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stats, personQuery, personFilter]);

  if (loading || !stats) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Memuat statistik dari basis data...
      </div>
    );
  }

  const s = stats.summary;
  const totalPenugasan = Math.max(1, s.total_penugasan);
  const totalBluMaster = Math.max(1, s.total_blu_master);
  const skPct = Math.round((s.dengan_dokumen_sk / totalPenugasan) * 100);
  const kontrakPct = Math.round((s.blu_dengan_kontrak / totalBluMaster) * 100);
  const multiBluCount = stats.people.filter((p) => p.jumlah_blu >= 2).length;
  const maxYearVal = Math.max(1, ...stats.end_years.map((y) => y.jumlah));

  return (
    <div className="space-y-6">
      {/* KPI Cards (klik untuk drill-down ke daftar data, FR-STA-06) */}
      <section aria-label="Statistik Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Orang Unik & Rangkap</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{stats.people.length}</div>
          <div className="text-xs text-emerald-700 font-medium mt-1">
            {multiBluCount} orang aktif di &ge; 2 PTN BLU
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Komposisi Tipe Kursi</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{s.ex_officio_count} Ex Officio</div>
          <div className="text-xs text-slate-600 mt-1">vs {s.personal_count} kursi Personal</div>
        </div>

        <button
          type="button"
          onClick={() => onDrillDown({ statusSk: 'proses' })}
          className="text-left bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:border-emerald-400 transition"
        >
          <div className="text-xs font-medium text-slate-500">Kelengkapan Dokumen SK</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{skPct}%</div>
          <div className="text-xs text-slate-600 mt-1">
            {s.dengan_dokumen_sk} / {s.total_penugasan} ada SK •{' '}
            <span className="text-amber-700 font-semibold">{s.sk_proses} SK proses</span>
          </div>
        </button>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Kontrak Kinerja PTN BLU</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{kontrakPct}%</div>
          <div className="text-xs text-slate-600 mt-1">
            {s.blu_dengan_kontrak} / {s.total_blu_master} PTN BLU memiliki kontrak
          </div>
        </div>
      </section>

      {/* Status Masa Jabatan (klik untuk drill-down) */}
      <section aria-label="Status Masa Jabatan" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onDrillDown({ statusMasa: 'active' })}
          className="text-left p-4 rounded-2xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100/70 transition"
        >
          <div className="text-xs font-semibold text-emerald-800">Aktif (&gt; {s.ambang_hari} hr)</div>
          <div className="text-2xl font-bold text-emerald-950 mt-1">{s.status_aktif}</div>
        </button>
        <button
          type="button"
          onClick={() => onDrillDown({ statusMasa: 'soon' })}
          className="text-left p-4 rounded-2xl bg-amber-50 border border-amber-200 hover:bg-amber-100/70 transition"
        >
          <div className="text-xs font-semibold text-amber-800">Segera Berakhir (&le; {s.ambang_hari} hr)</div>
          <div className="text-2xl font-bold text-amber-950 mt-1">{s.status_segera_berakhir}</div>
        </button>
        <button
          type="button"
          onClick={() => onDrillDown({ statusMasa: 'expired' })}
          className="text-left p-4 rounded-2xl bg-rose-50 border border-rose-200 hover:bg-rose-100/70 transition"
        >
          <div className="text-xs font-semibold text-rose-800">Sudah Berakhir</div>
          <div className="text-2xl font-bold text-rose-950 mt-1">{s.status_berakhir}</div>
        </button>
        <button
          type="button"
          onClick={() => onDrillDown({ statusMasa: 'unknown' })}
          className="text-left p-4 rounded-2xl bg-slate-100 border border-slate-200 hover:bg-slate-200/70 transition"
        >
          <div className="text-xs font-semibold text-slate-700">Belum Ada Tanggal</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{s.status_tanpa_tanggal}</div>
        </button>
      </section>

      {/* Grafik Sebaran */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Sebaran Akhir Masa Jabatan per Tahun</h2>
            <p className="text-xs text-slate-500">Perencanaan perpanjangan dan pergantian Dewas</p>
          </div>
          <div className="space-y-2.5">
            {stats.end_years.map((y) => (
              <div key={y.tahun} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700">{y.tahun}</span>
                  <span className="font-semibold text-slate-900">{y.jumlah} Dewas</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full"
                    style={{ width: `${Math.round((y.jumlah / maxYearVal) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Sebaran Unsur & Status SK</h2>
            <p className="text-xs text-slate-500">Perbandingan unsur serta kesiapan SK Pengangkatan</p>
          </div>
          <div className="space-y-3">
            {stats.unsur_breakdown.map((u) => {
              const pct = Math.round((u.total / totalPenugasan) * 100);
              return (
                <div key={u.unsur} className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800">{shortenUnsur(u.unsur)}</span>
                    <span className="text-slate-600">
                      {u.total} kursi ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex gap-4 text-[11px] text-slate-500">
                    <span>
                      Ex Officio: <strong>{u.ex_officio}</strong>
                    </span>
                    <span>
                      SK Proses: <strong>{u.sk_proses}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Daftar Orang Unik & Rangkap Jabatan (FR-STA-02) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Daftar Orang & Rangkap Jabatan</h2>
            <p className="text-xs text-slate-500">Dihitung berdasarkan entitas master orang</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="search"
              value={personQuery}
              onChange={(e) => setPersonQuery(e.target.value)}
              placeholder="Cari nama orang atau PTN BLU..."
              className="px-3 py-1.5 border border-slate-300 rounded-lg"
            />
            <select
              aria-label="Filter jumlah BLU"
              value={personFilter}
              onChange={(e) => setPersonFilter(e.target.value as 'all' | 'multi' | 'single')}
              className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">Semua ({stats.people.length})</option>
              <option value="multi">Rangkap &ge; 2 BLU ({multiBluCount})</option>
              <option value="single">1 PTN BLU</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5">Nama</th>
                <th className="px-4 py-2.5 text-center">Jumlah BLU</th>
                <th className="px-4 py-2.5">Penugasan PTN BLU</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredPeople.map((p) => (
                <tr key={p.orang_id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{p.nama}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full font-bold ${
                        p.jumlah_blu >= 2
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {p.jumlah_blu} PTN BLU
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {p.daftar_blu.map((b) => (
                        <span
                          key={`${p.orang_id}-${b.blu_id}`}
                          className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700"
                        >
                          {b.nama_blu}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Kursi Kosong / Tanpa Pemegang (FR-STA-05) */}
      {stats.kursi_kosong.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
          <h2 className="text-sm font-bold text-slate-900">
            Kursi Belum Terdefinisi Pemegangnya ({stats.kursi_kosong.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {stats.kursi_kosong.map((k) => (
              <div key={k.kursi_id} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                <div className="font-semibold text-slate-900">{k.nama_blu}</div>
                <div className="text-slate-700">
                  {k.jabatan} ({shortenUnsur(k.unsur)})
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
