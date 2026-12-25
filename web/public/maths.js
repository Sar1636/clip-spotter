// The sums behind the results, kept apart from the page and the model so they can be tested.

import { bare, isKindOf, KINDS, relatives } from "./family.js";
import { THINGS } from "./words.js";

export const NEUTRAL = ["a photo", "a background", "something"];

export const dot = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

export function softmax(values) {
  const top = Math.max(...values);
  const powers = values.map((v) => Math.exp(v - top));
  const total = powers.reduce((a, b) => a + b, 0);
  return powers.map((p) => p / total);
}

/** Overlapping squares that cover the photo at two sizes: [x, y, side]. */
export function windowsFor(width, height) {
  const windows = [];
  for (const share of [0.65, 0.4]) {
    const side = Math.max(Math.min(width, height) * share, Math.max(width, height) / 8);
    const steps = (length) => Math.max(1, Math.ceil((length - side) / (side * 0.5)) + 1);
    const [nx, ny] = [steps(width), steps(height)];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        windows.push([nx > 1 ? ((width - side) * i) / (nx - 1) : 0, ny > 1 ? ((height - side) * j) / (ny - 1) : 0, side]);
  }
  return windows;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
/*
 * Turning similarities into honest chances. Fitted on half of the test photos (ImageNet samples and
 * COCO) and checked on the other half: see eval/ and the README. Right and wrong guesses were
 * weighted equally, so a chance of 50% means "no idea".
 */
const FIT = { known: [0.676, -0.017, 3.128], unknown: [0.654, -0.027, 3.611], spot: [0.843, -4.452] };
export const SURE = 0.75, DOUBT = 0.25;
export const chanceOf = ({ known, gap, margin }) => {
  const [g, m, start] = known ? FIT.known : FIT.unknown;
  return sigmoid(g * Math.min(6, Math.max(-14, gap)) + m * margin + start);
};

/**
 * Turn each piece's margin into a map of light. Every strong piece adds a soft glow at its
 * centre. Returns a small grid of values from 0 to 1, plus the brightest point (0 to 1 each way).
 */
export function findSpot(windows, margins, width, height) {
  const best = Math.max(...margins);
  const smallest = Math.min(...windows.map((w) => w[2]));
  const cell = Math.max(width, height) / 48;
  const columns = Math.max(1, Math.round(width / cell)), rows = Math.max(1, Math.round(height / cell));
  const light = new Float32Array(columns * rows);
  windows.forEach(([x, y, side], n) => {
    const strength = Math.exp((margins[n] - best) / 0.5) * (smallest / side) ** 2;
    if (strength < 1e-3) return;
    const spread = 2 * (0.3 * side) ** 2;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const dx = ((i + 0.5) / columns) * width - x - side / 2, dy = ((j + 0.5) / rows) * height - y - side / 2;
        light[j * columns + i] += strength * Math.exp(-(dx * dx + dy * dy) / spread);
      }
  });
  let peak = 0;
  light.forEach((v, i) => { if (v > light[peak]) peak = i; });
  const top = light[peak];
  return {
    chance: sigmoid(FIT.spot[0] * best + FIT.spot[1]), columns, rows, light: light.map((v) => v / top),
    x: ((peak % columns) + 0.5) / columns, y: (Math.floor(peak / columns) + 0.5) / rows,
  };
}

/** Where a point is, in words, for people who can't see the light. */
export function placeName(x, y) {
  const row = y < 0.36 ? "top" : y > 0.64 ? "bottom" : "";
  const column = x < 0.36 ? "left" : x > 0.64 ? "right" : "";
  return row && column ? `${row} ${column}` : row || column ? `${row || column} side` : "middle";
}

const OPEN = /\b(scene|mood|feeling|vibe|style|photo|picture|image|day|night|party|colou?rs?|something|anything|object|thing|item)\b/i;
const PEOPLE = /^(person|people|human|group of people|crowd)$/;
// Used only in eval/, to compare with the detector in person.bin.
export const PERSON = ["a person", "a group of people", "a man", "a woman", "a child", "a person wearing clothes",
  "the face of a person", "a man wearing a costume", "a woman wearing a dress", "people at an event"];

/**
 * How one label compares with everything else on the list.
 * score: the label's own similarity to the photo, needed only if the word isn't known.
 * things: the similarity of each of THINGS. neutral: the average similarity of the neutral words.
 */
export function compare(label, score, things, neutral) {
  let { known, inside, broader } = relatives(label);
  if (!known && /\s/.test(bare(label))) { // "a red hat" is not on the list, but hats are
    const tail = relatives(label.trim().split(/\s+/).at(-1));
    if (tail.known) broader = new Set([...tail.inside, ...tail.broader]);
  }
  let own = known ? -Infinity : score, rival = -1;
  things.forEach((s, i) => {
    if (inside.has(i)) own = Math.max(own, s);
    else if (!broader.has(i) && (rival < 0 || s > things[rival])) rival = i;
  });
  return { known, inside, broader, gap: own - things[rival], margin: own - neutral, rival };
}

/** The best description on the list: as exact as the evidence allows ("a dog" if the breed is unclear). */
export function describe(things, skip = new Set()) {
  const top = Math.max(...things), weight = things.map((s) => Math.exp(s - top)), total = weight.reduce((a, b) => a + b, 0);
  const share = new Float64Array(things.length), size = new Uint16Array(things.length);
  weight.forEach((w, i) => { for (const kind of KINDS[i]) { share[kind] += w / total; size[kind]++; } });
  let best = -1;
  share.forEach((s, i) => { if (!skip.has(i) && s >= 0.5 && (best < 0 || size[i] < size[best] || (size[i] === size[best] && s > share[best]))) best = i; });
  if (best < 0) things.forEach((s, i) => { if (!skip.has(i) && (best < 0 || s > things[best])) best = i; });
  return best;
}

const animal = (label) => { const { known, inside } = relatives(label); return known && [...inside].some((i) => isKindOf(i, "animal")); };
/**
 * Judge every label by itself. own: each label's similarity (only used for unknown words).
 * person: the chance that the photo shows someone. Returns the labels with their chances, best first,
 * and what the photo looks like instead if none of them fits.
 */
export function assess(labels, own, things, neutral, person = 0) {
  const alone = labels.length === 1;
  const people = person >= 0.5;
  // Only everyday objects, such as "a red hat", are checked in photos of people. Models like CLIP
  // can't say anything fair or reliable about the people themselves.
  const allowed = (label) => {
    if (PEOPLE.test(bare(label))) return true;
    const tail = relatives(label).known ? label : label.trim().split(/\s+/).at(-1);
    return relatives(tail).known && !animal(tail) && !PEOPLE.test(bare(tail));
  };
  if (people && !labels.some(allowed)) return { answer: "person", results: [], asked: labels[0], alone };
  const open = labels.some((l) => !relatives(l).known && OPEN.test(l));
  if (open) {
    // "A calm scene" can't be right or wrong, so these are only ranked against each other.
    const all = labels.map((l, i) => (relatives(l).known ? Math.max(...[...relatives(l).inside].map((j) => things[j])) : own[i]));
    const shares = softmax(all);
    const results = labels.map((label, i) => ({ label, score: shares[i] })).sort((a, b) => b.score - a.score);
    return { answer: "open", results, asked: results[0].label, alone, ranked: true };
  }
  const judged = labels.filter((l) => !people || allowed(l)).map((label) => {
    const c = compare(label, own[labels.indexOf(label)], things, neutral);
    return { label, score: PEOPLE.test(bare(label)) ? person : chanceOf(c), c };
  }).sort((a, b) => b.score - a.score);
  const [top] = judged, { inside, broader } = top.c;
  const answer = top.score >= SURE ? "yes" : top.score <= DOUBT ? "no" : "maybe";
  const out = { answer, asked: top.label, alone, results: judged.map(({ label, score }) => ({ label, score })) };
  if (answer === "yes") {
    // Offer something more exact than "an animal", if there is one.
    const exact = describe(things);
    if (inside.size > 1 && inside.has(exact) && bare(THINGS[exact]) !== bare(top.label) && !labels.some((l) => relatives(l).inside.has(exact) && l !== top.label)
      && relatives(THINGS[exact]).inside.size < inside.size) out.exact = THINGS[exact];
    return out;
  }
  const better = people ? THINGS.indexOf("a person") : describe(things, new Set([...inside, ...broader]));
  out.better = THINGS[better];
  if (alone) {
    const chance = people ? person : chanceOf(compare(out.better, 0, things, neutral));
    out.results = [...out.results, { label: out.better, score: chance }].sort((a, b) => b.score - a.score);
  }
  return out;
}

const say = (label) => THINGS.find((t) => bare(t) === bare(label)) ?? (/^(a|an|the|some|my)\s/i.test(label) ? label : `“${label}”`);

/** The headline for an answer from assess(). */
export function verdict({ answer, results, asked, alone, better, exact, ranked }) {
  const label = say(asked), [first, second] = results;
  if (answer === "person") return { headline: "I see a person", note: "In photos of people I only check objects, not the people themselves.", person: true };
  const sure = first && `I'm about ${percent(Math.min(0.99, first.score))} sure.`;
  if (ranked) {
    const gap = second ? (first.score - second.score) * 100 : 100;
    if (alone) return { headline: `I can't check ${label}`, note: "That isn't something I can call right or wrong. Try naming an object, an animal or a place." };
    if (gap < 10) return { close: true, headline: `Too close to call: ${first.label} or ${second.label}`, note: "These are only compared with each other." };
    return { headline: `Closest: ${first.label}`, note: "These are only compared with each other." };
  }
  if (alone) {
    if (answer === "yes") return { headline: `Yes, that looks like ${label}`, note: exact ? `More exactly, I'd say ${exact}.` : sure };
    if (answer === "no") return { headline: `No, that doesn't look like ${label}`, note: `It looks more like ${better}.`, wrong: true };
    return { headline: `I'm not sure that's ${label}`, note: `It could be, but I'd sooner say ${better}.` };
  }
  if (answer === "no") return { headline: "None of those look right", note: `It looks more like ${better}.`, wrong: true };
  if (answer === "maybe") return { headline: `Not sure, but maybe: ${first.label}`, note: `It's the best of your labels, but I'd sooner say ${better}.` };
  if (second?.score >= SURE) {
    const a = relatives(first.label), b = relatives(second.label);
    const kin = [...a.inside].some((i) => b.inside.has(i));
    if (kin) { // "a cat" and "an animal" can both be right: lead with the more exact one
      const [exactOne, other] = a.inside.size <= b.inside.size ? [first, second] : [second, first];
      return { headline: `I spot: ${exactOne.label}`, note: `${other.label[0].toUpperCase()}${other.label.slice(1)} fits too.` };
    }
    if (first.score - second.score < 0.1)
      return { close: true, headline: `Too close to call: ${first.label} or ${second.label}`, note: "Both fit well. Add detail to those labels to separate them." };
  }
  return { headline: `I spot: ${first.label}`, note: exact ? `More exactly, I'd say ${exact}.` : sure };
}

export const percent = (n) => (n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0) + "%";
