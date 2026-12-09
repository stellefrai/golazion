import { supa } from './_supa.js';

// Rarity tiers computed from real online popularity (Wikipedia page views)
export default async function handler(req, res) {
  try {
    const rows = await supa('popularity?select=qi,name,tier,views&tier=not.is.null&limit=20000');
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
    return res.status(200).json(rows);
  } catch (e) {
    return res.status(200).json([]);
  }
}
