// Builds web/public/words.js: the things the app can suggest, and how words relate to each other
// ("a retriever is a dog, a dog is an animal"). Relations come from WordNet 3.1.
//   cd tools && npm install && npm run words
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { EXTRA, GROUPS, OMIT, SAME, THINGS, UNCOUNTED } from "./words-by-hand.js";

const dict = createRequire(import.meta.url)("wordnet-db").path + "/";
const lines = (name) => readFileSync(dict + name, "latin1").split("\n").filter((l) => l && l[0] !== " ");
const synsets = new Map(lines("data.noun").map((line) => {
  const p = line.split(" | ")[0].split(" "), count = parseInt(p[3], 16), at = 4 + 2 * count, up = [];
  for (let i = 0; i < +p[at]; i++) if (["@", "@i"].includes(p[at + 1 + 4 * i])) up.push(p[at + 2 + 4 * i]);
  return [p[0], { kind: +p[1], names: Array.from({ length: count }, (_, i) => p[4 + 2 * i].replaceAll("_", " ")), up }];
}));
const senses = new Map(lines("index.noun").map((line) => {
  const p = line.trim().split(" ");
  return [p[0].replaceAll("_", " "), p.slice(-+p[2])];
}));
const ancestors = (id, seen = new Set()) => {
  for (const up of synsets.get(id)?.up ?? []) if (!seen.has(up)) { seen.add(up); ancestors(up, seen); }
  return seen;
};
const one = (name) => senses.get(name.toLowerCase())?.[0];
const primate = senses.get("primate").find((id) => synsets.get(id).kind === 5), human = one("person");

// Kinds of noun, best first: animal 5, artifact 6, food 13, natural object 17, plant 20, substance 27.
const ANIMALS = [5], MADE = [6, 13, 20, 17];
function sense(name, kinds) {
  const ids = senses.get(name.toLowerCase()) ?? senses.get(name.toLowerCase().replace(/s$/, "")) ?? [];
  for (const depth of [3, 12]) for (const kind of kinds) for (const id of ids.slice(0, depth)) if (synsets.get(id).kind === kind && !synsets.get(id).names.includes("Grus")) return id;
  return ids[0];
}

const { imagenet, coco } = JSON.parse(readFileSync("classes.json"));
const wanted = new Map(); // plain name -> { phrase, id }
const bare = (t) => t.toLowerCase().replace(/^(a|an|the|some) /, "");
const phrase = (n) => (UNCOUNTED.has(n.toLowerCase()) ? n : `${/^([aio]|e(?!uro)|u(?!ni|su|ke|te|s))/i.test(n) ? "an" : "a"} ${n}`);
const add = (text, id) => { if (!wanted.has(bare(text)) && !OMIT.has(bare(text))) wanted.set(bare(text), { phrase: text, id }); };
const animalNames = new Set([...GROUPS.animal]);
for (const t of THINGS) add(t, sense(bare(t), animalNames.has(bare(t)) ? ANIMALS : MADE));
for (const n of EXTRA) add(phrase(n), sense(n, [6, 13, 20, 17, 5]));
imagenet.forEach((n, i) => add(phrase(n), sense(n, i < 398 ? ANIMALS : i < 924 ? [6, 17, 13, 20] : [13, 20, 17, 6, 27])));
for (const n of coco) add(phrase(n), sense(n, [5, 6, 13, 20]));

// Leave out apes, monkeys and people. See web/public/maths.js for how people are handled.
for (const [n, { id }] of wanted)
  if (id && !["person", "group of people"].includes(n) && [id, ...ancestors(id)].some((a) => a === primate || a === human)) wanted.delete(n);

// The graph: every thing, everything above it, and the groups and synonyms added by hand.
const VAGUE = new Set("entity|physical entity|abstraction|object|whole|matter|causal agent|artifact|instrumentality|thing|physical object|unit|article|natural object|part|substance|way|covering|structure|device|conveyance|implement|equipment|container|commodity|organism|living thing|relation|group|attribute|solid|line|surface|psychological feature|cognition|content".split("|"));
const names = [], parents = [], number = new Map();
const node = (key, ns) => {
  if (!number.has(key)) { number.set(key, names.length); names.push(new Set(ns)); parents.push(new Set()); }
  return number.get(key);
};
function wordnetNode(id) {
  const known = number.has(id), { names: ns, up } = synsets.get(id);
  // Keep a name only where it is one of the usual meanings of the word.
  const n = node(id, ns.filter((x) => (senses.get(x.toLowerCase()) ?? []).indexOf(id) < 3).map((x) => x.toLowerCase()));
  if (!known) for (const u of up) if (!VAGUE.has(synsets.get(u).names[0]) && ![primate, human].includes(u)) parents[n].add(wordnetNode(u));
  return n;
}
const things = [], where = new Map();
for (const [name, { phrase, id }] of wanted) {
  const n = node("thing:" + name, [name]);
  if (id && !["person", "group of people"].includes(name)) {
    // The thing's own words may be the same as the WordNet entry's: link them both ways by merging names.
    const w = wordnetNode(id);
    const same = synsets.get(id).names.some((x) => x.toLowerCase() === name || x.toLowerCase() === name.replace(/s$/, ""));
    parents[n].add(w);
    if (same) parents[w].add(n);
  }
  things.push([phrase, n]);
  where.set(name, n);
}
// No entry of its own: "a fighter jet" is a jet. Skip the ones where that would be wrong.
const NOT = new Set(["rubber duck", "page of text", "group of people", "lantern festival", "action figure", "yoga mat", "bubble wrap", "drum kit", "first aid kit", "hot air balloon", "car wash", "phone box", "bird cage", "paw print", "chainlink fence"]);
for (const [name, { id }] of wanted) {
  const last = name.replace(/ of .*/, "").split(" ").at(-1);
  if (id || NOT.has(name) || last === name) continue;
  const head = where.get(last), any = senses.get(last)?.[0];
  if (head !== undefined) parents[where.get(name)].add(head);
  else if (any) parents[where.get(name)].add(wordnetNode(any));
}
for (const [group, members] of Object.entries(GROUPS)) {
  const g = where.get(group) ?? node("group:" + group, [group]);
  for (const m of members) { const at = where.get(m) ?? number.get("group:" + m); if (at === undefined) throw new Error(`${group}: ${m}`); if (at !== g) parents[at].add(g); }
}
// WordNet calls a lynx a cat. People don't.
for (const [low, high] of [["wildcat", "cat"]]) {
  const from = [...number].filter(([, n]) => names[n].has(low)).map(([, n]) => n), to = [...number].filter(([, n]) => names[n].has(high)).map(([, n]) => n);
  for (const f of from) for (const t of to) if (parents[f].delete(t)) for (const [key, n] of number) if (names[n].has("feline") && !names[n].has("cat")) parents[f].add(n);
}
for (const [other, name] of Object.entries(SAME)) { const at = where.get(name); if (at === undefined) throw new Error(name); names[at].add(other); }

const out = `// Made by tools/build-words.mjs. Don't edit by hand.
// THINGS: what the app can suggest, with each one's place in the graph.
// NAMES and ABOVE: for each entry, its names and the entries directly above it.
// Relations are from WordNet 3.1, Copyright 2011 Princeton University (see licences.txt).
export const THINGS = ${JSON.stringify(things.map((t) => t[0]))};
export const PLACE = ${JSON.stringify(things.map((t) => t[1]))};
export const NAMES = ${JSON.stringify(names.map((s) => [...s].join("|")))};
export const ABOVE = ${JSON.stringify(parents.map((s) => [...s]))};
`;
writeFileSync("../web/public/words.js", out);
console.log(things.length, "things,", names.length, "entries,", Math.round(out.length / 1024), "KB");
console.log("No WordNet entry:", [...wanted].filter(([, v]) => !v.id).map(([n]) => n).join(", "));
