import assert from "node:assert/strict";
import { test } from "node:test";
import { findSpot, percent, placeName, softmax, verdict, windowsFor } from "../public/maths.js";

const results = (...pairs) => pairs.map(([label, score]) => ({ label, score }));

test("softmax shares out 100%", () => {
  const shares = softmax([1000, 1000, 0]); // big numbers must not overflow
  assert.ok(Math.abs(shares[0] - 0.5) < 1e-9 && shares[2] < 1e-9);
});

test("headlines are honest about close calls", () => {
  const fish = verdict(results(["a betta fish", 0.523], ["a goldfish", 0.444]));
  assert.equal(fish.headline, "Too close to call: a betta fish or a goldfish");
  assert.match(fish.note, /^Only 8 points apart/);
  assert.equal(verdict(results(["a dog", 0.97], ["a cat", 0.03])).headline, "I spot: a dog");
  assert.equal(verdict(results(["a dog", 0.4], ["a cat", 0.2])).headline, "Not sure, but maybe: a dog");
  assert.equal(verdict(results(["something else", 0.9], ["a cat", 0.1])).headline, "None of those, I think");
});

test("windows cover the photo and stay inside it", () => {
  for (const [w, h] of [[600, 400], [400, 600], [300, 300], [1024, 60]]) {
    const all = windowsFor(w, h);
    assert.ok(all.length > 0 && all.length < 80, `${all.length} windows`);
    assert.ok(Math.abs(Math.max(...all.map(([x, , s]) => x + s)) - w) < 1 || w < h);
  }
});

test("the light lands on the best window", () => {
  const all = windowsFor(600, 400);
  const target = all.findIndex(([x, y, s]) => s < 200 && x > 350 && y > 150);
  const spot = findSpot(all, all.map((_, i) => (i === target ? 5 : 0)), 600, 400);
  const [x, y, s] = all[target];
  assert.ok(spot.seen);
  assert.ok(Math.abs(spot.x * 600 - (x + s / 2)) < 15 && Math.abs(spot.y * 400 - (y + s / 2)) < 15);
  assert.equal(Math.max(...spot.light), 1);
  assert.equal(findSpot(all, all.map(() => 0.5), 600, 400).seen, false);
});

test("places and percentages read well", () => {
  assert.equal(placeName(0.1, 0.1), "top left");
  assert.equal(placeName(0.5, 0.5), "middle");
  assert.equal(placeName(0.9, 0.5), "right side");
  assert.equal(percent(0.523), "52%");
  assert.equal(percent(0.023), "2.3%");
});
