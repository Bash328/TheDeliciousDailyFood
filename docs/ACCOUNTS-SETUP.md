# Reader accounts — setup

What it gives readers: **Continue with Google** in the *Sync across devices* card on the
[Saved page](/saved/) (there is no separate Account tab; `/account/` forwards there),
and their saved recipes and grocery list following them between devices.
Without an account, saving still works, on that one device (`saved.js`).
Nothing account-related shows on the site until the last step below.

Pieces:

| Piece | Where | What it does |
|---|---|---|
| `api-worker/` | Cloudflare Worker at `api.thedeliciousdaily.com` + D1 database `delicious-daily` | Google sign-in, sessions, saved recipes, grocery list |
| `app.js`, `saved.njk` | the public site | The account card on /saved/, syncing saves and the grocery list |
| Google Cloud | console.cloud.google.com (free) | The "Sign in with Google" client |

Why a subdomain: the site and the API must share a registrable domain so the
sign-in cookie counts as "same-site". A `*.workers.dev` address won't work.

## Already done

- The D1 database `delicious-daily` exists and its tables are created
  (`schema.sql`); its id is in `api-worker/wrangler.toml`.
- The worker is deployed: `https://api.thedeliciousdaily.com/me` answers
  `{"error":"not signed in"}`.

## Google setup (you do this; needs your Google account)

1. Go to **console.cloud.google.com**, create a project (e.g. "The Delicious
   Daily").
2. **APIs & Services → OAuth consent screen** (may be called "Google Auth
   Platform"): User type **External**. App name *The Delicious Daily*, your
   support email, app domain `thedeliciousdaily.com`, privacy policy
   `https://thedeliciousdaily.com/privacy-policy/`, authorised domain
   `thedeliciousdaily.com`. Scopes: only the basic ones (`openid`, `email`).
3. **Publish the app** (Audience → *Publish app* / "In production"). Until you
   do, only test users you list can sign in. With just the basic scopes Google
   doesn't need to review it.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   type **Web application**. Under *Authorised redirect URIs* add exactly:
   `https://api.thedeliciousdaily.com/auth/google/callback`
   (no JavaScript origins needed). Create it.
5. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) into
   `GOOGLE_CLIENT_ID` in `api-worker/wrangler.toml`. It isn't secret.
6. Set the **Client secret** yourself, from the `api-worker/` folder, and paste
   it when asked (it never goes in git or a chat):
   `npx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.toml`
7. **Deploy:** `npx wrangler deploy --config wrangler.toml` (from `api-worker/`).
8. **Switch it on:** in `_data/site.js` set
   `accountsApi: "https://api.thedeliciousdaily.com"`, commit and push. The
   Account link and syncing appear after the deploy.
9. **Try it:** open the site, tap Account → Continue with Google, save a recipe,
   add a grocery item, then sign in on your phone and check both are there.

## Things to know

- **What's stored:** the email address Google confirms (nothing else from
  Google), saved recipe names, the grocery list, and a hashed session token.
  People can delete their account from the Saved page; that erases their rows.
- **Limits:** 500 saved recipes and 300 grocery items per person.
- **Backups:** D1 has Time Travel (30-day point-in-time restore) on by default.
- **Changing the site address:** update `ALLOWED_ORIGIN` and `SITE_URL` in
  `api-worker/wrangler.toml` and redeploy. Changing the API's address also
  means updating the redirect URI in Google (step 4).
- **Tests:** `npm test` runs the API against a real SQLite database (Node 22.5+),
  with Google's side faked.
