// /api/auth/* — Neon Auth through the app's own address, so the login cookie is first-party
// (iPhone Safari blocks cookies from another site). Uses Neon's own proxy handler.
import { handleAuthProxyRequest } from "@neon/auth/server";

export function onRequest({ request, env, params }) {
  const path = [].concat(params.path || []).join("/");
  return handleAuthProxyRequest({
    request, path,
    baseUrl: String(env.NEON_AUTH_URL).replace(/\/$/, ""),
    cookieSecret: env.NEON_AUTH_COOKIE_SECRET
  });
}
