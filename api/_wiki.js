// Popularity of an answer = Wikipedia page views over the last 12 months.
const UA = { 'User-Agent': 'Golazion/1.0 (https://golazion.vercel.app; daily sports trivia)', 'Api-User-Agent': 'Golazion/1.0' };
const HINT = { football: 'football', basketball: 'basketball', hockey: 'ice hockey', nfl: 'American football', baseball: 'baseball' };

async function j(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) return null;
  return r.json().catch(() => null);
}

function range() {
  const d = new Date();
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)); // last day of previous month
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const f = (x) => x.toISOString().slice(0, 10).replace(/-/g, '');
  return [f(start), f(end)];
}

export async function lookup(name, sport) {
  const q = `${name} ${HINT[sport] || 'sport'}`;
  const s = await j(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=1&format=json`);
  const title = s?.query?.search?.[0]?.title;
  if (!title) return { title: null, views: null };
  const [a, b] = range();
  // Sum page views across the biggest Wikipedias so non-English stars aren't undercounted
  const ll = await j(`https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&titles=${encodeURIComponent(title)}&lllimit=500&format=json`);
  const page = Object.values(ll?.query?.pages || {})[0] || {};
  const links = Object.fromEntries((page.langlinks || []).map((l) => [l.lang, l['*']]));
  const pages = [['en', title], ...['es', 'fr', 'de', 'pt', 'it'].filter((l) => links[l]).map((l) => [l, links[l]])];
  const counts = await Promise.all(pages.map(async ([lang, t]) => {
    const pv = await j(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${lang}.wikipedia/all-access/user/${encodeURIComponent(t.replace(/ /g, '_'))}/monthly/${a}/${b}`);
    return (pv?.items || []).reduce((sum, it) => sum + (it.views || 0), 0);
  }));
  const views = counts.reduce((x, y) => x + y, 0);
  return { title, views };
}

// Rank answers of one question by views: most viewed = most common (tier 1), least viewed = rarest (tier 6)
export function tiersFromViews(rows) {
  const ok = rows.filter((r) => r.views != null).sort((a, b) => b.views - a.views);
  const n = ok.length;
  const out = {};
  ok.forEach((r, i) => {
    const p = n > 1 ? i / (n - 1) : 0;
    out[r.name] = p < 0.15 ? 1 : p < 0.35 ? 2 : p < 0.55 ? 3 : p < 0.75 ? 4 : p < 0.9 ? 5 : 6;
  });
  return out;
}

// Tier for a new answer compared with the existing views of that question
export function tierForViews(views, allViews) {
  const v = allViews.filter((x) => x != null).sort((a, b) => b - a);
  if (!v.length || views == null) return null;
  const rank = v.filter((x) => x > views).length;
  const p = rank / Math.max(1, v.length);
  return p < 0.15 ? 1 : p < 0.35 ? 2 : p < 0.55 ? 3 : p < 0.75 ? 4 : p < 0.9 ? 5 : 6;
}
