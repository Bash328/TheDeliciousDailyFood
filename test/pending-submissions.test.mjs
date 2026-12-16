// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { pickSubmissions } = createRequire(import.meta.url)("../admin/pending-submissions.js");

const pr = (n, ref, title, created, url) => ({
  number: n, state: "open", title, created_at: created,
  head: { ref }, html_url: url ?? `https://github.com/Bash328/TheDeliciousDailyFood/pull/${n}`,
});

test("only open pull requests from submission/ branches are listed, newest first", () => {
  const out = pickSubmissions([
    pr(10, "dependabot/npm_and_yarn/x", "chore: bump", "2026-12-08T06:11:10Z"),
    pr(11, "submission/gujarati-masala-khichdi-abc", "Recipe submission: Gujarati Masala Khichdi", "2026-12-15T09:20:58Z"),
    pr(12, "submission/banana-bread-def", "Recipe submission: Banana Bread", "2026-12-16T09:00:00Z"),
  ]);
  assert.deepEqual(out.map((s) => s.title), ["Banana Bread", "Gujarati Masala Khichdi"]);
  assert.equal(out[0].url, "https://github.com/Bash328/TheDeliciousDailyFood/pull/12");
});

test("a link that isn't a github.com address is dropped", () => {
  const out = pickSubmissions([pr(13, "submission/x", "Recipe submission: X", "2026-12-16T00:00:00Z", "javascript:alert(1)")]);
  assert.equal(out.length, 0);
});

test("bad input gives an empty list", () => {
  assert.deepEqual(pickSubmissions(null), []);
  assert.deepEqual(pickSubmissions({ message: "Bad credentials" }), []);
});

test("an empty title still shows something", () => {
  assert.equal(pickSubmissions([pr(14, "submission/y", "", "2026-12-16T00:00:00Z")])[0].title, "Untitled recipe");
});
