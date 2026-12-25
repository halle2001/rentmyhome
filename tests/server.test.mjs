// Server functions (server/core.js) with stand-ins for the database, storage and login check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeOfPath, guestGuide, hostMedia, hostId, storage } from "../server/core.js";
import { AwsClient } from "aws4fetch";
import worker from "../server/worker.js";

const H = "11111111-1111-4111-8111-111111111111", S = "22222222-2222-4222-8222-222222222222", F = "33333333-3333-4333-8333-333333333333";
const P = `${H}/${S}/${F}.jpg`;
const store = () => {
  const s = { puts: [], removed: [], async link(k) { return "https://files.example/" + k + "?sig"; }, async put(k, b, t) { s.puts.push([k, b.byteLength, t]); }, async remove(k) { s.removed.push(k); } };
  return s;
};
const verify = async t => { if (t === "good") return { sub: "user-a", role: "authenticated" }; if (t === "anon") return { role: "anonymous" }; throw new Error("bad"); };
const req = (url, init = {}) => new Request("https://app.example" + url, init);

test("media paths", () => {
  assert.equal(homeOfPath(P), H);
  for (const bad of [`${H}/${S}/x.jpg`, `../${S}/${F}.jpg`, `${H}/${S}/${F}.exe`, `${H}/${F}.jpg`, `${H}/${S}/${F}.jpg/x`, ""]) assert.equal(homeOfPath(bad), null, bad);
});

test("guest guide: links for media, 404 for unknown codes, nothing extra for expired", async () => {
  const guide = { home: { name: "Stugan" }, sections: [{ title: "TV", media: [{ path: P, type: "image" }, { path: "../evil", type: "image" }] }] };
  let sent;
  const query = async (q, p) => { sent = p; return [{ g: p[0] === "ABCDE12345" ? structuredClone(guide) : p[0] === "OLDOL12345" ? { expired: true, home: { name: "S" } } : null }]; };
  let r = await guestGuide(req("/api/guide?code=ABCDE12345"), { query, store: store() });
  assert.equal(r.status, 200);
  const g = await r.json();
  assert.deepEqual(g.sections[0].media, [{ type: "image", url: "https://files.example/" + P + "?sig" }, { type: "image" }], "links made, paths not passed on, bad paths ignored");
  assert.equal(r.headers.get("cache-control"), "no-store");
  r = await guestGuide(req("/api/guide?code=NOPEN12345"), { query, store: store() }); assert.equal(r.status, 404);
  r = await guestGuide(req("/api/guide?code=x';drop"), { query, store: store() }); assert.equal(r.status, 400);
  r = await guestGuide(req("/api/guide?code=OLDOL12345"), { query, store: store() }); assert.deepEqual(await r.json(), { expired: true, home: { name: "S" } });
  assert.deepEqual(sent, ["OLDOL12345"], "code passed as a parameter");
});

test("host login check", async () => {
  assert.equal(await hostId(req("/", { headers: { authorization: "Bearer good" } }), verify), "user-a");
  assert.equal(await hostId(req("/", { headers: { authorization: "Bearer anon" } }), verify), null);
  assert.equal(await hostId(req("/", { headers: { authorization: "Bearer bad" } }), verify), null);
  assert.equal(await hostId(req("/"), verify), null);
});

test("host media: upload, links and delete only for own homes", async () => {
  const st = store();
  const query = async (q, p) => q.includes("from public.sections") ? (p[0] === S && p[1] === H && p[2] === "user-a" ? [{ "?column?": 1 }] : [])
    : [{ n: p[1].every(h => h === H) ? p[1].length : 0 }];
  const d = { query, store: st, verify, newId: () => F };
  const auth = { authorization: "Bearer good" };
  let r = await hostMedia(req(`/api/media/upload?home=${H}&section=${S}`, { method: "POST", headers: { ...auth, "content-type": "image/jpeg" }, body: new Uint8Array(10) }), "upload", d);
  assert.deepEqual(await r.json(), { path: P, type: "image" });
  assert.deepEqual(st.puts, [[P, 10, "image/jpeg"]]);
  r = await hostMedia(req(`/api/media/upload?home=${H}&section=${S}`, { method: "POST", headers: { ...auth, "content-type": "text/html" }, body: "x" }), "upload", d);
  assert.equal(r.status, 400, "only photos and videos");
  const other = "44444444-4444-4444-8444-444444444444";
  r = await hostMedia(req(`/api/media/upload?home=${other}&section=${S}`, { method: "POST", headers: { ...auth, "content-type": "image/png" }, body: "x" }), "upload", d);
  assert.equal(r.status, 403, "not a host of that home");
  r = await hostMedia(req(`/api/media/upload?home=${H}&section=${S}`, { method: "POST", headers: { "content-type": "image/png" }, body: "x" }), "upload", d);
  assert.equal(r.status, 401, "needs login");
  r = await hostMedia(req("/api/media/links", { method: "POST", headers: auth, body: JSON.stringify({ paths: [P] }) }), "links", d);
  assert.deepEqual((await r.json()).links, { [P]: "https://files.example/" + P + "?sig" });
  r = await hostMedia(req("/api/media/links", { method: "POST", headers: auth, body: JSON.stringify({ paths: [`${other}/${S}/${F}.jpg`] }) }), "links", d);
  assert.equal(r.status, 403);
  r = await hostMedia(req("/api/media/delete", { method: "POST", headers: auth, body: JSON.stringify({ paths: ["../x"] }) }), "delete", d);
  assert.equal(r.status, 400);
  r = await hostMedia(req("/api/media/delete", { method: "POST", headers: auth, body: JSON.stringify({ paths: [P] }) }), "delete", d);
  assert.deepEqual(st.removed, [P]);
});

test("storage links are signed, path-style, and expire", async () => {
  const aws = new AwsClient({ accessKeyId: "AK", secretAccessKey: "SK", service: "s3", region: "eu-central-1" });
  const s = storage({ S3_ENDPOINT: "https://br-x.storage.example.neon.tech/", S3_BUCKET: "media" }, aws);
  const u = new URL(await s.link(P, 600));
  assert.equal(u.origin + u.pathname, `https://br-x.storage.example.neon.tech/media/${P}`);
  assert.equal(u.searchParams.get("X-Amz-Expires"), "600");
  assert.match(u.searchParams.get("X-Amz-Credential"), /^AK\/\d{8}\/eu-central-1\/s3\/aws4_request$/);
  assert.ok(u.searchParams.get("X-Amz-Signature"));
});

test("sign-in: reopening the app still gives the host a JWT for the Data API", async () => {
  // Neon Auth sends the JWT only in the set-auth-jwt header; the session in the body has a token the Data API refuses.
  const now = new Date().toISOString(), later = new Date(Date.now() + 864e5).toISOString();
  const session = { session: { id: "s", token: "opaque", userId: "u", expiresAt: later, createdAt: now, updatedAt: now },
    user: { id: "u", email: "a@example.com", name: "A", emailVerified: true, createdAt: now, updatedAt: now } };
  const env = { NEON_AUTH_URL: "https://ep.neonauth.example/neondb/auth", NEON_AUTH_COOKIE_SECRET: "x".repeat(32) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json(session, { headers: { "set-auth-jwt": "a.b.c" } });
  try {
    const cookie = "__Secure-neon-auth.session_token=opaque.sig";
    const r = await worker.fetch(req("/api/auth/get-session", { headers: { cookie } }), env);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("set-auth-jwt"), "a.b.c");
    assert.equal((await r.json()).user.id, "u");
  } finally { globalThis.fetch = realFetch; }
});
