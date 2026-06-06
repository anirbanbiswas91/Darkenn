# Darkenn

A calm, elegant Lights Out-style puzzle game — turn every light off.

## Gameplay

Click any lit tile to toggle it and its four orthogonal neighbors. Clear the entire board to win. Each puzzle is uniquely generated and guaranteed solvable.

## What's in this launch

- **Grid sizes:** 3×3 to 7×7
- **Difficulty levels:** Easy, Medium, Hard, Expert
- **Hint system:** reveals the next optimal move (freezes the timer so hint runs don't affect personal bests)
- **Personal bests:** best move count and best time tracked per grid/difficulty in localStorage
- **Onboarding tutorial:** shown once on first visit
- **Ink win animation:** charcoal bloom on solve, GPU-cheap variant on mobile
- **Mobile-friendly:** responsive layout, touch input

## Not in this launch (planned)

- Daily Challenge mode
- Public global leaderboard (code present in repo but inactive — `scoreSubmission.js` / `supabase.js` are not called)
- Server-side score validation

## Run locally

No build step required — Darkenn is a static vanilla JS app.

```bash
cd darkenn
python -m http.server 8000 --bind 127.0.0.1
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000).

Any static file server works (`npx serve .`, `http-server`, VS Code Live Server, etc.).

## Deploy

Deployed on Cloudflare Workers (static asset serving). Config is in `wrangler.jsonc`.

```bash
npx wrangler deploy
```

Cloudflare CI triggers automatically on pushes to `main` via GitHub integration.
