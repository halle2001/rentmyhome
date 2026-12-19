# Publishing the app on Cloudflare Pages

The code stays in the private GitHub repository. Cloudflare fetches it and publishes the app every time `main` changes.

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Give Cloudflare access to the `halle2001/rentmyhome` repository (GitHub → Settings → Applications → Cloudflare Pages → add the repository).
3. Project name: `rentmyhome` (address `rentmyhome.pages.dev`; if it is taken, Cloudflare suggests another; use that in the Supabase settings).
4. Production branch: `main`.
5. Build settings: Framework preset **None**, build command empty, build output directory `/`.
6. **Environment variables** → `SKIP_DEPENDENCY_INSTALL` = `1` (no build step; this stops Cloudflare installing the test tools).
7. **Save and Deploy**.

Own domain: Workers & Pages → the project → **Custom domains**, e.g. `rent.emblalabs.com`. Add it to the Supabase redirect URLs too.

`_headers` makes the page, service worker and app code always check for updates, so installed apps update on their next start.
