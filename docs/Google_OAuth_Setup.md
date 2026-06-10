# Google OAuth and Supabase Auth Setup

_Client contract: Sprint R4, Supabase JavaScript `2.108.1`._

Darkenn remains a static no-build application. `src/authSession.js` dynamically loads the exact
pinned Supabase browser ESM module only when `src/authConfig.js` contains a valid publishable key.
If configuration is absent or loading fails, Casual remains available and the Daily board remains
hidden.

## Browser configuration

Edit `src/authConfig.js`:

```js
export const SUPABASE_AUTH_CONFIG = Object.freeze({
  url: "https://vyfelfwnclzswmgntzwi.supabase.co",
  publishableKey: "PASTE_YOUR_SUPABASE_PUBLISHABLE_KEY_HERE",
  storageKey: "darkenn:auth:v1",
  previewOrigins: ["https://darkenn.pages.dev"],
});
```

- Replace only the publishable-key placeholder with the project's Supabase publishable key.
- Add an exact Cloudflare preview origin to `previewOrigins` only when that preview is approved.
- Never place a Google client secret or Supabase `service_role` key in this repository.
- Do not configure or import the obsolete `src/supabase.js`.

## Google Cloud configuration

In the Google Cloud OAuth web client:

1. Add the Supabase callback URI as an authorized redirect URI:

   ```text
   https://vyfelfwnclzswmgntzwi.supabase.co/auth/v1/callback
   ```

2. Copy the Google client ID and client secret into the Supabase Google provider settings.
3. The Google client secret belongs only in provider configuration, never in Darkenn source.

## Supabase URL configuration

In Supabase Authentication URL Configuration:

- Site URL:

  ```text
  https://darkenn.com
  ```

- Approved additional redirect URLs:

  ```text
  http://127.0.0.1:8000/
  https://darkenn.pages.dev/
  https://www.darkenn.com/
  ```

- Add an exact Cloudflare preview URL only when it is intentionally used. Do not use a broad,
  user-controlled redirect pattern.

The client independently allowlists `127.0.0.1:8000`, `darkenn.com`, `www.darkenn.com`, and explicit
`previewOrigins`. A restored return location is restricted to `/` or `/index.html`.

## Authentication flow

1. Casual remains immediately playable while signed out.
2. A signed-out player may select Daily and inspect its rules, but the board stays hidden.
3. `Continue with Google` stores only:
   - mode `daily`
   - grid size
   - difficulty
   - an allowlisted internal return path
4. Supabase starts Google OAuth with PKCE.
5. Supabase restores and refreshes the browser session.
6. Darkenn consumes the safe intent, restores the Daily bracket, and keeps the board hidden.
7. The player must separately press `Start Challenge`.
8. Sprint R6 will replace the current local reveal commitment with a server-issued attempt.

The OAuth intent never contains a board, move sequence, attempt ID, eligibility flag, or revealed
puzzle state.

## Privacy inventory

- Supabase Auth stores the Google-linked account and stable `auth.users.id`.
- The browser session is persisted under the namespaced Supabase auth storage key.
- Google email/profile data may be present in the private Supabase session, but Darkenn does not
  render the email, use it as a leaderboard key, or copy it into public leaderboard data.
- Public leaderboard identity will use a separately confirmed nickname in a later sprint.
- The short-lived bracket intent is stored in `sessionStorage` as `darkenn:auth-intent:v1` and is
  removed after a successful signed-in return.

## Future mobile identity

A future mobile app should authenticate against this same Supabase project so one Google account
maps to one Darkenn user ID across web and mobile. Google Play Games may later be linked as a
secondary gaming identity; it must not create a second Darkenn leaderboard identity.

## Local verification

1. Start Darkenn at `http://127.0.0.1:8000/`.
2. Select Daily and verify `Continue with Google`.
3. Complete Google sign-in.
4. Confirm the selected bracket returns with the board still hidden.
5. Confirm the action now reads `Start Challenge`.
6. Refresh and confirm the signed-in session survives.
7. Sign out from the ritual menu while no Daily is running.
8. Start a Daily and confirm account sign-out, First Light, and About are blocked until completion
   or forfeit.
