# Darkenn

A calm, elegant Lights Out-style puzzle game — turn every light off.

🎮 **Live:** https://darkenn.pages.dev/ · **Repo:** https://github.com/anirbanbiswas91/Darkenn

## Gameplay

Tap any tile to toggle it and its four orthogonal neighbours. Clear the entire board to win.
Every puzzle is uniquely generated and guaranteed solvable. A built-in GF(2) solver powers hints
and the "minimum moves" figure.

## What's in this launch

- **Grid sizes:** 3×3 to 7×7
- **Difficulty levels:** Easy, Medium, Hard, Expert (share of cells lit at start)
- **Hint system:** reveals the next optimal move (freezes the timer so hint runs don't set personal bests)
- **Personal bests:** best move count and best time per grid/difficulty, in `localStorage`
- **Onboarding tutorial:** an animated First Light walkthrough shown once on first visit
- **Sound:** subtle tile / solve / start cues with a viewport-sticky mute toggle (default on)
- **Ink win animation:** a charcoal bloom on solve, with a GPU-cheap variant for mobile
- **Mobile-friendly:** responsive layout, touch input, full `prefers-reduced-motion` support

## Not in this launch (planned)

- **Daily Challenge mode** — same puzzle for everyone, hidden until Start, no hints/solver
- **Public global leaderboard** — server-verified, Daily-only, 4×4+ (scaffolding present but dormant)

Both are fully specified in [docs/Full_Design_Document.md](docs/Full_Design_Document.md) and broken
into shippable tickets in [docs/Tickets.md](docs/Tickets.md).

## Run locally

No build step — Darkenn is a static vanilla-JS app.

```bash
cd darkenn
python -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000. Any static file server works (`npx serve .`, `http-server`,
VS Code Live Server, …).

To replay the first-run tutorial, run this in the browser console and reload:

```js
localStorage.removeItem('darkenn:onboarding:v1')
```

## Deploy

Hosted on Cloudflare (static asset serving via Workers; config in `wrangler.jsonc`).

```bash
npx wrangler deploy
```

Cloudflare CI also auto-deploys on every push to `main` via the GitHub integration — so treat `main`
as production and ship through `feature/…` / `fix/…` branches and PRs.

## Repository layout

```
darkenn/
├── index.html            # markup, meta/OG tags, asset cache-bust tokens
├── styles.css            # all styling + keyframes (single stylesheet)
├── wrangler.jsonc        # Cloudflare deploy config
├── assets/theme-zen/     # art + audio
├── src/                  # ES modules (see the module map in AGENTS.md)
└── docs/                 # the documentation set below
```

## Documentation

| Doc | What it's for |
|---|---|
| [AGENTS.md](AGENTS.md) | **Rules for AI coding agents** — read first, every session |
| [docs/Full_Design_Document.md](docs/Full_Design_Document.md) | Product vision, pillars, modes, scoring, future roadmap |
| [docs/MVP_Technical_Design.md](docs/MVP_Technical_Design.md) | Architecture, data flow, and the Daily-Challenge technical plan |
| [docs/Tickets.md](docs/Tickets.md) | The whole roadmap as small, controlled, verifiable tickets |
| [docs/Repo_Current_State.md](docs/Repo_Current_State.md) | Ground truth: what actually exists and what's live vs dormant |
| [docs/Manual_Verification_Guide.md](docs/Manual_Verification_Guide.md) | Exactly how to test each feature/ticket by hand |
| [docs/Codex_Prompt_Playbook.md](docs/Codex_Prompt_Playbook.md) | Reusable prompts for driving Codex/Claude |
| [docs/Codex_Ticket_Handoff_Template.md](docs/Codex_Ticket_Handoff_Template.md) | Fill-in template for handing one ticket to an agent |
| [docs/Prompt_Context_Pack.md](docs/Prompt_Context_Pack.md) | Portable project snapshot to paste into a fresh chat |
| [docs/Known_Issues_And_Followups.md](docs/Known_Issues_And_Followups.md) | Tech debt, drift, and follow-ups |
| [docs/Design_Update_Companion.md](docs/Design_Update_Companion.md) | How to keep these docs in sync as the code changes |

Plus existing QA notes: [docs/launch-smoke-test.md](docs/launch-smoke-test.md) and
[docs/launch-smoke-test-results.md](docs/launch-smoke-test-results.md).

## License

© 2026 Darkenn. All rights reserved (no open-source license granted yet).
