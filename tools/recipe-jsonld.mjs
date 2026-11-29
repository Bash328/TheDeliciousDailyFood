#!/usr/bin/env node
/**
 * Fetch a recipe page and print its JSON-LD Recipe data in a compact form.
 *
 *   node tools/recipe-jsonld.mjs <url> [<url> ...]   # full data (ingredients + steps)
 *   node tools/recipe-jsonld.mjs --brief <url> ...   # triage: rating, votes, times only
 *   node tools/recipe-jsonld.mjs --sitemap <url>     # list page URLs from a sitemap
 *
 * Flags: --refresh (ignore cache), --delay=<ms> per-host delay (default 3000),
 *        --grep=<regex> (filter sitemap URLs).
 *
 * Cache lives in .cache/recipe-fetch (gitignored) so repeat runs are free.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CACHE = path.resolve('.cache/recipe-fetch');
fs.mkdirSync(CACHE, { recursive: true });

const args = process.argv.slice(2);
const brief = args.includes('--brief');
const refresh = args.includes('--refresh');
const sitemapArg = args.find((a) => a.startsWith('--sitemap'));
const delayArg = args.find((a) => a.startsWith('--delay='));
const delay = delayArg ? Number(delayArg.split('=')[1]) : 3000;
const grepArg = args.find((a) => a.startsWith('--grep='));
const grep = grepArg ? new RegExp(grepArg.slice(7), 'i') : null;
const table = args.includes('--table');
const waybackOk = args.includes('--wb');
const urls = args.filter((a) => !a.startsWith('--'));

const lastHit = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cachePath(url) {
  const h = crypto.createHash('sha1').update(url).digest('hex').slice(0, 16);
  return path.join(CACHE, h + '.txt');
}

async function fetchText(url, { tries = 3 } = {}) {
  const cp = cachePath(url);
  if (!refresh && fs.existsSync(cp)) {
    return { status: 200, body: fs.readFileSync(cp, 'utf8'), cached: true };
  }
  const host = new URL(url).host;
  let wait = delay - (Date.now() - (lastHit.get(host) || 0));
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());

  let status = 0;
  let body = '';
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(25000),
        headers: {
          'user-agent': UA,
          'accept-language': 'en-US,en;q=0.9',
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'cache-control': 'no-cache',
        },
        redirect: 'follow',
      });
      status = res.status;
      body = await res.text();
      if (status === 403 || status === 451 || status === 401) break;
      if (status === 429 || status === 503) {
        await sleep(delay * (attempt + 2) * 2);
        continue;
      }
      break;
    } catch (e) {
      status = -1;
      body = String(e.message || e);
      await sleep(delay * (attempt + 2));
    }
  }
  if (status === 200 && body.length > 500) fs.writeFileSync(cp, body);
  return { status, body };
}

function decode(s) {
  return String(s)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;|&lsquo;|&apos;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&deg;/g, '°')
    .replace(/&frac12;/g, '1/2')
    .replace(/&frac14;/g, '1/4')
    .replace(/&frac34;/g, '3/4')
    .replace(/&frac13;/g, '1/3')
    .replace(/&frac23;/g, '2/3')
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;|&ndash;/g, '-')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function collectRecipe(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => collectRecipe(n, out));
    return out;
  }
  const t = node['@type'];
  const types = Array.isArray(t) ? t : [t];
  if (types.some((x) => typeof x === 'string' && x.toLowerCase() === 'recipe')) out.push(node);
  for (const [k, v] of Object.entries(node)) {
    if (k === '@type') continue;
    if (v && typeof v === 'object') collectRecipe(v, out);
  }
  return out;
}

function flattenInstructions(ins) {
  const out = [];
  const walk = (n, section) => {
    if (!n) return;
    if (typeof n === 'string') {
      const text = decode(n);
      if (text) out.push(section ? `[${section}] ${text}` : text);
      return;
    }
    if (Array.isArray(n)) return n.forEach((x) => walk(x, section));
    const type = String(n['@type'] || '');
    if (type === 'HowToSection') {
      const name = decode(n.name || '');
      (n.itemListElement || []).forEach((x) => walk(x, name));
      return;
    }
    const text = decode(n.text || n.name || '');
    if (text) out.push(section ? `[${section}] ${text}` : text);
  };
  walk(ins, '');
  return out;
}

function summarize(recipe, url) {
  const rating = recipe.aggregateRating || {};
  const yieldRaw = recipe.recipeYield;
  const yieldStr = Array.isArray(yieldRaw) ? yieldRaw.join(' / ') : yieldRaw;
  const data = {
    url,
    name: decode(recipe.name || ''),
    author: decode(
      (Array.isArray(recipe.author) ? recipe.author[0] : recipe.author)?.name || ''
    ),
    rating: rating.ratingValue != null ? Number(rating.ratingValue) : null,
    votes: Number(rating.ratingCount ?? rating.reviewCount ?? 0) || 0,
    prep: recipe.prepTime || '',
    cook: recipe.cookTime || '',
    total: recipe.totalTime || '',
    yield: yieldStr ? decode(String(yieldStr)) : '',
    category: decode(String(recipe.recipeCategory || '')),
    cuisine: decode(String(recipe.recipeCuisine || '')),
    description: decode(recipe.description || '').slice(0, 300),
    keywords: decode(String(recipe.keywords || '')).slice(0, 200),
  };
  if (!brief) {
    data.ingredients = (recipe.recipeIngredient || []).map(decode);
    data.steps = flattenInstructions(recipe.recipeInstructions);
  }
  return data;
}

function parseRecipes(html) {
  const blocks = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) blocks.push(m[1]);
  const found = [];
  for (const raw of blocks) {
    let json;
    try {
      json = JSON.parse(raw.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '').trim());
    } catch {
      continue;
    }
    collectRecipe(json, found);
  }
  return found;
}

async function handleUrl(url) {
  let { status, body } = await fetchText(url);
  let via = '';
  if (status === 403 && waybackOk) {
    const wbUrl = 'https://web.archive.org/web/2026/' + url;
    const wb = await fetchText(wbUrl);
    if (wb.status === 200 && /application\/ld\+json/i.test(wb.body)) {
      status = 200;
      body = wb.body;
      via = 'wayback';
    }
  }
  if (status !== 200) return { url, error: `HTTP ${status}`, snippet: brief ? '' : body.slice(0, 200) };
  const recipes = parseRecipes(body);
  if (!recipes.length) return { url, error: 'no Recipe JSON-LD', bytes: body.length, via };
  const r = summarize(recipes[0], url);
  if (via) r.via = via;
  if (!brief && recipes.length > 1) r.otherRecipes = recipes.length - 1;
  return r;
}

async function sitemap(url, depth = 0, acc = []) {
  if (depth > 2) return acc;
  const { status, body } = await fetchText(url);
  if (status !== 200) {
    console.error(`# ${url} -> HTTP ${status}`);
    return acc;
  }
  const locs = [...body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  const isIndex = /<sitemapindex/i.test(body);
  if (isIndex) {
    for (const loc of locs) await sitemap(loc, depth + 1, acc);
  } else {
    for (const loc of locs) if (!grep || grep.test(loc)) acc.push(loc);
  }
  return acc;
}

if (sitemapArg) {
  const target = sitemapArg.includes('=')
    ? sitemapArg.slice(sitemapArg.indexOf('=') + 1)
    : urls.shift();
  const list = await sitemap(target);
  console.log(list.join('\n'));
  console.error(`# ${list.length} urls`);
} else {
  const results = [];
  for (const u of urls) {
    results.push(await handleUrl(u));
  }
  if (table) {
    for (const r of results) {
      if (r.error) console.log(`ERR\t-\t-\t${r.error}\t${r.url}`);
      else console.log(`${r.rating}\t${r.votes}v\t${r.name}\t${r.yield}\t${r.category}\t${r.url}`);
    }
  } else {
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, brief ? 0 : 2));
  }
}
