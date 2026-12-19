// Data for hosts (homes, guide sections, stays) and guests (the guide for one stay).
// Two backends with the same functions: Supabase when config.js has settings, otherwise a demo kept on this device.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../config.js";
import { buildGuide, newGuestCode, normalizeCode, todayIn } from "./guide.js";
import { lsGet, lsSet, uuid } from "./util.js";

export const cloudEnabled = () => !!(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
export const auth = { session: null };
let sb = null;

/* ---------- sign-in (Supabase only) ---------- */
export function initAuth(onChange) {
  if (!cloudEnabled()) { onChange("DEMO", null); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" }
  });
  let last;
  const fire = (evt, s) => {
    auth.session = s;
    const id = s?.user?.id ?? null;
    if (id !== last) { last = id; onChange(evt, s); }
  };
  sb.auth.onAuthStateChange((evt, s) => fire(evt, s));
  sb.auth.getSession().then(({ data }) => fire("INITIAL_SESSION", data.session));
}
export const signedIn = () => !cloudEnabled() || !!auth.session;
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
export async function signOut() { if (sb) await sb.auth.signOut({ scope: "local" }); }
export async function deleteAccount() {
  if (!sb) { lsSet(DEMO_KEY, null); return; }
  const { error } = await sb.rpc("delete_my_account");
  if (error) throw error;
  await sb.auth.signOut({ scope: "local" });
}

/* ---------- Supabase backend ---------- */
const ok = ({ data, error }) => { if (error) throw error; return data; };
const HOME_COLS = "id, name, address, welcome, checkin_time, checkout_time, host_name, host_phone, lang, timezone, unlock_days, created_at";
const supa = {
  async listHomes() { return ok(await sb.from("homes").select("id, name, address").order("created_at")); },
  async getHome(id) {
    const [home, sections, stays] = await Promise.all([
      sb.from("homes").select(HOME_COLS).eq("id", id).maybeSingle().then(ok),
      sb.from("sections").select("id, home_id, kind, title, body, items, position").eq("home_id", id).order("position").then(ok),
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
  async deleteHome(id) { ok(await sb.from("homes").delete().eq("id", id)); },
  async saveSection(homeId, s) {
    const row = { kind: s.kind, title: s.title, body: s.body, items: s.items, position: s.position };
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
  async guestGuide(code) { return ok(await sb.rpc("guest_guide", { p_code: code })); }
};

/* ---------- demo backend: everything in this browser ---------- */
const DEMO_KEY = "rmh-demo";
const load = () => lsGet(DEMO_KEY, { homes: [], sections: [], stays: [] });
const save = db => lsSet(DEMO_KEY, db);
const demo = {
  async listHomes() { return load().homes.map(({ id, name, address }) => ({ id, name, address })); },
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
    const db = load(), home = { unlock_days: 1, ...fields, id: uuid(), created_at: new Date().toISOString() };
    db.homes.push(home);
    sections.forEach(s => db.sections.push({ ...s, id: uuid(), home_id: home.id }));
    save(db); return home;
  },
  async updateHome(id, patch) { const db = load(); Object.assign(db.homes.find(h => h.id === id), patch); save(db); },
  async deleteHome(id) {
    const db = load();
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
  }
};

export const api = new Proxy({}, { get: (_, k) => (cloudEnabled() ? supa : demo)[k] });
