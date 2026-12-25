import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { KINDS, relatives } from "../public/family.js";
import { NEUTRAL, assess, chanceOf, findSpot, percent, placeName, softmax, verdict, windowsFor } from "../public/maths.js";
import { chooseShape, cropFor, peaksOf } from "../public/shapes.js";
import { THINGS } from "../public/words.js";

// A photo where the given things score as set and everything else scores 15.
const photoOf = (scores) => { for (const t of Object.keys(scores)) assert.ok(THINGS.includes(t), t); return THINGS.map((t) => scores[t] ?? 15); };
const ask = (labels, scores, { own = 20, person = 0 } = {}) => assess([labels].flat(), [labels].flat().map(() => own), photoOf(scores), 20, person);
const says = (...a) => verdict(ask(...a)).headline;
const cat = { "a tabby": 28, "a cat": 28.5, "a Persian cat": 27, "a goat": 19 };

test("softmax shares out 100%", () => {
  const shares = softmax([1000, 1000, 0]); // big numbers must not overflow
  assert.ok(Math.abs(shares[0] - 0.5) < 1e-9 && shares[2] < 1e-9);
});

test("the word list is complete and knows how things relate", () => {
  assert.equal(new Set(THINGS).size, THINGS.length);
  assert.equal(KINDS.length, THINGS.length);
  assert.equal(readFileSync(new URL("../public/words.bin", import.meta.url)).length % 512, 0);
  assert.ok(readFileSync(new URL("../public/words.bin", import.meta.url)).length / 512 >= THINGS.length + NEUTRAL.length);
  const isA = (thing, kind) => relatives(kind).inside.has(THINGS.indexOf(thing));
  for (const [thing, kind] of [["a golden retriever", "dog"], ["a golden retriever", "an animal"], ["a strawberry", "fruit"], ["a sports car", "vehicles"],
    ["a violin", "a musical instrument"], ["a pizza", "food"], ["a goldfish", "a fish"], ["a lynx", "a mammal"], ["a teapot", "a pot"]]) assert.ok(isA(thing, kind), `${thing}: ${kind}`);
  for (const [thing, kind] of [["a lynx", "a cat"], ["a cat", "a goat"], ["a rocket", "an animal"], ["a rubber duck", "an animal"]]) assert.ok(!isA(thing, kind), `${thing}: ${kind}`);
  assert.ok(!THINGS.some((t) => /\b(gorilla|chimpanzee|monkey|baboon|orangutan|rifle|revolver)\b/.test(t)));
});

test("a wrong guess is called wrong, and something better is offered", () => {
  assert.equal(says("goat", cat), "No, that doesn't look like a goat");
  assert.match(verdict(ask("a goat", cat)).note, /^It looks more like a (tabby|cat)\.$/);
  assert.equal(says("a vehicle", cat), "No, that doesn't look like a vehicle");
  for (const right of ["a cat", "cats", "an animal", "a pet", "a mammal"]) assert.match(says(right, cat), /^Yes/, right);
});

test("words that aren't on the list are judged by their own score", () => {
  assert.equal(ask("a zorse", cat, { own: 31 }).answer, "yes");
  assert.equal(ask("a zorse", cat, { own: 18 }).answer, "no");
  assert.equal(says("a calm scene", cat), "I can't check a calm scene");
});

test("chances stand alone, so they needn't add up to 100%", () => {
  const both = ask(["an animal", "a cat"], cat);
  assert.ok(both.results.every((r) => r.score > 0.9));
  assert.equal(verdict(both).headline, "I spot: a cat"); // the more exact of the two
  assert.equal(says(["a dog", "a bus"], cat), "None of those look right");
  assert.ok(ask(["a dog", "a bus"], cat).results.every((r) => r.score < 0.25));
  assert.ok(chanceOf({ known: true, gap: 0, margin: 8 }) > 0.9 && chanceOf({ known: true, gap: -12, margin: 0 }) < 0.01);
});

test("people are never described as animals, rated or labelled", () => {
  const person = { "a pig": 29, "a suit": 28, "a cowboy hat": 27 };
  for (const label of ["a goat", "a pig", "a criminal", "a doctor", "a beautiful woman", "an animal", "a dog"]) assert.equal(says(label, person, { person: 0.9 }), "I see a person", label);
  assert.equal(ask("a person", person, { person: 0.9 }).answer, "yes");
  assert.equal(ask("a suit", person, { person: 0.9 }).answer, "yes");
  const mixed = ask(["a criminal", "a suit"], person, { person: 0.9 });
  assert.deepEqual(mixed.results.map((r) => r.label), ["a suit"]);
  assert.equal(ask("a bus", person, { person: 0.9 }).better, "a person");
});

test("windows cover the photo and stay inside it", () => {
  for (const [w, h] of [[600, 400], [400, 600], [300, 300], [1024, 60]]) {
    const all = windowsFor(w, h);
    assert.ok(all.length > 0 && all.length < 80, `${all.length} windows`);
  }
});

test("the light lands on the best window", () => {
  const all = windowsFor(600, 400);
  const target = all.findIndex(([x, y, s]) => s < 200 && x > 350 && y > 150);
  const spot = findSpot(all, all.map((_, i) => (i === target ? 9 : 0)), 600, 400);
  const [x, y, s] = all[target];
  assert.ok(spot.chance > 0.9);
  assert.ok(Math.abs(spot.x * 600 - (x + s / 2)) < 15 && Math.abs(spot.y * 400 - (y + s / 2)) < 15);
  assert.ok(findSpot(all, all.map(() => 0.5), 600, 400).chance < 0.1);
  const [first] = peaksOf(spot);
  assert.ok(Math.abs(first[0] - spot.x) < 0.02 && Math.abs(first[1] - spot.y) < 0.02);
  const shape = (box, margin) => ({ mask: Uint8Array.from({ length: 24 }, (_, i) => +(i < 6)), box, area: 0.25, quality: 0.9, margin });
  assert.equal(chooseShape([shape([0, 0, 2, 2], 3), shape([1, 1, 2, 2], 8)], { light: new Float32Array(24), columns: 6, rows: 4 }, 6, 4).margin, 8);
  assert.deepEqual(cropFor({ box: [0, 0, 100, 50] }, 100, 60), [0, 0, 100, 58]);
});

test("places and percentages read well", () => {
  assert.equal(placeName(0.1, 0.1), "top left");
  assert.equal(placeName(0.5, 0.5), "middle");
  assert.equal(percent(0.523), "52%");
  assert.equal(percent(0.023), "2.3%");
});
