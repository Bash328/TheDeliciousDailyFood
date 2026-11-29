// saved.js storage: newest first, no duplicates, change events for app.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function load(storage = {}) {
  const events = [];
  const window = {
    addEventListener() {},
    dispatchEvent(e) { events.push(e); },
  };
  const ctx = {
    window,
    location: { pathname: "/" },
    document: { querySelector: () => null, getElementById: () => null },
    localStorage: {
      getItem: (k) => (k in storage ? storage[k] : null),
      setItem: (k, v) => { storage[k] = v; },
    },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o.detail; } },
    Event: class { constructor(type) { this.type = type; } },
  };
  vm.runInNewContext(readFileSync(new URL("../saved.js", import.meta.url), "utf8"), ctx);
  return { S: window.DDSaved, events, storage };
}

test("saves newest first and removes", () => {
  const { S, events, storage } = load();
  S.set("a", true);
  S.set("b", true);
  S.set("a", true); // re-saving moves it to the top, no duplicate
  assert.deepEqual([...S.read()], ["a", "b"]);
  assert.equal(S.has("b"), true);
  S.set("b", false);
  assert.deepEqual([...S.read()], ["a"]);
  assert.equal(storage.ddSaved, '["a"]');
  assert.deepEqual({ ...events.at(-1).detail }, { slug: "b", saved: false });
});

test("replace swaps the list without a per-slug change event", () => {
  const { S, events } = load();
  S.replace(["x", "y"]);
  assert.deepEqual([...S.read()], ["x", "y"]);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "dd:saved-synced");
});

test("a broken store reads as empty", () => {
  const { S } = load({ ddSaved: "not json" });
  assert.deepEqual([...S.read()], []);
});
