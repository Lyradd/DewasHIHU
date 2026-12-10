import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ExternalLink,
  FileUp,
  History,
  RotateCcw,
  UserPlus,
  X,
} from 'lucide-react';
import {
  PERMISSIONS,
  TIPE_PENGGANTIAN_LABELS,
  UNSUR_OPTIONS,
  formatDateIndo,
  formatDateTimeIndo,
  formatDewasDisplayTitle,
  formatFullPersonName,
  shortenUnsur,
  validatePenugasanInput,
} from '@/lib/businessRules';
import {
  arsipPenugasan,
  fetchRiwayatKursi,
  findSimilarOrang,
  gantiPejabat,
  getSignedDocumentUrl,
  pulihkanPenugasan,
  savePenugasan,
  uploadPdfDocument,
} from '@/services/dataService';
import { SkStatusBadge, TermStatusBadge } from '@/components/StatusBadge';
import type {
  Orang,
  PenugasanView,
  PeranPengguna,
  PtnBlu,
  RiwayatPenggantian,
  TipeKursi,
  TipePenggantian,
  UnsurDewas,
} from '@/types/database';

/* -------------------------------------------------------------------------- */
/* 1. Modal Detail Penugasan + Linimasa Riwayat (FR-SRC-06, FR-HIS-04)        */
/* -------------------------------------------------------------------------- */
export function DetailPenugasanModal({
  row,
  role,
  onClose,
  onOpenEdit,
  onOpenGanti,
  onOpenArsip,
  onRestored,
  onNotify,
}: {
  row: PenugasanView;
  role: PeranPengguna;
  onClose: () => void;
  onOpenEdit: (row: PenugasanView) => void;
  onOpenGanti: (row: PenugasanView) => void;
  onOpenArsip: (row: PenugasanView) => void;
  onRestored: () => void;
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const [history, setHistory] = useState<RiwayatPenggantian[]>([]);
  const [loadingHist, setLoadingHist] = useState(true);
  const [openingDoc, setOpeningDoc] = useState(false);

  useEffect(() => {
    let active = true;
    fetchRiwayatKursi(row.kursi_id)
      .then((res) => {
        if (active) setHistory(res);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setLoadingHist(false);
      });
    return () => {
      active = false;
    };
  }, [row.kursi_id]);

  const openDocument = async (dokumenId: string | null, fallbackUrl: string | null) => {
    if (dokumenId) {
      setOpeningDoc(true);
      try {
        const signed = await getSignedDocumentUrl(dokumenId);
        window.open(signed, '_blank', 'noopener,noreferrer');
      } catch (err) {
        onNotify((err as Error).message, 'error');
      } finally {
        setOpeningDoc(false);
      }
      return;
    }
    if (fallbackUrl) {
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleRestore = async () => {
    try {
      await pulihkanPenugasan(row.id);
      onNotify('Penugasan berhasil dipulihkan.', 'success');
      onRestored();
      onClose();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between">
          <div>
            <h2 id="detail-modal-title" className="text-base font-bold">
              {formatDewasDisplayTitle(row)}
            </h2>
            <p className="text-xs text-emerald-200">{row.nama_blu}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="p-1.5 rounded-lg hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {row.diarsipkan && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Data Diarsipkan:</strong> {row.alasan_arsip || 'Tanpa alasan'}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <div className="text-xs text-slate-500">Unsur & Tipe Kursi</div>
              <div className="font-semibold text-slate-800">
                {shortenUnsur(row.unsur)} ({row.tipe_kursi === 'ex_officio' ? 'Ex Officio' : 'Personal'})
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Pejabat / Pemegang Saat Ini</div>
              <div className="font-semibold text-slate-800">{formatFullPersonName(row)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Jabatan</div>
              <div className="font-medium text-slate-800">{row.jabatan}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Periode & Status Masa Jabatan</div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <span className="font-medium">{row.periode_tahun || '-'}</span>
                <TermStatusBadge status={row.status_masa_jabatan} sisaHari={row.sisa_hari} />
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Masa Berlaku</div>
              <div className="font-medium">
                {formatDateIndo(row.mulai)} — {formatDateIndo(row.akhir)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Status & Nomor SK</div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <SkStatusBadge status={row.status_sk} />
                <span className="text-xs font-mono text-slate-700">{row.nomor_sk || '-'}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Status Remunerasi PTN BLU</div>
              <div className="font-medium">
                {row.status_remunerasi === 'Sudah' ? 'Sudah Remunerasi' : 'Non-Remunerasi'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Dokumen Terkait</div>
              <div className="flex flex-wrap gap-2 mt-1">
                {(row.sk_dokumen_id || row.link_sk) && (
                  <button
                    type="button"
                    disabled={openingDoc}
                    onClick={() => void openDocument(row.sk_dokumen_id, row.link_sk)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Dokumen SK
                  </button>
                )}
                {(row.kontrak_dokumen_id || row.link_kontrak_kinerja) && (
                  <button
                    type="button"
                    disabled={openingDoc}
                    onClick={() =>
                      void openDocument(row.kontrak_dokumen_id, row.link_kontrak_kinerja)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Kontrak Kinerja
                  </button>
                )}
              </div>
            </div>
          </div>

          {row.catatan && (
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Catatan
              </h3>
              <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200">
                {row.catatan}
              </p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <History className="w-4 h-4" />
              Linimasa Riwayat Penggantian Kursi
            </h3>
            {loadingHist ? (
              <p className="text-xs text-slate-500">Memuat riwayat...</p>
            ) : history.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Belum ada riwayat penggantian pada kursi ini.</p>
            ) : (
              <ol className="space-y-2 border-l-2 border-emerald-200 pl-4">
                {history.map((h) => (
                  <li key={h.id} className="text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-900">
                        {TIPE_PENGGANTIAN_LABELS[h.tipe]}
                      </span>
                      <span className="text-slate-500">{formatDateIndo(h.tanggal)}</span>
                    </div>
                    <div className="mt-1 text-slate-700">
                      {h.orang_lama ? `Dari: ${h.orang_lama}` : 'Kursi awal'} →{' '}
                      <strong>{h.orang_baru || 'Diberhentikan'}</strong>
                    </div>
                    {h.nomor_sk && (
                      <div className="text-[11px] text-slate-500 mt-0.5">SK: {h.nomor_sk}</div>
                    )}
                    {h.catatan && <div className="text-[11px] text-slate-600 mt-1">{h.catatan}</div>}
                    <div className="text-[10px] text-slate-400 mt-1">
                      Dicatat: {formatDateTimeIndo(h.dibuat_pada)}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-end gap-2">
          {row.diarsipkan && PERMISSIONS.canRestoreArchived(role) && (
            <button
              type="button"
              onClick={() => void handleRestore()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Pulihkan Data
            </button>
          )}
          {!row.diarsipkan && PERMISSIONS.canEditData(role) && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenArsip(row);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold"
              >
                <Archive className="w-3.5 h-3.5" />
                Arsipkan
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGanti(row);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                <History className="w-3.5 h-3.5" />
                Ganti Pejabat
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(row);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                Edit Data
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Modal Tambah / Edit Penugasan (FR-DEW-01..09, FR-HIS-05)                */
/* -------------------------------------------------------------------------- */
export function FormPenugasanModal({
  editingRow,
  bluList,
  onClose,
  onSaved,
  onNotify,
}: {
  editingRow: PenugasanView | null;
  bluList: PtnBlu[];
  onClose: () => void;
  onSaved: () => void;
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const [bluId, setBluId] = useState<number>(editingRow?.blu_id ?? bluList[0]?.id ?? 0);
  const [unsur, setUnsur] = useState<UnsurDewas>(
    editingRow?.unsur ?? 'Kementerian Pendidikan Tinggi, Sains, dan Teknologi',
  );
  const [jabatan, setJabatan] = useState(editingRow?.jabatan ?? '');
  const [tipeKursi, setTipeKursi] = useState<TipeKursi>(editingRow?.tipe_kursi ?? 'personal');
  const [selectedOrangId, setSelectedOrangId] = useState<number | null>(editingRow?.orang_id ?? null);
  const [namaOrang, setNamaOrang] = useState(editingRow?.nama_orang ?? '');
  const [gelarDepan, setGelarDepan] = useState(editingRow?.gelar_depan ?? '');
  const [gelarBelakang, setGelarBelakang] = useState(editingRow?.gelar_belakang ?? '');
  const [nip, setNip] = useState(editingRow?.nip ?? '');
  const [similarPeople, setSimilarPeople] = useState<Orang[]>([]);
  const [statusSk, setStatusSk] = useState<'proses' | 'terbit'>(editingRow?.status_sk ?? 'proses');
  const [nomorSk, setNomorSk] = useState(editingRow?.nomor_sk ?? '');
  const [tanggalSk, setTanggalSk] = useState(editingRow?.tanggal_sk ?? '');
  const [tanggalBerlaku, setTanggalBerlaku] = useState(editingRow?.tanggal_berlaku_sk ?? '');
  const [skUrl, setSkUrl] = useState(editingRow?.link_sk ?? '');
  const [skDokumenId, setSkDokumenId] = useState<string | null>(editingRow?.sk_dokumen_id ?? null);
  const [periodeTahun, setPeriodeTahun] = useState(editingRow?.periode_tahun ?? '');
  const [mulai, setMulai] = useState(editingRow?.mulai ?? '');
  const [akhir, setAkhir] = useState(editingRow?.akhir ?? '');
  const [catatan, setCatatan] = useState(editingRow?.catatan ?? '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (selectedOrangId || namaOrang.trim().length < 3) {
      setSimilarPeople([]);
      return;
    }
    const timer = setTimeout(() => {
      findSimilarOrang(namaOrang)
        .then(setSimilarPeople)
        .catch(() => setSimilarPeople([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [namaOrang, selectedOrangId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadPdfDocument(file, 'sk');
      setSkDokumenId(uploaded.dokumenId);
      onNotify(`Berkas "${file.name}" berhasil diunggah.`, 'success');
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const validationErr = validatePenugasanInput({
      bluId,
      unsur,
      jabatan,
      statusSk,
      nomorSk,
      tanggalSk,
      tanggalBerlaku,
      mulai,
      akhir,
      skUrl,
    });
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setSaving(true);
    try {
      const res = await savePenugasan({
        penugasanId: editingRow?.id ?? null,
        expectedVersi: editingRow?.versi ?? null,
        bluId,
        unsur,
        jabatan,
        tipeKursi,
        orangId: selectedOrangId,
        orangBaruNama: selectedOrangId ? null : namaOrang.trim() || null,
        orangBaruGelarDepan: selectedOrangId ? null : gelarDepan.trim() || null,
        orangBaruGelarBelakang: selectedOrangId ? null : gelarBelakang.trim() || null,
        orangBaruNip: selectedOrangId ? null : nip.trim() || null,
        statusSk,
        nomorSk: statusSk === 'terbit' ? nomorSk : null,
        tanggalSk: statusSk === 'terbit' ? tanggalSk : null,
        tanggalBerlaku: statusSk === 'terbit' ? tanggalBerlaku : null,
        skDokumenId,
        skUrl: skUrl.trim() || null,
        periodeTahun: periodeTahun.trim() || null,
        mulai: mulai || null,
        akhir: akhir || null,
        catatan: catatan.trim() || null,
      });

      if (res.warning) {
        onNotify(res.warning, 'error');
      } else {
        onNotify(
          editingRow ? 'Perubahan penugasan berhasil disimpan.' : 'Penugasan baru berhasil ditambahkan.',
          'success',
        );
      }
      onSaved();
      onClose();
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes('CONFLICT_VERSI')) {
        setErrorMsg(
          'Data ini baru saja diperbarui pengguna lain. Tutup modal, muat ulang tabel, lalu ulangi suntingan.',
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="form-penugasan-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between">
          <h2 id="form-penugasan-title" className="text-base font-bold">
            {editingRow ? 'Edit Data Penugasan Dewas' : 'Tambah Penugasan Dewas Baru'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup form" className="p-1.5 rounded-lg hover:bg-emerald-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-blu" className="block font-semibold text-slate-700 mb-1">
                PTN BLU *
              </label>
              <select
                id="f-blu"
                required
                disabled={Boolean(editingRow)}
                value={bluId}
                onChange={(e) => setBluId(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                {bluList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nama}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-unsur" className="block font-semibold text-slate-700 mb-1">
                Unsur Dewas *
              </label>
              <select
                id="f-unsur"
                required
                value={unsur}
                onChange={(e) => setUnsur(e.target.value as UnsurDewas)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {UNSUR_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-tipe-kursi" className="block font-semibold text-slate-700 mb-1">
                Tipe Kursi *
              </label>
              <select
                id="f-tipe-kursi"
                value={tipeKursi}
                onChange={(e) => setTipeKursi(e.target.value as TipeKursi)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="personal">Personal / Definitif</option>
                <option value="ex_officio">Ex Officio (Melekat Jabatan)</option>
              </select>
            </div>

            <div>
              <label htmlFor="f-jabatan" className="block font-semibold text-slate-700 mb-1">
                Jabatan pada Kursi *
              </label>
              <input
                id="f-jabatan"
                type="text"
                required
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                placeholder="Contoh: Ketua / Anggota / Kepala Kanwil DJPb"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-emerald-700" />
                Identitas Pejabat / Pemegang Kursi
              </span>
              {selectedOrangId && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrangId(null);
                    setNamaOrang('');
                  }}
                  className="text-emerald-700 hover:underline font-semibold"
                >
                  Pilih / Buat Orang Lain
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label htmlFor="f-gelar-depan" className="block text-slate-600 mb-1">
                  Gelar Depan
                </label>
                <input
                  id="f-gelar-depan"
                  type="text"
                  disabled={Boolean(selectedOrangId)}
                  value={gelarDepan}
                  onChange={(e) => setGelarDepan(e.target.value)}
                  placeholder="Prof. Dr."
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>
              <div>
                <label htmlFor="f-nama-orang" className="block text-slate-600 mb-1">
                  Nama Lengkap {tipeKursi === 'personal' ? '*' : '(Opsional jika kosong)'}
                </label>
                <input
                  id="f-nama-orang"
                  type="text"
                  required={tipeKursi === 'personal'}
                  disabled={Boolean(selectedOrangId)}
                  value={namaOrang}
                  onChange={(e) => setNamaOrang(e.target.value)}
                  placeholder="Nama tanpa gelar..."
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>
              <div>
                <label htmlFor="f-gelar-belakang" className="block text-slate-600 mb-1">
                  Gelar Belakang
                </label>
                <input
                  id="f-gelar-belakang"
                  type="text"
                  disabled={Boolean(selectedOrangId)}
                  value={gelarBelakang}
                  onChange={(e) => setGelarBelakang(e.target.value)}
                  placeholder="S.E., M.Si."
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                />
              </div>
            </div>

            {similarPeople.length > 0 && !selectedOrangId && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Ditemukan nama mirip di Master Orang (klik untuk menggunakan agar tidak ganda):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {similarPeople.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrangId(p.id);
                        setNamaOrang(p.nama_lengkap);
                        setGelarDepan(p.gelar_depan ?? '');
                        setGelarBelakang(p.gelar_belakang ?? '');
                        setNip(p.nip ?? '');
                        setSimilarPeople([]);
                      }}
                      className="px-2.5 py-1 rounded-md bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 font-medium"
                    >
                      {formatFullPersonName(p)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="f-status-sk" className="block font-semibold text-slate-700 mb-1">
                Status SK *
              </label>
              <select
                id="f-status-sk"
                value={statusSk}
                onChange={(e) => setStatusSk(e.target.value as 'proses' | 'terbit')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="proses">Dalam Proses</option>
                <option value="terbit">Terbit</option>
              </select>
            </div>
            <div>
              <label htmlFor="f-periode" className="block font-semibold text-slate-700 mb-1">
                Periode Tahun
              </label>
              <input
                id="f-periode"
                type="text"
                value={periodeTahun}
                onChange={(e) => setPeriodeTahun(e.target.value)}
                placeholder="2024-2029"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="f-nip" className="block font-semibold text-slate-700 mb-1">
                NIP (Opsional)
              </label>
              <input
                id="f-nip"
                type="text"
                disabled={Boolean(selectedOrangId)}
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          {statusSk === 'terbit' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
              <div>
                <label htmlFor="f-no-sk" className="block font-semibold text-slate-700 mb-1">
                  Nomor SK *
                </label>
                <input
                  id="f-no-sk"
                  type="text"
                  required
                  value={nomorSk}
                  onChange={(e) => setNomorSk(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="f-tgl-sk" className="block font-semibold text-slate-700 mb-1">
                  Tanggal SK *
                </label>
                <input
                  id="f-tgl-sk"
                  type="date"
                  required
                  value={tanggalSk}
                  onChange={(e) => setTanggalSk(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label htmlFor="f-tgl-berlaku" className="block font-semibold text-slate-700 mb-1">
                  Tanggal Berlaku SK *
                </label>
                <input
                  id="f-tgl-berlaku"
                  type="date"
                  required
                  value={tanggalBerlaku}
                  onChange={(e) => setTanggalBerlaku(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-mulai" className="block font-semibold text-slate-700 mb-1">
                Tanggal Mulai Jabatan
              </label>
              <input
                id="f-mulai"
                type="date"
                value={mulai}
                onChange={(e) => setMulai(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="f-akhir" className="block font-semibold text-slate-700 mb-1">
                Tanggal Akhir Masa Jabatan
              </label>
              <input
                id="f-akhir"
                type="date"
                value={akhir}
                onChange={(e) => setAkhir(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="f-sk-file" className="block font-semibold text-slate-700 mb-1">
                Unggah Berkas SK (PDF maks. 10 MB)
              </label>
              <label className="flex items-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                <FileUp className="w-4 h-4 text-emerald-700" />
                <span>{uploading ? 'Mengunggah...' : skDokumenId ? 'PDF tersimpan (ganti)' : 'Pilih berkas PDF'}</span>
                <input
                  id="f-sk-file"
                  type="file"
                  accept="application/pdf"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div>
              <label htmlFor="f-sk-url" className="block font-semibold text-slate-700 mb-1">
                Atau Tautan Eksternal SK
              </label>
              <input
                id="f-sk-url"
                type="url"
                value={skUrl}
                onChange={(e) => setSkUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="f-catatan" className="block font-semibold text-slate-700 mb-1">
              Catatan
            </label>
            <textarea
              id="f-catatan"
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold"
            >
              {saving ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Modal Ganti Pejabat (FR-HIS-01..03)                                     */
/* -------------------------------------------------------------------------- */
export function GantiPejabatModal({
  row,
  onClose,
  onSaved,
  onNotify,
}: {
  row: PenugasanView;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const [tipe, setTipe] = useState<TipePenggantian>(
    row.tipe_kursi === 'ex_officio' ? 'ex_officio_pemegang' : 'non_ex_officio_diganti',
  );
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [orangBaruNama, setOrangBaruNama] = useState('');
  const [selectedOrangId, setSelectedOrangId] = useState<number | null>(null);
  const [similar, setSimilar] = useState<Orang[]>([]);
  const [jabatanBaru, setJabatanBaru] = useState('');
  const [nomorSk, setNomorSk] = useState('');
  const [tanggalSk, setTanggalSk] = useState('');
  const [skUrl, setSkUrl] = useState('');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (selectedOrangId || orangBaruNama.trim().length < 3) {
      setSimilar([]);
      return;
    }
    const t = setTimeout(() => {
      findSimilarOrang(orangBaruNama).then(setSimilar).catch(() => setSimilar([]));
    }, 300);
    return () => clearTimeout(t);
  }, [orangBaruNama, selectedOrangId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      await gantiPejabat({
        penugasanLamaId: row.id,
        tipe,
        tanggal,
        orangBaruId: selectedOrangId,
        orangBaruNama: tipe === 'pemberhentian' || selectedOrangId ? null : orangBaruNama.trim(),
        jabatanBaru: jabatanBaru.trim() || null,
        nomorSk: nomorSk.trim() || null,
        tanggalSk: tanggalSk || null,
        skUrl: skUrl.trim() || null,
        catatan: catatan.trim() || null,
      });
      onNotify('Penggantian pejabat dan riwayat berhasil dicatat.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ganti-pejabat-title"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 bg-amber-700 text-white flex items-center justify-between">
          <div>
            <h2 id="ganti-pejabat-title" className="text-base font-bold">
              Ganti Pejabat / Catat Riwayat
            </h2>
            <p className="text-xs text-amber-100">
              {row.nama_blu} — {row.jabatan}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup modal ganti pejabat" className="p-1.5 rounded-lg hover:bg-amber-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3.5 text-xs">
          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="h-tipe" className="block font-semibold text-slate-700 mb-1">
              Tipe Penggantian *
            </label>
            <select
              id="h-tipe"
              value={tipe}
              onChange={(e) => setTipe(e.target.value as TipePenggantian)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {Object.entries(TIPE_PENGGANTIAN_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>

          {(tipe === 'ex_officio_jabatan' || tipe === 'non_ex_officio_diganti') && (
            <div>
              <label htmlFor="h-jabatan-baru" className="block font-semibold text-slate-700 mb-1">
                Jabatan Baru {tipe === 'ex_officio_jabatan' ? '*' : '(Opsional)'}
              </label>
              <input
                id="h-jabatan-baru"
                type="text"
                required={tipe === 'ex_officio_jabatan'}
                value={jabatanBaru}
                onChange={(e) => setJabatanBaru(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          )}

          {tipe !== 'pemberhentian' && (
            <div>
              <div className="flex justify-between mb-1">
                <label htmlFor="h-nama" className="font-semibold text-slate-700">
                  Nama Pejabat Baru *
                </label>
                {selectedOrangId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrangId(null);
                      setOrangBaruNama('');
                    }}
                    className="text-emerald-700 font-semibold hover:underline"
                  >
                    Ganti Pilihan
                  </button>
                )}
              </div>
              <input
                id="h-nama"
                type="text"
                required
                disabled={Boolean(selectedOrangId)}
                value={orangBaruNama}
                onChange={(e) => setOrangBaruNama(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
              {similar.length > 0 && !selectedOrangId && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {similar.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrangId(s.id);
                        setOrangBaruNama(formatFullPersonName(s));
                        setSimilar([]);
                      }}
                      className="px-2 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900"
                    >
                      Pakai: {formatFullPersonName(s)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-tanggal" className="block font-semibold text-slate-700 mb-1">
                Tanggal Berlaku *
              </label>
              <input
                id="h-tanggal"
                type="date"
                required
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="h-no-sk" className="block font-semibold text-slate-700 mb-1">
                Nomor SK Baru (Opsional)
              </label>
              <input
                id="h-no-sk"
                type="text"
                value={nomorSk}
                onChange={(e) => setNomorSk(e.target.value)}
                placeholder="Kosongkan jika ikut SK lama (BR-03)"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-tgl-sk" className="block font-semibold text-slate-700 mb-1">
                Tanggal SK Baru
              </label>
              <input
                id="h-tgl-sk"
                type="date"
                value={tanggalSk}
                onChange={(e) => setTanggalSk(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="h-url" className="block font-semibold text-slate-700 mb-1">
                URL Dokumen SK / Dasar
              </label>
              <input
                id="h-url"
                type="url"
                value={skUrl}
                onChange={(e) => setSkUrl(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="h-catatan" className="block font-semibold text-slate-700 mb-1">
              Catatan
            </label>
            <textarea
              id="h-catatan"
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold"
            >
              {saving ? 'Menyimpan...' : 'Simpan Penggantian'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Modal Arsipkan Penugasan (FR-DEW-08)                                    */
/* -------------------------------------------------------------------------- */
export function ArsipModal({
  row,
  onClose,
  onSaved,
  onNotify,
}: {
  row: PenugasanView;
  onClose: () => void;
  onSaved: () => void;
  onNotify: (msg: string, type: 'success' | 'error') => void;
}) {
  const [alasan, setAlasan] = useState('');
  const [saving, setSaving] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await arsipPenugasan(row.id, alasan);
      onNotify('Data penugasan telah diarsipkan.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <form onSubmit={handleConfirm} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
        <h2 className="text-base font-bold text-slate-900">Arsipkan Penugasan Dewas</h2>
        <p className="text-slate-600">
          Data tidak dihapus permanen dan hanya dapat dipulihkan oleh Admin Utama. Masukkan alasan pengarsipan untuk{' '}
          <strong>{formatDewasDisplayTitle(row)}</strong> ({row.nama_blu}).
        </p>
        <div>
          <label htmlFor="arsip-alasan" className="block font-semibold text-slate-700 mb-1">
            Alasan Pengarsipan *
          </label>
          <textarea
            id="arsip-alasan"
            required
            rows={3}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Contoh: Kesalahan input / kursi digabungkan..."
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {saving ? 'Mengarsipkan...' : 'Arsipkan'}
          </button>
        </div>
      </form>
    </div>
  );
}
