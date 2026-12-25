// Browser test of co-hosts, signed in, against a small stand-in for Neon (the real access rules are tested in tests/db).
// An owner invites two people; each opens their link, signs in with an email code and becomes a host of the same home.
import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

/* ---------- stand-in backend, shared by all browsers in the test ---------- */
const home = { id: "h1", owner_id: "owner@x", name: "Stugan", address: "", timezone: "Europe/Stockholm", lang: "sv", unlock_days: 1 };
const hosts = [{ user_id: "owner@x", role: "owner" }], invites = [];
const isHost = me => hosts.some(h => h.user_id === me);
let homesDown = false;
const backend = (me, op, a) => {
  if (homesDown && op === "select homes") throw new Error("down");
  if (op === "select homes") return isHost(me) ? [home] : [];
  if (op === "insert host_invites") { const token = "TOKEN" + (invites.length + 1); invites.push(token); return [{ token }]; }
  if (op === "delete home_hosts") { hosts.splice(hosts.findIndex(h => h.user_id === a.user_id), 1); return null; }
  if (op === "rpc list_hosts") return isHost(me) ? hosts.map(h => ({ ...h, email: h.user_id, is_me: h.user_id === me })) : [];
  if (op === "rpc peek_host_invite") return invites.includes(a.p_token) ? home.name : null;
  if (op === "rpc accept_host_invite") { invites[invites.indexOf(a.p_token)] = "used"; hosts.push({ user_id: me, role: "host" }); return home.id; }
  return [];
};
// runs in the browser instead of vendor/neon.js
const fakeNeon = `window.neon = { createClient() {
  let session = JSON.parse(localStorage.getItem("fake") || "null"), cb = () => {};
  const run = async (op, a) => ({ data: await window.backend(session?.user.id, op, a), error: null });
  const from = table => {
    let op = "select", vals = {}, one = false;
    const q = { select: () => q, order: () => q, insert: v => (op = "insert", vals = v, q), update: () => (op = "update", q), delete: () => (op = "delete", q),
      eq: (k, v) => (vals[k] = v, q), single: () => (one = true, q), maybeSingle: () => (one = true, q),
      then: (ok, no) => run(op + " " + table, vals).then(r => one ? { ...r, data: r.data?.[0] ?? null } : r).then(ok, no) };
    return q;
  };
  return { from, rpc: (n, a) => run("rpc " + n, a), auth: {
    onAuthStateChange: f => { cb = f; }, getSession: async () => ({ data: { session } }), signInWithOtp: async () => ({}),
    verifyOtp: async ({ email }) => { session = { user: { id: email, email } }; localStorage.setItem("fake", JSON.stringify(session)); cb("SIGNED_IN", session); return {}; } } };
} };`;

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const js = s => { res.writeHead(200, { "content-type": "text/javascript" }); res.end(s); };
  if (p === "/config.js") return js('export const NEON_DATA_API_URL="https://fake";export const GOOGLE_SIGNIN=false;export const PRIVACY_CONTACT="";');
  if (p === "/vendor/neon.js") return js(fakeNeon);
  try { const b = await readFile(join(root, p)); res.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const errors = [], step = name => console.log("✓", name);
const person = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "sv-SE", serviceWorkers: "block", permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.exposeFunction("backend", backend);
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  return page;
};
const signIn = async (page, email) => {
  await page.fill("#emailIn", email); await page.click("form[data-form=email] button");
  await page.fill("#otpIn", "123456"); await page.click("form[data-form=otp] button");
};
const invite = async page => {
  const before = await page.locator("#inviteUrl").count() ? await page.inputValue("#inviteUrl") : "";
  await page.click("text=Bjud in medvärd");
  await page.waitForFunction(b => { const v = document.querySelector("#inviteUrl")?.value; return v && v !== b; }, before);
  return page.inputValue("#inviteUrl");
};
const rows = page => page.locator("#hostList .host-row");

const owner = await person();
await owner.goto(base + "#/signin"); await signIn(owner, "owner@x");
await owner.click(".card-link"); await owner.click(".tabs >> text=Värdar");
await rows(owner).first().waitFor();
assert.equal(await rows(owner).count(), 1);
const link1 = await invite(owner);
await owner.click("text=Kopiera länk"); await owner.waitForSelector("#toast:has-text('kopierad')");
assert.equal(await owner.evaluate(() => navigator.clipboard.readText()), link1);
if (process.env.SHOTS) await owner.screenshot({ path: `${process.env.SHOTS}/hosts-invite.png` });
const link2 = await invite(owner);
assert.notEqual(link1, link2); step("owner gets an invite link per co-host, and can copy it");

const join1 = await person();
await join1.goto(link1); await join1.click('a[href="#/signin"]'); await signIn(join1, "anna@x");
await join1.click("text=Tacka ja och bli värd");
await join1.waitForSelector("h1:has-text('Stugan')"); await join1.waitForSelector(".tabs");
step("invited person signs in, returns to the invite and becomes a host");
const join2 = await person();
await join2.goto(link2); await join2.click('a[href="#/signin"]'); await signIn(join2, "erik@x");
await join2.click("text=Tacka ja och bli värd"); await join2.waitForSelector(".tabs");

await owner.reload(); await rows(owner).nth(2).waitFor();
assert.equal(await rows(owner).count(), 3); step("three hosts on the same home");
if (process.env.SHOTS) await owner.screenshot({ path: `${process.env.SHOTS}/hosts-three.png` });

await join1.click(".tabs >> text=Värdar"); await rows(join1).nth(2).waitFor();
assert.equal(await join1.locator("[data-act=removehost]").count(), 0);
await join1.click("text=Sluta vara värd"); await join1.click("text=Tryck igen");
await join1.waitForFunction(() => location.hash === "#/"); step("a co-host cannot remove others, but can leave");
await owner.reload(); await rows(owner).nth(1).waitFor();
await owner.click("[data-act=removehost]"); await owner.click("[data-act=removehost]");
await owner.waitForFunction(() => document.querySelectorAll("#hostList .host-row").length === 1); step("the owner can remove a co-host");

homesDown = true;
await owner.goto(base + "#/"); await owner.reload(); await owner.waitForSelector("text=Kunde inte ladda");
homesDown = false;
await owner.click("[data-act=retry]"); await owner.waitForSelector(".card-link:has-text('Stugan')"); step("homes that fail to load show an error and a retry, not an empty list");

assert.deepEqual(errors, []); step("no script errors");
await browser.close(); server.close();
console.log("ALL CO-HOST TESTS PASSED");
