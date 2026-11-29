// Accounts API for the public site: sign in with Google, saved recipes, and a
// grocery list that follows you between devices.
//
// Deploy as its own Cloudflare Worker on api.thedeliciousdaily.com, with a D1
// database (schema.sql). Full walkthrough: ../docs/ACCOUNTS-SETUP.md
//
//   GET    /auth/google            sends the browser to Google's sign-in
//   GET    /auth/google/callback   Google sends it back here; we start a session
//                                  and return to the site's /saved/ page
//   POST   /auth/logout
//   GET    /me             DELETE /me   (deletes the account and its data)
//   GET    /saved          PUT|DELETE /saved/:slug
//   GET    /grocery        PUT /grocery  { items: [{ text, checked }] }
//
// Google sign-in is the standard "authorization code" flow with PKCE: a random
// state (stops someone else's sign-in being forced on you) and a code verifier
// ride in a short-lived cookie, and the code Google returns is traded for the
// person's email directly with Google, using our client secret.

const SESSION_COOKIE = "dd_session";
const OAUTH_COOKIE = "dd_oauth";
const SESSION_TTL = 30 * 24 * 3600;
const OAUTH_TTL = 10 * 60; // seconds to finish signing in at Google
const LIMITS = { saved: 500, groceryItems: 300, groceryText: 200, bodyBytes: 64 * 1024 };
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG = /^[A-Za-z0-9_-]{1,100}$/;

const now = () => Math.floor(Date.now() / 1000);

function cors(env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(env, data, status, extra) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...cors(env),
      ...extra,
    },
  });
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function randomToken() {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

function cookie(value, maxAge) {
  return `${SESSION_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

// Lax, so it comes back on Google's top-level redirect to the callback.
function oauthCookie(value, maxAge) {
  return `${OAUTH_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/auth/google; Max-Age=${maxAge}`;
}

function readCookie(request, name = SESSION_COOKIE) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

// Sign-in always ends on the site's Saved page (where the account lives); the
// #fragment says how it went.
const backToSite = (env, result, cookies) => redirect(`${env.SITE_URL}/saved/#${result}`, cookies);

// Errors are thrown as ready-made Responses and caught once, in fetch().
async function readJson(request, env) {
  const text = await request.text();
  if (text.length > LIMITS.bodyBytes) throw json(env, { error: "too large" }, 413);
  try {
    const body = JSON.parse(text || "{}");
    if (body && typeof body === "object") return body;
  } catch {
    /* falls through */
  }
  throw json(env, { error: "invalid JSON" }, 400);
}

async function currentUser(request, env) {
  const token = readCookie(request);
  const user = token
    ? await env.DB.prepare(
        "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires_at > ?"
      )
        .bind(await sha256(token), now())
        .first()
    : null;
  if (!user) throw json(env, { error: "not signed in" }, 401);
  return user;
}

async function startGoogle(request, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return backToSite(env, "error=unavailable");
  const state = randomToken();
  const verifier = randomToken();
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const url = new URL(GOOGLE_AUTH);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: new URL("/auth/google/callback", request.url).href,
    response_type: "code",
    scope: "openid email",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return redirect(url.href, [oauthCookie(`${state}.${verifier}`, OAUTH_TTL)]);
}

// The id_token's middle part, as JSON (or null).
function tokenClaims(idToken) {
  try {
    const part = String(idToken).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return null;
  }
}

async function googleCallback(request, env) {
  const params = new URL(request.url).searchParams;
  const [state, verifier] = (readCookie(request, OAUTH_COOKIE) || "").split(".");
  const done = (result, cookies = []) => backToSite(env, result, [...cookies, oauthCookie("", 0)]);

  if (params.get("error")) return done("error=cancelled"); // they backed out at Google
  if (!state || !verifier || params.get("state") !== state || !params.get("code")) return done("error=expired");

  const res = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.get("code"),
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: new URL("/auth/google/callback", request.url).href,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!res.ok) {
    console.error("google token exchange failed:", res.status, await res.text());
    return done("error=failed");
  }
  // This came straight from Google over HTTPS in exchange for our secret, so the
  // signature needn't be re-checked (OpenID Connect Core 3.1.3.7); the fields do.
  const claims = tokenClaims((await res.json()).id_token);
  const email = String((claims && claims.email) || "").toLowerCase();
  if (
    !claims ||
    claims.aud !== env.GOOGLE_CLIENT_ID ||
    !GOOGLE_ISSUERS.includes(claims.iss) ||
    !(claims.exp > now()) ||
    !(claims.email_verified === true || claims.email_verified === "true") ||
    email.length > 254 ||
    !EMAIL.test(email)
  ) {
    return done("error=failed");
  }

  await env.DB.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING")
    .bind(crypto.randomUUID(), email, now())
    .run();
  const user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  const session = randomToken();
  await env.DB.prepare("INSERT INTO sessions (hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(session), user.id, now() + SESSION_TTL)
    .run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()).run(); // housekeeping
  return done("signed-in", [cookie(session, SESSION_TTL)]);
}

async function logout(request, env) {
  const token = readCookie(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE hash = ?").bind(await sha256(token)).run();
  return json(env, { ok: true }, 200, { "Set-Cookie": cookie("", 0) });
}

async function deleteAccount(request, env) {
  const user = await currentUser(request, env);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM saved WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM grocery WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  return json(env, { ok: true }, 200, { "Set-Cookie": cookie("", 0) });
}

async function savedRoutes(request, env, slug) {
  const user = await currentUser(request, env);
  if (request.method === "GET" && !slug) {
    const { results } = await env.DB.prepare("SELECT slug FROM saved WHERE user_id = ? ORDER BY created_at DESC")
      .bind(user.id)
      .all();
    return json(env, { slugs: results.map((r) => r.slug) });
  }
  if (!slug || !SLUG.test(slug)) throw json(env, { error: "invalid recipe" }, 400);

  if (request.method === "PUT") {
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM saved WHERE user_id = ?").bind(user.id).first();
    if (n >= LIMITS.saved) throw json(env, { error: "limit", message: "You've saved the maximum number of recipes." }, 400);
    await env.DB.prepare("INSERT OR IGNORE INTO saved (user_id, slug, created_at) VALUES (?, ?, ?)")
      .bind(user.id, slug, now())
      .run();
  } else if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM saved WHERE user_id = ? AND slug = ?").bind(user.id, slug).run();
  } else {
    throw json(env, { error: "method not allowed" }, 405);
  }
  return json(env, { ok: true });
}

async function groceryRoutes(request, env) {
  const user = await currentUser(request, env);
  if (request.method === "GET") {
    const row = await env.DB.prepare("SELECT data FROM grocery WHERE user_id = ?").bind(user.id).first();
    return json(env, { items: row ? JSON.parse(row.data) : null });
  }
  if (request.method !== "PUT") throw json(env, { error: "method not allowed" }, 405);

  const { items } = await readJson(request, env);
  if (!Array.isArray(items) || items.length > LIMITS.groceryItems) {
    throw json(env, { error: "invalid list" }, 400);
  }
  // Rebuilt from known fields only, so nothing else a client sends is stored.
  const clean = [];
  for (const item of items) {
    const text = item && typeof item.text === "string" ? item.text.trim() : "";
    if (!text || text.length > LIMITS.groceryText) throw json(env, { error: "invalid list" }, 400);
    clean.push({ text, checked: item.checked === true });
  }
  await env.DB.prepare(
    "INSERT INTO grocery (user_id, data, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"
  )
    .bind(user.id, JSON.stringify(clean), now())
    .run();
  return json(env, { ok: true });
}

async function route(request, env) {
  const { pathname } = new URL(request.url);
  const method = request.method;

  if (method === "GET" && pathname === "/auth/google") return startGoogle(request, env);
  if (method === "GET" && pathname === "/auth/google/callback") {
    try {
      return await googleCallback(request, env);
    } catch (err) {
      console.error("google sign-in error:", err && err.stack ? err.stack : String(err));
      return backToSite(env, "error=failed", [oauthCookie("", 0)]);
    }
  }
  if (method === "POST" && pathname === "/auth/logout") return logout(request, env);
  if (pathname === "/me") {
    if (method === "GET") return json(env, { email: (await currentUser(request, env)).email });
    if (method === "DELETE") return deleteAccount(request, env);
  }
  if (pathname === "/saved" && method === "GET") return savedRoutes(request, env, null);
  if (pathname.startsWith("/saved/")) {
    let slug = "";
    try {
      slug = decodeURIComponent(pathname.slice("/saved/".length));
    } catch {
      /* stays empty, refused as an invalid recipe */
    }
    return savedRoutes(request, env, slug);
  }
  if (pathname === "/grocery") return groceryRoutes(request, env);
  return json(env, { error: "not found" }, 404);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
    // CORS only stops other sites *reading* answers. This stops them *acting*:
    // anything that changes data must say it comes from our own pages.
    if (request.method !== "GET" && request.headers.get("Origin") !== env.ALLOWED_ORIGIN) {
      return json(env, { error: "origin not allowed" }, 403);
    }
    try {
      return await route(request, env);
    } catch (err) {
      if (err instanceof Response) return err;
      console.error("api error:", err && err.stack ? err.stack : String(err));
      return json(env, { error: "internal error" }, 500);
    }
  },
};
