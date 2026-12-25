// Browser test of the whole app in demo mode (no Supabase): a host writes a guide and adds stays, guests open it.
// Run: npm run test:e2e   (needs playwright and its Chromium: npm i --no-save playwright && npx playwright install chromium)
import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  if (p === "/config.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end('export const NEON_DATA_API_URL="";export const GOOGLE_SIGNIN=false;export const PRIVACY_CONTACT="test@example.com";'); }
  try { const b = await readFile(join(root, p)); res.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "sv-SE", serviceWorkers: "block", permissions: ["clipboard-read", "clipboard-write"] });
await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
const page = await ctx.newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message));
const step = name => console.log("✓", name);
const shot = async name => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const app = () => page.textContent("#app");
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };
const openSection = async title => { await page.click(`.sec-main:has-text("${title}")`); await page.waitForSelector("#sTitle"); };

await page.goto(base);
await page.waitForSelector("text=Dina boenden");
assert.match(await app(), /Demoläge/); step("demo mode: host list with demo note");
await shot("01-homes");

await page.click("text=Lägg till boende");
await page.fill("#hName", "Stugan <img src=x onerror=alert(1)>");
await page.fill("#hAddr", "Sjövägen 1, Leksand");
await page.click("text=Skapa boende");
await page.waitForSelector(".sec-row");
assert.equal(await page.locator(".sec-row").count(), 12);
assert.equal(await page.locator("h1 img").count(), 0);
assert.match(await page.textContent("h1"), /<img/); step("new home gets the 12-part starter guide, name is shown as text");
assert.equal(await page.locator(".sec-row .pill-off").count(), 9, "only rules, check-out and emergency (112) have content from the start");
await shot("02-guide");

await openSection("Internet och wifi");
await page.locator(".itm .iV").nth(0).fill("Stugnet");
await page.locator(".itm .iV").nth(1).fill("hemligt123");
assert.ok(await page.locator(".itm .iS").nth(1).isChecked(), "password row is secret");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector(".sec-row");
assert.match(await page.textContent('.sec-row:has-text("Internet och wifi")'), /2 rader · 🔒 1/); step("Wi-Fi rows saved, password secret");

await openSection("Nycklar och entré");
await page.locator(".itm .iV").nth(0).fill("Bakom trappan");
await page.locator(".itm .iV").nth(1).fill("4821");
await page.click("text=Lägg till rad");
await page.locator(".itm .iL").nth(3).fill("Förråd");
await page.locator(".itm .iV").nth(3).fill("Hänglås, samma kod");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector(".sec-row");
assert.match(await page.textContent('.sec-row:has-text("Nycklar")'), /3 rader · 🔒 1/); step("rows can be added");

await openSection("TV och streaming");
await page.fill("#sBody", "1. Slå på TV:n med den svarta fjärrkontrollen\n2. Välj **HDMI 1**\n\nNetflix: https://netflix.com");
await page.setInputFiles("#mediaIn", join(root, "icons", "icon-512.png"));
await page.waitForSelector("#mediaEd .thumb img");
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the section editor fits the phone's width");
await page.setInputFiles("#mediaIn", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
await page.waitForSelector("text=Bara foton och video");
await page.waitForTimeout(3000); await shot("02b-section-editor");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector(".sec-row");
assert.match(await page.textContent('.sec-row:has-text("TV och streaming")'), /📷 1/); step("photo added to the TV section (other files refused)");
await openSection("TV och streaming");
await page.waitForSelector("#mediaEd .thumb img[src^=blob]");
await page.click(".back"); await page.waitForSelector(".sec-row");
await page.click('.sec-row:has-text("TV och streaming") >> [aria-label="Flytta upp"]');
await page.click('.sec-row:has-text("TV och streaming") >> [aria-label="Flytta upp"]');
await page.waitForTimeout(100);
const order = await page.locator(".sec-main b").allTextContents();
assert.equal(order[1], "TV och streaming"); step("TV text saved and moved up");

await page.click("text=Lägg till del");
await page.click('.kind-pick label[title="heating"]');
await page.fill("#sTitle", "Bastu");
await page.fill("#sBody", "Vedeldad. Tänd 1 timme innan.");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector(".sec-row");
assert.equal(await page.locator(".sec-row").count(), 13);
assert.equal(await page.locator(".sec-main b").last().textContent(), "Bastu"); step("own section added last");

await openSection("Tips i närheten");
await page.click('.cat-add button:has-text("Restauranger")');
const tip = page.locator(".place-ed[open]"), fill = (f, v) => tip.locator(`[data-f=${f}]`).fill(v);
await fill("note", "Prova **rödingen**.");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector("text=Ge varje tips ett namn");
await fill("name", "Sjökrogen"); await fill("booking", "javascript:alert(1)");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector("text=ser inte rätt ut");
await fill("booking", "sjokrogen.example/boka"); await fill("phone", "0247-123 45"); await fill("address", "Hamngatan 2, Leksand");
await fill("distance", "10 min promenad"); await fill("hours", "tis–sön 17–22"); await fill("web", "https://sjokrogen.example");
await page.click('.cat-add button:has-text("Badstränder")');
assert.equal(await tip.locator("[data-f=booking]").count(), 0, "no booking link for a beach");
await fill("name", "Långbryggan"); await fill("note", "Sandstrand med brygga. Långgrunt, bra för barn."); await fill("distance", "5 min med cykel"); await fill("address", "https://maps.app.goo.gl/abc");
await page.click('.cat-add button:has-text("Mataffärer")');
await fill("name", "Byns livs");
await page.click('.cat-add button:has-text("För barnen")');   // left empty: dropped when saving
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the tips editor fits the phone's width");
await page.waitForTimeout(3000); await page.locator(".place-ed summary").first().click(); await shot("02c-tips-editor");
await page.click("form[data-form=section] >> text=Spara");
await page.waitForSelector(".sec-row");
assert.match(await page.textContent('.sec-row:has-text("Tips i närheten")'), /3 tips/); step("tips added by category; missing name and bad link refused");

await page.click(".tabs >> text=Uppgifter");
await page.fill("#hHost", "Magnus");
await page.fill("#hPhone", "070-123 45 67");
await page.fill("#hWelcome", "Välkommen till stugan!");
await page.click("form[data-form=details] >> text=Spara");
await page.waitForSelector("text=Sparat"); step("details saved");
await page.click(".tabs >> text=Värdar");
await page.waitForSelector("#hostList .host-row");
assert.match(await page.textContent("#hostList"), /Ägare/);
await shot("03b-hosts");
await page.click("text=Bjud in medvärd");
await page.waitForSelector("text=kräver Neon"); step("hosts listed; co-host invites need Neon");

await page.click(".tabs >> text=Gäster");
const addStay = async (name, a, d) => {
  await page.click("text=Lägg till gästvistelse");
  await page.fill("#gName", name); await page.fill("#gArrive", a); await page.fill("#gDepart", d);
  await page.click("form[data-form=stay] >> text=Spara");
  await page.waitForSelector(`.stay:has-text("${name}")`, { state: "attached" });
};
await addStay("Anna", iso(5), iso(8));
await addStay("Erik", iso(-1), iso(2));
await addStay("Olle", iso(-6), iso(-2));
await page.click("text=Lägg till gästvistelse");
await page.fill("#gName", "Fel"); await page.fill("#gArrive", iso(3)); await page.fill("#gDepart", iso(1));
await page.click("form[data-form=stay] >> text=Spara");
await page.waitForSelector("text=Avresan måste");
await page.click(".back"); await page.waitForSelector(".stay");
assert.equal(await page.locator("#app > .list > .stay").count(), 2);
assert.match(await page.textContent(".past summary"), /Tidigare vistelser \(1\)/);
assert.match(await page.textContent('.stay:has-text("Erik")'), /Bor här nu/);
assert.match(await page.textContent('.stay:has-text("Anna")'), /Kommande · 3 nätter|Kommande/);
const code = s => page.textContent(`.stay:has-text("${s}") .code`);
const annaCode = (await code("Anna")).replace("-", ""), erikCode = (await code("Erik")).replace("-", "");
await page.click(".past summary");
const olleCode = (await code("Olle")).replace("-", "");
assert.match(annaCode, /^[A-HJKMNP-Z2-9]{10}$/); assert.notEqual(annaCode, erikCode); step("stays get guest codes; bad dates refused");
await shot("03-stays");

await page.click('.stay:has-text("Erik") >> text=Kopiera länk');
assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${base}#/g/${erikCode}`); step("guest link copied");

await page.click(".tabs >> text=Guide");
await page.click("text=Förhandsvisa");
await page.waitForSelector(".hero");
assert.match(await app(), /hemligt123/);
assert.doesNotMatch(await app(), /Värme och ventilation/, "empty parts hidden"); step("preview shows everything filled in");

await page.goto(base + "#/g/" + annaCode);
await page.waitForSelector(".hero");
assert.match(await page.textContent(".hero"), /Välkommen, Anna!/);
await page.waitForFunction(() => document.querySelector(".hero .art")?.naturalWidth > 0);
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the guide fits the phone's width"); step("house picture shown, no sideways scrolling");
assert.doesNotMatch(await app(), /hemligt123|4821/);
assert.match(await app(), /Stugnet/);
assert.match(await app(), /Portkoder och lösenord visas från/); step("future guest: secrets locked, other rows shown");
await shot("04-guest-locked");

await page.goto(base + "#/g/" + erikCode.toLowerCase());
await page.waitForSelector(".hero:has-text('Erik')");
assert.match(await app(), /hemligt123/);
assert.match(await app(), /4821/);
assert.ok(await page.locator('details.sec:has-text("Internet och wifi")').evaluate(d => d.open), "Wi-Fi open from the start");
await page.click('details.sec:has-text("TV och streaming") summary');
await page.waitForSelector('details.sec:has-text("TV och streaming") .media img[src^=blob]');
assert.match(await page.textContent(".hero ~ p, #app"), /åtkomst till/); step("guest sees the TV photo and how long access lasts");
await page.click('.kv:has-text("hemligt123") >> button.copy');
assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "hemligt123");
assert.equal(await page.locator(".prose ol li").count() >= 2, true);
assert.equal(await page.locator('a[href="tel:0701234567"]').count(), 1); step("current guest sees codes, can copy, call host");
await page.click('.chips button:has-text("Bastu")');
assert.ok(await page.locator('details.sec:has-text("Bastu")').evaluate(d => d.open)); step("contents chips open the section");
await shot("05-guest-open");
const tips = page.locator('details.sec:has-text("Tips i närheten")');
await tips.locator("summary").click();
assert.equal(await tips.locator('a:has-text("Boka bord")').getAttribute("href"), "https://sjokrogen.example/boka");
assert.equal(await tips.locator('a[href="tel:024712345"]').count(), 1);
assert.match(await tips.locator('.place:has-text("Sjökrogen") a:has-text("Karta")').getAttribute("href"), /google\.com\/maps.*Hamngatan/);
assert.equal(await tips.locator('.place:has-text("Långbryggan") a:has-text("Karta")').getAttribute("href"), "https://maps.app.goo.gl/abc");
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the tips fit the phone's width");
if (process.env.SHOTS) await tips.screenshot({ path: `${process.env.SHOTS}/06-tips.png` });
await tips.locator('.cat-filter button:has-text("Badstränder")').click();
assert.equal(await tips.locator(".place:visible").count(), 1);
await tips.locator('.cat-filter button:has-text("Alla")').click();
assert.equal(await tips.locator(".place:visible").count(), 3); step("guest sees tips by category, can book, call, open the map and filter");
assert.ok(await page.evaluate(c => !!localStorage.getItem("rmh-g-" + c), erikCode)); step("guide saved on the phone for offline use");

await page.goto(base + "#/g/" + olleCode);
await page.waitForSelector("text=gästinloggningen har upphört"); step("guest login ends after the stay");

await page.goto(base + "#/g/ABCDE");
await page.waitForSelector("text=Det är ingen gästkod");
await page.goto(base + "#/g/ABCDEFGHJK");
await page.waitForSelector("text=Ingen guide hittades"); step("bad and unknown codes explained");
await page.fill("#codeIn", erikCode.slice(0, 5) + "-" + erikCode.slice(5));
await page.click("form[data-form=code] button");
await page.waitForSelector(".hero:has-text('Erik')"); step("code typed with a dash opens the guide");

await page.click("#langEn");
await page.waitForSelector("text=Welcome, Erik!"); step("switch to English");

await page.goto(base);
await page.waitForSelector(".card-link");
await page.click(".card-link");
await page.click(".tabs >> text=Guests");
await page.click('.stay:has-text("Anna") >> text=Edit');
await page.click("text=Delete stay");
await page.waitForSelector("text=Tap again to delete");
await page.click("text=Tap again to delete");
await page.waitForSelector(".stay");
assert.equal(await page.locator("#app > .list > .stay").count(), 1);
await page.goto(base + "#/g/" + annaCode);
await page.waitForSelector("text=No guide was found"); step("deleted stay's link stops working");

assert.deepEqual(errors, []); step("no script errors");
await browser.close(); server.close();
console.log("ALL BROWSER TESTS PASSED");
