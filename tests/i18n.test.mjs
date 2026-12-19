import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { T } from "../src/i18n.js";

test("Swedish and English have the same texts", () => {
  const en = Object.keys(T.en).sort(), sv = Object.keys(T.sv).sort();
  assert.deepEqual(sv.filter(k => !en.includes(k)), []);
  assert.deepEqual(en.filter(k => !sv.includes(k)), []);
  for (const k of en) assert.equal(typeof T.sv[k], typeof T.en[k], k);
});

test("every text the code asks for exists", async () => {
  const dir = new URL("../src/", import.meta.url), used = new Set();
  for (const f of await readdir(dir)) {
    const src = await readFile(new URL(f, dir), "utf8");
    for (const m of src.matchAll(/\bt\("([A-Za-z_]+)"[,)]/g)) used.add(m[1]);
  }
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  for (const m of html.matchAll(/data-i18n(?:-aria)?="([A-Za-z_]+)"/g)) used.add(m[1]);
  // keys built from parts in ui.js
  ["tab_guide", "tab_stays", "tab_details", "st_upcoming", "st_current", "st_past"].forEach(k => used.add(k));
  const missing = [...used].filter(k => !(k in T.en));
  assert.deepEqual(missing, []);
});
