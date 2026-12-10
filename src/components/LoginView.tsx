import React, { useState } from 'react';
import { Eye, EyeOff, FlaskConical, Lock, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_LABELS } from '@/lib/businessRules';
import { isDemoMode, isSupabaseConfigured } from '@/lib/supabase';
import type { PeranPengguna } from '@/types/database';

export function LoginView() {
  const { signIn, signInDemoRole, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setLocalError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;
  const demoRoles: PeranPengguna[] = ['admin_utama', 'admin_editor', 'admin_viewer', 'auditor'];

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-900">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-emerald-900/20">
        <div className="relative bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 px-7 pt-7 pb-10 text-white">
          <div className="flex items-center gap-3">
            <img
              src="/logo-kemdiktisaintek.png"
              alt="Logo Kemdiktisaintek"
              className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-md object-contain shrink-0"
            />
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight">DEWAS-HIHU</h1>
              <p className="text-xs text-emerald-100">
                Dewan Pengawas PTN BLU Kemdiktisaintek History Hub
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs text-emerald-100/90 leading-relaxed">
            Portal internal pencatatan, pemantauan masa jabatan, dan riwayat keanggotaan Dewan Pengawas PTN BLU.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-7 space-y-4">
          {!isSupabaseConfigured && !isDemoMode && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-semibold">Konfigurasi Supabase belum diisi</p>
                <p className="mt-0.5 text-amber-800">
                  Salin <code className="font-mono">.env.example</code> ke{' '}
                  <code className="font-mono">.env</code> dan isi{' '}
                  <code className="font-mono">VITE_SUPABASE_URL</code> serta{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>.
                </p>
              </div>
            </div>
          )}

          {isDemoMode && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <FlaskConical className="w-4 h-4 text-emerald-700" />
                Mode Demo Lokal Aktif
              </div>
              <p className="text-emerald-800">
                Pilih salah satu peran untuk langsung mencoba aplikasi secara lokal tanpa koneksi Supabase:
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {demoRoles.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => void signInDemoRole(role)}
                    className="px-3 py-2 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-700 hover:text-white text-emerald-900 font-semibold transition"
                  >
                    Masuk: {ROLE_LABELS[role]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium"
            >
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Instansi
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@kemdiktisaintek.go.id"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 10 karakter"
                className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 rounded"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || (!isSupabaseConfigured && !isDemoMode)}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold text-sm transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-600"
          >
            {submitting ? 'Memverifikasi...' : 'Masuk ke Sistem'}
          </button>
        </form>
      </div>
      <footer className="mt-6 text-center text-[11px] text-emerald-200/80">
        Biro Keuangan dan BMN — Kementerian Pendidikan Tinggi, Sains, dan Teknologi
      </footer>
    </main>
  );
}
