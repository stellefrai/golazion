import { supa } from './_supa.js';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const USER_RE = /^[A-Za-z0-9_]{3,16}$/;
const hash = (pw, salt) => scryptSync(pw, salt, 32).toString('hex');
const rid = () => randomBytes(16).toString('hex');

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const action = String(b.action || '');

  try {
    if (action === 'signup') {
      const display = String(b.username || '').trim();
      const password = String(b.password || '');
      if (!USER_RE.test(display)) return res.status(400).json({ error: 'bad_username' });
      if (password.length < 6 || password.length > 100) return res.status(400).json({ error: 'bad_password' });
      const username = display.toLowerCase();
      const taken = await supa(`accounts?username=eq.${encodeURIComponent(username)}&select=username`);
      if (taken.length) return res.status(409).json({ error: 'taken' });

      // Keep this device's scores if its id isn't already used by another account
      let uid = String(b.uid || '').slice(0, 80);
      let secret = String(b.secret || '').slice(0, 200);
      let keep = false;
      if (uid && secret) {
        const owner = await supa(`accounts?uid=eq.${encodeURIComponent(uid)}&select=uid`);
        const rows = await supa(`plays?uid=eq.${encodeURIComponent(uid)}&select=secret&limit=1`);
        keep = !owner.length && (!rows.length || rows[0].secret === secret);
      }
      if (!keep) { uid = rid(); secret = rid() + rid(); }

      const salt = rid();
      await supa('accounts', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ username, display, pass_hash: hash(password, salt), salt, uid, secret, created: Date.now() }),
      });
      if (keep) {
        await supa(`plays?uid=eq.${encodeURIComponent(uid)}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ name: display }),
        });
      }
      return res.status(200).json({ username: display, uid, secret });
    }

    if (action === 'login') {
      const username = String(b.username || '').trim().toLowerCase();
      const password = String(b.password || '');
      const rows = await supa(`accounts?username=eq.${encodeURIComponent(username)}&select=display,pass_hash,salt,uid,secret`);
      const a = rows[0];
      const ok = a && timingSafeEqual(Buffer.from(hash(password, a.salt), 'hex'), Buffer.from(a.pass_hash, 'hex'));
      if (!ok) return res.status(401).json({ error: 'wrong' });
      return res.status(200).json({ username: a.display, uid: a.uid, secret: a.secret });
    }

    if (action === 'profile') {
      const uid = String(b.uid || '').slice(0, 80);
      const secret = String(b.secret || '');
      const acct = await supa(`accounts?uid=eq.${encodeURIComponent(uid)}&select=display,secret,created,best_unl,runs`);
      if (!acct.length || acct[0].secret !== secret) return res.status(403).json({ error: 'not_logged_in' });
      const plays = await supa(`plays?uid=eq.${encodeURIComponent(uid)}&select=date,score,picks,done&order=date.desc&limit=400`);
      return res.status(200).json({ username: acct[0].display, created: acct[0].created, best_unl: acct[0].best_unl || 0, runs: acct[0].runs || 0, plays });
    }

    if (action === 'unlimited') {
      const uid = String(b.uid || '').slice(0, 80);
      const secret = String(b.secret || '');
      const score = Math.max(0, Math.min(100000, Number(b.score) | 0));
      const acct = await supa(`accounts?uid=eq.${encodeURIComponent(uid)}&select=secret,best_unl,runs`);
      if (!acct.length || acct[0].secret !== secret) return res.status(403).json({ error: 'not_logged_in' });
      await supa(`accounts?uid=eq.${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ best_unl: Math.max(acct[0].best_unl || 0, score), runs: (acct[0].runs || 0) + 1 }),
      });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'bad_action' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
}
