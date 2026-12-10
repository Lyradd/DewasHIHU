import React, { useCallback, useEffect, useState } from 'react';
import { Check, Download, FileSpreadsheet, KeyRound, Plus, RefreshCw, Upload } from 'lucide-react';
import {
  ROLE_LABELS,
  formatDateIndo,
  formatDateTimeIndo,
  validatePasswordPolicy,
} from '@/lib/businessRules';
import {
  fetchAuditLogs,
  fetchNotifications,
  invokeAdminUsers,
  markNotificationRead,
  savePenugasan,
  upsertKontrakKinerja,
  upsertPtnBlu,
} from '@/services/dataService';
import {
  downloadImportTemplate,
  parseAndValidateImportExcel,
  type ParsedImportRow,
} from '@/services/exportImportService';
import { useAuth } from '@/hooks/useAuth';
import type {
  AuditLogEntry,
  NotifikasiItem,
  PenggunaProfile,
  PeranPengguna,
  PtnBlu,
} from '@/types/database';

/* -------------------------------------------------------------------------- */
/* 1. Master PTN BLU + Kontrak Kinerja + Impor Excel (FR-BLU, FR-EXP-03)      */
/* -------------------------------------------------------------------------- */
export function MasterBluPanel({
  bluList,
  onReloadBlu,
  onReloadData,
  onNotify,
}: {
  bluList: PtnBlu[];
  onReloadBlu: () => void;
  onReloadData: () => void;
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nama, setNama] = useState('');
  const [singkatan, setSingkatan] = useState('');
  const [remun, setRemun] = useState<'Sudah' | 'Belum'>('Belum');
  const [tglBerlaku, setTglBerlaku] = useState(new Date().toISOString().slice(0, 10));
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);

  // Kontrak kinerja quick-set
  const [kkBluId, setKkBluId] = useState<number>(bluList[0]?.id ?? 0);
  const [kkTahun, setKkTahun] = useState<number>(new Date().getFullYear());
  const [kkUrl, setKkUrl] = useState('');

  // Impor Excel
  const [importPreview, setImportPreview] = useState<ParsedImportRow[]>([]);
  const [importing, setImporting] = useState(false);

  const startEdit = (b: PtnBlu) => {
    setEditingId(b.id);
    setNama(b.nama);
    setSingkatan(b.singkatan ?? '');
    setRemun(b.status_remunerasi);
    setTglBerlaku(b.tanggal_berlaku_remunerasi ?? new Date().toISOString().slice(0, 10));
    setAktif(b.aktif);
  };

  const resetForm = () => {
    setEditingId(null);
    setNama('');
    setSingkatan('');
    setRemun('Belum');
    setAktif(true);
  };

  const handleSaveBlu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertPtnBlu({
        id: editingId,
        nama,
        singkatan,
        statusRemunerasi: remun,
        tanggalBerlaku: tglBerlaku,
        aktif,
      });
      onNotify(editingId ? 'PTN BLU diperbarui.' : 'PTN BLU ditambahkan.', 'success');
      resetForm();
      onReloadBlu();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKontrak = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertKontrakKinerja({ bluId: kkBluId, tahun: kkTahun, url: kkUrl });
      onNotify('Tautan Kontrak Kinerja berhasil disimpan.', 'success');
      setKkUrl('');
      onReloadData();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseAndValidateImportExcel(file, bluList);
      setImportPreview(rows);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const validImportRows = importPreview.filter((r) => r.errors.length === 0);
  const invalidImportRows = importPreview.filter((r) => r.errors.length > 0);

  const handleCommitImport = async () => {
    if (invalidImportRows.length > 0 || validImportRows.length === 0) return;
    setImporting(true);
    let successCount = 0;
    try {
      for (const row of validImportRows) {
        await savePenugasan({
          bluId: row.bluId!,
          unsur: row.unsur!,
          jabatan: row.jabatan,
          tipeKursi: row.tipeKursi,
          orangBaruNama: row.namaOrang || null,
          statusSk: row.statusSk,
          nomorSk: row.statusSk === 'terbit' ? row.nomorSk : null,
          tanggalSk: row.statusSk === 'terbit' ? row.tanggalSk : null,
          tanggalBerlaku: row.statusSk === 'terbit' ? row.mulai : null,
          skUrl: row.linkSk || null,
          periodeTahun: row.periodeTahun || null,
          mulai: row.mulai || null,
          akhir: row.akhir || null,
        });
        successCount += 1;
      }
      onNotify(`Berhasil mengimpor ${successCount} baris data Dewas.`, 'success');
      setImportPreview([]);
      onReloadData();
    } catch (err) {
      onNotify(`Impor berhenti pada baris ke-${successCount + 1}: ${(err as Error).message}`, 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveBlu} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            {editingId ? 'Edit Master PTN BLU' : 'Tambah Master PTN BLU'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="blu-nama" className="block font-semibold text-slate-700 mb-1">
                Nama Resmi PTN BLU *
              </label>
              <input
                id="blu-nama"
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="blu-singkat" className="block font-semibold text-slate-700 mb-1">
                Singkatan
              </label>
              <input
                id="blu-singkat"
                type="text"
                value={singkatan}
                onChange={(e) => setSingkatan(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="blu-remun" className="block font-semibold text-slate-700 mb-1">
                Status Remunerasi
              </label>
              <select
                id="blu-remun"
                value={remun}
                onChange={(e) => setRemun(e.target.value as 'Sudah' | 'Belum')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Belum">Belum (Non-Remunerasi)</option>
                <option value="Sudah">Sudah Remunerasi</option>
              </select>
            </div>
            <div>
              <label htmlFor="blu-tgl" className="block font-semibold text-slate-700 mb-1">
                Tanggal Berlaku Remunerasi
              </label>
              <input
                id="blu-tgl"
                type="date"
                value={tglBerlaku}
                onChange={(e) => setTglBerlaku(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 font-semibold text-slate-700">
              <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />
              PTN BLU Aktif
            </label>
          </div>
          <div className="flex gap-2 justify-end">
            {editingId && (
              <button type="button" onClick={resetForm} className="px-3 py-2 rounded-lg border border-slate-300 font-semibold">
                Batal Edit
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah PTN BLU'}
            </button>
          </div>
        </form>

        <div className="space-y-4">
          <form onSubmit={handleSaveKontrak} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Kontrak Kinerja PTN BLU</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                aria-label="Pilih PTN BLU kontrak"
                value={kkBluId}
                onChange={(e) => setKkBluId(Number(e.target.value))}
                className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {bluList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nama}
                  </option>
                ))}
              </select>
              <input
                type="number"
                aria-label="Tahun kontrak"
                value={kkTahun}
                onChange={(e) => setKkTahun(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <input
              type="url"
              required
              value={kkUrl}
              onChange={(e) => setKkUrl(e.target.value)}
              placeholder="URL Dokumen Kontrak Kinerja..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end">
              <button type="submit" className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold">
                Simpan Kontrak Kinerja
              </button>
            </div>
          </form>

          {/* Impor Data Awal Excel (FR-EXP-03) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                Impor Data Awal Excel
              </h2>
              <button
                type="button"
                onClick={() => void downloadImportTemplate()}
                className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Templat
              </button>
            </div>
            <label className="flex items-center justify-center gap-2 p-3 border border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50">
              <Upload className="w-4 h-4 text-slate-600" />
              <span>Pilih file Excel (.xlsx) untuk pratinjau & validasi</span>
              <input type="file" accept=".xlsx" onChange={handleImportFile} className="hidden" />
            </label>
            {importPreview.length > 0 && (
              <div className="space-y-2">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  Total baris: <strong>{importPreview.length}</strong> • Valid:{' '}
                  <strong className="text-emerald-700">{validImportRows.length}</strong> • Error:{' '}
                  <strong className="text-rose-700">{invalidImportRows.length}</strong>
                </div>
                {invalidImportRows.length > 0 && (
                  <ul className="max-h-32 overflow-y-auto space-y-1 text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                    {invalidImportRows.map((r) => (
                      <li key={r.rowNumber}>
                        Baris {r.rowNumber}: {r.errors.join('; ')}
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  disabled={invalidImportRows.length > 0 || validImportRows.length === 0 || importing}
                  onClick={() => void handleCommitImport()}
                  className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-semibold"
                >
                  {importing ? 'Mengimpor...' : `Commit ${validImportRows.length} Baris Valid`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabel 53+ Master PTN BLU */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
          Daftar Master PTN BLU ({bluList.length})
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5">Nama PTN BLU</th>
                <th className="px-4 py-2.5">Singkatan</th>
                <th className="px-4 py-2.5">Remunerasi</th>
                <th className="px-4 py-2.5">Berlaku Sejak</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {bluList.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{b.nama}</td>
                  <td className="px-4 py-2.5 text-slate-600">{b.singkatan || '-'}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        b.status_remunerasi === 'Sudah'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {b.status_remunerasi}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {formatDateIndo(b.tanggal_berlaku_remunerasi)}
                  </td>
                  <td className="px-4 py-2.5">{b.aktif ? 'Aktif' : 'Nonaktif'}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => startEdit(b)}
                      className="text-emerald-700 font-semibold hover:underline"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Kelola Akun (FR-USR-01..05)                                             */
/* -------------------------------------------------------------------------- */
export function UsersPanel({
  onNotify,
}: {
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const [users, setUsers] = useState<PenggunaProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [peran, setPeran] = useState<PeranPengguna>('admin_viewer');
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await invokeAdminUsers({ action: 'list' });
      setUsers((res.users as PenggunaProfile[]) ?? []);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwErr = validatePasswordPolicy(password);
    if (pwErr) {
      onNotify(pwErr, 'error');
      return;
    }
    setSubmitting(true);
    try {
      await invokeAdminUsers({ action: 'create', username, email, password, peran });
      onNotify(`Akun ${username} berhasil dibuat.`, 'success');
      setUsername('');
      setEmail('');
      setPassword('');
      await loadUsers();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, nextRole: PeranPengguna) => {
    try {
      await invokeAdminUsers({ action: 'update_role', userId, peran: nextRole });
      onNotify('Peran pengguna diperbarui.', 'success');
      await loadUsers();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  const handleToggleActive = async (userId: string, aktif: boolean) => {
    try {
      await invokeAdminUsers({ action: 'toggle_active', userId, aktif });
      onNotify(aktif ? 'Akun diaktifkan kembali.' : 'Akun dinonaktifkan.', 'success');
      await loadUsers();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-emerald-700" />
          Buat Akun Pengguna Baru
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            className="px-3 py-2 border border-slate-300 rounded-lg"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email instansi"
            className="px-3 py-2 border border-slate-300 rounded-lg"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Sandi awal (min 10 huruf+angka)"
            className="px-3 py-2 border border-slate-300 rounded-lg"
          />
          <select
            aria-label="Peran akun baru"
            value={peran}
            onChange={(e) => setPeran(e.target.value as PeranPengguna)}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
          >
            {submitting ? 'Membuat...' : 'Buat Akun'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Daftar Akun Pengguna</h2>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Muat ulang
          </button>
        </div>
        {loading ? (
          <div className="p-6 text-center text-slate-500">Memuat daftar akun...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5">Username</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Peran</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Login Terakhir</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{u.username}</td>
                    <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                    <td className="px-4 py-2.5">
                      <select
                        aria-label={`Ubah peran ${u.username}`}
                        value={u.peran}
                        onChange={(e) => void handleRoleChange(u.id, e.target.value as PeranPengguna)}
                        className="px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          u.aktif ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {u.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{formatDateTimeIndo(u.login_terakhir)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(u.id, !u.aktif)}
                        className="text-slate-700 font-semibold hover:underline"
                      >
                        {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Audit Log Panel (FR-AUD-04)                                             */
/* -------------------------------------------------------------------------- */
export function AuditLogPanel() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [aksiFilter, setAksiFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAuditLogs({ aksi: aksiFilter || undefined, page, pageSize: 25 });
      setLogs(res.items);
      setTotal(res.total);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [aksiFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden text-xs">
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Jejak Audit Sistem</h2>
          <p className="text-slate-500">Total {total} catatan log tidak dapat diubah/dihapus</p>
        </div>
        <select
          aria-label="Filter aksi audit"
          value={aksiFilter}
          onChange={(e) => {
            setAksiFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Aksi</option>
          {[
            'MASUK',
            'KELUAR',
            'TAMBAH_PENUGASAN',
            'UBAH_PENUGASAN',
            'GANTI_PEJABAT',
            'GANTI_PEJABAT_EDIT',
            'ARSIP_PENUGASAN',
            'PULIHKAN_PENUGASAN',
            'TAMBAH_PTN_BLU',
            'UBAH_PTN_BLU',
            'UNGGAH_DOKUMEN',
            'EKSPOR_EXCEL',
            'BUAT_AKUN',
            'UBAH_PERAN',
          ].map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">Memuat audit log...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">Peran</th>
                <th className="px-4 py-2.5">Aksi</th>
                <th className="px-4 py-2.5">Objek</th>
                <th className="px-4 py-2.5">Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                    {formatDateTimeIndo(l.waktu)}
                  </td>
                  <td className="px-4 py-2.5">{l.peran ? ROLE_LABELS[l.peran] : '-'}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-emerald-900">{l.aksi}</td>
                  <td className="px-4 py-2.5">
                    {l.objek_tabel} #{l.objek_id ?? '-'}
                  </td>
                  <td className="px-4 py-2.5 max-w-md truncate font-mono text-[11px] text-slate-500">
                    {l.sesudah ? JSON.stringify(l.sesudah) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
        <span>Halaman {page}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <button
            type="button"
            disabled={page * 25 >= total}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Notifikasi & Pengaturan Akun (FR-NTF-01, FR-AUTH-06)                    */
/* -------------------------------------------------------------------------- */
export function NotificationsPanel({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<NotifikasiItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await fetchNotifications());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRead = async (id: number) => {
    await markNotificationRead(id);
    await load();
    onChanged();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
      <h2 className="text-sm font-bold text-slate-900">Notifikasi Masa Jabatan</h2>
      {loading ? (
        <p className="text-slate-500">Memuat notifikasi...</p>
      ) : items.length === 0 ? (
        <p className="text-slate-500">Tidak ada notifikasi saat ini.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {items.map((n) => (
            <li
              key={n.id}
              className={`py-3 flex items-start justify-between gap-4 ${n.dibaca ? 'opacity-65' : ''}`}
            >
              <div>
                <div className="font-bold text-slate-900">{n.judul}</div>
                <div className="text-slate-700 mt-0.5">{n.pesan}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {formatDateTimeIndo(n.dibuat_pada)}
                </div>
              </div>
              {!n.dibaca && (
                <button
                  type="button"
                  onClick={() => void handleRead(n.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  Tandai dibaca
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AccountSettingsPanel({
  onNotify,
}: {
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const { profile, changeOwnPassword } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onNotify('Konfirmasi kata sandi tidak cocok.', 'error');
      return;
    }
    setSaving(true);
    try {
      await changeOwnPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      onNotify('Kata sandi Anda berhasil diperbarui.', 'success');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-xs">
      <div className="flex items-center gap-2">
        <KeyRound className="w-5 h-5 text-emerald-700" />
        <div>
          <h2 className="text-sm font-bold text-slate-900">Pengaturan Akun & Kata Sandi</h2>
          <p className="text-slate-500">
            {profile?.email} • {profile ? ROLE_LABELS[profile.peran] : ''}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="acc-new-pw" className="block font-semibold text-slate-700 mb-1">
            Kata Sandi Baru (min. 10 karakter, huruf & angka)
          </label>
          <input
            id="acc-new-pw"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label htmlFor="acc-confirm-pw" className="block font-semibold text-slate-700 mb-1">
            Ulangi Kata Sandi Baru
          </label>
          <input
            id="acc-confirm-pw"
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
        >
          {saving ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
        </button>
      </form>
    </div>
  );
}
