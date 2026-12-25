// Screens. Each view is an HTML string rendered into #app; buttons carry data-act, forms data-form.
// Routes (in the address after #):  /  /signin  /new  /account  /privacy  /g/CODE (guest)
//   /join/TOKEN (co-host invite)  /h/ID[/guide|/stays|/hosts|/details]  /h/ID/s/SECTION|new  /h/ID/stay/STAY|new  /h/ID/preview
import { $, esc, lsGet, lsSet, toast, copyText, uuid } from "./util.js";
import { t, lang, fmtDate, fmtRange } from "./i18n.js";
import { api, cloudEnabled, signedIn, userEmail, myId, sendCode, verifyCode, signInWithGoogle, signOut, deleteAccount } from "./api.js";
import { buildGuide, formatBody, formatCode, normalizeCode, nights, stayStatus, todayIn, hasContent } from "./guide.js";
import { prepare, mediaHtml, hydrate, MAX_PER_SECTION } from "./media.js";
import { icon, KINDS, starterSections, hintFor } from "./templates.js";
import { PLACE_CATS, MAX_PLACES, cleanPlace, cleanPlaces, groupPlaces, placeMapUrl, webUrl } from "./places.js";
import { GOOGLE_SIGNIN, PRIVACY_CONTACT } from "../config.js";

export const state = { route: [], data: null, guide: null, signin: { email: "", sent: false }, armed: null, busy: false };
const app = () => $("app");
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Stockholm"; } catch (e) { return "Europe/Stockholm"; } };
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const fail = e => { console.error(e); toast(e?.demo ? t("needsCloud") : navigator.onLine === false ? t("offlineErr") : t("saveErr")); };

/* ---------- routing ---------- */
export async function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  state.route = parts; state.armed = null;
  const [a, id] = parts;
  document.body.dataset.view = a || "start";
  if (a === "g") return showGuest(id);
  if (a === "privacy") return paint(viewPrivacy());
  if (a === "join" && id) return showJoin(id);
  if (a === "signin") return paint(cloudEnabled() && !signedIn() ? viewSignIn() : (go("#/"), ""));
  if (!signedIn()) return paint(viewLanding());
  if (a === "account") return paint(viewAccount());
  if (a === "new") return paint(viewNewHome());
  if (a === "h" && id) {
    paint(`<p class="status">${t("loading")}</p>`);
    try { state.data = await api.getHome(id); } catch (e) { fail(e); return paint(viewError()); }
    if (!state.data) return paint(viewError(t("notFound")));
    const sub = parts[2];
    if (sub === "s") { paint(viewSection(parts[3])); return hydrate(api.mediaUrls, $("mediaEd") || document); }
    if (sub === "stay") return paint(viewStay(parts[3]));
    if (sub === "preview") { paint(viewPreview()); return hydrate(api.mediaUrls); }
    paint(viewHome(sub || "guide"));
    if (sub === "hosts") loadHosts();
    return;
  }
  paint(`<p class="status">${t("loading")}</p>`);
  let homes = null;   // null: could not be loaded, which must not look like having no homes
  try { homes = await api.listHomes(); } catch (e) { console.error(e); }
  paint(viewHomes(homes));
}
function paint(html) { if (html) { app().innerHTML = html; window.scrollTo(0, 0); } }
export const rerender = () => route();

/* ---------- shared pieces ---------- */
const back = (href, label) => `<a class="back" href="${href}">← ${esc(label)}</a>`;
const field = (id, label, value = "", attrs = "") => `<label class="fld"><span>${esc(label)}</span><input id="${id}" value="${esc(value)}" ${attrs}></label>`;
const area = (id, label, value = "", attrs = "") => `<label class="fld"><span>${esc(label)}</span><textarea id="${id}" ${attrs}>${esc(value)}</textarea></label>`;
const demoNote = () => cloudEnabled() ? "" : `<div class="note-box">${t("demoNote")}</div>`;
const guestUrl = code => `${location.origin}${location.pathname}#/g/${code}`;
const savedCodes = () => lsGet("rmh-guest-codes", []);

function codeBox() {
  const saved = savedCodes();
  return `<section class="panel">
    <h3>${t("guestTitle")}</h3><p class="muted">${t("guestIntro")}</p>
    <form data-form="code" class="inline"><input id="codeIn" placeholder="ABCDE-12345" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="${esc(t("guestCode"))}"><button class="btn btn-main">${t("open")}</button></form>
    ${saved.length ? `<div class="list">${saved.map(s => `<a class="item-link" href="#/g/${esc(s.code)}"><b>${esc(s.name)}</b><span class="muted">${esc(fmtRange(s.arrive, s.depart))}</span></a>`).join("")}</div>` : ""}
  </section>`;
}

/* ---------- start, sign-in, account ---------- */
function viewLanding() {
  return `<div class="intro"><h1>${t("appTitle")}</h1><p>${t("appIntro")}</p></div>
    ${codeBox()}
    <section class="panel"><h3>${t("hostTitle")}</h3><p class="muted">${t("hostIntro")}</p>
      <a class="btn btn-main" href="#/signin">${t("signIn")}</a></section>
    <div id="installBox"></div>
    <p><a class="link small" href="#/privacy">${t("privacy")}</a></p>`;
}
function viewSignIn() {
  const s = state.signin;
  return `${back("#/", t("back"))}<div class="intro"><h1>${t("signIn")}</h1><p>${t("signInIntro")}</p></div>
    <section class="panel">
      <form data-form="email">${field("emailIn", t("email"), s.email, 'type="email" autocomplete="email" required')}
        <button class="btn btn-main">${t(s.sent ? "sendAgain" : "sendCode")}</button></form>
      ${s.sent ? `<p class="muted">${t("codeSent", esc(s.email))}</p>
        <form data-form="otp">${field("otpIn", t("codeFromMail"), "", 'inputmode="numeric" autocomplete="one-time-code" required')}
        <button class="btn btn-main">${t("signIn")}</button></form>` : ""}
      ${GOOGLE_SIGNIN ? `<div class="or">${t("or")}</div><button class="btn btn-plain" data-act="google">${t("google")}</button>` : ""}
    </section>`;
}
function viewAccount() {
  return `${back("#/", t("yourHomes"))}<div class="intro"><h1>${t("account")}</h1>${cloudEnabled() ? `<p>${esc(userEmail())}</p>` : ""}</div>
    ${demoNote()}
    <section class="panel">
      ${cloudEnabled() ? `<button class="btn btn-plain" data-act="signout">${t("signOut")}</button>` : ""}
      <button class="btn btn-danger" data-act="delacct">${t(cloudEnabled() ? "deleteAccount" : "deleteDemo")}</button>
      <p class="muted small">${t(cloudEnabled() ? "deleteAccountNote" : "deleteDemoNote")}</p>
    </section>
    <p><a class="link small" href="#/privacy">${t("privacy")}</a></p>`;
}
function viewPrivacy() {
  return `${back("#/", t("back"))}<div class="intro"><h1>${t("privacy")}</h1></div>
    <section class="panel prose">${t("privacyText")}${PRIVACY_CONTACT ? `<p>${t("privacyContact")} <a href="mailto:${esc(PRIVACY_CONTACT)}">${esc(PRIVACY_CONTACT)}</a></p>` : ""}</section>`;
}
function viewError(msg) {
  return `${back("#/", t("yourHomes"))}<section class="panel"><p>${esc(msg || t("loadErr"))}</p><button class="btn btn-plain" data-act="retry">${t("retry")}</button></section>`;
}

/* ---------- host: homes ---------- */
function viewHomes(homes) {
  return `<div class="intro"><h1>${t("yourHomes")}</h1><p>${t("homesIntro")}</p></div>
    ${demoNote()}
    ${homes ? "" : `<section class="panel"><p>${t(navigator.onLine === false ? "offlineErr" : "loadErr")}</p><button class="btn btn-plain" data-act="retry">${t("retry")}</button></section>`}
    <div class="list">${(homes || []).map(h => `<a class="card-link" href="#/h/${h.id}">${icon("local")}<span><b>${esc(h.name)}</b><span class="muted">${esc(h.address || "")}</span></span><i>›</i></a>`).join("")}</div>
    <a class="btn btn-main" href="#/new">${t("addHome")}</a>
    <div id="installBox"></div>
    ${codeBox()}
    <p><a class="link small" href="#/privacy">${t("privacy")}</a></p>`;
}
function viewNewHome() {
  return `${back("#/", t("yourHomes"))}<div class="intro"><h1>${t("addHome")}</h1><p>${t("newHomeIntro")}</p></div>
    <form class="panel" data-form="newhome">
      ${field("hName", t("homeName"), "", `required maxlength="120" placeholder="${esc(t("homeNameEx"))}"`)}
      ${field("hAddr", t("address"), "", 'maxlength="300" autocomplete="street-address"')}
      <label class="fld"><span>${t("guideLang")}</span><select id="hLang"><option value="sv"${lang() === "sv" ? " selected" : ""}>Svenska</option><option value="en"${lang() === "en" ? " selected" : ""}>English</option></select></label>
      <button class="btn btn-main">${t("createHome")}</button>
    </form>`;
}

function viewHome(tab) {
  const { home, sections, stays } = state.data, id = home.id;
  const tabs = ["guide", "stays", "hosts", "details"].map(k => `<a href="#/h/${id}/${k}" class="${k === tab ? "on" : ""}" ${k === tab ? 'aria-current="page"' : ""}>${t("tab_" + k)}</a>`).join("");
  let body = "";
  if (tab === "guide") body = `<p class="muted small">${t("guideHelp")}</p>
    <div class="list">${sections.map((s, i) => {
      const filled = (s.items || []).filter(x => String(x.value || "").trim()).length, secret = (s.items || []).filter(x => x.secret && String(x.value || "").trim()).length;
      const media = (s.media || []).length, places = cleanPlaces(s.places).length;
      const info = !hasContent(s) ? `<span class="pill pill-off">${t("emptyHidden")}</span>` : `<span class="muted">${[places ? t("places", places) : "", filled ? t("rows", filled) + (secret ? ` · 🔒 ${secret}` : "") : "", media ? `📷 ${media}` : ""].filter(Boolean).join(" · ")}</span>`;
      return `<div class="sec-row">
        <a class="sec-main" href="#/h/${id}/s/${s.id}">${icon(s.kind)}<span><b>${esc(s.title)}</b>${info}</span></a>
        <span class="updown"><button data-act="move" data-id="${s.id}" data-d="-1" ${i ? "" : "disabled"} aria-label="${esc(t("moveUp"))}">↑</button><button data-act="move" data-id="${s.id}" data-d="1" ${i < sections.length - 1 ? "" : "disabled"} aria-label="${esc(t("moveDown"))}">↓</button></span>
      </div>`;
    }).join("")}</div>
    <div class="row"><a class="btn btn-plain" href="#/h/${id}/s/new">${t("addSection")}</a><a class="btn btn-main" href="#/h/${id}/preview">${t("preview")}</a></div>`;
  if (tab === "stays") {
    const today = todayIn(home.timezone);
    const live = stays.filter(s => stayStatus(s, today) !== "past"), past = stays.filter(s => stayStatus(s, today) === "past").reverse();
    const card = s => {
      const st = stayStatus(s, today);
      return `<div class="stay ${st}">
        <div class="stay-top"><b>${esc(s.guest_name)}</b><span class="pill pill-${st}">${t("st_" + st)}</span></div>
        <div class="muted">${esc(fmtRange(s.arrive, s.depart))} · ${t("nights", nights(s.arrive, s.depart))}</div>
        <div class="code-line"><span class="muted small">${t("guestCode")}</span><span class="code">${formatCode(s.code)}</span></div>
        <div class="row"><button class="btn btn-main btn-s" data-act="share" data-id="${s.id}">${t("share")}</button><button class="btn btn-plain btn-s" data-act="copylink" data-id="${s.id}">${t("copyLink")}</button><a class="btn btn-plain btn-s" href="#/h/${id}/stay/${s.id}">${t("edit")}</a></div>
      </div>`;
    };
    body = `<p class="muted small">${t("staysHelp", home.unlock_days ?? 1)}</p>
      <a class="btn btn-main" href="#/h/${id}/stay/new">${t("addStay")}</a>
      <div class="list">${live.map(card).join("") || `<p class="muted">${t("noStays")}</p>`}</div>
      ${past.length ? `<details class="past"><summary>${t("pastStays", past.length)}</summary><div class="list">${past.map(card).join("")}</div></details>` : ""}`;
  }
  if (tab === "details") body = `<form class="panel" data-form="details">
      ${field("hName", t("homeName"), home.name, 'required maxlength="120"')}
      ${field("hAddr", t("address"), home.address, 'maxlength="300"')}
      ${area("hWelcome", t("welcome"), home.welcome, `maxlength="4000" rows="4" placeholder="${esc(t("welcomeEx"))}"`)}
      <div class="two">${field("hIn", t("checkinTime"), home.checkin_time, 'maxlength="20" placeholder="15:00"')}${field("hOut", t("checkoutTime"), home.checkout_time, 'maxlength="20" placeholder="11:00"')}</div>
      <div class="two">${field("hHost", t("hostName"), home.host_name, 'maxlength="120"')}${field("hPhone", t("hostPhone"), home.host_phone, 'type="tel" maxlength="40"')}</div>
      <label class="fld"><span>${t("unlockDays")}</span><select id="hUnlock">${[0, 1, 2, 3, 7].map(n => `<option value="${n}"${(home.unlock_days ?? 1) === n ? " selected" : ""}>${t("unlockOpt", n)}</option>`).join("")}</select></label>
      ${field("hTz", t("timezone"), home.timezone || tz(), 'maxlength="60"')}
      <button class="btn btn-main">${t("save")}</button>
    </form>
    ${home.owner_id === myId() ? `<button class="btn btn-danger" data-act="delhome">${t("deleteHome")}</button>` : ""}`;
  if (tab === "hosts") body = `<p class="muted small">${t("hostsHelp")}</p>
    <div class="list" id="hostList"><p class="muted">${t("loading")}</p></div>
    <button class="btn btn-main" data-act="invite">${t("inviteHost")}</button>
    <div id="inviteBox"></div>
    ${home.owner_id === myId() ? "" : `<button class="btn btn-danger" data-act="leave">${t("leaveHome")}</button>`}`;
  return `${back("#/", t("yourHomes"))}
    <div class="intro"><h1>${esc(home.name)}</h1>${home.address ? `<p>${esc(home.address)}</p>` : ""}</div>
    <nav class="tabs">${tabs}</nav>${body}`;
}

function viewSection(sid) {
  const { home, sections } = state.data;
  const s = sid === "new" ? { kind: "custom", title: "", body: "", items: [] } : sections.find(x => x.id === sid);
  if (!s) return viewError(t("notFound"));
  state.items = (s.items || []).map(x => ({ ...x }));
  state.places = (s.places || []).map(x => ({ ...x }));
  state.media = (s.media || []).map(x => ({ ...x })); state.removed = [];
  return `${back(`#/h/${home.id}/guide`, home.name)}
    <form class="panel" data-form="section" data-id="${sid}">
      <div class="kind-pick" role="radiogroup" aria-label="${esc(t("icon"))}">${KINDS.map(k => `<label class="${k === s.kind ? "on" : ""}" title="${k}"><input type="radio" name="kind" value="${k}"${k === s.kind ? " checked" : ""}>${icon(k)}</label>`).join("")}</div>
      ${field("sTitle", t("title"), s.title, 'required maxlength="120"')}
      <div id="placesEd" class="places-ed"${s.kind === "local" || state.places.length ? "" : " hidden"}>${placesEdHtml()}</div>
      ${area("sBody", t("text"), s.body, `rows="7" maxlength="10000" placeholder="${esc(hintFor(s.kind, home.lang) || t("textEx"))}"`)}
      <p class="muted small">${t("textHelp")}</p>
      <h3>${t("rowsTitle")}</h3><p class="muted small">${t("rowsHelp")}</p>
      <div id="items">${itemsHtml()}</div>
      <button type="button" class="btn btn-plain btn-s" data-act="additem">${t("addRow")}</button>
      <h3>${t("mediaTitle")}</h3><p class="muted small">${t("mediaHelp")}</p>
      <div id="mediaEd" class="media-ed">${mediaEdHtml()}</div>
      <input type="file" id="mediaIn" accept="image/*,video/*" multiple hidden>
      <button type="button" class="btn btn-plain btn-s" data-act="addmedia">${t("addMedia")}</button>
      <button class="btn btn-main" id="secSave">${t("save")}</button>
    </form>
    ${sid !== "new" ? `<button class="btn btn-danger" data-act="delsec" data-id="${sid}">${t("deleteSection")}</button>` : ""}`;
}
/** The host's list of recommended places; shown for "Local tips" (kind local) and any section that already has places. */
function placesEdHtml() {
  const inp = (f, p, attrs = "") => `<label class="fld"><span>${t({ name: "placeName", distance: "placeDistance", address: "placeAddress", hours: "placeHours", phone: "placePhone", web: "placeWeb", booking: "placeBooking" }[f])}</span><input data-f="${f}" value="${esc(p[f])}" ${attrs}></label>`;
  return `<h3>${t("placesTitle")}</h3><p class="muted small">${t("placesHelp")}</p>
    ${state.places.length ? `<div class="list">${state.places.map((p, i) => {
      const cat = PLACE_CATS[p.cat] ? p.cat : "other";
      return `<details class="place-ed" data-i="${i}"${p.open ? " open" : ""}>
      <summary>${PLACE_CATS[cat].icon}<span><b>${esc(p.name || t("newPlace"))}</b><span class="muted small">${t("cat_" + cat)}</span></span></summary>
      <div class="place-flds">
        ${inp("name", p, 'maxlength="120"')}
        <label class="fld"><span>${t("placeCat")}</span><select data-f="cat">${Object.keys(PLACE_CATS).map(c => `<option value="${c}"${c === cat ? " selected" : ""}>${esc(t("cat_" + c))}</option>`).join("")}</select></label>
        <label class="fld"><span>${t("placeNote")}</span><textarea data-f="note" rows="3" maxlength="1000" placeholder="${esc(t("note_" + cat))}">${esc(p.note)}</textarea></label>
        ${PLACE_CATS[cat].book || p.booking ? inp("booking", p, 'inputmode="url" autocapitalize="off" maxlength="500" placeholder="https://"') : ""}
        <div class="two">${inp("phone", p, 'type="tel" maxlength="40"')}${inp("web", p, 'inputmode="url" autocapitalize="off" maxlength="500"')}</div>
        ${inp("address", p, 'maxlength="500"')}
        <div class="two">${inp("distance", p, `maxlength="80" placeholder="${esc(t("placeDistanceEx"))}"`)}${inp("hours", p, `maxlength="200" placeholder="${esc(t("placeHoursEx"))}"`)}</div>
        <button type="button" class="btn btn-plain btn-s" data-act="delplace" data-i="${i}">${t("removePlace")}</button>
      </div></details>`;
    }).join("")}</div>` : ""}
    <div class="cat-add">${Object.entries(PLACE_CATS).map(([c, x]) => `<button type="button" data-act="addplace" data-cat="${c}">${x.icon}<span>${esc(t("cat_" + c))}</span></button>`).join("")}</div>`;
}
const readPlaces = () => [...document.querySelectorAll("#placesEd .place-ed")].map(d => {
  const p = { open: d.open };
  d.querySelectorAll("[data-f]").forEach(el => p[el.dataset.f] = el.value.trim());
  return p;
});
const paintPlaces = () => { $("placesEd").innerHTML = placesEdHtml(); };
/** The places to save, or null (with a message, and the tip opened) when one needs fixing. Tips left completely empty are dropped. */
function checkedPlaces() {
  const list = readPlaces().map(p => ({ ...cleanPlace(p) }));
  const stop = (i, f, msg) => {
    const d = document.querySelector(`#placesEd .place-ed[data-i="${i}"]`); d.open = true; d.querySelector(`[data-f=${f}]`)?.focus(); toast(msg); return null;
  };
  for (const [i, p] of list.entries()) {
    if (Object.keys(p).length === 1) continue;
    if (!p.name) return stop(i, "name", t("placeNoName"));
    for (const f of ["booking", "web"]) if (p[f]) { const u = webUrl(p[f]); if (!u) return stop(i, f, t("placeBadUrl", p.name)); p[f] = u; }
  }
  return list.filter(p => p.name);
}
function mediaEdHtml() {
  return state.media.map((m, i) => `<div class="thumb">${m.file
    ? (m.type === "video" ? `<video src="${m.local}" muted playsinline></video>` : `<img src="${m.local}" alt="">`)
    : (m.type === "video" ? `<video data-path="${esc(m.path)}" muted playsinline preload="metadata"></video>` : `<img data-path="${esc(m.path)}" alt="">`)}
    ${m.type === "video" ? `<span class="badge">▶</span>` : ""}
    <button type="button" class="x" data-act="delmedia" data-i="${i}" aria-label="${esc(t("removeMedia"))}">✕</button></div>`).join("");
}
function itemsHtml() {
  return state.items.map((x, i) => `<div class="itm" data-i="${i}">
    <input class="iL" value="${esc(x.label)}" placeholder="${esc(t("label"))}" aria-label="${esc(t("label"))}" maxlength="80">
    <input class="iV" value="${esc(x.value)}" placeholder="${esc(t("value"))}" aria-label="${esc(t("value"))}" maxlength="500">
    <label class="sec-tog"><input type="checkbox" class="iS"${x.secret ? " checked" : ""}>🔒 ${t("secret")}</label>
    <button type="button" class="x" data-act="delitem" data-i="${i}" aria-label="${esc(t("removeRow"))}">✕</button>
  </div>`).join("");
}
const readItems = () => [...document.querySelectorAll("#items .itm")].map(r => ({
  label: r.querySelector(".iL").value.trim(), value: r.querySelector(".iV").value.trim(), secret: r.querySelector(".iS").checked
}));

function viewStay(stid) {
  const { home, stays } = state.data;
  const s = stid === "new" ? { guest_name: "", arrive: "", depart: "", message: "" } : stays.find(x => x.id === stid);
  if (!s) return viewError(t("notFound"));
  return `${back(`#/h/${home.id}/stays`, home.name)}<div class="intro"><h1>${t(stid === "new" ? "addStay" : "editStay")}</h1></div>
    <form class="panel" data-form="stay" data-id="${stid}">
      ${field("gName", t("guestName"), s.guest_name, 'required maxlength="120"')}
      <div class="two">${field("gArrive", t("arrive"), s.arrive, 'type="date" required')}${field("gDepart", t("depart"), s.depart, 'type="date" required')}</div>
      ${area("gMsg", t("personalMsg"), s.message, `rows="3" maxlength="4000" placeholder="${esc(t("personalMsgEx"))}"`)}
      <button class="btn btn-main">${t("save")}</button>
    </form>
    ${stid !== "new" ? `<button class="btn btn-danger" data-act="delstay" data-id="${stid}">${t("deleteStay")}</button>` : ""}`;
}

function viewPreview() {
  const { home, sections } = state.data;
  return `${back(`#/h/${home.id}/guide`, home.name)}<div class="note-box">${t("previewNote")}</div>${guideHtml(buildGuide(home, sections, null, ""))}`;
}

/* ---------- guest ---------- */
async function showGuest(raw) {
  const code = normalizeCode(raw);
  if (!code) return paint(`${back("#/", t("back"))}<section class="panel"><p>${t("badCode")}</p></section>${codeBox()}`);
  const key = "rmh-g-" + code;
  let cached = lsGet(key, null);
  if (cached?.guide?.access_until && todayIn("UTC") > cached.guide.access_until) { lsSet(key, null); cached = null; }
  if (cached) paint(guideHtml(cached.guide, { code, savedAt: cached.at, stale: true }));
  else paint(`<p class="status">${t("loading")}</p>`);
  let g;
  try { g = await api.guestGuide(code); }
  catch (e) { if (!cached) paint(`${back("#/", t("back"))}<section class="panel"><p>${t(navigator.onLine === false ? "offlineErr" : "loadErr")}</p><button class="btn btn-plain" data-act="retry">${t("retry")}</button></section>`); return; }
  if (!g) {
    lsSet(key, null); lsSet("rmh-guest-codes", savedCodes().filter(s => s.code !== code));
    return paint(`${back("#/", t("back"))}<section class="panel"><p>${t("codeNotFound")}</p></section>${codeBox()}`);
  }
  if (g.expired) {
    lsSet(key, null); lsSet("rmh-guest-codes", savedCodes().filter(s => s.code !== code));
    return paint(`${back("#/", t("back"))}<section class="panel"><h3>${esc(g.home.name)}</h3><p>${t("accessEnded")}</p></section>`);
  }
  lsSet(key, { guide: g, at: Date.now() });
  lsSet("rmh-guest-codes", [{ code, name: g.home.name, arrive: g.stay.arrive, depart: g.stay.depart }, ...savedCodes().filter(s => s.code !== code)].slice(0, 5));
  const y = window.scrollY;
  paint(guideHtml(g, { code }));
  if (cached) window.scrollTo(0, y);
  hydrate(api.mediaUrls);
}

/* ---------- co-hosts ---------- */
async function loadHosts() {
  const box = $("hostList"), home = state.data.home; if (!box) return;
  let hosts = [];
  try { hosts = await api.listHosts(home.id); } catch (e) { box.innerHTML = `<p class="muted">${t("loadErr")}</p>`; return; }
  if (!$("hostList")) return;
  const iOwn = home.owner_id === myId();
  box.innerHTML = hosts.map(h => `<div class="host-row"><span><b>${esc(h.email || t("thisDevice"))}</b>${h.is_me ? ` <span class="muted">(${t("you")})</span>` : ""}</span>
    <span class="pill ${h.role === "owner" ? "pill-current" : "pill-upcoming"}">${t(h.role === "owner" ? "roleOwner" : "roleHost")}</span>
    ${iOwn && !h.is_me ? `<button class="link small" data-act="removehost" data-id="${esc(h.user_id)}">${t("remove")}</button>` : ""}</div>`).join("");
}
async function showJoin(raw) {
  const token = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cloudEnabled()) return paint(`${back("#/", t("back"))}<section class="panel"><p>${t("needsCloud")}</p></section>`);
  // the home's name is only shown to someone signed in
  if (!signedIn()) {
    lsSet("rmh-join", token);
    return paint(`<div class="intro"><h1>${t("invitedTitle")}</h1><p>${t("invitedSignIn")}</p></div><a class="btn btn-main" href="#/signin">${t("signIn")}</a>`);
  }
  paint(`<p class="status">${t("loading")}</p>`);
  let name = null;
  try { name = await api.peekInvite(token); } catch (e) { }
  if (!name) { lsSet("rmh-join", null); return paint(`${back("#/", t("back"))}<section class="panel"><p>${t("inviteGone")}</p></section>`); }
  paint(`<div class="intro"><h1>${esc(name)}</h1><p>${t("invitedAccept")}</p></div><button class="btn btn-main" data-act="accept" data-id="${token}">${t("acceptInvite")}</button>`);
}

const mapUrl = a => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);
const telHref = v => "tel:" + v.replace(/[^\d+]/g, "");
const looksLikePhone = v => /^\+?[\d\s()-]{3,20}$/.test(v) && v.replace(/\D/g, "").length >= 3;

/** Recommended places for the guest: a filter (from 3 categories), then a card per place with its buttons. */
function placesHtml(list) {
  const groups = groupPlaces(cleanPlaces(list)); if (!groups.length) return "";
  const link = (href, label, main) => href ? `<a class="btn ${main ? "btn-main" : "btn-plain"} btn-s" href="${esc(href)}"${/^http/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${label}</a>` : "";
  const card = p => {
    const facts = [p.distance, p.hours, /^https?:/i.test(p.address || "") ? "" : p.address].filter(Boolean);
    const buttons = link(webUrl(p.booking), t(p.cat === "restaurant" ? "bookTable" : "book"), true)
      + (p.phone && /\d/.test(p.phone) ? link(telHref(p.phone), t("call")) : "") + link(placeMapUrl(p), t("map")) + link(webUrl(p.web), t("website"));
    return `<div class="place"><b class="place-name">${esc(p.name)}</b>${facts.length ? `<ul class="place-facts">${facts.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      ${p.note ? `<div class="prose">${formatBody(p.note)}</div>` : ""}${buttons ? `<div class="place-btns">${buttons}</div>` : ""}</div>`;
  };
  return `<div class="places">
    ${groups.length > 2 ? `<div class="cat-filter" role="group" aria-label="${esc(t("placeFilter"))}"><button data-act="placecat" data-cat="" aria-pressed="true">${t("allPlaces")}</button>${groups.map(g => `<button data-act="placecat" data-cat="${g.cat}" aria-pressed="false">${esc(t("cat_" + g.cat))}</button>`).join("")}</div>` : ""}
    ${groups.map(g => `<section class="place-group" data-cat="${g.cat}"><h3>${PLACE_CATS[g.cat].icon}${esc(t("cat_" + g.cat))}</h3>${g.places.map(card).join("")}</section>`).join("")}</div>`;
}

/** The guide (as returned by guest_guide / buildGuide). Used for guests and the host's preview. */
export function guideHtml(g, opts = {}) {
  const { home, stay, sections } = g;
  const facts = stay ? `<div class="facts">
      <div><span>${t("checkin")}</span><b>${esc(fmtDate(stay.arrive))}</b>${home.checkin_time ? `<span>${t("from", esc(home.checkin_time))}</span>` : ""}</div>
      <div><span>${t("checkout")}</span><b>${esc(fmtDate(stay.depart))}</b>${home.checkout_time ? `<span>${t("by", esc(home.checkout_time))}</span>` : ""}</div>
    </div>` : (home.checkin_time || home.checkout_time) ? `<div class="facts">
      ${home.checkin_time ? `<div><span>${t("checkin")}</span><b>${t("from", esc(home.checkin_time))}</b></div>` : ""}
      ${home.checkout_time ? `<div><span>${t("checkout")}</span><b>${t("by", esc(home.checkout_time))}</b></div>` : ""}</div>` : "";
  const item = (x, kind) => {
    if (x.locked) return `<div class="kv"><span class="k">${esc(x.label)}</span><span class="v locked">🔒 ${t("shownFrom", esc(fmtDate(g.unlock_from)))}</span></div>`;
    const v = esc(x.value);
    const val = kind === "emergency" && looksLikePhone(x.value) ? `<a href="${telHref(x.value)}">${v}</a>` : v;
    return `<div class="kv${x.secret ? " secret" : ""}"><span class="k">${esc(x.label)}</span><span class="v">${val}</span><button class="copy" data-act="copy" data-v="${v}" aria-label="${esc(t("copy") + " " + x.label)}">${t("copy")}</button></div>`;
  };
  return `${opts.stale && opts.savedAt ? `<p class="status">${t("savedCopy", esc(fmtDate(new Date(opts.savedAt).toISOString().slice(0, 10))))}</p>` : ""}
    <article class="hero">
      <img class="art" src="icons/house.svg" width="390" height="230" alt="">
      <div class="hero-text">
      <h1>${esc(home.name)}</h1>
      ${stay ? `<p class="hello">${t("hello", esc(stay.guest_name))}</p>` : ""}
      ${facts}
      ${home.address ? `<a class="addr" href="${mapUrl(home.address)}" target="_blank" rel="noopener">${icon("arrival")}<span>${esc(home.address)}</span></a>` : ""}
      </div>
    </article>
    ${stay?.message ? `<section class="panel msg">${formatBody(stay.message)}${home.host_name ? `<p class="sig">– ${esc(home.host_name)}</p>` : ""}</section>` : ""}
    ${home.welcome ? `<section class="panel prose">${formatBody(home.welcome)}</section>` : ""}
    ${stay && !g.unlocked && g.unlock_from ? `<div class="note-box">🔒 ${t(stay.depart < todayIn("UTC") ? "lockedAfter" : "lockedNote", esc(fmtDate(g.unlock_from)))}</div>` : ""}
    ${sections.length ? `<nav class="chips" aria-label="${esc(t("contents"))}">${sections.map(s => `<button data-act="jump" data-id="${esc(s.id)}">${icon(s.kind)}${esc(s.title)}</button>`).join("")}</nav>` : `<p class="muted">${t("emptyGuide")}</p>`}
    <div class="secs">${sections.map(s => `<details class="sec" id="sec-${esc(s.id)}"${["entry", "wifi"].includes(s.kind) ? " open" : ""}>
      <summary>${icon(s.kind)}<span>${esc(s.title)}</span></summary>
      <div class="sec-body">${s.items.length ? `<div class="kvs">${s.items.map(x => item(x, s.kind)).join("")}</div>` : ""}${s.body ? `<div class="prose">${formatBody(s.body)}</div>` : ""}${placesHtml(s.places)}${mediaHtml(s.media)}</div>
    </details>`).join("")}</div>
    ${home.host_name || home.host_phone ? `<section class="panel host"><h3>${t("yourHost")}</h3>${home.host_name ? `<p><b>${esc(home.host_name)}</b></p>` : ""}
      ${home.host_phone ? `<div class="row"><a class="btn btn-main" href="${telHref(home.host_phone)}">${t("call")}</a><a class="btn btn-plain" href="sms:${esc(home.host_phone.replace(/[^\d+]/g, ""))}">${t("sms")}</a></div>` : ""}</section>` : ""}
    ${opts.code ? `<div id="installBox"></div><p class="muted small center">${t("guestCode")}: ${formatCode(opts.code)}${g.access_until ? ` · ${t("accessUntil", esc(fmtDate(g.access_until)))}` : ""}<br><a class="link" href="#/">${t("otherCode")}</a></p>` : ""}`;
}

/* ---------- actions ---------- */
async function guarded(fn) {
  if (state.busy) return; state.busy = true;
  try { await fn(); } catch (e) { fail(e); } finally { state.busy = false; }
}
/** Two-step buttons for deleting: the first tap asks, a second tap within 4 s does it. */
function armed(b) {
  const k = b.dataset.act + (b.dataset.id || "");
  if (state.armed === k) { state.armed = null; return true; }
  state.armed = k; b.dataset.label ??= b.textContent; b.textContent = t("tapAgain");
  setTimeout(() => { if (state.armed === k) { state.armed = null; b.textContent = b.dataset.label; } }, 4000);
  return false;
}
async function shareStay(s) {
  const url = guestUrl(s.code), home = state.data.home;
  const text = t("shareText", s.guest_name, home.name, formatCode(s.code));
  if (navigator.share) { try { await navigator.share({ title: home.name, text, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
  toast(await copyText(`${text}\n${url}`) ? t("copiedShare") : url);
}

export function bind() {
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act, id = b.dataset.id, d = state.data;
    if (act === "copy") { e.preventDefault(); copyText(b.dataset.v).then(ok => { if (ok) { b.textContent = t("copied"); setTimeout(() => b.textContent = t("copy"), 1500); } }); }
    if (act === "jump") { const el = $("sec-" + id); if (el) { el.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); } }
    if (act === "retry") route();
    if (act === "google") guarded(signInWithGoogle);
    if (act === "signout") guarded(async () => { await signOut(); go("#/"); });
    if (act === "delacct" && armed(b)) guarded(async () => { await deleteAccount(); toast(t("deleted")); go("#/"); });
    if (act === "share") shareStay(d.stays.find(s => s.id === id));
    if (act === "copylink") { const s = d.stays.find(s => s.id === id); copyText(guestUrl(s.code)).then(ok => toast(ok ? t("copiedLink") : guestUrl(s.code))); }
    if (act === "move") guarded(async () => {
      const list = d.sections, i = list.findIndex(s => s.id === id), j = i + +b.dataset.d;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      const changed = list.map((s, n) => ({ s, n })).filter(({ s, n }) => s.position !== n);
      changed.forEach(({ s, n }) => s.position = n);
      paint(viewHome("guide")); window.scrollTo(0, 0);
      await api.setPositions(changed.map(({ s, n }) => ({ id: s.id, position: n })));
    });
    if (act === "addmedia") $("mediaIn").click();
    if (act === "delmedia") { const [m] = state.media.splice(+b.dataset.i, 1); if (m.path) state.removed.push(m.path); $("mediaEd").innerHTML = mediaEdHtml(); hydrate(api.mediaUrls, $("mediaEd")); }
    if (act === "invite") guarded(async () => {
      const token = await api.createInvite(d.home.id), url = `${location.origin}${location.pathname}#/join/${token}`;
      $("inviteBox").innerHTML = `<section class="panel"><h3>${t("inviteReady")}</h3><p class="muted small">${t("inviteReadyHelp")}</p>
        <input id="inviteUrl" readonly value="${esc(url)}" aria-label="${esc(t("inviteReady"))}">
        <div class="row"><button class="btn btn-main" data-act="shareinvite">${t("share")}</button><button class="btn btn-plain" data-act="copyinvite">${t("copyLink")}</button></div></section>`;
      $("inviteBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    // separate buttons: phones only open the share sheet or copy directly on a tap, not after waiting for the server
    if (act === "copyinvite") copyText($("inviteUrl").value).then(ok => { if (ok) toast(t("inviteCopied")); else $("inviteUrl").select(); });
    if (act === "shareinvite") guarded(async () => {
      const url = $("inviteUrl").value, text = t("inviteText", d.home.name);
      if (navigator.share) { try { await navigator.share({ title: d.home.name, text, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
      if (await copyText(`${text}\n${url}`)) toast(t("inviteCopied")); else $("inviteUrl").select();
    });
    if (act === "removehost" && armed(b)) guarded(async () => { await api.removeHost(d.home.id, id); loadHosts(); });
    if (act === "leave" && armed(b)) guarded(async () => { await api.removeHost(d.home.id, myId()); toast(t("left")); go("#/"); });
    if (act === "accept") guarded(async () => { const hid = await api.acceptInvite(id); lsSet("rmh-join", null); toast(t("joined")); go(`#/h/${hid}/guide`); });
    if (act === "additem") { state.items = readItems(); state.items.push({ label: "", value: "", secret: false }); $("items").innerHTML = itemsHtml(); $("items").lastElementChild?.querySelector(".iL").focus(); }
    if (act === "delitem") { state.items = readItems(); state.items.splice(+b.dataset.i, 1); $("items").innerHTML = itemsHtml(); }
    if (act === "addplace") {
      state.places = readPlaces();
      if (state.places.length >= MAX_PLACES) { toast(t("placeMax", MAX_PLACES)); return; }
      state.places.forEach(p => p.open = false); state.places.push({ cat: b.dataset.cat, open: true }); paintPlaces();
      const el = $("placesEd").querySelector(".place-ed:last-child"); el.scrollIntoView({ block: "start" }); el.querySelector("[data-f=name]").focus({ preventScroll: true });
    }
    if (act === "delplace") { state.places = readPlaces(); state.places.splice(+b.dataset.i, 1); paintPlaces(); }
    if (act === "placecat") {
      const box = b.closest(".places");
      box.querySelectorAll(".cat-filter button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      box.querySelectorAll(".place-group").forEach(g => g.hidden = !!b.dataset.cat && g.dataset.cat !== b.dataset.cat);
    }
    if (act === "delsec" && armed(b)) guarded(async () => { await api.removeMedia((d.sections.find(s => s.id === id)?.media || []).map(m => m.path)).catch(() => { }); await api.deleteSection(id); toast(t("deleted")); go(`#/h/${d.home.id}/guide`); });
    if (act === "delstay" && armed(b)) guarded(async () => { await api.deleteStay(id); toast(t("deleted")); go(`#/h/${d.home.id}/stays`); });
    if (act === "delhome" && armed(b)) guarded(async () => { await api.deleteHome(d.home.id); toast(t("deleted")); go("#/"); });
  });
  document.addEventListener("change", async e => {
    if (e.target.id === "mediaIn") {
      const files = [...e.target.files]; e.target.value = "";
      for (const f of files) {
        if (state.media.length >= MAX_PER_SECTION) { toast(t("mediaMax", MAX_PER_SECTION)); break; }
        try { const p = await prepare(f); state.media.push({ ...p, file: true, local: URL.createObjectURL(p.blob) }); }
        catch (err) { toast(err.tooBig ? t("mediaTooBig") : t("mediaBadType")); }
      }
      $("mediaEd").innerHTML = mediaEdHtml(); hydrate(api.mediaUrls, $("mediaEd"));
    }
    if (e.target.name === "kind") document.querySelectorAll(".kind-pick label").forEach(l => l.classList.toggle("on", l.querySelector("input").checked));
    if (e.target.name === "kind") $("placesEd").hidden = e.target.value !== "local" && !$("placesEd").querySelector(".place-ed");
    if (e.target.matches("#placesEd [data-f=cat]")) { state.places = readPlaces(); paintPlaces(); }
  });
  document.addEventListener("submit", e => {
    const f = e.target.closest("[data-form]"); if (!f) return;
    e.preventDefault();
    const v = id => $(id)?.value.trim() ?? "", d = state.data;
    const form = f.dataset.form;
    if (form === "code") { const c = normalizeCode(v("codeIn")); if (c) go("#/g/" + c); else toast(t("badCode")); }
    if (form === "email") guarded(async () => {
      state.signin.email = v("emailIn"); await sendCode(state.signin.email); state.signin.sent = true; paint(viewSignIn()); $("otpIn")?.focus();
    });
    if (form === "otp") guarded(async () => { await verifyCode(state.signin.email, v("otpIn").replace(/\s/g, "")); state.signin = { email: "", sent: false };
      const join = lsGet("rmh-join", null); go(join ? "#/join/" + join : "#/"); // someone invited goes back to the invite
    });
    if (form === "newhome") guarded(async () => {
      const l = v("hLang") || lang();
      const home = await api.createHome({ name: v("hName"), address: v("hAddr") || null, lang: l, timezone: tz(), checkin_time: "15:00", checkout_time: "11:00", unlock_days: 1 }, starterSections(l));
      go(`#/h/${home.id}/guide`);
    });
    if (form === "details") guarded(async () => {
      const patch = { name: v("hName"), address: v("hAddr") || null, welcome: v("hWelcome") || null, checkin_time: v("hIn") || null, checkout_time: v("hOut") || null,
        host_name: v("hHost") || null, host_phone: v("hPhone") || null, unlock_days: +v("hUnlock"), timezone: v("hTz") || tz() };
      await api.updateHome(d.home.id, patch); Object.assign(d.home, patch); toast(t("saved")); paint(viewHome("details"));
    });
    if (form === "section") guarded(async () => {
      const sid = f.dataset.id, old = d.sections.find(s => s.id === sid);
      const places = checkedPlaces(); if (!places) return;
      const kept = state.media.filter(m => !m.file).map(({ path, type }) => ({ path, type }));
      const s = { id: old?.id, kind: f.querySelector("[name=kind]:checked")?.value || "custom", title: v("sTitle"), body: $("sBody").value.trim(),
        items: readItems().filter(x => x.label || x.value), media: kept, places, position: old ? old.position : Math.max(-1, ...d.sections.map(x => x.position)) + 1 };
      const pending = state.media.filter(m => m.file);
      const row = await api.saveSection(d.home.id, s);
      if (pending.length) {
        const btn = $("secSave");
        for (let i = 0; i < pending.length; i++) {
          if (btn) btn.textContent = t("uploading", i + 1, pending.length);
          const m = pending[i];
          kept.push(await api.uploadMedia(d.home.id, row.id, m.blob, m.mime));
          await api.saveSection(d.home.id, { ...s, id: row.id, media: kept });
        }
      }
      if (state.removed.length) await api.removeMedia(state.removed).catch(() => { });
      toast(t("saved")); go(`#/h/${d.home.id}/guide`);
    });
    if (form === "stay") guarded(async () => {
      const arrive = v("gArrive"), depart = v("gDepart");
      if (depart < arrive) { toast(t("datesErr")); return; }
      const sid = f.dataset.id;
      const row = await api.saveStay(d.home.id, { id: sid === "new" ? undefined : sid, guest_name: v("gName"), arrive, depart, message: v("gMsg") });
      toast(t("saved")); go(`#/h/${d.home.id}/stays`);
      if (sid === "new" && row?.code) setTimeout(() => toast(t("newStayToast", formatCode(row.code))), 2900);
    });
  });
}
