// Turn the extracted numbers into thousands of right and wrong guesses, judged with the site's own code.
//   node score.mjs <folder with the extracted data>
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { bare, meanings, relatives } from "../web/public/family.js";
import { NEUTRAL, PERSON, compare, dot } from "../web/public/maths.js";
import { ABOVE, NAMES, PLACE, THINGS } from "../web/public/words.js";

const from = process.argv[2] ?? "out";
const read = (name) => {
  const all = [];
  for (const file of readdirSync(from).filter((f) => new RegExp(`^${name}-\\d+\\.json$`).test(f))) {
    const ids = JSON.parse(readFileSync(`${from}/${file}`)), raw = readFileSync(`${from}/${file.replace("json", "bin")}`);
    const numbers = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
    ids.forEach((id, i) => (all[id] = numbers.subarray(i * 512, (i + 1) * 512)));
  }
  return all;
};
let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = (list, n) => { const from = [...list], out = []; while (from.length && out.length < n) out.push(from.splice(Math.floor(random() * from.length), 1)[0]); return out; };

// The word list's numbers, as shipped. For words the site doesn't know, it uses the compressed text model.
const packed = new Int8Array(readFileSync("../web/public/words.bin")), rough = new Float32Array(readFileSync(from + "/rough.bin").buffer.slice(0));
const unit = (v) => { const l = Math.sqrt(dot(v, v)); return Float32Array.from(v, (x) => x / l); };
const things = THINGS.map((_, i) => unit(packed.subarray(i * 512, (i + 1) * 512)));
const photos = JSON.parse(readFileSync(from + "/photos.json"));
const thingAt = new Map(THINGS.map((t, i) => [bare(t), i]));
const { imagenet } = JSON.parse(readFileSync("../tools/classes.json"));

const upNames = (i, levels) => { // names of what is above a thing, a few levels up
  let edge = [PLACE[i]], seen = new Set(edge), out = new Set();
  for (let l = 0; l < levels; l++) { edge = edge.flatMap((n) => ABOVE[n]).filter((n) => !seen.has(n) && seen.add(n)); for (const n of edge) NAMES[n].split("|").filter(Boolean).forEach((x) => out.add(x)); }
  return [...out].filter((x) => meanings(x).length && relatives(x).inside.has(i));
};
const related = (a, b) => { const r = relatives(bare(THINGS[a])); return r.inside.has(b) || r.broader.has(b); };
const near = (i) => { const up = upNames(i, 3); const close = new Set(up.slice(0, 6).flatMap((x) => { const r = relatives(x).inside; return r.size < 60 ? [...r] : []; })); return [...close].filter((j) => !related(i, j) && !related(j, i)); };

const rows = [], people = [];
function judgeAll(photo, set, id, right, wrongNear, wrongFar) {
  const s = (v) => 100 * dot(photo, v), all = things.map(s);
  const base = NEUTRAL.reduce((sum, t) => sum + s(extra.get(t)), 0) / NEUTRAL.length;
  for (const [kind, labels] of [["own", right.own], ["broad", right.broad], ["near", wrongNear], ["far", wrongFar]])
    for (const label of labels) {
      const c = compare(label, -Infinity, all, base);
      rows.push({ set, id, kind, label, gap: +c.gap.toFixed(3), margin: +c.margin.toFixed(3), rival: THINGS[c.rival], known: true, size: c.inside.size });
      // The same guess, pretending the site has never heard of the word.
      const i = thingAt.get(label); if (i === undefined || kind === "broad") continue;
      const own = s(rough.subarray(i * 512, (i + 1) * 512)); let top = -Infinity, rival;
      all.forEach((v, j) => { if (!c.inside.has(j) && v > top) { top = v; rival = j; } });
      rows.push({ set, id, kind, label, gap: +(own - top).toFixed(3), margin: +(own - base).toFixed(3), rival: THINGS[rival], known: false, size: 1 });
    }
  return { all, base };
}
const extra = new Map([...NEUTRAL, ...PERSON].map((t, i) => [t, unit(packed.subarray((THINGS.length + i) * 512, (THINGS.length + i + 1) * 512))]));

const classes = imagenet.map((n) => thingAt.get(bare(n)));
let top1 = 0, counted = 0;
read("imagenet").forEach((photo, id) => {
  const i = classes[id]; if (i === undefined) return;
  const far = pick(classes.filter((j) => j !== undefined && !related(i, j) && !related(j, i)), 3).map((j) => bare(THINGS[j]));
  const { all } = judgeAll(photo, "imagenet", id, { own: [bare(THINGS[i])], broad: pick(upNames(i, 9), 2) }, pick(near(i), 2).map((j) => bare(THINGS[j])), far);
  const best = all.indexOf(Math.max(...all)), r = relatives(bare(THINGS[i])); counted++; if (r.inside.has(best) || r.broader.has(best)) top1++;
});
console.log("ImageNet: best of", THINGS.length, "things is right for", top1, "of", counted);
const cocoNames = [...new Set(photos.coco.flatMap((p) => p.boxes.map((b) => b.name)))];
read("coco").forEach((photo, id) => {
  const p = photos.coco[id], share = (b) => b.area / (p.w * p.h), side = Math.min(p.w, p.h), left = (p.w - side) / 2, top = (p.h - side) / 2;
  const present = new Set(p.boxes.map((b) => b.name));
  const main = p.boxes.filter((b) => !b.crowd && b.name !== "person" && share(b) > 0.12 && b.box[0] + b.box[2] / 2 > left && b.box[0] + b.box[2] / 2 < left + side && b.box[1] + b.box[3] / 2 > top && b.box[1] + b.box[3] / 2 < top + side).sort((a, b) => b.area - a.area)[0];
  const person = p.boxes.filter((b) => b.name === "person").reduce((sum, b) => sum + share(b), 0);
  const absent = cocoNames.filter((n) => n !== "person" && ![...present].some((q) => q === n || [...relatives(q).inside].some((i) => relatives(n).inside.has(i))));
  let all;
  if (main) {
    const i = [...relatives(main.name).inside].find((j) => bare(THINGS[j]) === main.name) ?? [...relatives(main.name).inside][0];
    const siblings = new Set(near(i).map((j) => bare(THINGS[j])));
    ({ all } = judgeAll(photo, "coco", id, { own: [main.name], broad: pick(upNames(i, 9), 1) }, pick(absent.filter((n) => siblings.has(n)), 1), pick(absent.filter((n) => !siblings.has(n)), 2)));
  } else all = things.map((v) => 100 * dot(photo, v));
  const best = Math.max(...all.filter((_, i) => !/^a (person|group of people)$/.test(THINGS[i])));
  people.push({ id, share: +person.toFixed(3), gap: +(Math.max(...PERSON.map((t) => 100 * dot(photo, extra.get(t)))) - best).toFixed(3), top: THINGS[all.indexOf(best)] });
});
writeFileSync(from + "/rows.json", JSON.stringify({ rows, people }));
console.log(rows.length, "guesses;", people.length, "photos checked for people");
