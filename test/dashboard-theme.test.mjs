import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
const startup = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function initialTheme(saved, dark) {
  const document = { documentElement: { dataset: {} } };
  runInNewContext(startup, {
    document,
    localStorage: { getItem: saved },
    matchMedia: () => ({ matches: dark }),
  });
  return document.documentElement.dataset.theme;
}

test("dashboard startup follows the system before loading the app", () => {
  assert.ok(html.indexOf(startup) < html.indexOf('src="/src/main.tsx"'));
  assert.equal(initialTheme(() => null, true), "dark");
  assert.equal(initialTheme(() => null, false), "light");
});

test("dashboard startup prefers a valid saved override", () => {
  assert.equal(initialTheme(() => "light", true), "light");
  assert.equal(initialTheme(() => "dark", false), "dark");
  assert.equal(initialTheme(() => "invalid", true), "dark");
});

test("dashboard startup works when local storage is unavailable", () => {
  assert.equal(initialTheme(() => { throw new Error("denied"); }, true), "dark");
});
