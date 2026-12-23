// POST /api/media/upload | /api/media/links | /api/media/delete — photos and videos for hosts (Neon Auth login).
import { hostMedia, json } from "../../../server/core.js";
import { deps } from "../../../server/cloudflare.js";

export async function onRequest({ request, env, params }) {
  try { return await hostMedia(request, params.action, deps(env)); }
  catch (e) { console.error(e); return json({ error: "server" }, 500); }
}
