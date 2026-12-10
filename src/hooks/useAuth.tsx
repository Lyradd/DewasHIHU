import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { isDemoMode, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { validatePasswordPolicy } from '@/lib/businessRules';
import { logAuditEvent } from '@/services/dataService';
import { DEMO_USERS, demoDb } from '@/services/demoStore';
import type { PenggunaProfile, PeranPengguna } from '@/types/database';

interface AuthContextValue {
  loading: boolean;
  profile: PenggunaProfile | null;
  authError: string | null;
  idleWarning: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInDemoRole: (peran: PeranPengguna) => Promise<void>;
  signOut: (reason?: string) => Promise<void>;
  changeOwnPassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const IDLE_MINUTES = Number(import.meta.env.VITE_IDLE_TIMEOUT_MINUTES || 30);
const IDLE_MS = Math.max(5, IDLE_MINUTES) * 60 * 1000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<PenggunaProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [idleWarning, setIdleWarning] = useState(false);
  const failedAttemptsRef = useRef<{ count: number; lockedUntil: number }>({
    count: 0,
    lockedUntil: 0,
  });

  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('pengguna')
      .select('id, username, email, peran, aktif, login_terakhir, wajib_ganti_sandi, created_at')
      .eq('id', userId)
      .single();

    if (error || !data) {
      setAuthError('Profil pengguna tidak ditemukan atau tidak aktif.');
      setProfile(null);
      return null;
    }

    const typed = data as PenggunaProfile;
    if (!typed.aktif) {
      await supabase.auth.signOut();
      setAuthError('Akun Anda dinonaktifkan. Hubungi Admin Utama.');
      setProfile(null);
      return null;
    }

    setProfile(typed);
    setAuthError(null);
    return typed;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isDemoMode) {
      setProfile(demoDb.currentUser);
      return;
    }
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await loadProfile(data.user.id);
    }
  }, [loadProfile]);

  const signOut = useCallback(
    async (reason?: string) => {
      if (isDemoMode) {
        if (profile) {
          await logAuditEvent('KELUAR', 'pengguna', profile.id, reason ? { alasan: reason } : null);
        }
        demoDb.currentUser = null;
        setProfile(null);
        if (reason) setAuthError(reason);
        return;
      }

      if (supabase && profile) {
        try {
          await logAuditEvent('KELUAR', 'pengguna', profile.id, reason ? { alasan: reason } : null);
        } catch {
          // Abaikan error network saat logout
        }
        await supabase.auth.signOut();
      }
      setProfile(null);
      if (reason) setAuthError(reason);
    },
    [profile],
  );

  useEffect(() => {
    if (isDemoMode || !isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        await loadProfile(session.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    let idleTimer: ReturnType<typeof setTimeout>;
    let warnTimer: ReturnType<typeof setTimeout>;

    const resetTimers = () => {
      setIdleWarning(false);
      clearTimeout(idleTimer);
      clearTimeout(warnTimer);
      warnTimer = setTimeout(() => setIdleWarning(true), Math.max(1000, IDLE_MS - 60_000));
      idleTimer = setTimeout(() => {
        void signOut(`Sesi berakhir otomatis karena tidak aktif selama ${IDLE_MINUTES} menit.`);
      }, IDLE_MS);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll'] as const;
    events.forEach((ev) => window.addEventListener(ev, resetTimers, { passive: true }));
    resetTimers();

    return () => {
      clearTimeout(idleTimer);
      clearTimeout(warnTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimers));
    };
  }, [profile, signOut]);

  const signInDemoRole = useCallback(async (peran: PeranPengguna) => {
    if (!isDemoMode) return;
    const found = DEMO_USERS.find((u) => u.peran === peran) ?? DEMO_USERS[0];
    demoDb.currentUser = { ...found, login_terakhir: new Date().toISOString() };
    setProfile(demoDb.currentUser);
    setAuthError(null);
    await logAuditEvent('MASUK', 'pengguna', found.id, { mode: 'demo', peran });
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (isDemoMode) {
        const matched =
          DEMO_USERS.find(
            (u) =>
              u.email.toLowerCase() === email.trim().toLowerCase() ||
              u.username.toLowerCase() === email.trim().toLowerCase(),
          ) ?? null;
        if (!matched || password.length < 4) {
          throw new Error('Gunakan email akun demo atau pilih tombol peran demo di bawah.');
        }
        await signInDemoRole(matched.peran);
        return;
      }

      if (!supabase) {
        throw new Error('Supabase belum dikonfigurasi.');
      }

      const now = Date.now();
      if (failedAttemptsRef.current.lockedUntil > now) {
        const sisaMenit = Math.ceil((failedAttemptsRef.current.lockedUntil - now) / 60_000);
        throw new Error(`Terlalu banyak percobaan gagal. Coba lagi dalam ${sisaMenit} menit.`);
      }

      setAuthError(null);
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        failedAttemptsRef.current.count += 1;
        if (failedAttemptsRef.current.count >= 5) {
          failedAttemptsRef.current.lockedUntil = Date.now() + 15 * 60_000;
          failedAttemptsRef.current.count = 0;
          throw new Error('5 kali gagal masuk. Akun dikunci sementara selama 15 menit.');
        }
        throw new Error('Email atau kata sandi tidak sesuai.');
      }

      failedAttemptsRef.current = { count: 0, lockedUntil: 0 };
      const loaded = await loadProfile(data.user.id);
      if (loaded) {
        await supabase
          .from('pengguna')
          .update({ login_terakhir: new Date().toISOString() })
          .eq('id', data.user.id);
        await logAuditEvent('MASUK', 'pengguna', data.user.id, { email: loaded.email });
      }
    },
    [loadProfile, signInDemoRole],
  );

  const changeOwnPassword = useCallback(
    async (newPassword: string) => {
      const policyErr = validatePasswordPolicy(newPassword);
      if (policyErr) throw new Error(policyErr);

      if (isDemoMode) {
        if (!profile) throw new Error('Tidak ada sesi aktif.');
        if (demoDb.currentUser) demoDb.currentUser.wajib_ganti_sandi = false;
        setProfile((prev) => (prev ? { ...prev, wajib_ganti_sandi: false } : prev));
        return;
      }

      if (!supabase || !profile) throw new Error('Tidak ada sesi aktif.');
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);

      await supabase.from('pengguna').update({ wajib_ganti_sandi: false }).eq('id', profile.id);
      await loadProfile(profile.id);
    },
    [profile, loadProfile],
  );

  return (
    <AuthContext.Provider
      value={{
        loading,
        profile,
        authError,
        idleWarning,
        signIn,
        signInDemoRole,
        signOut,
        changeOwnPassword,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
