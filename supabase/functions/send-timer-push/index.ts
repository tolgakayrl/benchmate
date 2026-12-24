// Sends the phone notification when a timer ends. Deploy as an Edge Function named "send-timer-push" with "Verify JWT" switched off
// (this function checks the caller itself). It needs no secrets set by hand: the cron secret and the VAPID key pair live in
// Supabase Vault (created by the migration / on first run) and are read through service-role-only SQL functions.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const secret = async (name: string): Promise<string | null> => (await db.rpc('push_secret', { secret_name: name })).data ?? null;
async function vapid() {
  let pub = await secret('push_vapid_public'), priv = await secret('push_vapid_private');
  if (!pub || !priv) { // first run: make the key pair once and keep it in Vault
    const k = webpush.generateVAPIDKeys();
    await db.rpc('push_store_secret', { secret_name: 'push_vapid_private', secret_value: k.privateKey });
    await db.rpc('push_store_secret', { secret_name: 'push_vapid_public', secret_value: k.publicKey });
    pub = await secret('push_vapid_public'); priv = await secret('push_vapid_private');
  }
  webpush.setVapidDetails('https://tolgakayrl.github.io/benchmate/', pub!, priv!);
  return pub!;
}
const ready = vapid();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const MAX_LATE_MS = 10 * 60 * 1000; // a notification that would arrive 10+ minutes late is dropped, not sent

async function pushTo(userId: string, payload: { title: string; body: string; tag: string }) {
  const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth').eq('user_id', userId);
  let sent = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 600, urgency: 'high' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint); // phone no longer listens
      else console.error('push failed', code, String((e as Error).message).slice(0, 200));
    }
  }));
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const pubKey = await ready;
  if (req.method === 'GET') return json({ publicKey: pubKey }); // public by design
  const given = req.headers.get('x-cron-secret');
  if (given) {
    if (given !== await secret('push_cron_secret')) return json({ error: 'forbidden' }, 403);
    const now = Date.now();
    // Delete-and-return claims the due rows, so two overlapping runs never send the same one twice.
    const { data: rows, error } = await db.from('push_timers').delete().lte('fire_at', new Date(now).toISOString()).select();
    if (error) return json({ error: error.message }, 500);
    let sent = 0;
    for (const r of rows ?? []) {
      if (now - Date.parse(r.fire_at) > MAX_LATE_MS) continue;
      sent += await pushTo(r.user_id, { title: r.title, body: r.body, tag: r.key });
    }
    return json({ due: rows?.length ?? 0, sent });
  }
  // Signed-in user asking for a test notification to their own devices.
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return json({ error: 'not signed in' }, 401);
  const sent = await pushTo(user.id, { title: 'Benchmate test', body: 'Phone alerts work. Timers will notify you like this.', tag: 'test' });
  return json({ sent });
});
