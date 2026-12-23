// GET /api/guide?code=ABCDE12345 — the guide for one guest stay (no login needed: the code is the guest's access).
import { guestGuide, json } from "../../server/core.js";
import { deps } from "../../server/cloudflare.js";

export async function onRequestGet({ request, env }) {
  try { return await guestGuide(request, deps(env)); }
  catch (e) { console.error(e); return json({ error: "server" }, 500); }
}
