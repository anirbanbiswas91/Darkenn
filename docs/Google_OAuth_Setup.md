# Google, Twitch, and Supabase Auth Setup

_Client contract: Sprint R4a, Supabase JavaScript `2.108.1`._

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
  googleClientId: "PASTE_YOUR_GOOGLE_WEB_CLIENT_ID_HERE",
  storageKey: "darkenn:auth:v1",
  previewOrigins: ["https://darkenn.pages.dev"],
});
```

- Replace only the publishable-key placeholder with the project's Supabase publishable key.
- Replace the Google Web Client ID placeholder with the public Google OAuth client ID.
- Add an exact Cloudflare preview origin to `previewOrigins` only when that preview is approved.
- Never place a Google client secret, Twitch client secret, or Supabase `service_role` key in this repository.
- Do not configure or import the obsolete `src/supabase.js`.

## Google Cloud configuration

In the Google Cloud OAuth web client:

1. Add the Supabase callback URI as an authorized redirect URI:

   ```text
   https://vyfelfwnclzswmgntzwi.supabase.co/auth/v1/callback
   ```

2. Copy the Google client ID and client secret into the Supabase Google provider settings.
3. Copy only the Google client ID into `src/authConfig.js`.
4. The Google client secret belongs only in provider configuration, never in Darkenn source.

Darkenn uses the official Google Identity Services rendered button and exchanges the returned ID
token with Supabase using nonce verification.

## Twitch configuration

In the Twitch Developer Console:

1. Create or open the Darkenn app.
2. Add the Supabase callback URI:

   ```text
   https://vyfelfwnclzswmgntzwi.supabase.co/auth/v1/callback
   ```

3. Copy the Twitch Client ID and Client Secret into the Supabase Twitch provider settings.
4. Keep the Twitch Client Secret out of the Darkenn repository.

## Email provider decision

Darkenn MVP does not use Email/password, magic-link, or OTP login for official Daily participation.

Recommended production setting:

```text
Supabase Email provider disabled
```

If Email remains enabled for development, email-only identities must still be rejected by backend
attempt creation before official leaderboard eligibility.

## Supabase URL configuration

In Supabase Authentication URL Configuration:

- Site URL:

  ```text
  https://darkenn.com
  ```

- Approved additional redirect URLs:

  ```text
  http://127.0.0.1:8000/
  http://127.0.0.1:8000/auth-callback.html
  https://darkenn.pages.dev/
  https://darkenn.pages.dev/auth-callback.html
  https://www.darkenn.com/
  https://www.darkenn.com/auth-callback.html
  https://darkenn.com/auth-callback.html
  ```

- Add an exact Cloudflare preview URL only when it is intentionally used. Do not use a broad,
  user-controlled redirect pattern.

The client independently allowlists `127.0.0.1:8000`, `darkenn.com`, `www.darkenn.com`, and explicit
`previewOrigins`. A restored return location is restricted to `/` or `/index.html`.

## Authentication flow

1. Casual remains immediately playable while signed out.
2. A signed-out player may select Daily and inspect its rules, but the board stays hidden.
3. `Sign in with Twitch` opens a separate sign-in window and stores only:
   - mode `daily`
   - grid size
   - difficulty
   - an allowlisted internal return path
4. Supabase starts Twitch OAuth with PKCE.
5. Twitch returns through Supabase, then Supabase redirects the popup to `/auth-callback.html`.
6. The callback page stores the Supabase session, closes the popup, and the main page refreshes auth.
7. Google sign-in uses the official rendered Google button and ID-token exchange without a page redirect.
8. Darkenn restores the Daily bracket when needed and keeps the board hidden.
9. The player must choose a leaderboard name if no profile exists.
10. The player must separately press `Start Challenge`.
11. Sprint R6 will replace the current local reveal commitment with a server-issued attempt.

The OAuth intent never contains a board, move sequence, attempt ID, eligibility flag, or revealed
puzzle state.

## Privacy inventory

- Supabase Auth stores the Google/Twitch-linked account and stable `auth.users.id`.
- The browser session is persisted under the namespaced Supabase auth storage key.
- Google/Twitch email/profile data may be present in the private Supabase session, but Darkenn does not
  render the email, use it as a leaderboard key, or copy it into public leaderboard data.
- Public leaderboard identity uses the separately confirmed `players.nickname`.
- The short-lived bracket intent is stored in `sessionStorage` as `darkenn:auth-intent:v1` and is
  removed after a successful signed-in return.

## Future mobile identity

A future mobile app should authenticate against this same Supabase project so one Google account
maps to one Darkenn user ID across web and mobile. Google Play Games may later be linked as a
secondary gaming identity; it must not create a second Darkenn leaderboard identity.

## Local verification

1. Start Darkenn at `http://127.0.0.1:8000/`.
2. Select Daily and verify Google and Twitch sign-in options.
3. Complete Google sign-in and confirm the official Google button flow succeeds.
4. Sign out, then complete Twitch sign-in and confirm the popup flow succeeds.
5. Confirm the selected bracket returns with the board still hidden.
6. Save a valid leaderboard name if prompted.
7. Confirm the action now reads `Start Challenge`.
8. Refresh and confirm the signed-in session/profile survives.
9. Sign out from the ritual menu while no Daily is running.
10. Start a Daily and confirm account sign-out, First Light, and About are blocked until completion
   or forfeit.
