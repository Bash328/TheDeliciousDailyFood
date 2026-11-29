# Brief: collect highly rated recipes for The Delicious Daily

You are adding recipes to The Delicious Daily (thedeliciousdaily.com), a static recipe site. Each recipe is one Markdown file in `_recipes/`. There are about 260 now. Your job: **find as many highly rated recipes as you can on food blogs and recipe sites, and add each one as a new file in our format.**

Quality beats volume. One wrong amount or a copied paragraph costs more than one recipe gains.

---

## 1. What counts as "highly rated"

Take a recipe only if **all** of these are true:

- **Rating 4.7 stars or higher**, from **at least 50 votes** (100+ is better). Read it from the page's rating widget or its JSON-LD (`aggregateRating.ratingValue` and `ratingCount`).
- It is a complete recipe: ingredient amounts, steps, times and servings.
- It is not already on our site. Before adding, search `_recipes/` for the dish name and close variants (for example "chicken tikka" vs "chicken tikka masala"). If we already have it, skip it.
- It fits one of our categories: **Dinner, Lunch, Breakfast, Dessert, Soup**. Skip drinks, sauces on their own, and pantry basics.

If you can't verify the rating, skip the recipe. Don't guess it and don't use a rating from another page.

## 2. Where to look

Start with big, trusted recipe blogs that show star ratings. We have already used these, so look for their recipes we don't have yet:

- RecipeTin Eats, Natasha's Kitchen, Sally's Baking Addiction, Once Upon a Chef, Indian Healthy Recipes (Swasthi's), Just One Cookbook, The Woks of Life

Then go wider. Good sources include:

- Cookie and Kate, Budget Bytes, Pinch of Yum, Love and Lemons, Minimalist Baker, Downshiftology, Serious Eats, Smitten Kitchen, Hot Thai Kitchen, Maangchi, Mexico in My Kitchen, Isabel Eats, Simply Recipes, Spend With Pennies, Dinner at the Zoo, Cafe Delites, Gimme Some Oven, The Mediterranean Dish, Feasting at Home, Rasa Malaysia, Chef in You, Food52, BBC Good Food, Allrecipes, Taste.com.au
- South African sites: Food & Home, Woolworths TASTE, Rainbow Cooking, Drizzle & Dip

Ways to find candidates:

- Web search: `best <dish> recipe`, `<cuisine> <dish> recipe 5 stars`, `site:<blog> <dish>`.
- Each blog's "most popular" or "reader favourites" page, and its category pages.
- Each blog's sitemap (`/sitemap.xml`, `/post-sitemap.xml`, `/wp-sitemap.xml`) to list every recipe URL at once.

**Aim for balance.** About half our recipes are American, so favour other cuisines. Also add more Lunch, Breakfast, Soup and Dessert (most of the site is Dinner).

## 3. Getting the data off the page

Most recipe blogs embed the full recipe as **JSON-LD** (`<script type="application/ld+json">` with `"@type": "Recipe"`). Read that first: it has the ingredients, steps, times, servings and rating in clean form. Fall back to the visible recipe card if it's missing.

### When a site blocks you

Many sites block plain scripts. Work around ordinary blocks like this:

1. Send a normal browser `User-Agent` and `Accept-Language` header, the way a real browser does.
2. Slow down. One request every 3–5 seconds per site, and back off (wait longer, then retry up to 3 times) on HTTP 403, 429 or 503.
3. Try the recipe's print page (often `/wprm_print/<id>` or `?print=1`). It is lighter and blocked less often.
4. Use a real browser (Playwright or similar) for pages that need JavaScript to load the recipe.
5. Try the Wayback Machine copy: `https://web.archive.org/web/2026/<url>`. Use the rating from the archived copy only if it is recent (2025 or later).
6. Still blocked? Find the same dish on another highly rated site and move on.

**Hard limits:** don't solve or bypass CAPTCHAs, don't log in, don't get around paywalls or member-only content, and don't rotate proxies or IPs to dodge a ban. If a site asks you to stop or blocks you repeatedly, drop that site. These limits keep the site, and us, out of legal trouble.

## 4. Copyright: adapt, don't copy

This is the most important rule.

- **Ingredients and amounts** can be used as they are (they are facts). Tidy the wording to our style.
- **Steps must be rewritten in your own words.** Don't paste the blog's sentences. Merge or split steps so the method reads clearly. Keep every temperature, time and doneness cue accurate.
- **Description must be your own** 1–2 sentences.
- **No photos.** Leave `image: ""`. Never download or hotlink a blog's images.
- **Always credit the source** in `note` (format below).

## 5. File format

File name: the title in lowercase with hyphens, e.g. `_recipes/chicken-marsala.md`. Check the name isn't taken.

```markdown
---
title: "Chicken Marsala"
date: 2026-11-25
category: Dinner
cuisine: "Italian"
description: "Thin golden chicken cutlets in a creamy mushroom and Marsala wine sauce, done in about 30 minutes."
image: ""
recipeContent:
  prepTimeMinutes: 10
  cookTimeMinutes: 20
  servingsNumber: 4
  servingsUnit: Servings
  ingredients:
    - { amount: "1 1/4 lb", item: "chicken breasts (2 large), or chicken tenders" }
    - { amount: "1/2 tsp", item: "salt, plus more to taste" }
    - { amount: "", item: "fresh parsley, to serve" }
  steps:
    - "Slice each breast in half horizontally to make 4 cutlets, then pound them to about 1 cm (1/3 inch) thick. Season and dredge in flour."
    - "Heat the oil and butter in a large pan over medium heat. Cook the chicken 3-4 minutes a side, until golden and cooked through (74°C / 165°F)."
note: "Adapted from Natasha's Kitchen's chicken Marsala (4.97 stars from 556 votes). Use dry Marsala, not sweet."
---
```

Field rules:

| Field | Rule |
|---|---|
| `title` | The plain dish name in Title Case. No blog name, no "Best Ever", no "Easy". |
| `date` | The day you add it, `YYYY-MM-DD`. |
| `category` | Exactly one of `Dinner`, `Lunch`, `Breakfast`, `Dessert`, `Soup`. |
| `cuisine` | Use an existing name exactly: American, Italian, Mexican, Indian, Chinese, Japanese, Thai, South African, French, Greek, Middle Eastern, Korean, Vietnamese, Eastern European, British, Latin American, West African, Spanish, Moroccan, Brazilian, Australian, Turkish, Swedish, Portuguese, Peruvian, Malaysian, Jewish, Indonesian, Filipino, Cuban, Caribbean, Belgian. Add a new one only when none fits. Use `""` if it's unclear. A wrong cuisine is worse than none. |
| `description` | 1–2 of your own sentences on what it is and why it's good. |
| `image` | Always `""`. |
| `prepTimeMinutes` / `cookTimeMinutes` / `servingsNumber` | Whole numbers. Fold resting, marinating or chilling time into prep or mention it in a step. |
| `servingsUnit` | Usually `Servings`. Use `Cookies`, `Muffins`, `Slices` etc. when that's the real unit. |
| `ingredients` | One `{ amount, item }` per line. Amount is quantity + unit (`"2 tbsp"`, `"400 g"`, `"1"`). Leave amount `""` for "to taste" items. Keep the source's units. |
| `steps` | 4–8 clear steps in your own words. Include temperatures in both °C and °F. |
| `note` | Must start: `Adapted from <Site>'s <dish> (<rating> stars from <count> votes).` Then one useful tip if there is one. |
| `tag` | Optional, rarely used: one style word such as `Weeknight`, `One Pan`, `No-Cook`, `Comfort Food`. Leave it out if unsure. |

Do **not** add `slug`, `draft`, or any other field.

Watch the YAML: wrap text in double quotes, and if the text itself contains a double quote, use a single quote or `\"` instead. Inch marks (`9"`) become `9-inch`.

## 6. Check every recipe before you save it

- [ ] Rating ≥ 4.7 with ≥ 50 votes, written correctly in `note`.
- [ ] Not a duplicate of an existing `_recipes/` file.
- [ ] Every ingredient used in the steps appears in the list, and every listed ingredient is used.
- [ ] Amounts and oven temperatures match the source exactly.
- [ ] Steps and description are in your own words.
- [ ] `image: ""`, a valid category and an existing cuisine name.
- [ ] The file is valid YAML. Run `npm run build` (or `npx @11ty/eleventy`) after each batch, and fix any errors before going on.

## 7. How to work and hand back

- Work in **batches of 20–30 recipes**. Build after each batch.
- Commit each batch on its own branch with a message like the one for our last batch: `Add 36 recipes from highly rated food blogs`, then a short body listing how many per category, which sites they came from, the rating range, and any new cuisine.
- Keep a log file, `scripts/recipe-collection-log.csv`, with one row per recipe you looked at: `url, dish, rating, votes, status, reason`. Status is `added`, `duplicate`, `low-rating`, `blocked` or `incomplete`. This stops you or anyone else checking the same page twice.
- When you finish, report: how many you added (by category and cuisine), how many you skipped and why, and which sites blocked you.
