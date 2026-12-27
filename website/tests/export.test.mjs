import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const home = readFileSync("out/index.html", "utf8").replace(
  /<script[^>]*>[\s\S]*?<\/script>/g,
  "",
);
test("the static page offers the beta without the retired payment pitch", () => {
  assert.match(home, /Plans that/);
  assert.match(home, /PayID/);
  assert.match(home, /wya doesn’t hold or move money/);
  assert.doesNotMatch(home, /deposit|no.show fine|wallet/i);
  assert.equal(home.match(/href="https:\/\/forms.gle\//g)?.length, 2);
});
test("all linked information pages and phone images ship with the export", () => {
  for (const route of ["privacy", "support"]) {
    assert.ok(home.includes('href="/' + route + '"'));
    assert.ok(existsSync("out/" + route + ".html"));
  }
  const images = [...home.matchAll(/<img[^>]*src="(\/screens\/[^"]+)"/g)];
  // Eight screens, each in light and dark.
  assert.equal(new Set(images.map(([, src]) => src)).size, 16);
  for (const [, src] of images) assert.ok(existsSync("out" + src));
  assert.match(home, /og:image/);
});
