import { BANK } from './_bank.js';
import { supa } from './_supa.js';
import { lookup, tiersFromViews } from './_wiki.js';

export const SPORTS = { football: 'football (soccer)', basketball: 'basketball', hockey: 'ice hockey', nfl: 'American football (NFL)', baseball: 'baseball' };
export const GEN = 10000; // generated questions use qi = 10000 + id

export const HINTS = {
  football: ['players from one specific country', 'players who played for one famous club', 'winners of a specific trophy or award', 'clubs from a specific league or country', 'managers or coaches', 'stadiums', 'nicknames', 'transfers or records', 'World Cup or Euro history', 'clubs of a famous player', 'non-player football culture (kits, chants, brands, games, media)', 'women\'s football', 'football in Africa, Asia or the Americas'],
  basketball: ['players of one franchise', 'award winners', 'players from one country or college', 'coaches', 'nicknames', 'arenas', 'draft picks', 'basketball culture and terms', 'Olympic or FIBA basketball', 'WNBA'],
  hockey: ['players of one franchise', 'award winners', 'players from one country', 'goalies', 'arenas', 'nicknames', 'Olympic or international hockey', 'hockey terms and culture', 'coaches'],
  nfl: ['players of one franchise', 'players at one position', 'award winners', 'Super Bowl history', 'college programs', 'coaches', 'stadiums', 'nicknames', 'football terms and culture'],
  baseball: ['players of one franchise', 'award winners', 'players from one country', 'pitchers', 'ballparks', 'nicknames', 'World Series history', 'baseball terms and culture', 'Hall of Famers'],
};

export function rowsOut(r) { return r.map((x) => ({ ...x, qi: GEN + x.id })); }

function norm(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

const STOP = new Set('name a an the of or and who has have been for in at to any era one ever with from that is was played play player players'.split(' '));
function words(s) { return new Set(norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, ''))); }
export function similar(a, b) {
  if (norm(a) === norm(b)) return true;
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return false;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size) >= 0.75;
}

export async function generate(sport, { pool = 'unl', hint = '', deadline = Date.now() + 280000 } = {}) {
  const existing = [
    ...BANK.filter((b) => b.sport === sport).map((b) => b.q),
    ...(await supa(`genq?sport=eq.${sport}&select=q&order=id.desc&limit=400`)).map((r) => r.q),
  ];
  const prompt = `You write questions for Golazion, a daily ${SPORTS[sport]} trivia game where players type ONE answer and score more for rarer correct answers.
Write ONE new question in the style "Name a ..." that has many valid answers (at least 30, ideally 60-150), mixing very famous and quite obscure ones. Good kinds: players from a country, players of a club, winners of an award, teams, coaches, stadiums, nicknames, records, positions, trophies, equipment, rules, cities. It must be factually unambiguous and not time-sensitive (avoid "current" rosters).
${hint ? 'Theme for this one: ' + hint + '.\n' : ''}It must be clearly different from every one of these existing questions:
${existing.map((q) => '- ' + q).join('\n')}
First use web search to find authoritative complete lists (Wikipedia lists, official records, stats sites) so that you list EVERY valid answer you can, not just the famous ones. Only include answers the sources confirm. Give each answer its common short forms/nicknames as aliases, and a rarity guess from 1 (everyone says it) to 6 (only experts know it).
After searching, reply with the JSON only (no other text):
{"q":"Name a ...","qfr":"<same question in French, starting 'Nomme'>","qes":"<same question in Spanish, starting 'Nombra'>","answers":[{"name":"Full Name","aliases":["short"],"tier":3}]}`;
  const models = [process.env.GEN_MODEL, 'claude-sonnet-5-5', 'claude-sonnet-4-5', 'claude-haiku-5-5', 'claude-haiku-4-5'].filter(Boolean);
  let data = null;
  for (let mi = 0; mi < models.length && mi < 10; mi++) {
    const model = models[mi];
    const left = deadline - Date.now() - 6000;
    if (left < 8000) break;
    let r;
    try { r = await fetch('https://api.anthropic.com/v1/messages', {
      signal: AbortSignal.timeout(left),
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 16000, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }], messages: [{ role: 'user', content: prompt }] }),
    }); } catch (e) { console.error('genq timeout', model); break; }
    if (r.ok) {
      data = await r.json();
      // Long web searches can pause the turn; let the model carry on (up to 3 times)
      const msgs = [{ role: 'user', content: prompt }];
      for (let k = 0; k < 3 && data.stop_reason === 'pause_turn' && deadline - Date.now() > 30000; k++) {
        msgs.push({ role: 'assistant', content: data.content });
        const r2 = await fetch('https://api.anthropic.com/v1/messages', { signal: AbortSignal.timeout(deadline - Date.now() - 6000), method: 'POST',
          headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify({ model, max_tokens: 16000, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }], messages: msgs }) }).catch(() => null);
        if (!r2 || !r2.ok) break;
        data = await r2.json();
      }
      break;
    }
    console.error('genq model', model, r.status, (await r.text().catch(() => '')).slice(0, 200));
    if ([429, 529, 500, 503].includes(r.status) && deadline - Date.now() > 60000) { await new Promise((ok) => setTimeout(ok, 8000 + Math.random() * 12000)); models.splice(models.indexOf(model) + 1, 0, model); continue; }
    if (![400, 403, 404].includes(r.status)) break;
  }
  if (!data) return null;
  const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text || '').join('');
  const at = text.search(/\{\s*"q"\s*:/);
  const out = safe(text.slice(at < 0 ? text.indexOf('{') : at, text.lastIndexOf('}') + 1));
  if (!out || typeof out.q !== 'string' || !Array.isArray(out.answers)) return null;
  const q = out.q.trim().slice(0, 140);
  if (existing.some((e) => similar(e, q))) return null;
  const seen = new Set();
  const answers = [];
  for (const a of out.answers) {
    const name = String(a && a.name || '').replace(/[|:;]/g, ' ').trim().slice(0, 60);
    if (name.length < 2 || seen.has(norm(name))) continue;
    seen.add(norm(name));
    const aliases = (Array.isArray(a.aliases) ? a.aliases : []).map((x) => String(x).replace(/[|:;]/g, ' ').trim().slice(0, 40)).filter((x) => x.length > 1).slice(0, 4);
    answers.push({ name, aliases, tier: Math.min(6, Math.max(1, Math.round(+a.tier) || 3)), views: null });
  }
  if (answers.length < 12) return null;
  answers.splice(200);

  // Real rarity: Wikipedia page views over the last year, same as the regular questions.
  const stop = Math.min(Date.now() + 90000, deadline - 5000);
  for (let i = 0; i < answers.length && Date.now() < stop; i += 12) {
    await Promise.all(answers.slice(i, i + 12).map(async (a) => {
      try { const p = await lookup(a.name, sport); a.views = p.views; a.title = p.title; } catch {}
    }));
  }
  const known = answers.filter((a) => a.views != null);
  if (known.length >= answers.length * 0.6) {
    const t = tiersFromViews(known.map((a) => ({ name: a.name, views: a.views })));
    for (const a of known) if (t[a.name]) a.tier = t[a.name];
    for (const a of answers) if (a.views == null) a.tier = Math.max(a.tier, 5); // no Wikipedia page at all = rare
  }
  const latest = (await supa(`genq?sport=eq.${sport}&select=q&order=id.desc&limit=60`)).map((r) => r.q);
  if (latest.some((e) => similar(e, q))) return null;
  const raw = answers.map((a) => [a.name, ...a.aliases].join('|') + ':' + a.tier).join(';');
  const ins = await supa('genq', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ sport, pool, q, qfr: String(out.qfr || '').slice(0, 160) || null, qes: String(out.qes || '').slice(0, 160) || null, raw, created: Date.now() }),
  });
  const id = ins && ins[0] && ins[0].id;
  if (id) {
    const pop = answers.filter((a) => a.views != null).map((a) => ({ qi: GEN + id, name: a.name, title: a.title || null, views: a.views, tier: a.tier, updated: Date.now() }));
    if (pop.length) await supa('popularity?on_conflict=qi,name', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(pop) }).catch(() => {});
  }
  return id;
}

function safe(s) { try { return JSON.parse(s); } catch { return null; } }
