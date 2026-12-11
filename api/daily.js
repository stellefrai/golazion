// The daily match: 7 brand-new AI-written questions per sport per day, the same for everyone.
// They are never reused, and unlimited mode only gets them after their day is over.
export const config = { maxDuration: 300 };
import { BANK } from './_bank.js';
import { supa, todayToronto } from './_supa.js';
import { SPORTS, HINTS, GEN, generate, rowsOut, similar } from './_gen.js';

export default async function handler(req, res) {
  const t0 = Date.now();
  const sport = SPORTS[req.query.sport] ? req.query.sport : 'football';
  const day = String(req.query.day || '');
  const today = todayToronto(t0), yday = todayToronto(t0 - 864e5), tmrw = todayToronto(t0 + 864e5);
  if (![yday, today, tmrw].includes(day)) return res.status(400).json({ error: 'bad day' });
  try {
    const set = await getSet(day, sport);
    if (set) { res.setHeader('Cache-Control', 's-maxage=300'); return res.status(200).json(await out(set)); }
    if (day === tmrw) return res.status(200).json({ prepped: await prep(sport, t0) });

    // First visit of the day: freeze today's 7 questions
    let pool = await unused(sport);
    for (let round = 0; round < 3 && distinct(pool).length < 7 && Date.now() - t0 < 170000; round++) {
      await makeMany(sport, Math.min(4, 7 - distinct(pool).length), t0 + 285000);
      pool = await unused(sport);
    }
    let qis = distinct(pool).slice(0, 7).map((r) => GEN + r.id);
    if (qis.length < 7) {
      // Last resort if the AI is down: built-in questions that were never a daily before
      const used = new Set((await supa(`daily?sport=eq.${sport}&select=qis&limit=5000`)).flatMap((r) => r.qis || []));
      const bank = BANK.map((b, i) => (b.sport === sport && !used.has(i) ? i : -1)).filter((i) => i >= 0);
      for (const i of bank) { if (qis.length >= 7) break; qis.push(i); }
    }
    await supa('daily?on_conflict=day,sport', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ day, sport, qis }) });
    const final = await getSet(day, sport);
    const gens = final.filter((q) => q >= GEN).map((q) => q - GEN);
    if (gens.length) await supa(`genq?id=in.(${gens.join(',')})`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ used_day: day }) });
    return res.status(200).json(await out(final));
  } catch (e) {
    console.error('daily', e.message);
    return res.status(500).json({ error: 'failed' });
  }
}

async function getSet(day, sport) {
  const r = await supa(`daily?day=eq.${encodeURIComponent(day)}&sport=eq.${sport}&select=qis`);
  return r.length ? r[0].qis : null;
}
async function unused(sport) {
  return supa(`genq?sport=eq.${sport}&pool=eq.daily&used_day=is.null&select=id,q&order=id.asc&limit=20`);
}
async function out(qis) {
  const gens = qis.filter((q) => q >= GEN).map((q) => q - GEN);
  const rows = gens.length ? rowsOut(await supa(`genq?id=in.(${gens.join(',')})&select=id,sport,q,qfr,qes,raw`)) : [];
  return { qis, questions: rows };
}
// Build tomorrow's questions ahead of time (called in the background by players' browsers)
async function prep(sport, t0) {
  const have = (await unused(sport)).length;
  if (have >= 7) return have;
  const lockDay = 'prep|' + todayToronto(t0 + 864e5);
  const lock = await supa(`daily?day=eq.${encodeURIComponent(lockDay)}&sport=eq.${sport}&select=qis`);
  if (lock.length && t0 - (lock[0].qis?.[0] || 0) < 320000) return have;
  await supa('daily?on_conflict=day,sport', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ day: lockDay, sport, qis: [t0] }) });
  await makeMany(sport, Math.min(4, 7 - have), t0 + 285000);
  return (await unused(sport)).length;
}
async function makeMany(sport, n, deadline) {
  const H = [...HINTS[sport]].sort(() => Math.random() - 0.5);
  await Promise.all([...Array(n)].map((_, i) => new Promise((ok) => setTimeout(ok, i * 4000)).then(() => generate(sport, { pool: 'daily', hint: H[i % H.length], deadline })).catch((e) => console.error('gen', e.message))));
}

function distinct(pool) { const out = []; for (const r of pool) if (!out.some((o) => similar(o.q, r.q))) out.push(r); return out; }
