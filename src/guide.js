// Pure functions for the guest guide: guest codes, when codes unlock, the guide a guest sees, text formatting.
// No DOM and no network, so they run in Node tests too.
import { cleanPlaces } from "./places.js";

/** Letters and digits that cannot be mixed up (no 0/O, 1/I/L). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 10;

/** A new random guest code (10 characters, about 8·10^14 possibilities). */
export function newGuestCode(rand = n => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = rand(CODE_LENGTH);
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return s;
}
/** What a guest typed or pasted (a code with dashes or spaces, or a whole link) as a plain code, or "" if it is not one. */
export function normalizeCode(input) {
  let s = String(input ?? "").trim();
  const m = s.match(/[#/?&]g[=/]([A-Za-z0-9-]+)/);
  if (m) s = m[1];
  s = s.toUpperCase().replace(/[\s-]/g, "");
  return new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`).test(s) ? s : "";
}
/** ABCDEFGHJK → ABCDE-FGHJK, easier to read out. */
export const formatCode = c => c && c.length === CODE_LENGTH ? c.slice(0, 5) + "-" + c.slice(5) : c || "";

/* ---------- dates (plain "YYYY-MM-DD" strings, in the home's time zone) ---------- */
/** Today's date in a time zone as "YYYY-MM-DD". */
export function todayIn(timeZone, now = new Date()) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now); }
  catch (e) { return now.toISOString().slice(0, 10); }
}
export function addDays(iso, n) {
  const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const nights = (arrive, depart) => Math.round((Date.parse(depart + "T12:00:00Z") - Date.parse(arrive + "T12:00:00Z")) / 864e5);

/** The first day secret rows (codes, passwords) show for a stay. */
export const unlockFrom = (stay, unlockDays = 1) => addDays(stay.arrive, -Math.max(0, unlockDays | 0));
/** Secret rows show from `unlockDays` before arrival to the day of departure. Same rule as guest_guide() in db/schema.sql. */
export const isUnlocked = (stay, today, unlockDays = 1) => today >= unlockFrom(stay, unlockDays) && today <= stay.depart;

/** The last day a guest's code opens the guide: the day after departure. Same as guest_access_until() in schema.sql. */
export const accessUntil = stay => addDays(stay.depart, 1);

/** upcoming | current | past, for sorting and labels in the host's list. */
export function stayStatus(stay, today) {
  if (today < stay.arrive) return "upcoming";
  if (today > stay.depart) return "past";
  return "current";
}

/* ---------- the guide ---------- */
/** True when a section has anything to show a guest (text, media, a row with a value or a named place). */
export const hasContent = s => !!(String(s.body || "").trim() || (s.media || []).length || (s.items || []).some(i => String(i.value || "").trim()) || cleanPlaces(s.places).length);

/**
 * The guide as a guest sees it. Empty sections and rows are left out; secret rows are locked (value removed)
 * unless the stay is unlocked. `stay` null means the host's own preview: everything shown.
 */
export function buildGuide(home, sections, stay, today) {
  if (stay && today > accessUntil(stay)) return { expired: true, home: { name: home.name } };
  const unlocked = stay ? isUnlocked(stay, today, home.unlock_days ?? 1) : true;
  const secs = [...sections].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).filter(hasContent).map(s => ({
    id: s.id, kind: s.kind, title: s.title, body: s.body || "", media: (s.media || []).map(m => ({ path: m.path, type: m.type })), places: cleanPlaces(s.places),
    items: (s.items || []).filter(i => String(i.value || "").trim()).map(i =>
      i.secret && !unlocked ? { label: i.label, secret: true, locked: true } : { label: i.label, value: i.value, secret: !!i.secret })
  }));
  const pick = ({ name, address, welcome, checkin_time, checkout_time, host_name, host_phone, lang }) =>
    ({ name, address, welcome, checkin_time, checkout_time, host_name, host_phone, lang });
  return {
    home: pick(home),
    stay: stay ? { guest_name: stay.guest_name, arrive: stay.arrive, depart: stay.depart, message: stay.message || "" } : null,
    unlocked, unlock_from: stay ? unlockFrom(stay, home.unlock_days ?? 1) : null, access_until: stay ? accessUntil(stay) : null,
    sections: secs
  };
}

/* ---------- text ---------- */
const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function inline(s) {
  return escHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
}
/**
 * The host's text as safe HTML: blank lines split paragraphs, "- " lines make a list, "1. " lines a numbered list,
 * **bold**, and web addresses become links. Everything else is escaped.
 */
export function formatBody(text) {
  const out = []; let list = null, para = [];
  const endPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
  const endList = () => { if (list) { out.push(`<${list.tag}>${list.items.map(x => `<li>${inline(x)}</li>`).join("")}</${list.tag}>`); list = null; } };
  for (const raw of String(text ?? "").replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    const ul = line.match(/^[-*•]\s+(.*)$/), ol = line.match(/^\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      endPara();
      const tag = ul ? "ul" : "ol";
      if (!list || list.tag !== tag) { endList(); list = { tag, items: [] }; }
      list.items.push((ul || ol)[1]);
    } else if (!line) { endPara(); endList(); }
    else { endList(); para.push(line); }
  }
  endPara(); endList();
  return out.join("");
}
