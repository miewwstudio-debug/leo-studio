// Sends an email for every new row in public.notifications.
// Hook it up with a Supabase Database Webhook: table notifications, event INSERT,
// type "Supabase Edge Functions", function notify-email. See README "Email notifications".
//
// Secrets (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY  API key from resend.com
//   FROM_EMAIL      e.g. "Leo Studio <orders@your-domain.com>" (a domain verified in Resend)
//   SITE_URL        e.g. https://miewwstudio-debug.github.io/leo-studio/
//   WEBHOOK_SECRET  any long random text; add the same value as an
//                   "x-webhook-secret" header on the webhook
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

Deno.serve(async req => {
  if (req.headers.get('x-webhook-secret') !== env('WEBHOOK_SECRET') || !env('WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }
  const { record: n } = await req.json();
  if (!n || !n.title) return new Response('no record', { status: 400 });

  const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  let to: string[] = [];
  if (n.for_admin) {
    const { data } = await sb.from('profiles').select('email').eq('is_admin', true);
    to = (data ?? []).map(r => r.email).filter(Boolean);
  } else if (n.user_id) {
    const { data } = await sb.from('profiles').select('email').eq('id', n.user_id).maybeSingle();
    if (data?.email) to = [data.email];
  }
  if (!to.length) return new Response('no recipient', { status: 200 });

  const page = n.for_admin ? 'admin.html' : 'dashboard.html';
  const link = env('SITE_URL').replace(/\/?$/, '/') + page;
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;color:#111214">
    <p style="font-size:13px;color:#6b6d70;margin:0 0 16px">Leo Studio</p>
    <h1 style="font-size:20px;font-weight:500;margin:0 0 8px">${esc(n.title)}</h1>
    <p style="font-size:15px;line-height:1.6;margin:0 0 24px">${esc(n.body || '')}</p>
    <a href="${esc(link)}" style="display:inline-block;background:#111214;color:#fafaf8;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:14px">Open ${n.for_admin ? 'studio admin' : 'your dashboard'}</a>
  </div>`;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('FROM_EMAIL'), to, subject: n.title, html, text: `${n.title}\n\n${n.body || ''}\n\n${link}` })
  });
  return new Response(await r.text(), { status: r.ok ? 200 : 502 });
});
