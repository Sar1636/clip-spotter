import assert from "node:assert/strict";
import { test } from "node:test";
import { findSpot, judge, knownAs, percent, placeName, softmax, verdict, windowsFor } from "../public/maths.js";
import { GROUPS, SAME, THINGS } from "../public/things.js";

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

// A photo with nobody in it: the given things score as set, and every other thing scores 20.
const photoOf = (scores) => THINGS.map((t) => scores[t] ?? (/person|people/.test(t) ? 10 : 20));
const ask = (label, score, scores) => judge(label, score, photoOf(scores), 20);

test("a wrong guess is called wrong, and the right answer is offered", () => {
  const cat = { "a cat": 28, "a lynx": 26, "a goat": 22 };
  assert.deepEqual(ask("a goat", 22, cat), { answer: "no", better: "a cat" });
  assert.deepEqual(ask("Goats", 22, cat), { answer: "no", better: "a cat" });
  for (const right of ["a cat", "cat", "a kitten", "an animal", "a pet"]) assert.equal(ask(right, 25, cat).answer, "yes", right);
  assert.equal(ask("a vehicle", 21, cat).answer, "no");
  assert.equal(ask("a siamese", 27, cat).answer, "yes"); // a word we don't know, but it scores well
  assert.equal(ask("a calm scene", 21, cat).answer, "open"); // not something we can call wrong
  assert.equal(ask("a lynx", 26, cat).answer, "maybe");
});

test("broader and narrower names don't count against each other", () => {
  const fish = { "a goldfish": 30, "a fish": 28, "a lizard": 22 };
  assert.equal(ask("a fish", 28, fish).answer, "yes");
  assert.deepEqual(ask("a lizard", 22, fish), { answer: "no", better: "a goldfish" });
  assert.equal(ask("a parrot", 27, { "a bird": 28, "a parrot": 27 }).answer, "yes");
});

test("it doesn't claim a wrong answer when it recognises nothing", () => {
  assert.equal(ask("a goat", 17, { "a cat": 21, "a goat": 17 }).answer, "maybe");
});

test("people are never described as animals, rated or labelled", () => {
  const things = photoOf({ "a pig": 26.5, "a dress": 26, "a person": 22 });
  const about = (label, score) => judge(label, score, things, 20, 25.5).answer;
  for (const label of ["a goat", "a pig", "a criminal", "a doctor", "a beautiful woman", "an animal"]) assert.equal(about(label, 30), "person", label);
  assert.equal(about("a person", 22), "yes");
  assert.equal(about("a dress", 26), "yes");
  assert.equal(about("a red dress", 27), "yes");
  assert.equal(verdict(results(["a criminal", 1]), { answer: "person" }, "a criminal", true).headline, "I see a person");
});

test("headlines for one guess", () => {
  const r = results(["a cat", 0.95], ["a goat", 0.05]);
  const no = verdict(r, { answer: "no", better: "a cat" }, "goat", true);
  assert.equal(no.headline, "No, that doesn't look like a goat");
  assert.equal(no.note, "It looks more like a cat.");
  assert.equal(verdict(r, { answer: "yes" }, "a cat", true).headline, "Yes, that looks like a cat");
  assert.equal(verdict(r, { answer: "no", better: "a dog" }).headline, "None of those look right");
});

test("the word lists are tidy", () => {
  assert.equal(new Set(THINGS).size, THINGS.length);
  for (const [group, members] of Object.entries(GROUPS))
    for (const m of members) assert.equal(knownAs(m) === m, true, `${group}: ${m}`);
  for (const target of Object.values(SAME)) assert.ok(THINGS.some((t) => t.endsWith(target)), target);
});
