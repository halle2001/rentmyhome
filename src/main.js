// Starts the app: language, sign-in, routing, offline banner, install prompt and service worker.
import { $, lsGet, lsSet } from "./util.js";
import { t, applyStatic, onLangChange, setLang } from "./i18n.js";
import { initAuth, cloudEnabled, signedIn } from "./api.js";
import { route, bind, state } from "./ui.js";

/* ---------- header ---------- */
document.querySelectorAll(".lang button").forEach(b => b.addEventListener("click", () => setLang(b.lang)));
function header() {
  const host = signedIn() && state.route[0] !== "g";
  $("acctBtn").hidden = !host;
  $("homeBtn").hidden = !host;
}
onLangChange(() => route());
addEventListener("hashchange", () => route());
// route() repaints #app; keep the header and install box in step after every paint
new MutationObserver(() => { header(); renderInstall(); }).observe($("app"), { childList: true });

/* ---------- sign-in ---------- */
let started = false;
initAuth((evt, session) => {
  // a sign-in link brings the session in the address; tidy it away
  if (/access_token|error_description/.test(location.hash)) history.replaceState(null, "", location.pathname + "#/");
  // a guest's temporary login is made while the guide loads; it needs no new screen
  if (started && session?.user?.is_anonymous) return;
  // someone who opened a co-host invite and then signed in goes back to the invite
  const join = lsGet("rmh-join", null);
  if (join && signedIn() && state.route[0] !== "join") { location.hash = "#/join/" + join; started = true; return; }
  if (!started || evt === "SIGNED_IN" || evt === "SIGNED_OUT") route();
  started = true;
});

/* ---------- offline ---------- */
const netRender = () => { $("offlineBar").hidden = navigator.onLine !== false; };
addEventListener("online", netRender); addEventListener("offline", netRender);

/* ---------- install on the home screen ---------- */
const standalone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } };
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let installEvt = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; renderInstall(); });
addEventListener("appinstalled", () => { installEvt = null; lsSet("rmh-install-hide", true); renderInstall(); });
function renderInstall() {
  const box = $("installBox"); if (!box) return;
  if (standalone() || lsGet("rmh-install-hide", false)) { box.innerHTML = ""; return; }
  const steps = installEvt ? "" : `<ol>${(isIOS ? t("iosSteps") : t("otherSteps")).map(x => `<li>${x}</li>`).join("")}</ol>`;
  box.innerHTML = `<div class="install"><b>${t("installTitle")}</b><span class="muted">${t("installText")}</span>${steps}<div class="row">${installEvt ? `<button class="btn btn-main btn-s" id="installGo">${t("installBtn")}</button>` : ""}<button class="btn btn-plain btn-s" id="installHide">${t("notNow")}</button></div></div>`;
}
document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "installGo" && installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (_) { } installEvt = null; renderInstall(); }
  if (b.id === "installHide") { lsSet("rmh-install-hide", true); renderInstall(); }
});

/* ---------- service worker: offline use and quick updates ---------- */
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) { hadController = true; return; }
    // reload to the new version, unless the host is in the middle of editing a form
    if (!document.querySelector("form[data-form]:not([data-form=code])")) location.reload();
  });
  addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("sw.js");
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => { }); });
    } catch (e) { }
  });
}

/* ---------- start ---------- */
bind(); applyStatic(); netRender();
