# Rent My Home

Plain JavaScript PWA, no build step for the app. A Cloudflare Worker (`server/worker.js`, `wrangler.toml`) serves `dist/` (made by `npm run build`) and the `/api/*` routes. Backend: its own Neon project (Postgres, Neon Auth, Data API, Object Storage); see docs/neon-setup.md. It is separate from Embla Golf: never touch the golf app's Supabase project.

- Interface texts go in `src/i18n.js` for both `en` and `sv`; `npm test` fails if one is missing.
- The guest-guide rules exist twice and must stay in step: `buildGuide()` in `src/guide.js` (demo mode, preview) and `guest_guide()` in `db/schema.sql`.
- Guests have no login: the guest code is their access, checked by `guest_guide()` through the Worker's `/api/guide`. Never grant `guest_guide` or any table to the Data API's `anonymous` role.
- Hosts use the Data API with their Neon Auth JWT; `auth.user_id()` is their id (text). Photos/videos only go through the Worker's `/api/media/*`, which checks `home_hosts`.
- Secrets (database URL, storage keys, cookie secret) live only in Cloudflare; public settings in `config.js` and `wrangler.toml`.
- `db/schema.sql` must stay re-runnable. Changes to the live database go in `db/migrations/NNN_name.sql` as well.
- When adding a file under `src/`, add it to `SHELL` in `sw.js` and bump `CACHE`. New static files at the top level also go in `scripts/build.mjs`.
- Tests: `npm test`, `npm run test:db` (needs PostgreSQL), `npm run test:e2e` (needs Playwright Chromium).
