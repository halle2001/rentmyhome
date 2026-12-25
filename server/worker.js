// Cloudflare Worker: serves the app's static files (dist/, see [assets] in wrangler.toml) and the server routes:
//   /api/auth/*          Neon Auth through the app's own address (first-party login cookie; iPhone Safari blocks
//                        cookies from another site). Uses Neon's own proxy handler.
//   GET  /api/guide      the guide for one guest stay (?code=…): the code is the guest's access
//   POST /api/media/*    host photo/video upload, links and delete (Neon Auth login)
import { handleAuthProxyRequest } from "@neon/auth/server";
import { guestGuide, hostMedia, json } from "./core.js";
import { deps } from "./cloudflare.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname;
    try {
      if (p.startsWith("/api/auth/")) {
        // Neon's session cache answers without the JWT (set-auth-jwt) that the Data API needs, so always ask Neon Auth itself
        if (p === "/api/auth/get-session") { url.searchParams.set("disableCookieCache", "true"); request = new Request(url, request); }
        return await handleAuthProxyRequest({
          request, path: p.slice("/api/auth/".length),
          baseUrl: String(env.NEON_AUTH_URL).replace(/\/$/, ""),
          cookieSecret: env.NEON_AUTH_COOKIE_SECRET
        });
      }
      if (p === "/api/guide") {
        if (request.method !== "GET") return json({ error: "method" }, 405);
        return await guestGuide(request, deps(env));
      }
      const m = p.match(/^\/api\/media\/(upload|links|delete)$/);
      if (m) return await hostMedia(request, m[1], deps(env));
      if (p.startsWith("/api/")) return json({ error: "not found" }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: "server" }, 500);
    }
    return env.ASSETS.fetch(request);
  }
};
