// "Waiting for review": a short list at the top of the Submitted page of the
// recipes sent in through /submit-recipe/ that haven't been merged yet.
//
// Why it's needed: the CMS only reads the `main` branch (config.yml), and the
// submission worker puts each new recipe on its own `submission/...` branch with
// a pull request. So the Submitted list stays empty until that pull request is
// merged, and GitHub sends no alert because the pull request is opened with
// your own token. This panel asks GitHub for open pull requests from
// `submission/` branches and links each one, so a new submission is visible
// where you'd look for it. The Submitted pill also shows how many are waiting.
//
// It uses the same GitHub sign-in token the CMS already holds (like
// photo-library.js) and only reads. Titles come from the public form, so they
// are written with textContent, never as HTML.

(function (root) {
  var OWNER = "Bash328";
  var REPO = "TheDeliciousDailyFood";
  var BRANCH_PREFIX = "submission/";

  // Pure: open pull requests from the GitHub API -> the submissions to show.
  function pickSubmissions(prs) {
    if (!Array.isArray(prs)) return [];
    return prs
      .filter(function (pr) {
        return pr && pr.state === "open" && pr.head && typeof pr.head.ref === "string" &&
          pr.head.ref.indexOf(BRANCH_PREFIX) === 0 &&
          typeof pr.html_url === "string" && pr.html_url.indexOf("https://github.com/") === 0;
      })
      .map(function (pr) {
        var title = String(pr.title || "").replace(/^Recipe submission:\s*/i, "").trim() || "Untitled recipe";
        return { title: title, url: pr.html_url, number: pr.number, createdAt: pr.created_at || "" };
      })
      .sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0; });
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { pickSubmissions: pickSubmissions, formatDate: formatDate };
  }
  if (typeof document === "undefined") return;

  var TEST = root.DD_SUBMISSIONS_TEST || null;
  var API = (TEST && TEST.api) || "https://api.github.com";
  var REFRESH_MS = 60 * 1000;

  function token() {
    if (TEST) return TEST.token;
    var keys = ["decap-cms-user", "netlify-cms-user"];
    for (var i = 0; i < keys.length; i++) {
      try {
        var user = JSON.parse(localStorage.getItem(keys[i]));
        if (user && user.token) return user.token;
      } catch (e) { /* try the next key */ }
    }
    return "";
  }

  var state = { items: null, error: "", fetchedAt: 0, loading: false };

  function load() {
    if (state.loading || Date.now() - state.fetchedAt < REFRESH_MS) return;
    var t = token();
    if (!t) return;
    state.loading = true;
    fetch(API + "/repos/" + OWNER + "/" + REPO + "/pulls?state=open&per_page=100", {
      headers: { Authorization: "Bearer " + t, Accept: "application/vnd.github+json" },
    })
      .then(function (res) {
        if (!res.ok) throw new Error(res.status === 401 || res.status === 403
          ? "GitHub didn't accept your sign-in. Sign out and back in to see waiting submissions."
          : "Couldn't check GitHub for waiting submissions (" + res.status + ").");
        return res.json();
      })
      .then(function (prs) { state.items = pickSubmissions(prs); state.error = ""; })
      .catch(function (err) { state.error = err.message || "Couldn't check GitHub for waiting submissions."; })
      .then(function () { state.loading = false; state.fetchedAt = Date.now(); render(); });
  }

  var css = document.createElement("style");
  css.textContent = [
    ".dd-waiting { background: #fffdf6; border: 1.5px solid #a8553a; border-radius: 10px; padding: 12px 16px; margin: 0 0 16px; font-family: 'IBM Plex Sans', system-ui, sans-serif; color: #2a2620; }",
    ".dd-waiting h3 { font-family: 'IBM Plex Mono', ui-monospace, monospace; font-size: 15px; font-weight: 500; margin: 0 0 6px; }",
    ".dd-waiting p { margin: 0; font-size: 14px; color: #6b6358; }",
    ".dd-waiting ul { list-style: none; margin: 8px 0 0; padding: 0; }",
    ".dd-waiting li { padding: 6px 0; border-top: 1px solid #ddd3ba; display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }",
    ".dd-waiting li a { color: #8a3f27; font-weight: 500; text-decoration: underline; overflow-wrap: anywhere; }",
    ".dd-waiting li span { font-size: 13px; color: #6b6358; }",
    "[data-dd-waiting]::after { content: attr(data-dd-waiting); margin-left: 6px; background: #a8553a; color: #fff; border-radius: 999px; padding: 0 7px; font-size: 12px; line-height: 18px; }",
  ].join("\n");
  document.head.appendChild(css);

  var panel = document.createElement("section");
  panel.className = "dd-waiting";

  function onSubmittedList() {
    return /^#\/?collections\/submitted\/?$/.test(location.hash);
  }

  function render() {
    // The count on the Submitted pill, wherever the sidebar is showing.
    var pills = document.querySelectorAll("a[href$='/collections/submitted']");
    var n = state.items ? state.items.length : 0;
    for (var i = 0; i < pills.length; i++) {
      if (n) pills[i].setAttribute("data-dd-waiting", String(n));
      else pills[i].removeAttribute("data-dd-waiting");
    }

    if (!onSubmittedList()) { if (panel.parentNode) panel.parentNode.removeChild(panel); return; }
    var host = document.querySelector("[class*='CollectionMain']");
    if (!host) return;

    panel.textContent = "";
    var h = document.createElement("h3");
    var p = document.createElement("p");
    panel.appendChild(h);
    if (state.error) {
      h.textContent = "Waiting for review";
      p.textContent = state.error;
      panel.appendChild(p);
    } else if (!state.items) {
      h.textContent = "Waiting for review";
      p.textContent = "Checking GitHub…";
      panel.appendChild(p);
    } else if (!state.items.length) {
      h.textContent = "Waiting for review: none";
      p.textContent = "New recipes from the form show here until you merge them. After merging they appear in the list below.";
      panel.appendChild(p);
    } else {
      h.textContent = "Waiting for review (" + state.items.length + ")";
      p.textContent = "Sent in through the form and not merged yet. Open one to check it and merge it on GitHub; it then appears in the list below as a draft.";
      panel.appendChild(p);
      var ul = document.createElement("ul");
      state.items.forEach(function (item) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = item.title;
        var when = document.createElement("span");
        when.textContent = formatDate(item.createdAt);
        li.appendChild(a);
        li.appendChild(when);
        ul.appendChild(li);
      });
      panel.appendChild(ul);
    }
    if (host.firstChild !== panel) host.insertBefore(panel, host.firstChild);
  }

  var timer = null;
  function tick() {
    timer = null;
    if (document.querySelector("header[class*='AppHeader']")) load();
    render();
  }
  window.addEventListener("hashchange", function () { state.fetchedAt = onSubmittedList() ? 0 : state.fetchedAt; tick(); });
  new MutationObserver(function () {
    if (!timer) timer = setTimeout(tick, 100);
  }).observe(document.body, { childList: true, subtree: true });
})(typeof window !== "undefined" ? window : this);
