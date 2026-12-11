// Endless mode: hands out AI-written questions the player has not seen yet,
// and writes a brand-new one when they have seen them all.
export const config = { maxDuration: 300 };
import { supa, todayToronto } from './_supa.js';
import { SPORTS, HINTS, generate, rowsOut } from './_gen.js';

const DAILY_CAP = 300; // max new questions written per 24h, to keep API costs bounded

export default async function handler(req, res) {
  const t0 = Date.now();
  const body = typeof req.body === 'string' ? safe(req.body) : req.body || {};
  const sport = SPORTS[body.sport] ? body.sport : 'football';
  const seen = new Set((Array.isArray(body.seen) ? body.seen : []).map(Number).filter(Number.isFinite));
  try {
    // Unlimited never gets questions reserved for a daily match, nor today's daily
    const today = todayToronto(t0);
    const all = await supa(`genq?sport=eq.${sport}&or=(pool.is.null,pool.eq.unl,used_day.lt.${today})&select=id&order=id.asc&limit=10000`);
    const fresh = all.map((r) => r.id).filter((id) => !seen.has(id)).slice(0, 3);
    if (fresh.length) return res.status(200).json(rowsOut(await supa(`genq?id=in.(${fresh.join(',')})&select=id,sport,q,qfr,qes,raw`)));
    if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'not configured' });
    const recent = await supa(`genq?created=gt.${t0 - 864e5}&select=id&limit=${DAILY_CAP + 1}`);
    if (recent.length >= DAILY_CAP) return res.status(429).json({ error: 'cap' });
    const H = HINTS[sport];
    const id = await generate(sport, { pool: 'unl', hint: H[Math.floor(Math.random() * H.length)], deadline: t0 + 285000 });
    if (!id) return res.status(502).json({ error: 'generation failed' });
    return res.status(200).json(rowsOut(await supa(`genq?id=eq.${id}&select=id,sport,q,qfr,qes,raw`)));
  } catch (e) {
    console.error('genq', e.message);
    return res.status(500).json({ error: 'failed' });
  }
}

function safe(s) { try { return JSON.parse(s); } catch { return null; } }
