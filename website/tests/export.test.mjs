import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// The words on the page, without Next's script payload that repeats them.
const home = readFileSync("out/index.html", "utf8")
  .split(/<script/i)
  .map((part, i) => (i ? part.slice(part.search(/<\/script/i) + 9) : part))
  .join("");
test("the static page offers the beta without the retired payment pitch", () => {
  assert.match(home, /Plans that/);
  assert.match(home, /PayID/);
  assert.match(home, /Friends pay you by PayID/);
  assert.match(home, /Check your bank account/);
  assert.doesNotMatch(home, /Your word counts|Can I scan the receipt in a browser/);
  assert.equal(home.match(/<summary>/g)?.length, 6);
  assert.match(home, /mailto:wya\.devteam@gmail\.com/);
  assert.doesNotMatch(home, /deposit|no.show fine|wallet/i);
  assert.equal(home.match(/href="https:\/\/forms.gle\//g)?.length, 3);
});
test("all linked information pages and phone images ship with the export", () => {
  for (const route of ["privacy", "support"]) {
    assert.ok(home.includes('href="/' + route + '"'));
    assert.match(readFileSync("out/" + route + ".html", "utf8"), /mailto:wya\.devteam@gmail\.com/);
  }
  const images = [...home.matchAll(/<img[^>]*src="(\/screens\/[^"]+)"/g)];
  // Eight screens and four of their other states, each in light and dark.
  assert.equal(new Set(images.map(([, src]) => src)).size, 24);
  for (const [, src] of images) assert.ok(existsSync("out" + src));
  assert.match(home, /og:image/);
});
