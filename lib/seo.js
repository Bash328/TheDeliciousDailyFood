// Search-result titles and meta descriptions for recipe pages.
//
// Google shows about 60 characters of a title and about 155 of a
// description. Most people search "<dish> recipe", so a title says "Recipe"
// when the dish name doesn't already, and the site name only rides along when
// it still fits. Short descriptions get the prep/cook time and yield added,
// taken straight from the recipe, so the snippet says something concrete
// without anyone writing extra copy.
//
// A recipe can still pin its own wording with `seoTitle:` / `seoDescription:`
// in its front matter (the CMS has fields for both). The page's visible
// title, Pinterest/og title and the Recipe structured data keep using
// `title` and `description` either way.

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;

function minutesLabel(minutes) {
  const n = Number(minutes) || 0;
  if (n < 60) return `${n} min`;
  const m = n % 60;
  return `${Math.floor(n / 60)} hr${m ? ` ${m} min` : ""}`;
}

function clean(str) {
  return String(str || "").replace(/\s+/g, " ").trim();
}

function recipeSeoTitle(data, siteTitle) {
  const own = clean(data && data.seoTitle);
  const title = clean(data && data.title);
  const base = own || (/\brecipes?\b/i.test(title) ? title : `${title} Recipe`);
  const full = `${base} — ${siteTitle}`;
  return full.length <= TITLE_MAX ? full : base;
}

function yieldSentence(rc) {
  const n = Number(rc.servingsNumber) || 0;
  const unit = clean(rc.servingsUnit);
  if (!n) return "";
  if (!unit || /^servings?$/i.test(unit)) return `Serves ${n}.`;
  return `Makes ${n} ${unit.toLowerCase()}.`;
}

function timeSentence(rc) {
  const prep = Number(rc.prepTimeMinutes) || 0;
  const cook = Number(rc.cookTimeMinutes) || 0;
  const parts = [];
  if (prep) parts.push(`Prep ${minutesLabel(prep)}`);
  if (cook) parts.push(`${parts.length ? "cook" : "Cook"} ${minutesLabel(cook)}`);
  return parts.length ? parts.join(", ") + "." : "";
}

function recipeSeoDescription(data) {
  const own = clean(data && data.seoDescription);
  if (own) return own;
  let d = clean(data && data.description);
  if (!d) return "";
  if (!/[.!?]$/.test(d)) d += ".";
  const rc = (data && data.recipeContent) || {};
  const time = timeSentence(rc);
  const yld = yieldSentence(rc);
  const options = [[time, yld], [time], [yld]];
  for (const extra of options) {
    const add = extra.filter(Boolean).join(" ");
    if (!add) continue;
    const candidate = `${d} ${add}`;
    if (candidate.length <= DESCRIPTION_MAX) return candidate;
  }
  return d;
}

module.exports = { recipeSeoTitle, recipeSeoDescription, TITLE_MAX, DESCRIPTION_MAX };
