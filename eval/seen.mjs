// How often does the spotlight say it can see something that is there, or isn't? Uses the odd-numbered photos.
//   node seen.mjs <folder with the extracted data>
import { readFileSync, readdirSync } from "node:fs";
import { relatives } from "../web/public/family.js";
import { NEUTRAL, dot, findSpot, windowsFor } from "../web/public/maths.js";
import { THINGS } from "../web/public/words.js";

const from = process.argv[2] ?? "out", unit = (v) => { const l = Math.sqrt(dot(v, v)); return Float32Array.from(v, (x) => x / l); };
const packed = new Int8Array(readFileSync("../web/public/words.bin")), word = (i) => unit(packed.subarray(i * 512, (i + 1) * 512));
const neutral = NEUTRAL.map((_, i) => word(THINGS.length + i)), photos = JSON.parse(readFileSync(from + "/photos.json"));
const names = [...new Set(photos.coco.flatMap((p) => p.boxes.map((b) => b.name)))].filter((n) => n !== "person" && relatives(n).inside.size).sort();
const vectors = new Map(names.map((n) => [n, [...relatives(n).inside].map(word)]));
const count = { there: [0, 0], absent: [0, 0] };
for (const file of readdirSync(from).filter((f) => /^spot-\d+\.json$/.test(f))) {
  const raw = new Int8Array(readFileSync(`${from}/${file.replace("json", "bin")}`));
  let at = 0;
  for (const [n, width, height, pieces] of JSON.parse(readFileSync(`${from}/${file}`))) {
    const looks = Array.from({ length: pieces }, (_, k) => unit(raw.subarray((at + k) * 512, (at + k + 1) * 512)));
    at += pieces;
    if (n % 2 === 0) continue;
    const { target, boxes } = photos.spot[n], base = looks.map((p) => neutral.reduce((s, v) => s + dot(p, v), 0) / neutral.length);
    const inside = (name) => relatives(name).inside;
    const absent = names.filter((name) => !boxes.some((b) => b.name === name || [...inside(b.name)].some((i) => inside(name).has(i))));
    const seen = (name) => findSpot(windowsFor(width, height), looks.map((p, k) => 100 * (Math.max(...vectors.get(name).map((v) => dot(p, v))) - base[k])), width, height).chance >= 0.5;
    for (const [kind, list] of [["there", vectors.has(target.name) ? [target.name] : []], ["absent", [0, 1, 2, 3].map((k) => absent[(n * 7 + k * 17) % absent.length])]])
      for (const name of list) { count[kind][1]++; count[kind][0] += seen(name); }
  }
}
for (const [kind, [yes, all]] of Object.entries(count)) console.log(`spotlight, ${kind}: says it can see it ${yes} of ${all} (${((100 * yes) / all).toFixed(0)}%)`);
