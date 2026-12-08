import { supa, todayToronto } from './_supa.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  const uid = String(b.uid || '').slice(0, 80);
  const secret = String(b.secret || '').slice(0, 200);
  const date = String(b.date || '');
  if (!uid || !secret) return res.status(400).json({ error: 'Missing id' });

  // Only today's (or yesterday's, for people playing over midnight) match
  const now = Date.now();
  const okDates = [todayToronto(now), todayToronto(now - 864e5)];
  if (!/^\d{4}-\d{2}-\d{2}(\|(basketball|hockey|nfl|baseball))?$/.test(date) || !okDates.includes(date.slice(0, 10))) return res.status(400).json({ error: 'Wrong day' });

  const picks = Array.isArray(b.picks) ? b.picks.slice(0, 7).map((p) => ({
    qi: Number(p.qi) | 0,
    a: String(p.a || '').slice(0, 60),
    t: Math.max(0, Math.min(6, Number(p.t) | 0)),
  })) : [];
  const POINTS = [0, 10, 15, 30, 60, 85, 100];
  const score = picks.reduce((s, p) => s + POINTS[p.t], 0);

  const row = {
    uid,
    secret,
    date,
    name: String(b.name || '').slice(0, 16),
    score,
    picks,
    done: picks.length === 7,
    ts: now,
  };

  try {
    // Make sure nobody overwrites someone else's row
    const existing = await supa(`plays?uid=eq.${encodeURIComponent(uid)}&select=secret&limit=1`);
    const sameDay = await supa(`plays?uid=eq.${encodeURIComponent(uid)}&date=eq.${encodeURIComponent(date)}&select=picks,done&limit=1`);
    if (sameDay.length && (sameDay[0].done || (sameDay[0].picks || []).length > picks.length)) return res.status(409).json({ error: 'already_played' });
    const acct = await supa(`accounts?uid=eq.${encodeURIComponent(uid)}&select=secret,display&limit=1`);
    if (acct.length && acct[0].secret !== secret) return res.status(403).json({ error: 'Not yours' });
    if (acct.length) row.name = acct[0].display;
    if (existing.length && existing[0].secret !== secret) return res.status(403).json({ error: 'Not yours' });
    await supa('plays?on_conflict=uid,date', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: 'Save failed' });
  }
}
