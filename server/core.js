// Server code behind the routes in server/worker.js (Cloudflare Worker).
// Kept free of Cloudflare specifics so it can be tested in Node with stand-ins (tests/server.test.mjs).
//
// Settings (wrangler.toml [vars] and Cloudflare → Worker → Settings → Variables and Secrets), see docs/neon-setup.md:
//   DATABASE_URL            Neon connection string (secret)
//   NEON_AUTH_URL           Neon Auth URL
//   NEON_AUTH_COOKIE_SECRET at least 32 random characters (secret)
//   S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY   Neon Object Storage (secret key)

export const MEDIA_TYPES = {
  "image/jpeg": ["image", "jpg"], "image/png": ["image", "png"], "image/webp": ["image", "webp"], "image/gif": ["image", "gif"],
  "video/mp4": ["video", "mp4"], "video/quicktime": ["video", "mov"], "video/webm": ["video", "webm"]
};
export const MAX_BYTES = 50 * 1024 * 1024;
export const LINK_SECONDS = 6 * 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FILE = /^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|mov|webm)$/;

/** A stored file's path is <home id>/<section id>/<random id>.<ext>; returns the home id, or null if the path is not one. */
export function homeOfPath(p) {
  const parts = String(p || "").split("/");
  return parts.length === 3 && UUID.test(parts[0]) && UUID.test(parts[1]) && FILE.test(parts[2]) ? parts[0] : null;
}
export const isUuid = s => UUID.test(String(s || ""));
export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" }
});

/* ---------- object storage (S3 API, path-style) ---------- */
/** deps.aws: an aws4fetch AwsClient for the storage credential. */
export function storage(env, aws) {
  const base = `${String(env.S3_ENDPOINT).replace(/\/$/, "")}/${env.S3_BUCKET}/`;
  const url = key => base + key.split("/").map(encodeURIComponent).join("/");
  return {
    async link(key, seconds = LINK_SECONDS) {
      const signed = await aws.sign(`${url(key)}?X-Amz-Expires=${seconds}`, { method: "GET", aws: { signQuery: true } });
      return signed.url;
    },
    async put(key, body, type) {
      const r = await aws.fetch(url(key), { method: "PUT", body, headers: { "content-type": type } });
      if (!r.ok) throw new Error(`storage put ${r.status}`);
    },
    async remove(key) {
      const r = await aws.fetch(url(key), { method: "DELETE" });
      if (!r.ok && r.status !== 404) throw new Error(`storage delete ${r.status}`);
    }
  };
}

/* ---------- guest guide ---------- */
/** GET /api/guide?code=…  → the guide (or {expired}) with short-lived links for photos and videos, or 404. */
export async function guestGuide(request, { query, store }) {
  const code = new URL(request.url).searchParams.get("code") || "";
  if (!/^[A-Za-z0-9-]{10,11}$/.test(code)) return json({ error: "bad code" }, 400);
  const rows = await query("select public.guest_guide($1) as g", [code]);
  const g = rows[0]?.g;
  if (!g) return json({ error: "not found" }, 404);
  if (!g.expired) {
    for (const s of g.sections || []) {
      for (const m of s.media || []) {
        if (homeOfPath(m.path)) { try { m.url = await store.link(m.path); } catch (e) { } }
        delete m.path;
      }
    }
  }
  return json(g);
}

/* ---------- host media ---------- */
/** The host's user id from "Authorization: Bearer <Neon Auth JWT>", or null. deps.verify(token) → payload. */
export async function hostId(request, verify) {
  const m = (request.headers.get("authorization") || "").match(/^Bearer (.+)$/);
  if (!m) return null;
  try { const p = await verify(m[1]); return p?.sub && p.role !== "anonymous" ? String(p.sub) : null; } catch (e) { return null; }
}
async function hostsAll(query, user, homes) {
  if (!homes.length) return true;
  const rows = await query("select count(*)::int as n from public.home_hosts where user_id = $1 and home_id = any($2::uuid[])", [user, homes]);
  return rows[0]?.n === homes.length;
}

/**
 * POST /api/media/upload?home=…&section=…   body: the file, Content-Type its type → {path, type}
 * POST /api/media/links   {paths}            → {links: {path: url}}
 * POST /api/media/delete  {paths}            → {ok}
 */
export async function hostMedia(request, action, { query, store, verify, newId }) {
  if (request.method !== "POST") return json({ error: "method" }, 405);
  const user = await hostId(request, verify);
  if (!user) return json({ error: "sign in" }, 401);

  if (action === "upload") {
    const u = new URL(request.url), home = u.searchParams.get("home"), section = u.searchParams.get("section");
    const ct = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const kind = MEDIA_TYPES[ct];
    if (!isUuid(home) || !isUuid(section) || !kind) return json({ error: "bad request" }, 400);
    const len = +request.headers.get("content-length") || 0;
    if (len > MAX_BYTES) return json({ error: "too big" }, 413);
    const ok = await query(
      "select 1 from public.sections s join public.home_hosts h on h.home_id = s.home_id where s.id = $1 and s.home_id = $2 and h.user_id = $3",
      [section, home, user]);
    if (!ok.length) return json({ error: "not your home" }, 403);
    const body = await request.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return json({ error: "too big" }, 413);
    if (!body.byteLength) return json({ error: "empty" }, 400);
    const path = `${home}/${section}/${newId()}.${kind[1]}`;
    await store.put(path, body, ct);
    return json({ path, type: kind[0] });
  }

  if (action === "links" || action === "delete") {
    let paths;
    try { paths = (await request.json()).paths; } catch (e) { return json({ error: "bad request" }, 400); }
    if (!Array.isArray(paths) || paths.length > 200 || !paths.every(p => homeOfPath(p))) return json({ error: "bad request" }, 400);
    const homes = [...new Set(paths.map(homeOfPath))];
    if (!(await hostsAll(query, user, homes))) return json({ error: "not your home" }, 403);
    if (action === "links") {
      const links = {};
      for (const p of paths) links[p] = await store.link(p);
      return json({ links });
    }
    for (const p of paths) await store.remove(p);
    return json({ ok: true });
  }
  return json({ error: "unknown" }, 404);
}
