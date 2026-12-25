// Data for hosts (homes, guide sections, stays) and guests (the guide for one stay).
// Two backends with the same functions: Neon when config.js has the Data API address, otherwise a demo kept on this device.
// Neon: hosts sign in with Neon Auth (through /api/auth on this site) and use the Data API with their login;
// guests and all photos/videos go through the Worker's /api routes (server/).
import { NEON_DATA_API_URL } from "../config.js";
import { buildGuide, newGuestCode, normalizeCode, todayIn } from "./guide.js";
import { lsGet, lsSet, uuid } from "./util.js";

export const cloudEnabled = () => !!(NEON_DATA_API_URL && window.neon);
export const auth = { session: null };
let sb = null;

/* ---------- sign-in (Neon Auth, Supabase-style client from vendor/neon.js) ---------- */
export function initAuth(onChange) {
  if (!cloudEnabled()) { onChange("DEMO", null); return; }
  sb = window.neon.createClient({
    auth: { url: location.origin + "/api/auth" },
    dataApi: { url: NEON_DATA_API_URL }
  });
  let last;
  const fire = (evt, s) => {
    auth.session = s;
    const id = s?.user?.id ?? null;
    if (id !== last) { last = id; onChange(evt, s); }
  };
  sb.auth.onAuthStateChange((evt, s) => fire(evt, s));
  sb.auth.getSession().then(({ data }) => fire("INITIAL_SESSION", data?.session ?? null)).catch(() => fire("INITIAL_SESSION", null));
}
/** Signed in as a host (in demo mode the device is the host). */
export const signedIn = () => !cloudEnabled() || !!auth.session;
export const myId = () => auth.session?.user?.id || "demo";
export const userEmail = () => auth.session?.user?.email || "";
const here = () => location.origin + location.pathname;
export async function sendCode(email) {
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: here() } });
  if (error) throw error;
}
export async function verifyCode(email, token) {
  const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error) throw error;
}
export async function signInWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } });
  if (error) throw error;
}
export async function signOut() { if (sb) await sb.auth.signOut(); }
export async function deleteAccount() {
  if (!sb) { lsSet(DEMO_KEY, null); await idb("clear").catch(() => { }); return; }
  // files of homes that go away (owned, no other host) are removed first
  for (const h of await cloud.listHomes()) {
    if (h.owner_id !== myId()) continue;
    if ((await cloud.listHosts(h.id)).length > 1) continue;
    const d = await cloud.getHome(h.id);
    await cloud.removeMedia(d.sections.flatMap(s => (s.media || []).map(m => m.path))).catch(() => { });
  }
  const { error } = await sb.rpc("delete_my_data");
  if (error) throw error;
  await sb.auth.signOut();
}

/* ---------- server functions ---------- */
async function token() {
  const { data } = await sb.auth.getSession();
  return data?.session?.access_token || "";
}
async function call(path, init = {}) {
  const r = await fetch(path, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || "HTTP " + r.status), { status: r.status, tooBig: r.status === 413 });
  return body;
}
const hostCall = async (path, body) => call(path, {
  method: "POST", headers: { authorization: "Bearer " + await token(), "content-type": "application/json" }, body: JSON.stringify(body)
});

/* ---------- Neon backend (Data API) ---------- */
const ok = ({ data, error }) => { if (error) throw error; return data; };
const HOME_COLS = "id, owner_id, name, address, welcome, checkin_time, checkout_time, host_name, host_phone, lang, timezone, unlock_days, created_at";
const cloud = {
  async listHomes() { return ok(await sb.from("homes").select("id, owner_id, name, address").order("created_at")); },
  async getHome(id) {
    const [home, sections, stays] = await Promise.all([
      sb.from("homes").select(HOME_COLS).eq("id", id).maybeSingle().then(ok),
      sb.from("sections").select("id, home_id, kind, title, body, items, media, position").eq("home_id", id).order("position").then(ok),
      sb.from("stays").select("id, home_id, guest_name, arrive, depart, message, code").eq("home_id", id).order("arrive").then(ok)
    ]);
    return home ? { home, sections, stays } : null;
  },
  async createHome(fields, sections) {
    const home = ok(await sb.from("homes").insert(fields).select(HOME_COLS).single());
    if (sections.length) ok(await sb.from("sections").insert(sections.map(s => ({ ...s, home_id: home.id }))));
    return home;
  },
  async updateHome(id, patch) { ok(await sb.from("homes").update(patch).eq("id", id)); },
  async deleteHome(id) {
    const d = await cloud.getHome(id);
    if (d) await cloud.removeMedia(d.sections.flatMap(s => (s.media || []).map(m => m.path))).catch(() => { });
    ok(await sb.from("homes").delete().eq("id", id));
  },
  async saveSection(homeId, s) {
    const row = { kind: s.kind, title: s.title, body: s.body, items: s.items, media: s.media || [], places: s.places || [], position: s.position };
    return s.id
      ? ok(await sb.from("sections").update(row).eq("id", s.id).select().single())
      : ok(await sb.from("sections").insert({ ...row, home_id: homeId }).select().single());
  },
  async deleteSection(id) { ok(await sb.from("sections").delete().eq("id", id)); },
  async setPositions(list) { await Promise.all(list.map(x => sb.from("sections").update({ position: x.position }).eq("id", x.id).then(ok))); },
  async saveStay(homeId, st) {
    const row = { guest_name: st.guest_name, arrive: st.arrive, depart: st.depart, message: st.message || null };
    return st.id
      ? ok(await sb.from("stays").update(row).eq("id", st.id).select().single())
      : ok(await sb.from("stays").insert({ ...row, home_id: homeId }).select().single());
  },
  async deleteStay(id) { ok(await sb.from("stays").delete().eq("id", id)); },
  async guestGuide(code) {
    try { return await call("/api/guide?code=" + encodeURIComponent(code)); }
    catch (e) { if (e.status === 404 || e.status === 400) return null; throw e; }
  },
  /* photos and videos: through the Worker (/api/media) */
  async uploadMedia(homeId, sectionId, blob, mime) {
    return call(`/api/media/upload?home=${homeId}&section=${sectionId}`, {
      method: "POST", headers: { authorization: "Bearer " + await token(), "content-type": mime }, body: blob
    });
  },
  async removeMedia(paths) { if (paths.length) await hostCall("/api/media/delete", { paths }); },
  async mediaUrls(paths) { return paths.length ? (await hostCall("/api/media/links", { paths })).links : {}; },
  /* co-hosts */
  async listHosts(homeId) { return ok(await sb.rpc("list_hosts", { p_home: homeId })); },
  async createInvite(homeId) { return ok(await sb.from("host_invites").insert({ home_id: homeId }).select("token").single()).token; },
  async removeHost(homeId, userId) { ok(await sb.from("home_hosts").delete().eq("home_id", homeId).eq("user_id", userId)); },
  async peekInvite(token) { return ok(await sb.rpc("peek_host_invite", { p_token: token })); },
  async acceptInvite(token) { return ok(await sb.rpc("accept_host_invite", { p_token: token })); }
};

/* ---------- demo backend: everything in this browser ---------- */
const DEMO_KEY = "rmh-demo";
const load = () => lsGet(DEMO_KEY, { homes: [], sections: [], stays: [] });
const save = db => lsSet(DEMO_KEY, db);
const demo = {
  async listHomes() { return load().homes.map(({ id, name, address }) => ({ id, owner_id: "demo", name, address })); },
  async getHome(id) {
    const db = load(), home = db.homes.find(h => h.id === id);
    if (!home) return null;
    return {
      home,
      sections: db.sections.filter(s => s.home_id === id).sort((a, b) => a.position - b.position),
      stays: db.stays.filter(s => s.home_id === id).sort((a, b) => a.arrive.localeCompare(b.arrive))
    };
  },
  async createHome(fields, sections) {
    const db = load(), home = { unlock_days: 1, ...fields, id: uuid(), owner_id: "demo", created_at: new Date().toISOString() };
    db.homes.push(home);
    sections.forEach(s => db.sections.push({ ...s, id: uuid(), home_id: home.id }));
    save(db); return home;
  },
  async updateHome(id, patch) { const db = load(); Object.assign(db.homes.find(h => h.id === id), patch); save(db); },
  async deleteHome(id) {
    const db = load();
    await demo.removeMedia(db.sections.filter(s => s.home_id === id).flatMap(s => (s.media || []).map(m => m.path)));
    save({ homes: db.homes.filter(h => h.id !== id), sections: db.sections.filter(s => s.home_id !== id), stays: db.stays.filter(s => s.home_id !== id) });
  },
  async saveSection(homeId, s) {
    const db = load(); let row = s.id && db.sections.find(x => x.id === s.id);
    if (row) Object.assign(row, s); else { row = { ...s, id: uuid(), home_id: homeId }; db.sections.push(row); }
    save(db); return row;
  },
  async deleteSection(id) { const db = load(); db.sections = db.sections.filter(s => s.id !== id); save(db); },
  async setPositions(list) { const db = load(); list.forEach(x => { const s = db.sections.find(y => y.id === x.id); if (s) s.position = x.position; }); save(db); },
  async saveStay(homeId, st) {
    const db = load(); let row = st.id && db.stays.find(x => x.id === st.id);
    if (row) Object.assign(row, st); else { row = { ...st, id: uuid(), home_id: homeId, code: newGuestCode() }; db.stays.push(row); }
    save(db); return row;
  },
  async deleteStay(id) { const db = load(); db.stays = db.stays.filter(s => s.id !== id); save(db); },
  async guestGuide(code) {
    const db = load(), c = normalizeCode(code), stay = db.stays.find(s => s.code === c);
    const home = stay && db.homes.find(h => h.id === stay.home_id);
    if (!home) return null;
    return buildGuide(home, db.sections.filter(s => s.home_id === home.id), stay, todayIn(home.timezone || "Europe/Stockholm"));
  },
  async uploadMedia(homeId, sectionId, blob, mime) {
    const type = mime.startsWith("video/") ? "video" : "image", path = `${homeId}/${sectionId}/${uuid()}.${mime.split("/")[1]}`;
    await idb("put", path, blob); return { path, type };
  },
  async removeMedia(paths) { for (const p of paths) await idb("delete", p); },
  async mediaUrls(paths) {
    const out = {};
    for (const p of paths) { const b = await idb("get", p).catch(() => null); if (b) out[p] = URL.createObjectURL(b); }
    return out;
  },
  async listHosts() { return [{ user_id: "demo", email: "", role: "owner", is_me: true }]; },
  async createInvite() { throw Object.assign(new Error("needs Neon"), { demo: true }); },
  async removeHost() { },
  async peekInvite() { return null; },
  async acceptInvite() { throw Object.assign(new Error("needs Neon"), { demo: true }); }
};

/* demo photos and videos live in IndexedDB (too big for localStorage) */
function idb(op, key, val) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("rmh-media", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction("files", op === "get" ? "readonly" : "readwrite"), st = tx.objectStore("files");
      const r = op === "put" ? st.put(val, key) : op === "clear" ? st.clear() : st[op](key);
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    };
  });
}

export const api = new Proxy({}, { get: (_, k) => (cloudEnabled() ? cloud : demo)[k] });
