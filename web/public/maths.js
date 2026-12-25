// The sums behind the results, kept apart from the page and the model so they can be tested.

import { GROUPS, SAME, THINGS } from "./things.js";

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

// How far the best piece must beat the neutral words before we say we see it. Set by trying
// 15 phrases on the three sample photos: things in the photo reached 2.1 or more, others 1.3 or less.
export const SEEN = 1.7;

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
    seen: best >= SEEN, columns, rows, light: light.map((v) => v / top),
    x: ((peak % columns) + 0.5) / columns, y: (Math.floor(peak / columns) + 0.5) / rows,
  };
}

/** Where a point is, in words, for people who can't see the light. */
export function placeName(x, y) {
  const row = y < 0.36 ? "top" : y > 0.64 ? "bottom" : "";
  const column = x < 0.36 ? "left" : x > 0.64 ? "right" : "";
  return row && column ? `${row} ${column}` : row || column ? `${row || column} side` : "middle";
}

const bare = (label) => label.toLowerCase().trim().replace(/^(a|an|the|some|my)\s+/, "").replace(/\s+/g, " ");
const NAMES = THINGS.map(bare);
/** The plain name we know a label by, or null: "Goats" and "a goat" are both "goat". */
export function knownAs(label) {
  const name = bare(label);
  for (const form of [name, name.replace(/s$/, ""), name.replace(/es$/, ""), name.replace(/ies$/, "y")]) {
    if (SAME[form]) return SAME[form];
    if (NAMES.includes(form) || GROUPS[form]) return form;
  }
  return null;
}
export const sameThing = (a, b) => bare(a) === bare(b) || (knownAs(a) !== null && knownAs(a) === knownAs(b));
const PEOPLE = ["person", "group of people"];
const OPEN = /\b(scene|mood|feeling|vibe|style|photo|picture|image|day|night|party|colou?rs?|something|anything|object|thing|item)\b/i;

/**
 * Does one label fit the photo by itself? Compares it with everyday things.
 * score: the label's similarity. things: the similarity of each of THINGS. neutral: the average
 * similarity of the neutral words. person: the best similarity of the PERSON phrases.
 * The cut-offs were chosen on 41 labelled photos and checked on 40 others.
 * Returns { answer, better }: "yes", "no" or "maybe", with what fits best instead; "open" for labels
 * that can't be called wrong; or "person" when the photo shows people and the label is about them.
 */
export function judge(label, score, things, neutral, person = -Infinity) {
  const name = knownAs(label), inside = GROUPS[name] ?? new Set();
  const ranked = NAMES.map((n, i) => ({ n, thing: THINGS[i], score: things[i] }))
    .filter((r) => !PEOPLE.includes(r.n)).sort((a, b) => b.score - a.score);
  const people = Math.max(person, ...PEOPLE.map((n) => things[NAMES.indexOf(n)]));
  if (people > ranked[0].score - 2) {
    // Only everyday objects, such as "a red hat", are checked in photos of people. Models like
    // CLIP can't say anything fair or reliable about the people themselves.
    if (PEOPLE.includes(name) || GROUPS[name]?.has("person")) return { answer: "yes" };
    const kind = name ?? knownAs(label.trim().split(/\s+/).at(-1));
    if (!kind || kind === "animal" || GROUPS.animal.has(kind) || !NAMES.includes(kind)) return { answer: "person" };
  }
  const best = ranked[0];
  if (name && (best.n === name || inside.has(best.n))) return { answer: "yes" };
  if (!name && OPEN.test(label)) return { answer: "open" };
  // Something broader than the label ("a bird" for "a parrot") doesn't count against it.
  const rival = ranked.find((r) => !(name && GROUPS[r.n]?.has(name)) && r.n !== name);
  const own = Math.max(score, ...ranked.filter((r) => r.n === name || inside.has(r.n)).map((r) => r.score));
  const gap = own - rival.score;
  const [yes, no] = name ? [-0.7, -2.5] : [-2.5, -4];
  if (gap >= yes) return { answer: "yes" };
  const indoors = GROUPS.room.has(rival.n) && (name === "furniture" || GROUPS.furniture.has(name)); // a sofa in a bedroom
  return { answer: gap <= no && rival.score - neutral >= 2 && !indoors ? "no" : "maybe", better: rival.thing };
}

const say = (label) => {
  const at = NAMES.indexOf(bare(label));
  return at >= 0 ? THINGS[at] : /^(a|an|the|some|my)\s/i.test(label) ? label : `“${label}”`;
};

/** The headline for a set of results, best first. check is what judge() said about the top label. */
export function verdict(results, check = { answer: "open" }, asked = results[0].label, alone = false) {
  const label = say(asked), { answer, better } = check;
  if (answer === "person") return { headline: "I see a person", note: "I only check objects in photos of people, not the people themselves.", person: true };
  if (alone) {
    if (answer === "yes") return { headline: `Yes, that looks like ${label}`, note: "" };
    if (answer === "no") return { headline: `No, that doesn't look like ${label}`, note: `It looks more like ${better}.`, wrong: true };
    return { headline: `I'm not sure that's ${label}`, note: better ? `It could be, but ${better} fits better.` : "Add another label to compare it with." };
  }
  if (answer === "no") return { headline: "None of those look right", note: `It looks more like ${better}. The closest of yours is ${label}.`, wrong: true };
  const [first, second] = results;
  const gap = (first.score - second.score) * 100;
  if (gap < 10)
    return {
      close: true, headline: `Too close to call: ${first.label} or ${second.label}`,
      note: `Only ${gap.toFixed(gap < 1 ? 1 : 0)} points apart. Add detail to those labels to separate them.`,
    };
  if (answer === "maybe") return { headline: `Not sure, but maybe: ${first.label}`, note: `It's the best of your labels, but ${better} fits better.` };
  if (first.score < 0.5) return { headline: `Not sure, but maybe: ${first.label}`, note: "" };
  return { headline: `I spot: ${first.label}`, note: "" };
}

export const percent = (n) => (n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0) + "%";
