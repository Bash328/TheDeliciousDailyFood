// Run with: npm test
// Uses Node's built-in SQLite behind a tiny stand-in for D1's API, so the real
// schema.sql and the real queries run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import worker from "./worker.js";

const ORIGIN = "https://site.test";

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
  });
  return {
    prepare: (sql) => stmt(sql),
    batch: async (list) => { for (const s of list) await s.run(); },
  };
}

// Each test gets its own database and a stand-in for Google's token endpoint,
// which answers with an id_token for whatever `google.claims` holds.
function setup() {
  const env = {
    DB: fakeD1(),
    ALLOWED_ORIGIN: ORIGIN,
    SITE_URL: ORIGIN,
    GOOGLE_CLIENT_ID: "cid.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "secret",
  };
  const google = { claims: null, requests: [], status: 200 };
  globalThis.fetch = async (url, init) => {
    google.requests.push({ url: String(url), body: new URLSearchParams(init.body) });
    const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const idToken = `${part({ alg: "RS256" })}.${part(google.claims)}.sig`;
    return new Response(JSON.stringify({ id_token: idToken }), { status: google.status });
  };
  const call = (method, path, { body, cookie, origin = ORIGIN } = {}) =>
    worker.fetch(
      new Request("https://api.test" + path, {
        method,
        headers: {
          ...(origin ? { Origin: origin } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env
    );
  const claimsFor = (email) => ({
    iss: "https://accounts.google.com",
    aud: env.GOOGLE_CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    email,
    email_verified: true,
  });
  // Start at /auth/google, "come back" from Google with its state, end with a session.
  async function signIn(email = "cook@example.com", { claims, state } = {}) {
    const start = await call("GET", "/auth/google");
    const to = new URL(start.headers.get("Location"));
    const oauth = start.headers.get("Set-Cookie").split(";")[0];
    google.claims = claims || claimsFor(email);
    const res = await call("GET", `/auth/google/callback?code=abc&state=${state ?? to.searchParams.get("state")}`, { cookie: oauth });
    const session = res.headers.getSetCookie().find((c) => c.startsWith("dd_session=") && !c.startsWith("dd_session=;"));
    return { start, to, res, cookie: session && session.split(";")[0], result: res.headers.get("Location").split("#")[1] };
  }
  return { env, google, call, signIn, claimsFor };
}

test("signing in with Google starts a session and lands on the account page", async () => {
  const { call, signIn, google } = setup();
  const { to, res, cookie, result } = await signIn("Cook@Example.com");
  assert.equal(to.origin + to.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(to.searchParams.get("redirect_uri"), "https://api.test/auth/google/callback");
  assert.equal(to.searchParams.get("code_challenge_method"), "S256");
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), ORIGIN + "/account/#signed-in");
  assert.equal(result, "signed-in");
  assert.match(res.headers.getSetCookie().join(" | "), /dd_session=.*HttpOnly.*Secure/);
  assert.equal((await (await call("GET", "/me", { cookie })).json()).email, "cook@example.com");

  // The code was traded with our secret and the PKCE verifier matching the challenge.
  const sent = google.requests.at(-1).body;
  assert.equal(sent.get("client_secret"), "secret");
  const challenge = createHash("sha256").update(sent.get("code_verifier")).digest("base64url");
  assert.equal(challenge, to.searchParams.get("code_challenge"));
});

test("signing in again with the same Google email is the same account", async () => {
  const { call, signIn, env } = setup();
  const a = await signIn("cook@example.com");
  await call("PUT", "/saved/banana-bread", { cookie: a.cookie });
  const b = await signIn("cook@example.com");
  assert.deepEqual((await (await call("GET", "/saved", { cookie: b.cookie })).json()).slugs, ["banana-bread"]);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first()).n, 1);
});

test("a callback with the wrong state, or no sign-in started, is refused", async () => {
  const { call, signIn, env } = setup();
  const forged = await signIn("victim@example.com", { state: "attacker" });
  assert.equal(forged.result, "error=expired");
  assert.equal(forged.cookie, undefined);
  const noCookie = await call("GET", "/auth/google/callback?code=abc&state=x");
  assert.equal(noCookie.headers.get("Location"), ORIGIN + "/account/#error=expired");
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first()).n, 0);
});

test("a token for another app, from another issuer, expired, or with an unverified email is refused", async () => {
  const { signIn, claimsFor, env } = setup();
  const bad = [
    { ...claimsFor("a@example.com"), aud: "someone-else" },
    { ...claimsFor("a@example.com"), iss: "https://evil.test" },
    { ...claimsFor("a@example.com"), exp: 1 },
    { ...claimsFor("a@example.com"), email_verified: false },
    { ...claimsFor("not-an-email") },
  ];
  for (const claims of bad) {
    const r = await signIn("a@example.com", { claims });
    assert.equal(r.result, "error=failed", JSON.stringify(claims));
    assert.equal(r.cookie, undefined);
  }
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first()).n, 0);
});

test("backing out at Google, Google refusing the code, or no Google setup goes back with a message", async () => {
  const { call, signIn, google, env } = setup();
  const start = await call("GET", "/auth/google");
  const oauth = start.headers.get("Set-Cookie").split(";")[0];
  const cancelled = await call("GET", "/auth/google/callback?error=access_denied", { cookie: oauth });
  assert.equal(cancelled.headers.get("Location"), ORIGIN + "/account/#error=cancelled");

  google.status = 400;
  assert.equal((await signIn()).result, "error=failed");

  env.GOOGLE_CLIENT_SECRET = "";
  const off = await call("GET", "/auth/google");
  assert.equal(off.headers.get("Location"), ORIGIN + "/account/#error=unavailable");
});

test("signed-out requests are refused", async () => {
  const { call } = setup();
  assert.equal((await call("GET", "/me")).status, 401);
  assert.equal((await call("GET", "/saved")).status, 401);
  assert.equal((await call("GET", "/grocery")).status, 401);
});

test("changing data from another site's page is refused", async () => {
  const { call, signIn } = setup();
  const { cookie } = await signIn();
  assert.equal((await call("PUT", "/saved/banana-bread", { cookie, origin: "https://evil.test" })).status, 403);
  assert.equal((await call("PUT", "/saved/banana-bread", { cookie, origin: null })).status, 403);
});

test("saving and un-saving recipes, and refusing junk slugs", async () => {
  const { call, signIn } = setup();
  const { cookie } = await signIn();
  await call("PUT", "/saved/banana-bread", { cookie });
  await call("PUT", "/saved/banana-bread", { cookie }); // twice is fine
  await call("PUT", "/saved/tuscan-chicken", { cookie });
  assert.deepEqual((await (await call("GET", "/saved", { cookie })).json()).slugs.sort(), ["banana-bread", "tuscan-chicken"]);
  await call("DELETE", "/saved/banana-bread", { cookie });
  assert.deepEqual((await (await call("GET", "/saved", { cookie })).json()).slugs, ["tuscan-chicken"]);
  assert.equal((await call("PUT", "/saved/..%2Fetc", { cookie })).status, 400);
  assert.equal((await call("PUT", "/saved/%E0%A4%A", { cookie })).status, 400);
});

test("each person sees only their own saved recipes and list", async () => {
  const { call, signIn } = setup();
  const a = await signIn("a@example.com");
  const b = await signIn("b@example.com");
  await call("PUT", "/saved/banana-bread", { cookie: a.cookie });
  await call("PUT", "/grocery", { cookie: a.cookie, body: { items: [{ text: "milk", checked: false }] } });
  assert.deepEqual((await (await call("GET", "/saved", { cookie: b.cookie })).json()).slugs, []);
  assert.equal((await (await call("GET", "/grocery", { cookie: b.cookie })).json()).items, null);
});

test("the grocery list round-trips and only keeps known fields", async () => {
  const { call, signIn } = setup();
  const { cookie } = await signIn();
  const put = await call("PUT", "/grocery", {
    cookie,
    body: { items: [{ text: "  milk ", checked: true, evil: "x" }, { text: "eggs" }] },
  });
  assert.equal(put.status, 200);
  assert.deepEqual((await (await call("GET", "/grocery", { cookie })).json()).items, [
    { text: "milk", checked: true },
    { text: "eggs", checked: false },
  ]);
  assert.equal((await call("PUT", "/grocery", { cookie, body: { items: [{ text: "" }] } })).status, 400);
  assert.equal((await call("PUT", "/grocery", { cookie, body: { items: "no" } })).status, 400);
});

test("deleting the account removes everything and ends the session", async () => {
  const { call, signIn, env } = setup();
  const { cookie } = await signIn();
  await call("PUT", "/saved/banana-bread", { cookie });
  await call("PUT", "/grocery", { cookie, body: { items: [{ text: "milk" }] } });
  assert.equal((await call("DELETE", "/me", { cookie })).status, 200);
  for (const table of ["users", "sessions", "saved", "grocery"]) {
    assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n, 0, table);
  }
  assert.equal((await call("GET", "/me", { cookie })).status, 401);
});

test("signing out ends the session", async () => {
  const { call, signIn } = setup();
  const { cookie } = await signIn();
  await call("POST", "/auth/logout", { cookie });
  assert.equal((await call("GET", "/me", { cookie })).status, 401);
});
