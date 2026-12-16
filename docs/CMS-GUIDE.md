# The Delicious Daily — CMS Guide

This site now builds itself. You add, edit, or delete a recipe through a form at
`admin.thedeliciousdaily.com`, and the live site updates automatically within about a minute — no HTML,
no code, nothing to touch by hand.

**A collaborator without their own admin access?** Add their GitHub
account to the repo (Settings → Collaborators → Add people → Write access) —
they then log in at `admin.thedeliciousdaily.com` exactly like you do, no separate setup needed.

**No login at all:** anyone can suggest a recipe at `/submit-recipe/` —
submissions arrive as a pull request for you to review, and never publish
themselves. Needs a one-time setup first; see
`docs/SUBMISSION-FORM-SETUP.md`.

## Day-to-day: logging in and publishing

1. Go to `https://admin.thedeliciousdaily.com/` (the old `/admin/` address on the main site redirects there). On a phone or in Chrome/Edge you can **install it as an app** from the browser menu.
2. Click **Login with GitHub** and authorize the app (first time only).
3. The sidebar has one list per category (**Dinner, Lunch, Dessert, Breakfast, Soup**), plus **Submitted**
   for recipes sent in through the public form. Every recipe is under its own category, so there is
   nothing to group or sort by category.
   A recipe sent in through the form only joins the Submitted list once you merge its pull request,
   so the top of the Submitted page also shows **Waiting for review**: the submissions still open on
   GitHub, each linked to its pull request. The Submitted pill shows how many are waiting.

### Add a recipe
1. Open the category it belongs to and click **New Recipe**. The Category is already picked
   for you (change it and the recipe moves to that list).
2. Fill in the form — see the field reference below.
3. Click **Publish** (top right).
4. That's it. A commit lands in the GitHub repo automatically, which triggers a
   rebuild. The new recipe (and its homepage card, in the right section) appears
   live in roughly 1-2 minutes. Refresh the site to see it.

### Edit a recipe
1. Open it from its category list.
2. Change whatever you like, click **Publish**.
3. A recipe's web address comes from its title **when it's first created**, and
   renaming the recipe later does not change it (so links, and anything pinned
   on Pinterest, keep working). Everything else is safe to edit anytime.

### Delete a recipe
Open it, click the menu next to Publish → **Delete entry**. It disappears from
the live site on the next rebuild.

## Field reference

| Field | What it does |
|---|---|
| Title | The recipe name shown everywhere. |
| Publish date | Leave it blank on a new recipe: today's date is filled in when you save. It controls sort order and which recipe is the homepage "Latest" feature — the most recent date wins. |
| Category | Which of the 5 homepage sections (Dinner, Lunch, Baking & Dessert, Breakfast, Soup) it appears under. |
| Tag | Optional short style word shown on the recipe page (e.g. "One Skillet", "Weeknight"). Leave blank if you don't want one. |
| Cuisine | The recipe's cuisine (e.g. Italian, Thai, South African). It shows above the title and links to that cuisine's page, and the homepage's "By cuisine" strip lists every cuisine with two or more recipes. Use an existing spelling so recipes group together; leave it blank if no cuisine fits. |
| Short description | Used as the card blurb on the homepage, the intro line on the recipe page, the browser/search description, and the Pinterest pin description. One or two sentences. |
| Photo | Upload an image here — it's saved into the `images/` folder automatically and used everywhere the recipe's photo appears. Leave it blank and the recipe shows as a text-only card (title, time and a short description) until you add one. |
| Recipe | Prep/cook time, servings, ingredients, and steps, all in one field — see **Quick Paste** below, it's the fast way to fill this in. |
| Note | Optional tip shown in a highlighted box at the end of the method. Leave blank to omit it. |
| Draft — keep off the live site | While this is on, the recipe stays off the homepage and out of the sitemap — its page still exists at its own URL, just unlinked and marked not-to-be-indexed. Useful while you're still working on one, and it's how recipes arrive from the public submission form. Switch it off when it's ready to go live. |
| Credit name / Credit Instagram handle | Who sent the recipe in, shown as a line under the description on the recipe page, and named as the author in the page's structured data. Filled in from the submission form; clear either one to drop it. The Instagram link is marked nofollow, so it passes no search ranking. |
| Came in through the submission form | Set automatically on recipes sent in at /submit-recipe/. It is what puts them in the **Submitted** list in the sidebar; switch it off once you've finished with one to clear it from that list. |

## Quick Paste — auto-fill from a pasted recipe

The **Recipe** field has a **Quick Paste** box at the top. Paste in an
old recipe as raw text and click **Parse & Fill** — it reads the text and
fills in prep time, cook time, servings, ingredients, and steps below, so you
review/adjust instead of retyping everything by hand.

**Expected format** (labels are flexible, see variants below):
```
Prep time: 15 minutes
Cook time: 30 minutes
Serves: 4

Ingredients:
- 2 cups flour
- 1 tsp salt
- ...

Instructions:
1. Preheat oven to 350°F
2. Mix dry ingredients
3. ...
```

**Variants it understands:**
- "Servings"/"Yield" instead of "Serves"; "Prep"/"Prepping" instead of "Prep
  time"; "Cook"/"Cooking time"/"Bake time"/"Baking time" instead of "Cook time".
- All three on one line: `Prep: 15 min | Cook: 30 min | Serves: 4` (works with
  commas too).
- Ingredients as plain lines with no leading `-`/`*`/`•` — one per line either
  way.
- Steps with no numbers — one per line. If some lines *are* numbered, wrapped
  text on the following line(s) is treated as part of that same step until the
  next number.

**If something doesn't parse right:** Quick Paste only fills in what it's
confident about — a missed field is just left as-is rather than guessing
wrong. Fix it the same way you always would: edit that field directly (add/
remove an ingredient row, retype a step, adjust the amount/item split). The
Quick Paste text itself is never saved — it's just scratch space to seed the
other fields, so there's nothing to clean up afterward. You can also click
**Parse & Fill** again after editing the pasted text; it re-fills based on
whatever's in the box at that moment.

## What each file does (for future reference — you shouldn't need to touch these)

- **`.eleventy.js`** — configuration for Eleventy, the tool that turns the
  `_recipes/*.md` files + templates into the actual HTML pages in `_site/`.
- **`_data/site.js`** — the site's name, tagline, and base URL.
- **`_data/sections.js`** — the 5 homepage sections, their order, and which
  category belongs in which section.
- **`_includes/layouts/recipe.njk`** — the template every recipe page is built
  from. Change this once and every recipe updates.
- **`index.njk`** — the homepage template; loops through recipes and groups them
  into sections automatically.
- **`_recipes/*.md`** — the actual recipe content. Decap CMS reads and writes
  these files directly; you'll basically never open them yourself.
- **`admin/config.yml`** — defines the form fields you see in `/admin`. If you
  ever want to add/remove/rename a field, this is the one file to edit (and it's
  a good one to hand to Claude Code with a plain-English request rather than
  editing by hand).
- **`admin/quickpaste-widget.js`** — the Quick Paste box and its parsing logic
  (the "Recipe" field in the admin). Runs entirely in your browser, no
  server involved.
- **`.github/workflows/deploy.yml`** — the GitHub Action that rebuilds and
  republishes the site every time a commit lands on `main` (i.e., every time you
  hit Publish in the CMS, or anyone pushes a code change).
- **`oauth-worker/worker.js`** — a small relay that lets Decap CMS's "Login with
  GitHub" button work on a GitHub Pages site. It's the piece that hands your
  browser a GitHub access token after you approve the login — GitHub Pages can't
  do this by itself, hence the extra service. See the setup steps below for how
  it's wired up.

## Posting quickly (for a collaborator, or from your phone)

**Quick post** (`/quick/`, or the **+ Quick post** button on the admin's recipe
list; on an installed app, long-press the icon for the same shortcut) is one
screen: pick a photo, type the title, tap a category, write a one-line
description, paste the recipe, tap **Post recipe**. It picks the prep time, cook
time, servings, ingredients and steps out of the pasted text by itself, shows
what it found before you post, and resizes the photo to the site's standard size.

- **Draft or live:** by default a quick post is saved as a **draft** (hidden from
  the homepage and the sitemap, not indexed). Switch **Publish right away** on
  and it goes live in about a minute; the choice is remembered on that phone.
  To publish a draft, open it in the admin and switch **Draft** off.
- It needs the admin's GitHub sign-in: open the admin and sign in once, then use
  Quick post. The person needs write access to the repo, as for the admin.
- In the full editor the same things are automatic: the web address is made from
  the title, the date is filled in on save, and pasting into **Quick Paste** fills
  the recipe in without pressing **Parse & Fill**.

## Photos: the photo library

Photos (the **Media** tab, and **Choose an image** on a recipe) use our own
library, `admin/photo-library.js`, not Decap's built-in one.

- A two-column grid of square thumbnails (more across on a wide screen), with
  search. Tap one to select it; **Use photo** puts it on the recipe, **Copy path**
  copies its address, **Delete** removes it (after asking).
- **Every upload is resized to one standard size:** 1600 pixels wide, cropped to
  4:3 (the shape the site shows photos in), saved as a JPEG. A 4 MB phone photo
  becomes roughly 300 KB. Untick **Crop uploads to 4:3** to keep the original
  shape (still resized to 1600 wide at most).
- It saves straight to the repo's `images/` folder using the same GitHub sign-in
  as the rest of the admin, and shows only recipe photos (the site's own icons
  and logo are hidden so they can't be deleted by accident).
- If it ever says GitHub didn't accept your sign-in: sign out of the admin, sign
  in again, and retry.

## The admin lives on its own subdomain

`admin/` is not part of the main site's build. A separate **Cloudflare Worker**
named `thedeliciousdailyfood` serves just that folder as static files at
`admin.thedeliciousdaily.com`:

- `wrangler.jsonc` (repo root) points it at `./admin`. Cloudflare's Git
  integration runs `npx wrangler deploy` on every push to `main`; no build
  command is needed.
- Cloudflare dashboard → the Worker → Domains → add the custom domain
  `admin.thedeliciousdaily.com`.
- `oauth-worker/wrangler.toml` has `ALLOWED_ORIGIN` set to that same address —
  redeploy the OAuth worker whenever it changes, or login will hang.
- Login is still GitHub: only accounts with write access to the repo can save.

## One-time setup steps (already documented for the record — only needed once)

These five steps had to happen outside Claude Code, under your own GitHub and
Cloudflare accounts, before `/admin` could work:

1. **GitHub Pages build source** — Settings → Pages → Source → **GitHub Actions**
   (instead of "Deploy from a branch").
2. **Deploy `oauth-worker/worker.js`** as a Cloudflare Worker (free account,
   dashboard's Quick Edit — no install needed) → note its `*.workers.dev` URL.
3. **Create a GitHub OAuth App** at github.com/settings/developers → New OAuth
   App:
   - Homepage URL: `https://admin.thedeliciousdaily.com/`
   - Authorization callback URL: `<your-worker-url>/callback`
   - Copy the **Client ID**, generate and copy a **Client Secret**.
4. **Add those two values to the Worker** as secrets named `GITHUB_CLIENT_ID`
   and `GITHUB_CLIENT_SECRET` (Cloudflare dashboard → Worker → Settings →
   Variables and Secrets).
5. **Paste the Worker URL into `admin/config.yml`**, replacing the
   `base_url: "<<< PASTE WORKER URL HERE >>>"` placeholder, then commit and push
   that one-line change.

If you ever need to redo any of this (new OAuth app, moved to a different
Worker, etc.), this list is the whole procedure.
