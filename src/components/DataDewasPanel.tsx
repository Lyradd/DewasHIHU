import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilterX,
  History,
  Pencil,
  Search,
} from 'lucide-react';
import {
  PERMISSIONS,
  UNSUR_OPTIONS,
  formatDateIndo,
  formatDewasDisplayTitle,
  formatFullPersonName,
  shortenUnsur,
} from '@/lib/businessRules';
import { SkStatusBadge, TermStatusBadge } from '@/components/StatusBadge';
import type {
  PenugasanView,
  PeranPengguna,
  PtnBlu,
  SearchFilterParams,
  StatusMasaJabatan,
  StatusSk,
  TipeKursi,
  UnsurDewas,
} from '@/types/database';

interface DataDewasPanelProps {
  role: PeranPengguna;
  bluList: PtnBlu[];
  items: PenugasanView[];
  totalCount: number;
  loading: boolean;
  filters: SearchFilterParams;
  onChangeFilters: (next: Partial<SearchFilterParams>) => void;
  onResetFilters: () => void;
  onViewDetail: (row: PenugasanView) => void;
  onEditRow: (row: PenugasanView) => void;
  onGantiPejabat: (row: PenugasanView) => void;
}

export function DataDewasPanel({
  role,
  bluList,
  items,
  totalCount,
  loading,
  filters,
  onChangeFilters,
  onResetFilters,
  onViewDetail,
  onEditRow,
  onGantiPejabat,
}: DataDewasPanelProps) {
  const [searchDraft, setSearchDraft] = useState(filters.search);

  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchDraft !== filters.search) {
        onChangeFilters({ search: searchDraft, page: 1 });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchDraft, filters.search, onChangeFilters]);

  const totalPages = Math.max(1, Math.ceil(totalCount / filters.pageSize));
  const currentYears = Array.from({ length: 15 }, (_, idx) => 2018 + idx);

  const toggleSort = (col: SearchFilterParams['sortBy']) => {
    if (filters.sortBy === col) {
      onChangeFilters({ sortDir: filters.sortDir === 'asc' ? 'desc' : 'asc', page: 1 });
    } else {
      onChangeFilters({ sortBy: col, sortDir: 'asc', page: 1 });
    }
  };

  return (
    <div className="space-y-4">
      {/* Pencarian & 8 Filter (FR-SRC-01, FR-SRC-02) */}
      <section
        aria-label="Pencarian dan Filter Data Dewas"
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Cari nama Dewas, pejabat aktif, PTN BLU, jabatan, atau nomor SK"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Cari nama, pejabat aktif, PTN BLU, jabatan, atau No. SK..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FilterX className="w-3.5 h-3.5" />
            Reset Filter
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <select
            aria-label="Filter PTN BLU"
            value={filters.bluId ?? ''}
            onChange={(e) =>
              onChangeFilters({ bluId: e.target.value ? Number(e.target.value) : null, page: 1 })
            }
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua PTN BLU</option>
            {bluList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Unsur Dewas"
            value={filters.unsur}
            onChange={(e) => onChangeFilters({ unsur: e.target.value as UnsurDewas | '', page: 1 })}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Unsur</option>
            {UNSUR_OPTIONS.map((u) => (
              <option key={u} value={u}>
                {shortenUnsur(u)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status SK"
            value={filters.statusSk}
            onChange={(e) => onChangeFilters({ statusSk: e.target.value as StatusSk | '', page: 1 })}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Status SK</option>
            <option value="terbit">SK Terbit</option>
            <option value="proses">SK Dalam Proses</option>
          </select>

          <select
            aria-label="Filter Status Masa Jabatan"
            value={filters.statusMasa}
            onChange={(e) =>
              onChangeFilters({ statusMasa: e.target.value as StatusMasaJabatan | '', page: 1 })
            }
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Status Masa Jabatan</option>
            <option value="active">Aktif</option>
            <option value="soon">Segera Berakhir</option>
            <option value="expired">Berakhir</option>
            <option value="unknown">Belum Ada Tanggal</option>
          </select>

          <select
            aria-label="Filter Tahun Mulai"
            value={filters.tahunMulai ?? ''}
            onChange={(e) =>
              onChangeFilters({
                tahunMulai: e.target.value ? Number(e.target.value) : null,
                page: 1,
              })
            }
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Tahun Mulai</option>
            {currentYears.map((y) => (
              <option key={y} value={y}>
                Mulai {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Tahun Akhir"
            value={filters.tahunAkhir ?? ''}
            onChange={(e) =>
              onChangeFilters({
                tahunAkhir: e.target.value ? Number(e.target.value) : null,
                page: 1,
              })
            }
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Tahun Akhir</option>
            {currentYears.map((y) => (
              <option key={y} value={y}>
                Akhir {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Remunerasi"
            value={filters.statusRemunerasi}
            onChange={(e) =>
              onChangeFilters({
                statusRemunerasi: e.target.value as 'Sudah' | 'Belum' | '',
                page: 1,
              })
            }
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Status Remunerasi</option>
            <option value="Sudah">Sudah Remunerasi</option>
            <option value="Belum">Non-Remunerasi</option>
          </select>

          <select
            aria-label="Filter Tipe Kursi"
            value={filters.tipeKursi}
            onChange={(e) =>
              onChangeFilters({ tipeKursi: e.target.value as TipeKursi | '', page: 1 })
            }
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Tipe Kursi</option>
            <option value="ex_officio">Ex Officio</option>
            <option value="personal">Personal</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600">
          <span>
            Ditemukan <strong>{totalCount}</strong> penugasan sesuai filter
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.includeArchived}
              onChange={(e) => onChangeFilters({ includeArchived: e.target.checked, page: 1 })}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            Tampilkan data terarsip
          </label>
        </div>
      </section>

      {/* Tabel Desktop + Kartu Responsif Mobile (360px+) */}
      <section aria-label="Tabel Data Dewan Pengawas" className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Memuat data penugasan...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada data penugasan yang sesuai dengan pencarian atau filter Anda.
          </div>
        ) : (
          <>
            {/* Mobile card view (< md) */}
            <div className="md:hidden divide-y divide-slate-200">
              {items.map((row) => (
                <div key={row.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{formatDewasDisplayTitle(row)}</div>
                      <div className="text-slate-600">{row.nama_blu}</div>
                    </div>
                    <TermStatusBadge status={row.status_masa_jabatan} sisaHari={row.sisa_hari} />
                  </div>
                  <div className="flex flex-wrap gap-2 text-slate-600">
                    <span>{shortenUnsur(row.unsur)}</span>
                    <span>•</span>
                    <span>Pejabat: {formatFullPersonName(row)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <SkStatusBadge status={row.status_sk} />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onViewDetail(row)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                      >
                        Detail
                      </button>
                      {PERMISSIONS.canEditData(role) && !row.diarsipkan && (
                        <button
                          type="button"
                          onClick={() => onEditRow(row)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table view */}
            <div className="hidden md:block overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('nama_blu')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        PTN BLU
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('nama_orang')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Nama Dewas / Pejabat
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Jabatan & Unsur</th>
                    <th className="px-4 py-3">SK</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('akhir')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Masa Jabatan
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {items.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/80 transition ${row.diarsipkan ? 'opacity-60 bg-slate-50' : ''}`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{row.nama_blu}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.status_remunerasi === 'Sudah' ? 'Remunerasi' : 'Non-Remunerasi'}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{formatDewasDisplayTitle(row)}</div>
                        {row.tipe_kursi === 'ex_officio' && (
                          <div className="text-[11px] text-emerald-800 font-medium">
                            Pejabat aktif: {formatFullPersonName(row)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="text-slate-800">{row.jabatan}</div>
                        <div className="text-[11px] text-slate-500">{shortenUnsur(row.unsur)}</div>
                      </td>
                      <td className="px-4 py-3 align-top space-y-1">
                        <SkStatusBadge status={row.status_sk} />
                        {row.nomor_sk && (
                          <div className="text-[11px] font-mono text-slate-600">{row.nomor_sk}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top space-y-1">
                        <TermStatusBadge status={row.status_masa_jabatan} sisaHari={row.sisa_hari} />
                        <div className="text-[11px] text-slate-500">
                          {formatDateIndo(row.mulai)} — {formatDateIndo(row.akhir)}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewDetail(row)}
                            title="Lihat detail & riwayat"
                            aria-label={`Detail ${formatDewasDisplayTitle(row)}`}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {PERMISSIONS.canEditData(role) && !row.diarsipkan && (
                            <>
                              <button
                                type="button"
                                onClick={() => onGantiPejabat(row)}
                                title="Ganti Pejabat"
                                aria-label={`Ganti Pejabat ${formatDewasDisplayTitle(row)}`}
                                className="p-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditRow(row)}
                                title="Edit data"
                                aria-label={`Edit ${formatDewasDisplayTitle(row)}`}
                                className="p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginasi Sisi Server (FR-SRC-03) */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-slate-600">Baris per halaman:</span>
                <select
                  aria-label="Jumlah baris per halaman"
                  value={filters.pageSize}
                  onChange={(e) => onChangeFilters({ pageSize: Number(e.target.value), page: 1 })}
                  className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                >
                  {[10, 25, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-600">
                  Halaman <strong>{filters.page}</strong> dari <strong>{totalPages}</strong>
                </span>
                <button
                  type="button"
                  disabled={filters.page <= 1}
                  onClick={() => onChangeFilters({ page: filters.page - 1 })}
                  aria-label="Halaman sebelumnya"
                  className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={filters.page >= totalPages}
                  onClick={() => onChangeFilters({ page: filters.page + 1 })}
                  aria-label="Halaman berikutnya"
                  className="p-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
