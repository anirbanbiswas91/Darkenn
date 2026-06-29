# Darkenn — CrazyGames Basic Launch submission

This branch (`crazygames/basic-launch`) is a fully local, instant-play build of Darkenn for
CrazyGames Basic Launch. It has **no external login, no Supabase/backend, no global leaderboard,
no ads, no donations, and makes zero external network requests**. The full-featured darkenn.com
build (auth + global leaderboard) stays on `main`.

## Build & package

```powershell
# from the project root
powershell -File scripts/build-crazygames.ps1          # -> dist-crazygames/ (runtime files only)
Compress-Archive -Path .\dist-crazygames\* -DestinationPath .\darkenn-crazygames.zip -Force
```

`darkenn-crazygames.zip` is the upload artifact. To smoke-test it:

```powershell
Expand-Archive .\darkenn-crazygames.zip -DestinationPath .\_ziptest -Force
python -m http.server 8000 --bind 127.0.0.1 --directory _ziptest   # open http://127.0.0.1:8000/
```

The build contains only `index.html`, `styles.css`, `src/`, `assets/`, and favicons. Docs, tests,
`supabase/`, `scripts/`, `auth-callback.html`, `leaderboard.html`, and `wrangler.jsonc` are excluded.

## Current build facts (verified)

- **Size:** ~2.9 MB / 55 files — under the 50 MB limit and the 20 MB mobile-homepage threshold.
- **Network:** zero external requests. Fonts (Cormorant Garamond + Inter, latin variable subsets)
  are self-hosted under `assets/fonts/`. No Google Fonts, no Supabase, no ads.
- **No secrets:** the Supabase anon key / Google client id / project URL are not shipped
  (`authConfig.js` is blanked; dead `supabase.js`/`scoreSubmission.js` removed).
- **Modes:** opens on **Daily Challenge** (one deterministic puzzle per UTC day, same for everyone,
  hidden until Start, hints off). **Practice** = the original casual random puzzles. Both fully local;
  Daily results persist in `localStorage`.
- **Onboarding:** First Light tutorial preserved (skippable), then lands on the Daily overlay.
- **Mobile:** `touch-action: manipulation`, vendor-prefixed `user-select: none`, no tap highlight;
  iOS audio unlocked on first gesture (`initSounds`).
- **Relative paths only** (CrazyGames requirement) — no absolute `/...` references.

## SDK decision

**Deferred for Basic Launch.** The CrazyGames SDK is optional for Basic Launch and monetization is
disabled regardless, so the build ships without it (total file size governs initial load, which we
pass easily at ~2.9 MB). If the SDK is integrated later (Full Launch): add
`<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`, `await
window.CrazyGames.SDK.init()` on a loading screen, and call `SDK.game.gameplayStart()` only when the
board becomes playable (after First Light / menus). No ads during Basic Launch.

## Submission note (for the CrazyGames form)

```
Game: Darkenn — a calm logic puzzle (turn every light off; tapping a tile flips it and its
4 orthogonal neighbours). Controls: mouse / touch.
Build: fully local. No external login, no external ads, no external leaderboard, no external requests.
Modes: Daily Challenge (deterministic, same puzzle per UTC day) + Practice (random puzzles).
Onboarding: First Light tutorial included, skippable. Mobile tested. CrazyGames SDK deferred.
```

## Optional follow-ups (not blockers)

- Daily-specific win-modal header ("Daily Challenge Complete" + today's-best line).
- Mode-specific stats labels (e.g. "Today's Best Moves" in Daily).
- Optional sitelock gated to `PLATFORM.isCrazyGames` (see `docs/` plan §3.9) if you want to block
  re-hosting outside crazygames.com.
