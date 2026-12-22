// Saved recipes, kept in the visitor's own browser (localStorage) like the
// grocery list, so saving works without an account. Used by the "Save recipe"
// button on recipe pages and by the /saved/ page. When accounts are on and the
// reader is signed in, app.js mirrors these saves to their account.
(function () {
  var KEY = "ddSaved";
  var mem = []; // fallback when localStorage is unavailable (Safari private mode)

  function read() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return mem.slice();
    }
  }
  function store(slugs) {
    mem = slugs.slice();
    try { localStorage.setItem(KEY, JSON.stringify(slugs)); } catch (e) { /* memory only */ }
  }
  function has(slug) { return read().indexOf(slug) !== -1; }

  // Newest first. Fires dd:saved-changed so app.js can sync this one change.
  function set(slug, on) {
    var slugs = read().filter(function (s) { return s !== slug; });
    if (on) slugs.unshift(slug);
    store(slugs);
    window.dispatchEvent(new CustomEvent("dd:saved-changed", { detail: { slug: slug, saved: on } }));
  }
  // Whole-list swap from the account copy; no per-slug event, so no echo back.
  function replace(slugs) {
    store(slugs);
    window.dispatchEvent(new Event("dd:saved-synced"));
  }

  window.DDSaved = { read: read, has: has, set: set, replace: replace };

  function slugOf(path) {
    var m = path.match(/^\/recipes\/([^/]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // ------------------------------------------------- recipe page: Save button
  (function () {
    var row = document.querySelector(".pin-save-row");
    var slug = slugOf(location.pathname);
    if (!row || !slug) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn save-btn";
    function paint() {
      var saved = has(slug);
      btn.setAttribute("aria-pressed", saved ? "true" : "false");
      btn.textContent = saved ? "Saved" : "Save recipe";
    }
    btn.addEventListener("click", function () { set(slug, !has(slug)); paint(); });
    window.addEventListener("dd:saved-synced", paint);
    paint();
    row.appendChild(btn);
  })();

  // ------------------------------------------------------- the /saved/ page
  (function () {
    var list = document.getElementById("saved-recipes");
    var pool = document.getElementById("saved-pool");
    if (!list || !pool) return;
    var rows = {};
    Array.prototype.forEach.call(pool.querySelectorAll("a.row"), function (a) {
      rows[slugOf(a.pathname)] = a;
    });

    function render() {
      list.textContent = "";
      // A saved recipe that has since been removed from the site is skipped.
      var shown = read().filter(function (slug) { return rows[slug]; });
      shown.forEach(function (slug) {
        var row = rows[slug].cloneNode(true);
        var li = document.createElement("li");
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "saved-remove";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + row.querySelector("h3").textContent + " from saved recipes");
        remove.addEventListener("click", function () { set(slug, false); render(); });
        li.appendChild(row);
        li.appendChild(remove);
        list.appendChild(li);
      });
      document.getElementById("saved-count").textContent = shown.length;
      document.getElementById("saved-count").hidden = !shown.length;
      document.getElementById("saved-empty").hidden = shown.length > 0;
    }
    window.addEventListener("dd:saved-synced", render);
    window.addEventListener("storage", function (e) { if (e.key === KEY) render(); });
    render();
  })();
})();
