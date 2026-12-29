# Backend: Neon + Cloudflare Workers

Rent My Home has its own Neon project, separate from Embla Golf.

| Part | Where | Notes |
|---|---|---|
| Database | Neon project `rentmyhome`, Frankfurt (eu-central-1), database `neondb` | tables and rules: `db/schema.sql` |
| Host sign-in | Neon Auth (Managed Better Auth), email code | reached through `/api/auth` on the app's own address (the Worker) |
| Host data | Neon Data API (schema `public`) | address in `config.js`; access decided by the rules in `db/schema.sql` |
| Guest guide | Worker route `/api/guide` | the guest code is the guest's access; it stops working the day after departure |
| Photos and videos | Neon Object Storage, private bucket `rentmyhome-media` | uploads and short-lived links through the Worker's `/api/media/*` |

Public addresses are in `config.js` (Data API) and `wrangler.toml` (Auth, storage endpoint, bucket). Secrets are only in Cloudflare.

## Neon (done)
Project, Auth, Data API (exposing `public`, Neon's default grants off), Object Storage and the bucket are set up, and `db/schema.sql` has been run. After changes to the schema, run `db/schema.sql` again in the Neon SQL Editor (it can be run again safely). Auth needs: the **Email OTP** plugin on, and **trusted domains**: the app's address `https://rentmyhome.halle2001.workers.dev` (and your own domain if you add one).

## Your steps

### 1. Storage key (Neon)
Neon Console → project `rentmyhome` → **Settings → Credentials** → create a credential with **storage:read** and **storage:write**. Copy the two values right away (the secret is shown once): the **token id** (access key id) and the **S3 secret access key**.

### 2. Database connection string (Neon)
Neon Console → project → **Connect** → database `neondb`, role `neondb_owner`, **pooled connection** → copy the connection string (`postgresql://…`).

### 3. Cloudflare Worker
1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Import a repository** → `halle2001/rentmyhome`.
2. **Project name: `rentmyhome`** (must match `name` in `wrangler.toml`).
3. Build command `npm run build`, deploy command `npx wrangler deploy`, root directory `/`. Production branch `main`.
4. **Deploy**. The app (static files) is live at `https://rentmyhome.halle2001.workers.dev`; sign-in, guest links and photos start working after step 5.
5. The Worker → **Settings → Variables and Secrets** → **Add**, type **Secret**, one for each:
   - `DATABASE_URL`: the connection string from step 2
   - `NEON_AUTH_COOKIE_SECRET`: 32+ random characters, e.g. from `openssl rand -base64 32` or a password manager
   - `S3_ACCESS_KEY_ID`: the token id from step 1
   - `S3_SECRET_ACCESS_KEY`: the secret from step 1

   Secrets take effect at once; later deploys keep them.
6. Every address the app is opened on must be a trusted domain in Neon Auth, or sign-in fails there. Added: `https://rentmyhome.halle2001.workers.dev` and `https://rentmyhome.emblalabs.com`.
7. **Own address:** `routes` in `wrangler.toml` puts the app on `https://rentmyhome.emblalabs.com`. `emblalabs.com` must be an active domain in the same Cloudflare account, and `rentmyhome` must not already have a CNAME record there. The deploy adds the DNS record and certificate.

The other settings (Neon Auth URL, storage endpoint, region, bucket, Node compatibility, which paths go to the server code) come from `wrangler.toml` in the repository.

### 4. Check
Open the app's workers.dev address → **Jag hyr ut mitt boende → Logga in** → you get a code by email → add a home. Then add a stay and open its guest link in a private window.

Security check on the first live test: Neon Auth also allows password sign-up (the app never uses it). Sign up a test address with a password through the Auth API, then sign in to that address with an email code in the app, and confirm the password is refused afterwards (Better Auth 1.7 removes unproven logins when the email is verified by code).

## Notes
- **Email sender:** Neon Auth's built-in sender is fine to start with. For many hosts, connect your own sender in Neon Auth's email settings.
- **Google sign-in (hosts):** on (`GOOGLE_SIGNIN = true` in `config.js`). It goes through `/api/auth` like the email code: Neon Auth sends the host back to the app with a one-time verifier that the app swaps for a first-party login cookie. Neon's **shared** Google keys work for testing, but Google then shows Neon's name and logo and they are meant for development only. Before real hosts use it, add your own:
  1. [Google Cloud Console](https://console.cloud.google.com/) → a project (e.g. "Rent My Home") → **Google Auth Platform → Branding**: app name *Rent My Home*, support email, authorized domains `emblalabs.com` and `halle2001.workers.dev`, developer contact → save. **Audience**: External → **Publish app**.
  2. **Clients → Create client** → *Web application* → **Authorized redirect URIs**: `https://ep-raspy-morning-bh0qwntp.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth/callback/google` → **Authorized JavaScript origins**: `https://rentmyhome.emblalabs.com` and `https://rentmyhome.halle2001.workers.dev` → Create. Copy the client ID and secret.
  3. Neon Console → project `rentmyhome` → **Settings → Auth → OAuth providers** → Google **⋮ → Remove Google**, then **Add OAuth provider → Google** → paste the client ID and secret → Add. (Google sign-in is off for the minute in between.) The secret goes only into Neon.
- **Deleting data:** "Radera mina uppgifter" removes a host's homes (homes shared with a co-host pass to them) and files. The login itself stays in Neon Auth; remove it there on request.
- **Free plan:** 1 GB database, 5 GB Object Storage and 5 GB network transfer a month per project. Videos use transfer every time a guest plays them, so keep them short.
