# Rent My Home

Plain JavaScript PWA, no build step. Cloudflare Pages serves the repo root; Supabase is the backend (see README.md).

- The Supabase project is shared with Embla Golf. Everything of this app stays in schema `rentmyhome` and bucket `rentmyhome-media`; never create or change objects in `public`, and never delete `auth.users` rows (logins are shared).

- Interface texts go in `src/i18n.js` for both `en` and `sv`; `npm test` fails if one is missing.
- The guest-guide rules exist twice and must stay in step: `buildGuide()` in `src/guide.js` (demo mode, preview) and `guest_guide()` in `supabase/schema.sql`.
- Guests use Supabase anonymous logins: `signedIn()` in `src/api.js` means a host, never a guest login. Keep it that way in RLS too (`rentmyhome.is_guest_login()`).
- `supabase/schema.sql` must stay re-runnable. Later changes to a live database go in `supabase/migrations/NNN_name.sql`.
- When adding a file under `src/`, add it to `SHELL` in `sw.js` and bump `CACHE`.
- Tests: `npm test`, `npm run test:db` (needs PostgreSQL), `npm run test:e2e` (needs Playwright Chromium).
