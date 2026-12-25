import { test } from "node:test";
import assert from "node:assert/strict";
import { newGuestCode, normalizeCode, formatCode, isUnlocked, unlockFrom, stayStatus, buildGuide, formatBody, nights, addDays, todayIn, CODE_ALPHABET } from "../src/guide.js";
import { starterSections, TEMPLATES, KINDS } from "../src/templates.js";

test("guest codes", () => {
  for (let i = 0; i < 200; i++) { const c = newGuestCode(); assert.match(c, /^[A-HJKMNP-Z2-9]{10}$/); }
  assert.equal(newGuestCode(n => new Uint8Array(n)), "A".repeat(10));
  assert.equal(CODE_ALPHABET.length, 31);
  assert.equal(normalizeCode(" abcde-fghjk "), "ABCDEFGHJK");
  assert.equal(normalizeCode("https://x.dev/#/g/ABCDEFGHJK"), "ABCDEFGHJK");
  assert.equal(normalizeCode("https://x.dev/?g=abcde-fghjk"), "ABCDEFGHJK");
  assert.equal(normalizeCode("ABCDEFGHJ0"), "", "0 is not in the alphabet");
  assert.equal(normalizeCode("ABCD"), "");
  assert.equal(formatCode("ABCDEFGHJK"), "ABCDE-FGHJK");
});

test("dates", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(nights("2026-12-20", "2026-12-27"), 7);
  assert.equal(todayIn("Europe/Stockholm", new Date("2026-12-19T23:30:00Z")), "2026-12-20");
  assert.equal(todayIn("Not/AZone", new Date("2026-12-19T10:00:00Z")), "2026-12-19");
});

test("codes unlock from N days before arrival to departure", () => {
  const st = { arrive: "2026-12-20", depart: "2026-12-27" };
  assert.equal(unlockFrom(st, 1), "2026-12-19");
  assert.equal(isUnlocked(st, "2026-12-18", 1), false);
  assert.equal(isUnlocked(st, "2026-12-19", 1), true);
  assert.equal(isUnlocked(st, "2026-12-27", 1), true);
  assert.equal(isUnlocked(st, "2026-12-28", 1), false);
  assert.equal(isUnlocked(st, "2026-12-19", 0), false);
  assert.equal(stayStatus(st, "2026-12-19"), "upcoming");
  assert.equal(stayStatus(st, "2026-12-27"), "current");
  assert.equal(stayStatus(st, "2026-12-28"), "past");
});

test("guide leaves out empty parts and locks secrets", () => {
  const home = { name: "Stugan", unlock_days: 1, host_phone: "070", secret_field: "x" };
  const sections = [
    { id: "b", kind: "entry", title: "Keys", body: "", position: 1, items: [{ label: "Box", value: "By the door" }, { label: "Code", value: "4821", secret: true }, { label: "Empty", value: " ", secret: true }] },
    { id: "a", kind: "tv", title: "TV", body: "1. On", position: 0, items: [] },
    { id: "c", kind: "laundry", title: "Laundry", body: " ", position: 2, items: [{ label: "x", value: "" }] }
  ];
  const stay = { guest_name: "Anna", arrive: "2026-12-20", depart: "2026-12-27", code: "SECRET" };
  const locked = buildGuide(home, sections, stay, "2026-12-01");
  assert.deepEqual(locked.sections.map(s => s.id), ["a", "b"]);
  assert.deepEqual(locked.sections[1].items, [{ label: "Box", value: "By the door", secret: false }, { label: "Code", secret: true, locked: true }]);
  assert.equal(locked.unlocked, false);
  assert.equal(locked.unlock_from, "2026-12-19");
  assert.equal(locked.home.secret_field, undefined, "only guest fields are passed on");
  assert.equal(locked.stay.code, undefined, "the code itself is not in the guide");
  const open = buildGuide(home, sections, stay, "2026-12-20");
  assert.equal(open.sections[1].items[1].value, "4821");
  const preview = buildGuide(home, sections, null, "");
  assert.equal(preview.unlocked, true); assert.equal(preview.stay, null);
});

test("text formatting is escaped and readable", () => {
  assert.equal(formatBody("Hello\nworld\n\nNext"), "<p>Hello<br>world</p><p>Next</p>");
  assert.equal(formatBody("- a\n- b"), "<ul><li>a</li><li>b</li></ul>");
  assert.equal(formatBody("1. a\n2) b\nafter"), "<ol><li>a</li><li>b</li></ol><p>after</p>");
  assert.equal(formatBody("<script>x</script> **hi**"), "<p>&lt;script&gt;x&lt;/script&gt; <b>hi</b></p>");
  assert.equal(formatBody("see https://svtplay.se."), '<p>see <a href="https://svtplay.se" target="_blank" rel="noopener">https://svtplay.se</a>.</p>');
  assert.equal(formatBody('x" onmouseover="y https://a.b/"q'), "<p>x&quot; onmouseover=&quot;y <a href=\"https://a.b/&quot;q\" target=\"_blank\" rel=\"noopener\">https://a.b/&quot;q</a></p>");
  assert.equal(formatBody(""), "");
});

test("starter guide", () => {
  for (const l of ["sv", "en"]) {
    const s = starterSections(l);
    assert.equal(s.length, 12);
    assert.deepEqual(s.map(x => x.position), [...s.keys()]);
    s.forEach(x => assert.ok(KINDS.includes(x.kind), x.kind));
    assert.ok(s.find(x => x.kind === "entry").items.some(i => i.secret));
    assert.ok(s.find(x => x.kind === "wifi").items.some(i => i.secret));
  }
  assert.deepEqual(TEMPLATES.sv.map(x => x.kind), TEMPLATES.en.map(x => x.kind));
  starterSections("sv")[0].items.push({}); assert.equal(starterSections("sv")[0].items.length, 1, "templates are copied");
});

test("guest access ends the day after departure; media passes through", async () => {
  const { accessUntil } = await import("../src/guide.js");
  const home = { name: "Stugan", unlock_days: 1 };
  const stay = { guest_name: "A", arrive: "2026-12-20", depart: "2026-12-27" };
  const sections = [{ id: "m", kind: "tv", title: "TV", body: "", items: [], media: [{ path: "h/s/1.jpg", type: "image", extra: 1 }], position: 0 }];
  assert.equal(accessUntil(stay), "2026-12-28");
  assert.deepEqual(buildGuide(home, sections, stay, "2026-12-29"), { expired: true, home: { name: "Stugan" } });
  const g = buildGuide(home, sections, stay, "2026-12-28");
  assert.equal(g.access_until, "2026-12-28");
  assert.deepEqual(g.sections[0].media, [{ path: "h/s/1.jpg", type: "image" }], "a section with only a photo is shown");
});

test("recommended places: cleaned, grouped, safe links", async () => {
  const { cleanPlaces, groupPlaces, webUrl, placeMapUrl, PLACE_CATS } = await import("../src/places.js");
  const { T } = await import("../src/i18n.js");
  const places = [{ cat: "beach", name: " Badet ", note: "", secret_field: "x" }, { cat: "restaurant", name: "Krogen", booking: "https://krogen.se/boka" }, { cat: "restaurant", name: " " }, { cat: "nope", name: "Annat" }];
  const sections = [{ id: "l", kind: "local", title: "Tips", body: "", items: [], position: 0, places }, { id: "e", kind: "local", title: "Tomt", places: [{ cat: "beach", name: "" }], position: 1 }];
  const g = buildGuide({ name: "Stugan" }, sections, null, "");
  assert.equal(g.sections.length, 1, "a section with only a place is shown, one with a nameless place is not");
  assert.deepEqual(g.sections[0].places, [{ cat: "beach", name: "Badet" }, { cat: "restaurant", name: "Krogen", booking: "https://krogen.se/boka" }, { cat: "other", name: "Annat" }]);
  assert.deepEqual(groupPlaces(cleanPlaces(places)).map(x => x.cat), ["restaurant", "beach", "other"]);
  assert.equal(webUrl("krogen.se/boka"), "https://krogen.se/boka");
  for (const bad of ["javascript:alert(1)", "javascript://a.b/%0aalert(1)", "data:text/html,x", "ring oss", "krogen", ""]) assert.equal(webUrl(bad), "", bad);
  assert.equal(placeMapUrl({ name: "Badet" }), "");
  assert.equal(placeMapUrl({ name: "Badet", address: "https://maps.app.goo.gl/x" }), "https://maps.app.goo.gl/x");
  assert.match(placeMapUrl({ name: "A & B", address: "Storgatan 1" }), /query=A%20%26%20B%2C%20Storgatan%201$/);
  for (const c of Object.keys(PLACE_CATS)) for (const l of ["sv", "en"]) assert.ok(T[l]["cat_" + c] && T[l]["note_" + c], c);
});
