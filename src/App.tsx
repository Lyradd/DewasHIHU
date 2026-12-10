import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { isDemoMode, supabase } from '@/lib/supabase';
import {
  fetchDashboardStats,
  fetchNotifications,
  fetchPtnBluList,
  searchAllPenugasan,
  searchPenugasan,
} from '@/services/dataService';
import { exportFilteredExcel, exportOpenFormat } from '@/services/exportImportService';
import { HeaderNav, type ActiveTab } from '@/components/HeaderNav';
import { LoginView } from '@/components/LoginView';
import { DataDewasPanel } from '@/components/DataDewasPanel';
import {
  ArsipModal,
  DetailPenugasanModal,
  FormPenugasanModal,
  GantiPejabatModal,
} from '@/components/PenugasanModals';
import { StatistikPanel } from '@/components/StatistikPanel';
import {
  AccountSettingsPanel,
  AuditLogPanel,
  MasterBluPanel,
  NotificationsPanel,
  UsersPanel,
} from '@/components/AdminPanels';
import type {
  DashboardStats,
  PenugasanView,
  PtnBlu,
  SearchFilterParams,
} from '@/types/database';

const DEFAULT_FILTERS: SearchFilterParams = {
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

function parseFiltersFromUrl(): SearchFilterParams {
  const sp = new URLSearchParams(window.location.search);
  return {
    ...DEFAULT_FILTERS,
    search: sp.get('q') ?? '',
    bluId: sp.get('blu') ? Number(sp.get('blu')) : null,
    unsur: (sp.get('unsur') as SearchFilterParams['unsur']) ?? '',
    statusSk: (sp.get('sk') as SearchFilterParams['statusSk']) ?? '',
    tahunMulai: sp.get('mulai') ? Number(sp.get('mulai')) : null,
    tahunAkhir: sp.get('akhir') ? Number(sp.get('akhir')) : null,
    statusMasa: (sp.get('masa') as SearchFilterParams['statusMasa']) ?? '',
    statusRemunerasi: (sp.get('remun') as SearchFilterParams['statusRemunerasi']) ?? '',
    tipeKursi: (sp.get('kursi') as SearchFilterParams['tipeKursi']) ?? '',
  };
}

function syncFiltersToUrl(filters: SearchFilterParams) {
  const sp = new URLSearchParams();
  if (filters.search) sp.set('q', filters.search);
  if (filters.bluId) sp.set('blu', String(filters.bluId));
  if (filters.unsur) sp.set('unsur', filters.unsur);
  if (filters.statusSk) sp.set('sk', filters.statusSk);
  if (filters.tahunMulai) sp.set('mulai', String(filters.tahunMulai));
  if (filters.tahunAkhir) sp.set('akhir', String(filters.tahunAkhir));
  if (filters.statusMasa) sp.set('masa', filters.statusMasa);
  if (filters.statusRemunerasi) sp.set('remun', filters.statusRemunerasi);
  if (filters.tipeKursi) sp.set('kursi', filters.tipeKursi);
  const qs = sp.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  window.history.replaceState(null, '', nextUrl);
}

function MainWorkspace() {
  const { loading, profile, idleWarning, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('data');
  const [filters, setFilters] = useState<SearchFilterParams>(parseFiltersFromUrl);
  const [bluList, setBluList] = useState<PtnBlu[]>([]);
  const [items, setItems] = useState<PenugasanView[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingTable, setLoadingTable] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Modals
  const [detailRow, setDetailRow] = useState<PenugasanView | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<PenugasanView | null>(null);
  const [gantiRow, setGantiRow] = useState<PenugasanView | null>(null);
  const [arsipRow, setArsipRow] = useState<PenugasanView | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBlu = useCallback(async () => {
    try {
      setBluList(await fetchPtnBluList());
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }, [notify]);

  const loadData = useCallback(async () => {
    setLoadingTable(true);
    try {
      const res = await searchPenugasan(filters);
      setItems(res.items);
      setTotalCount(res.total_count);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoadingTable(false);
    }
  }, [filters, notify]);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      setStats(await fetchDashboardStats());
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoadingStats(false);
    }
  }, [notify]);

  const loadNotifCount = useCallback(async () => {
    try {
      const list = await fetchNotifications();
      setUnreadNotifCount(list.filter((n) => !n.dibaca).length);
    } catch {
      setUnreadNotifCount(0);
    }
  }, []);

  useEffect(() => {
    if (!profile) return;
    void loadBlu();
    void loadNotifCount();
  }, [profile, loadBlu, loadNotifCount]);

  useEffect(() => {
    if (!profile) return;
    syncFiltersToUrl(filters);
    void loadData();
  }, [profile, filters, loadData]);

  useEffect(() => {
    if (!profile || activeTab !== 'stats') return;
    void loadStats();
  }, [profile, activeTab, loadStats]);

  // Langganan Supabase Realtime berbasis perubahan (menggantikan polling 5 detik, Bagian 7.2)
  useEffect(() => {
    if (!profile || !supabase) return;
    const channel = supabase
      .channel('dewas-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'penugasan' }, () => {
        void loadData();
        if (activeTab === 'stats') void loadStats();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'riwayat_penggantian' }, () => {
        void loadData();
      })
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [profile, activeTab, loadData, loadStats]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-600">
        Memeriksa sesi autentikasi...
      </div>
    );
  }

  if (!profile) {
    return <LoginView />;
  }

  const updateFilters = (patch: Partial<SearchFilterParams>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleExport = async (kind: 'excel' | 'csv' | 'json') => {
    try {
      const allFilteredItems = await searchAllPenugasan(filters);
      if (kind === 'excel') await exportFilteredExcel(allFilteredItems);
      else await exportOpenFormat(allFilteredItems, kind);
      notify(`Ekspor ${kind.toUpperCase()} berhasil diunduh.`, 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <HeaderNav
        profile={profile}
        activeTab={activeTab}
        unreadNotifications={unreadNotifCount}
        onSelectTab={setActiveTab}
        onAddNew={() => {
          setEditingRow(null);
          setFormModalOpen(true);
        }}
        onExportExcel={() => void handleExport('excel')}
        onExportCsv={() => void handleExport('csv')}
        onExportJson={() => void handleExport('json')}
        onSignOut={() => void signOut()}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4">
        {isDemoMode && (
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
            <strong>Mode Demo Lokal:</strong> Anda sedang menguji aplikasi dengan data simulasi (53 PTN BLU). Perubahan disimpan sementara di memori browser.
          </div>
        )}

        {profile.wajib_ganti_sandi && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <strong>Wajib Ganti Kata Sandi:</strong> Demi keamanan, segera ganti kata sandi awal Anda.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className="px-3 py-1 rounded-lg bg-amber-700 text-white font-semibold"
            >
              Buka Akun Saya
            </button>
          </div>
        )}

        {idleWarning && (
          <div role="status" className="p-3 rounded-xl bg-amber-100 border border-amber-300 text-xs text-amber-900">
            Sesi Anda akan berakhir dalam 1 menit karena tidak ada aktivitas. Gerakkan kursor untuk tetap masuk.
          </div>
        )}

        {activeTab === 'data' && (
          <DataDewasPanel
            role={profile.peran}
            bluList={bluList}
            items={items}
            totalCount={totalCount}
            loading={loadingTable}
            filters={filters}
            onChangeFilters={updateFilters}
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            onViewDetail={setDetailRow}
            onEditRow={(r) => {
              setEditingRow(r);
              setFormModalOpen(true);
            }}
            onGantiPejabat={setGantiRow}
          />
        )}

        {activeTab === 'stats' && (
          <StatistikPanel
            stats={stats}
            loading={loadingStats}
            onDrillDown={(patch) => {
              setFilters({ ...DEFAULT_FILTERS, ...patch });
              setActiveTab('data');
            }}
          />
        )}

        {activeTab === 'blu' && (
          <MasterBluPanel
            bluList={bluList}
            onReloadBlu={() => void loadBlu()}
            onReloadData={() => void loadData()}
            onNotify={notify}
          />
        )}

        {activeTab === 'users' && <UsersPanel onNotify={notify} />}
        {activeTab === 'audit' && <AuditLogPanel />}
        {activeTab === 'notifications' && (
          <NotificationsPanel onChanged={() => void loadNotifCount()} />
        )}
        {activeTab === 'account' && <AccountSettingsPanel onNotify={notify} />}
      </main>

      {detailRow && (
        <DetailPenugasanModal
          row={detailRow}
          role={profile.peran}
          onClose={() => setDetailRow(null)}
          onOpenEdit={(r) => {
            setEditingRow(r);
            setFormModalOpen(true);
          }}
          onOpenGanti={setGantiRow}
          onOpenArsip={setArsipRow}
          onRestored={() => void loadData()}
          onNotify={notify}
        />
      )}

      {formModalOpen && (
        <FormPenugasanModal
          editingRow={editingRow}
          bluList={bluList}
          onClose={() => setFormModalOpen(false)}
          onSaved={() => void loadData()}
          onNotify={notify}
        />
      )}

      {gantiRow && (
        <GantiPejabatModal
          row={gantiRow}
          onClose={() => setGantiRow(null)}
          onSaved={() => void loadData()}
          onNotify={notify}
        />
      )}

      {arsipRow && (
        <ArsipModal
          row={arsipRow}
          onClose={() => setArsipRow(null)}
          onSaved={() => void loadData()}
          onNotify={notify}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-white ${
            toast.type === 'success' ? 'bg-emerald-800' : 'bg-rose-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Tutup notifikasi">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainWorkspace />
    </AuthProvider>
  );
}
