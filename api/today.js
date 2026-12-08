import { supa } from './_supa.js';

export default async function handler(req, res) {
  const date = String((req.query && req.query.date) || '');
  if (!/^\d{4}-\d{2}-\d{2}(\|[a-z]+)?$/.test(date)) return res.status(400).json({ error: 'Bad date' });
  try {
    const rows = await supa(
      `plays?date=eq.${encodeURIComponent(date)}&select=uid,name,score,picks,done,ts&order=score.desc,ts.asc&limit=2000`
    );
    res.setHeader('Cache-Control', 's-maxage=4, stale-while-revalidate=10');
    return res.status(200).json(rows);
  } catch (e) {
    return res.status(500).json({ error: 'Load failed' });
  }
}
