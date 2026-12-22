// Homepage recipe search. The list (/search.json, built from search-index.njk)
// is fetched the first time the box is used, so the homepage stays light.
// Every word typed must match the title, cuisine, course or an ingredient;
// title matches rank first. The filters (Meal, Quick picks, Cuisine) narrow
// it further, with or without words: one choice per row, and every picked row must
// match. All in the browser, nothing sent anywhere.
(function () {
  var input = document.getElementById("recipe-search");
  if (!input) return;
  var results = document.getElementById("recipe-search-results");
  var status = document.getElementById("recipe-search-status");
  var MAX = 30;
  // the page's ?v= on this script, passed on so an older cached list isn't reused
  var VERSION = (document.currentScript && document.currentScript.src.match(/\?v=\w+/) || [""])[0];
  var recipes = null, loading = null;

  var fold = function (s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
  // "chick" matches "chicken" and "Thai Chicken", but "ice" doesn't match "rice"
  var hasWord = function (text, w) { return text.indexOf(w) === 0 || text.indexOf(" " + w) >= 0 || text.indexOf("(" + w) >= 0 || text.indexOf("-" + w) >= 0; };

  function load() {
    if (!loading) {
      loading = fetch("/search.json" + VERSION)
        .then(function (r) { return r.json(); })
        .then(function (rows) {
          recipes = rows.map(function (r) {
            return { title: r[0], url: r[1], meta: r[2], cuisine: r[3], meal: r[4], pick: r[6] || [], t: fold(r[0]), rest: fold([r[3], r[4], r[5]].join(" , ")) };
          });
        })
        .catch(function () { loading = null; status.textContent = "Search couldn't load. Check your connection and try again."; });
    }
    return loading;
  }

  function score(r, q, words) {
    var s = 0;
    for (var i = 0; i < words.length; i++) {
      if (hasWord(r.t, words[i])) s += 3;
      else if (hasWord(r.rest, words[i])) s += 1;
      else return 0;
    }
    if (r.t.indexOf(q) === 0) s += 5;
    return s;
  }

  // ---- filters
  var filters = document.getElementById("recipe-filters");
  var chips = filters ? [].slice.call(filters.querySelectorAll("[data-f]")) : [];
  var clearFilters = document.getElementById("filter-clear");
  // One choice per row: picked.meal is [] or ["Dinner"].
  var picked = { pick: [], meal: [], cuisine: [] };
  var GROUPS = ["pick", "meal", "cuisine"];

  // Does recipe r pass one chip? r.pick lists the quick picks it's in (worked out at build).
  function fits(r, group, v) {
    return group === "pick" ? r.pick.indexOf(v) >= 0 : r[group] === v;
  }
  // Every picked row except `skip` (so a chip's count shows what picking it would leave)
  function passes(r, skip) {
    return GROUPS.every(function (g) {
      return g === skip || !picked[g].length || picked[g].some(function (v) { return fits(r, g, v); });
    });
  }
  function filtering() { return GROUPS.some(function (g) { return picked[g].length; }); }

  function paintChips(pool) {
    chips.forEach(function (c) {
      var on = picked[c.dataset.f].indexOf(c.dataset.v) >= 0;
      c.setAttribute("aria-pressed", on ? "true" : "false");
      if (!pool) return;
      var n = pool.filter(function (h) { return passes(h.r, c.dataset.f) && fits(h.r, c.dataset.f, c.dataset.v); }).length;
      c.querySelector(".n").textContent = n;
      c.disabled = !n && !on; // a dead end: picking it would empty the list
    });
    if (clearFilters) clearFilters.hidden = !filtering();
  }

  // Filters live in the address (?pick=quick-15&meal=dinner&cuisine=west-african) so Back and sharing work.
  function writeUrl() {
    var parts = [];
    GROUPS.forEach(function (g) {
      var vals = chips.filter(function (c) { return c.dataset.f === g && picked[g].indexOf(c.dataset.v) >= 0; })
        .map(function (c) { return c.dataset.p; });
      if (vals.length) parts.push(g + "=" + encodeURIComponent(vals[0]));
    });
    history.replaceState(history.state, "", location.pathname + (parts.length ? "?" + parts.join("&") : "") + location.hash);
  }
  function readUrl() {
    var params = new URLSearchParams(location.search);
    GROUPS.forEach(function (g) {
      var p = params.get(g);
      var c = chips.filter(function (c) { return c.dataset.f === g && c.dataset.p === p; })[0];
      if (c) picked[g] = [c.dataset.v];
    });
  }

  function show() {
    var q = fold(input.value.trim().replace(/\s+/g, " "));
    var active = filtering();
    results.innerHTML = "";
    if (!q && !active) {
      results.hidden = true;
      status.textContent = "";
      paintChips(recipes && recipes.map(function (r) { return { r: r }; }));
      return;
    }
    if (!recipes) { load().then(show); return; }
    var words = q ? q.split(" ") : null;
    var pool = recipes
      .map(function (r) { return { r: r, s: words ? score(r, q, words) : 1 }; })
      .filter(function (h) { return h.s; });
    paintChips(pool);
    var hits = pool.filter(function (h) { return passes(h.r); });
    // Without words, keep the site's own order (recipes with a photo first, then newest).
    if (words) hits.sort(function (a, b) { return b.s - a.s || a.r.title.localeCompare(b.r.title); });
    // Filters can ask for a whole category, so they show every match; plain search shows the top few.
    var cap = active ? hits.length : MAX;

    hits.slice(0, cap).forEach(function (h) {
      var a = document.createElement("a");
      a.className = "row";
      a.href = h.r.url;
      var text = document.createElement("div");
      text.className = "row-text";
      var t = document.createElement("h3");
      t.textContent = h.r.title;
      var m = document.createElement("span");
      m.className = "meta";
      m.textContent = h.r.meta;
      text.appendChild(t);
      text.appendChild(m);
      a.appendChild(text);
      results.appendChild(a);
    });
    results.hidden = !hits.length;
    status.textContent = !hits.length
      ? (q
          ? "No recipes match “" + input.value.trim() + "”" + (active ? " with these filters. Try removing one." : ". Try one ingredient, like chicken or rice.")
          : "No recipes match all of these filters. Try removing one.")
      : hits.length > cap
        ? "Showing the top " + MAX + " of " + hits.length + " recipes. Add a word to narrow it down."
        : hits.length + (hits.length === 1 ? " recipe" : " recipes");
  }

  var timer;
  var clearBtn = document.getElementById("recipe-search-clear");
  function syncClear() { if (clearBtn) clearBtn.hidden = !input.value; }
  if (clearBtn) clearBtn.addEventListener("click", function () { input.value = ""; syncClear(); show(); input.focus(); });
  input.addEventListener("input", syncClear);
  // A small surprise for one person (same one as in the admin). bloom.js is only
  // fetched at that moment, so the page weighs exactly what it did.
  // Opens for one word only, stored as a salted SHA-256 so it isn't readable here.
  var BLOOM = "4786217984a1dba2af4e5cc5eb5513a1ac83e6c430dc4ee303e2609df008f8e8";
  function isBloomWord(text, cb) {
    if (text.length < 4 || text.length > 24 || !window.crypto || !crypto.subtle || !window.TextEncoder) return cb(false);
    crypto.subtle.digest("SHA-256", new TextEncoder().encode("dd-bloom:" + text)).then(function (buf) {
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      cb(hex === BLOOM);
    }, function () { cb(false); });
  }
  var bloomArmed = true, bloomLoading = false;
  function bloom() {
    if (window.Bloom) { window.Bloom.open(); return; }
    if (bloomLoading) return;
    bloomLoading = true;
    var tag = document.createElement("script");
    tag.src = "/bloom.js?v=6";
    tag.onload = function () { bloomLoading = false; if (window.Bloom) window.Bloom.open(); };
    tag.onerror = function () { bloomLoading = false; bloomArmed = true; };
    document.head.appendChild(tag);
  }
  input.addEventListener("input", function () {
    var typed = input.value.trim().toLowerCase();
    isBloomWord(typed, function (hit) {
      if (input.value.trim().toLowerCase() !== typed) return; // typing moved on while hashing
      if (!hit) { bloomArmed = true; return; }
      if (!bloomArmed) return;
      bloomArmed = false;
      bloom();
    });
  });

  input.addEventListener("focus", load, { once: true });
  input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(show, 120); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { input.value = ""; syncClear(); show(); }
    // Enter opens the top result
    if (e.key === "Enter") {
      e.preventDefault();
      var first = results.querySelector("a");
      if (first && !results.hidden) location.href = first.href;
    }
  });
  if (filters) {
    filters.hidden = false;
    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        var g = c.dataset.f, v = c.dataset.v;
        picked[g] = picked[g][0] === v ? [] : [v]; // tap again to unpick; another chip replaces it
        writeUrl();
        show();
      });
    });
    if (clearFilters) clearFilters.addEventListener("click", function () {
      GROUPS.forEach(function (g) { picked[g] = []; });
      writeUrl();
      show();
    });
    var more = document.getElementById("cuisine-more");
    if (more) {
      var allLabel = more.textContent;
      more.addEventListener("click", function () {
        var open = more.parentNode.classList.toggle("is-open");
        more.setAttribute("aria-expanded", open ? "true" : "false");
        more.textContent = open ? "Fewer cuisines" : allLabel;
      });
    }
    // fetch the list as soon as someone reaches for a chip, so counts appear quickly
    filters.addEventListener("pointerover", load, { once: true });
    filters.addEventListener("focusin", load, { once: true });
    readUrl();
  }

  // coming Back to the homepage can restore the typed text; show its results again
  syncClear();
  if (input.value.trim() || filtering()) show();
})();
