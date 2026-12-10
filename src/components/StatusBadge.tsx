import { AlertTriangle, CheckCircle2, Clock, FileCheck2, HelpCircle, XCircle } from 'lucide-react';
import type { StatusMasaJabatan, StatusSk } from '@/types/database';

/** Status badge dengan ikon + teks (kepatuhan WCAG 2.1 AA, tidak hanya warna) */
export function TermStatusBadge({
  status,
  sisaHari,
}: {
  status: StatusMasaJabatan;
  sisaHari: number | null;
}) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Aktif
      </span>
    );
  }
  if (status === 'soon') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-900">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {sisaHari !== null ? `${sisaHari} hari lagi` : 'Segera Berakhir'}
      </span>
    );
  }
  if (status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Berakhir
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Belum Ada Tanggal
    </span>
  );
}

export function SkStatusBadge({ status }: { status: StatusSk | null }) {
  if (status === 'terbit') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
        <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Terbit
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-900">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Dalam Proses
    </span>
  );
}
