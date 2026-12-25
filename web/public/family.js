// How words relate: a retriever is a dog, and a dog is an animal. Built on words.js.
import { ABOVE, NAMES, PLACE, THINGS } from "./words.js";

export const bare = (label) => label.toLowerCase().trim().replace(/^(a|an|the|some|my)\s+/, "").replace(/\s+/g, " ");

const byName = new Map();
NAMES.forEach((names, n) => { for (const name of names.toLowerCase().split("|")) if (name) byName.set(name, [...(byName.get(name) ?? []), n]); });
const climb = (n, seen) => { for (const up of ABOVE[n]) if (!seen.has(up)) { seen.add(up); climb(up, seen); } return seen; };
const above = PLACE.map((n) => climb(n, new Set([n]))); // for each thing, itself and everything above it
const at = new Map(PLACE.map((n, i) => [n, i]));
/** For each thing, the things it is a kind of, itself included. */
export const KINDS = above.map((set, i) => [i, ...[...set].map((n) => at.get(n)).filter((j) => j !== undefined && j !== i)]);

/** The entries a label could mean: "Goats" and "a goat" find the same ones. Empty if unknown. */
export function meanings(label) {
  const name = bare(label);
  for (const form of [name, name.replace(/s$/, ""), name.replace(/es$/, ""), name.replace(/ies$/, "y")])
    if (byName.has(form)) return byName.get(form);
  return [];
}
/** Which things are a kind of this label, and which are broader than it. */
const looked = new Map();
export function relatives(label) {
  const key = bare(label);
  if (!looked.has(key)) {
    if (looked.size > 5000) looked.clear();
    looked.set(key, findRelatives(label));
  }
  return looked.get(key);
}
function findRelatives(label) {
  const own = meanings(label), inside = new Set(), broader = new Set();
  if (own.length) {
    const up = own.reduce((seen, n) => climb(n, seen), new Set());
    THINGS.forEach((_, i) => {
      if (own.some((n) => above[i].has(n))) inside.add(i);
      else if (up.has(PLACE[i])) broader.add(i);
    });
  }
  return { known: own.length > 0, inside, broader };
}
export const isKindOf = (i, name) => (byName.get(name) ?? []).some((n) => above[i].has(n));
