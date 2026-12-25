// Recommended places near the home ("Local tips"): the categories, and cleaning what a host typed. No DOM, so it runs in Node tests too.
// A place: {cat, name, note, distance, address, hours, phone, web, booking}. Only `name` is required; empty fields are left out.
import { svg } from "./templates.js";

/** Category → icon, and `book: true` where a booking link makes sense. Guests see the categories in this order; names are cat_… in i18n.js. */
export const PLACE_CATS = {
  restaurant: { book: true, icon: svg('<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2 1.5-3 4-3 7h3"/>') },
  cafe: { icon: svg('<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>') },
  bar: { book: true, icon: svg('<path d="M5 4h14l-7 8zM12 12v8M8 20h8"/>') },
  grocery: { icon: svg('<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>') },
  shopping: { icon: svg('<path d="M5 8h14l1 13H4z"/><path d="M9 11V7a3 3 0 0 1 6 0v4"/>') },
  beach: { icon: svg('<path d="M2 17c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0M2 21c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><circle cx="12" cy="8" r="4"/>') },
  nature: { icon: svg('<path d="M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5"/>') },
  activity: { book: true, icon: svg('<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-8h5l3 8M10 8l4 8M8 8h3"/>') },
  kids: { book: true, icon: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>') },
  sights: { book: true, icon: svg('<path d="M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18"/>') },
  transport: { icon: svg('<rect x="5" y="3" width="14" height="14" rx="2"/><path d="M5 11h14M8 17l-1.5 4M16 17l1.5 4M9 14h.01M15 14h.01"/>') },
  health: { icon: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 8v8M8 12h8"/>') },
  other: { book: true, icon: svg('<path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17.1l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"/>') }
};
export const MAX_PLACES = 60;   // same as the check on sections.places in db/schema.sql
export const PLACE_FIELDS = ["name", "note", "distance", "address", "hours", "phone", "web", "booking"];

/** A place with only its known, filled-in fields. Same rule as guest_guide() in db/schema.sql. */
export function cleanPlace(p) {
  const out = { cat: PLACE_CATS[p.cat] ? p.cat : "other" };
  for (const f of PLACE_FIELDS) { const v = String(p[f] ?? "").trim(); if (v) out[f] = v; }
  return out;
}
/** The places a guest sees: those with a name. */
export const cleanPlaces = list => (list || []).map(cleanPlace).filter(p => p.name);

/** A typed web address as a safe link ("krogen.se" → "https://krogen.se/"), or "" if it is not one. */
export function webUrl(s) {
  s = String(s ?? "").trim();
  if (!s || /\s/.test(s)) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") && !u.username ? u.href : ""; } catch (e) { return ""; }
}
/** Where the Map button goes: the host's own map link, or a map search for the name and address. */
export function placeMapUrl(p) {
  if (!p.address) return "";
  if (/^https?:\/\//i.test(p.address)) return webUrl(p.address);
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${p.name}, ${p.address}`);
}
/** [{cat, places}] in category order, places in the host's order. */
export const groupPlaces = list => Object.keys(PLACE_CATS).map(cat => ({ cat, places: list.filter(p => p.cat === cat) })).filter(g => g.places.length);
