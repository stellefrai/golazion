import { supa } from './_supa.js';

// Answers the AI referee has accepted that weren't on the built-in list.
export default async function handler(req, res) {
  try {
    const rows = await supa('learned?select=qi,name,tier,aliases&order=created.asc&limit=5000');
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).json(rows);
  } catch (e) {
    return res.status(200).json([]);
  }
}
