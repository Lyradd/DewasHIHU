// Supabase Edge Function: admin-users
// Mengelola akun secara aman di sisi server (FR-USR-01..03, FR-AUTH-04, FR-AUTH-06, FR-AUD-05)
// Jalankan dengan: supabase functions deploy admin-users

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const COMMON_PASSWORDS = new Set([
  'password123',
  '1234567890',
  'qwerty12345',
  'admin12345',
  'dewas12345',
  'kemdiktisaintek',
]);

function validatePasswordPolicy(password: string): string | null {
  if (!password || password.length < 10) {
    return 'Kata sandi minimal 10 karakter.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Kata sandi harus mengandung kombinasi huruf dan angka.';
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return 'Kata sandi terlalu umum dan dilarang digunakan.';
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: { user: caller }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !caller) {
      return new Response(JSON.stringify({ error: 'Sesi tidak valid.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: callerProfile } = await adminClient
      .from('pengguna')
      .select('id, peran, aktif')
      .eq('id', caller.id)
      .single();

    if (!callerProfile || !callerProfile.aktif || callerProfile.peran !== 'admin_utama') {
      return new Response(JSON.stringify({ error: 'Hanya Admin Utama yang dapat mengelola akun.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const action = body?.action as string;

    if (action === 'list') {
      const { data, error } = await adminClient
        .from('pengguna')
        .select('id, username, email, peran, aktif, login_terakhir, wajib_ganti_sandi, created_at')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return new Response(JSON.stringify({ users: data }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'create') {
      const username = String(body.username ?? '').trim().toLowerCase();
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const peran = String(body.peran ?? 'admin_viewer');

      if (!username || !email) {
        return new Response(JSON.stringify({ error: 'Username dan email wajib diisi.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const pwErr = validatePasswordPolicy(password);
      if (pwErr) {
        return new Response(JSON.stringify({ error: pwErr }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username },
      });
      if (createErr || !created.user) throw createErr ?? new Error('Gagal membuat akun Auth.');

      const { data: profile, error: profErr } = await adminClient
        .from('pengguna')
        .insert({
          id: created.user.id,
          username,
          email,
          peran,
          aktif: true,
          wajib_ganti_sandi: true,
        })
        .select()
        .single();
      if (profErr) throw profErr;

      await adminClient.from('audit_log').insert({
        pengguna_id: caller.id,
        peran: callerProfile.peran,
        aksi: 'BUAT_AKUN',
        objek_tabel: 'pengguna',
        objek_id: created.user.id,
        sesudah: { username, email, peran, aktif: true },
      });

      return new Response(JSON.stringify({ user: profile }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update_role' || action === 'toggle_active') {
      const targetId = String(body.userId ?? '');
      const { data: target, error: targetErr } = await adminClient
        .from('pengguna')
        .select('*')
        .eq('id', targetId)
        .single();
      if (targetErr || !target) throw new Error('Pengguna tidak ditemukan.');

      const nextRole = action === 'update_role' ? String(body.peran) : target.peran;
      const nextActive = action === 'toggle_active' ? Boolean(body.aktif) : target.aktif;

      // FR-USR-03: Cegah Admin Utama terakhir menurunkan atau menonaktifkan dirinya sendiri
      if (target.peran === 'admin_utama' && (nextRole !== 'admin_utama' || !nextActive)) {
        const { count } = await adminClient
          .from('pengguna')
          .select('*', { count: 'exact', head: true })
          .eq('peran', 'admin_utama')
          .eq('aktif', true);
        if ((count ?? 0) <= 1) {
          return new Response(
            JSON.stringify({ error: 'Tidak dapat menonaktifkan atau menurunkan Admin Utama terakhir.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
      }

      const { data: updated, error: updErr } = await adminClient
        .from('pengguna')
        .update({ peran: nextRole, aktif: nextActive })
        .eq('id', targetId)
        .select()
        .single();
      if (updErr) throw updErr;

      await adminClient.from('audit_log').insert({
        pengguna_id: caller.id,
        peran: callerProfile.peran,
        aksi: action === 'update_role' ? 'UBAH_PERAN' : 'UBAH_STATUS_AKUN',
        objek_tabel: 'pengguna',
        objek_id: targetId,
        sebelum: { peran: target.peran, aktif: target.aktif },
        sesudah: { peran: updated.peran, aktif: updated.aktif },
      });

      return new Response(JSON.stringify({ user: updated }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'reset_password') {
      const targetId = String(body.userId ?? '');
      const newPassword = String(body.newPassword ?? '');
      const pwErr = validatePasswordPolicy(newPassword);
      if (pwErr) {
        return new Response(JSON.stringify({ error: pwErr }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { error: resetErr } = await adminClient.auth.admin.updateUserById(targetId, {
        password: newPassword,
      });
      if (resetErr) throw resetErr;

      await adminClient.from('pengguna').update({ wajib_ganti_sandi: true }).eq('id', targetId);
      await adminClient.from('audit_log').insert({
        pengguna_id: caller.id,
        peran: callerProfile.peran,
        aksi: 'RESET_SANDI',
        objek_tabel: 'pengguna',
        objek_id: targetId,
      });

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Aksi tidak dikenal.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message || 'Terjadi kesalahan server.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
