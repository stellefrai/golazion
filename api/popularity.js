import { BANK } from './_bank.js';
import { supa } from './_supa.js';
import { lookup, tiersFromViews } from './_wiki.js';

export const config = { maxDuration: 60 };
const WEEK = 7 * 864e5;
const VERSION = Date.parse('2026-12-09T02:07:00Z'); // results older than this used the old method

// GET /api/popularity?qi=N  -> (re)computes Wikipedia popularity for every answer of question N
export default async function handler(req, res) {
  const qi = Number(req.query?.qi);
  const item = BANK[qi];
  if (!item) return res.status(400).json({ error: 'bad qi' });
  try {
    const learned = await supa(`learned?qi=eq.${qi}&select=name`);
    const names = [...new Set([...item.names, ...learned.map((l) => l.name)])];
    const have = await supa(`popularity?qi=eq.${qi}&select=name,views,updated`);
    const fresh = new Map(have.filter((h) => Date.now() - (h.updated || 0) < WEEK && (h.updated || 0) > VERSION).map((h) => [h.name, h]));
    const todo = names.filter((n) => !fresh.has(n));
    const results = [...fresh.values()].map((h) => ({ name: h.name, views: h.views }));
    const start = Date.now();
    for (let i = 0; i < todo.length && Date.now() - start < 45000; i += 6) {
      const batch = todo.slice(i, i + 6);
      const got = await Promise.all(batch.map(async (name) => ({ name, ...(await lookup(name, item.sport).catch(() => ({ title: null, views: null }))) })));
      results.push(...got);
      await supa('popularity?on_conflict=qi,name', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(got.map((g) => ({ qi, name: g.name, title: g.title, views: g.views, updated: Date.now() }))),
      });
    }
    const tiers = tiersFromViews(results);
    const rows = Object.entries(tiers).map(([name, tier]) => ({ qi, name, tier, updated: Date.now() }));
    if (rows.length) {
      await supa('popularity?on_conflict=qi,name', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      });
    }
    const left = names.length - results.length;
    return res.status(200).json({ qi, q: item.q, answers: names.length, done: results.length, left });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
