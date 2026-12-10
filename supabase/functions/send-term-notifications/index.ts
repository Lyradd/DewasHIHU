// Supabase Edge Function: send-term-notifications
// Dijadwalkan harian via pg_cron / GitHub Action / Supabase Cron (FR-NTF-01)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async () => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    const mailFrom = Deno.env.get('MAIL_FROM') ?? 'DEWAS-HIHU <noreply@dewas-hihu.local>';

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: insertedCount, error } = await adminClient.rpc('generate_term_notifications');
    if (error) throw error;

    // Opsional: kirim email untuk notifikasi baru hari ini bila RESEND_API_KEY diset
    let emailed = 0;
    if (resendApiKey && (insertedCount ?? 0) > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const { data: pending } = await adminClient
        .from('notifikasi')
        .select('id, judul, pesan, pengguna:pengguna_id(email)')
        .gte('dibuat_pada', `${today}T00:00:00Z`)
        .eq('dibaca', false)
        .limit(100);

      for (const item of pending ?? []) {
        const toEmail = (item as { pengguna?: { email?: string } }).pengguna?.email;
        if (!toEmail) continue;
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: mailFrom,
            to: [toEmail],
            subject: `[DEWAS-HIHU] ${item.judul}`,
            text: `${item.pesan}\n\nSilakan masuk ke aplikasi DEWAS-HIHU untuk menindaklanjuti.`,
          }),
        });
        if (resp.ok) emailed += 1;
      }
    }

    return new Response(JSON.stringify({ inserted: insertedCount ?? 0, emailed }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
