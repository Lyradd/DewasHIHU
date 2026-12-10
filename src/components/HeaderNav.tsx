import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Database,
  Download,
  LogOut,
  Plus,
  Settings,
  Users,
} from 'lucide-react';
import { PERMISSIONS, ROLE_LABELS } from '@/lib/businessRules';
import type { PenggunaProfile } from '@/types/database';

export type ActiveTab =
  | 'data'
  | 'stats'
  | 'blu'
  | 'notifications'
  | 'users'
  | 'audit'
  | 'account';

interface HeaderNavProps {
  profile: PenggunaProfile;
  activeTab: ActiveTab;
  unreadNotifications: number;
  onSelectTab: (tab: ActiveTab) => void;
  onAddNew: () => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onSignOut: () => void;
}

export function HeaderNav({
  profile,
  activeTab,
  unreadNotifications,
  onSelectTab,
  onAddNew,
  onExportExcel,
  onExportCsv,
  onExportJson,
  onSignOut,
}: HeaderNavProps) {
  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode; visible: boolean; badge?: number }> = [
    { id: 'data', label: 'Data Dewas', icon: <Database className="w-4 h-4" />, visible: true },
    { id: 'stats', label: 'Statistik', icon: <BarChart3 className="w-4 h-4" />, visible: true },
    {
      id: 'notifications',
      label: 'Notifikasi',
      icon: <Bell className="w-4 h-4" />,
      visible: true,
      badge: unreadNotifications,
    },
    {
      id: 'blu',
      label: 'Master PTN BLU',
      icon: <Building2 className="w-4 h-4" />,
      visible: PERMISSIONS.canManageBlu(profile.peran),
    },
    {
      id: 'users',
      label: 'Kelola Akun',
      icon: <Users className="w-4 h-4" />,
      visible: PERMISSIONS.canManageUsers(profile.peran),
    },
    {
      id: 'audit',
      label: 'Audit Log',
      icon: <ClipboardList className="w-4 h-4" />,
      visible: PERMISSIONS.canViewAudit(profile.peran),
    },
    {
      id: 'account',
      label: 'Akun Saya',
      icon: <Settings className="w-4 h-4" />,
      visible: true,
    },
  ];

  return (
    <header className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/logo-kemdiktisaintek.png"
            alt="Logo Kemdiktisaintek"
            className="w-10 h-10 rounded-lg bg-white p-1 object-contain shrink-0"
          />
          <div>
            <h1 className="text-base font-bold leading-tight tracking-tight">DEWAS-HIHU</h1>
            <p className="text-[11px] text-emerald-100">History Hub Dewan Pengawas PTN BLU</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PERMISSIONS.canEditData(profile.peran) && (
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-semibold shadow-sm focus:outline-none focus:ring-2 focus:ring-white"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah Dewas
            </button>
          )}

          <div className="inline-flex rounded-lg overflow-hidden border border-emerald-500/40 bg-emerald-950/30">
            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hover:bg-emerald-700/60 focus:outline-none focus:ring-2 focus:ring-white"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Excel
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="px-2.5 py-1.5 text-xs font-medium border-l border-emerald-500/40 hover:bg-emerald-700/60 focus:outline-none focus:ring-2 focus:ring-white"
              title="Ekspor format terbuka CSV"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="px-2.5 py-1.5 text-xs font-medium border-l border-emerald-500/40 hover:bg-emerald-700/60 focus:outline-none focus:ring-2 focus:ring-white"
              title="Ekspor format terbuka JSON"
            >
              JSON
            </button>
          </div>

          <div className="flex items-center gap-2 pl-2 border-l border-emerald-500/40">
            <div className="text-right">
              <div className="text-xs font-semibold leading-tight">{profile.username}</div>
              <div className="text-[10px] text-emerald-200">{ROLE_LABELS[profile.peran]}</div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Keluar dari sistem"
              className="p-2 rounded-lg hover:bg-emerald-700/70 text-emerald-100 hover:text-white focus:outline-none focus:ring-2 focus:ring-white"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <nav aria-label="Navigasi Utama" className="bg-emerald-950/40 border-t border-emerald-700/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1 py-1.5">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition focus:outline-none focus:ring-2 focus:ring-white ${
                    isActive
                      ? 'bg-white text-emerald-900 font-semibold shadow-sm'
                      : 'text-emerald-100 hover:bg-emerald-800/60'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </nav>
    </header>
  );
}
