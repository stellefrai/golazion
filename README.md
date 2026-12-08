# Golazion — put it online for free

This folder is the whole game as a real website: anyone can play from a link, no account needed, with a live leaderboard, live answer percentages and the AI referee.

It uses three free services:

| What | Service | Cost |
|---|---|---|
| Hosts the website | **Vercel** (vercel.com) | Free |
| Stores the leaderboard | **Supabase** (supabase.com) | Free |
| AI referee (typos, other languages, answers not on the list) | **Anthropic API** (console.anthropic.com) | Pay as you go: roughly a fraction of a cent per check |

Total time: about 20 minutes. You only do this once.

---

## Step 1 — Put the files on GitHub

1. Make a free account at **github.com**.
2. Click **New repository**, name it `golazion`, keep it **Public** or **Private** (both work), click **Create repository**.
3. On the new repo page click **uploading an existing file**.
4. Drag in **everything inside this folder** (`index.html`, `package.json`, `supabase.sql`, `README.md` and the whole `api` folder). Click **Commit changes**.

## Step 2 — Create the leaderboard database (Supabase)

1. Make a free account at **supabase.com** and click **New project** (any name, e.g. `golazion`; pick a region near you; save the database password somewhere).
2. When it's ready, open **SQL Editor**, paste everything from `supabase.sql`, click **Run**.
3. Open **Project Settings → API** (or **API Keys**) and copy two things for later:
   - the **Project URL** (looks like `https://abcd1234.supabase.co`)
   - the **secret** / **service_role** key (keep this private, never post it)

## Step 3 — Get the AI referee key (Anthropic)

1. Make an account at **console.anthropic.com** and add a small amount of credit (e.g. $5).
2. Go to **API Keys → Create Key**, copy it (starts with `sk-ant-`).
3. Strongly recommended: in **Limits**, set a monthly spending limit (e.g. $10) so a viral day can't surprise you.

> No key? The game still works. It just uses its built-in spelling/language matching and says "isn't on our list" for anything else.

## Step 4 — Put it online (Vercel)

1. Make a free account at **vercel.com** (sign in with GitHub, easiest).
2. Click **Add New → Project**, pick your `golazion` repo, click **Import**.
3. Open **Environment Variables** and add these three:

| Name | Value |
|---|---|
| `SUPABASE_URL` | your Supabase Project URL |
| `SUPABASE_SERVICE_KEY` | your Supabase secret / service_role key |
| `ANTHROPIC_API_KEY` | your `sk-ant-…` key |

4. Click **Deploy**. After about a minute you get a link like `golazion.vercel.app`. That's your public game. 🎉

You can change the address in Vercel under **Settings → Domains** (for example `golazion-game.vercel.app`, or your own domain if you buy one).

## Updating the game later

Upload the new `index.html` to the GitHub repo (same "Add file → Upload files" button). Vercel puts the new version online automatically within a minute.

## Good to know

- Questions change every day at **midnight Toronto time**, same 7 for everyone.
- The leaderboard and percentages refresh every few seconds and reset each day.
- Players are remembered per browser/phone (no sign-up). Someone who clears their browser data shows up as a new player.
- It's a fun game, not a bank: a determined cheater could fake a score. If that ever becomes a problem, ask Claude to add stricter checks.
