// Small helper for talking to Supabase's REST API from the server.
export async function supa(path, opts = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error('Supabase not configured');
  const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: key,
      ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  if (!r.ok) throw new Error('Supabase error ' + r.status);
  const text = await r.text();
  return text ? JSON.parse(text) : [];
}

export function todayToronto(ms) {
  return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
}
