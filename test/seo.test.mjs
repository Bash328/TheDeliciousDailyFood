import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { recipeSeoTitle, recipeSeoDescription, DESCRIPTION_MAX } = createRequire(import.meta.url)("../lib/seo.js");

const SITE = "The Delicious Daily";

test("title adds Recipe and keeps the site name when it fits", () => {
  assert.equal(recipeSeoTitle({ title: "Panna Cotta" }, SITE), "Panna Cotta Recipe — The Delicious Daily");
});

test("title doesn't say Recipe twice", () => {
  assert.equal(recipeSeoTitle({ title: "Homemade Blueberry Bread Recipe" }, SITE), "Homemade Blueberry Bread Recipe — The Delicious Daily");
});

test("long titles drop the site name", () => {
  const t = recipeSeoTitle({ title: "Avgolemono (Greek Lemon Chicken and Rice Soup)" }, SITE);
  assert.equal(t, "Avgolemono (Greek Lemon Chicken and Rice Soup) Recipe");
});

test("seoTitle wins", () => {
  assert.equal(recipeSeoTitle({ title: "Bibimbap", seoTitle: "Korean Bibimbap Recipe With Gochujang Sauce" }, SITE), "Korean Bibimbap Recipe With Gochujang Sauce");
});

test("short description gets time and yield", () => {
  const d = recipeSeoDescription({
    description: "Golden broth, tender chicken, vegetables and egg noodles.",
    recipeContent: { prepTimeMinutes: 15, cookTimeMinutes: 30, servingsNumber: 6, servingsUnit: "Bowls" },
  });
  assert.equal(d, "Golden broth, tender chicken, vegetables and egg noodles. Prep 15 min, cook 30 min. Makes 6 bowls.");
});

test("Servings reads as Serves", () => {
  const d = recipeSeoDescription({ description: "A rice bowl", recipeContent: { cookTimeMinutes: 65, servingsNumber: 2, servingsUnit: "Servings" } });
  assert.equal(d, "A rice bowl. Cook 1 hr 5 min. Serves 2.");
});

test("never goes past the limit", () => {
  const long = "x".repeat(140) + ".";
  const d = recipeSeoDescription({ description: long, recipeContent: { prepTimeMinutes: 10, cookTimeMinutes: 20, servingsNumber: 4, servingsUnit: "Servings" } });
  assert.ok(d.length <= DESCRIPTION_MAX);
  assert.equal(d, long + " Serves 4.");
});

test("seoDescription wins", () => {
  assert.equal(recipeSeoDescription({ description: "a", seoDescription: "Own words." }), "Own words.");
});
