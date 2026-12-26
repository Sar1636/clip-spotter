// Runs in the browser: turn every test photo into CLIP's numbers with the site's own code.
import { loadEyes, look, middle } from "/clip.js";
import { windowsFor } from "/maths.js";

const save = (name, data) => fetch("/save/" + name, { method: "POST", body: data });
const small = (v) => Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round(x * 400)))); // no value is above 0.3 in practice, except two
const picture = async (path) => createImageBitmap(await (await fetch(path)).blob());
const lane = +new URLSearchParams(location.search).get("lane"), lanes = +new URLSearchParams(location.search).get("lanes");
const mine = (list) => list.map((item, i) => [item, i]).filter(([, i]) => i % lanes === lane);

async function run() {
  await loadEyes();
  const photos = await (await fetch("/data/photos.json")).json();
  const log = (text) => console.log(`lane ${lane}: ${text}`);

  for (const [name, folder] of [["imagenet", "imagenet/"], ["coco", "coco/"]]) {
    const out = [], ids = [];
    for (const [photo, i] of mine(photos[name])) {
      try {
        const bitmap = await picture("/data/" + folder + (photo.file ?? photo));
        out.push(await look(bitmap, middle(bitmap)));
        ids.push(i);
        bitmap.close();
      } catch (error) { log("skipped " + (photo.file ?? photo) + " " + error.message); }
    }
    const all = new Float32Array(out.length * 512);
    out.forEach((v, i) => all.set(v, i * 512));
    await save(`${name}-${lane}.bin`, all);
    await save(`${name}-${lane}.json`, JSON.stringify(ids));
    log(name);
  }
  const parts = [], ids = [];
  for (const [photo, i] of mine(photos.spot)) {
    try {
      const bitmap = await picture("/data/coco/" + photo.file);
      const pieces = [];
      for (const w of windowsFor(bitmap.width, bitmap.height)) pieces.push(small(await look(bitmap, w)));
      parts.push(...pieces);
      ids.push([i, bitmap.width, bitmap.height, pieces.length]);
      bitmap.close();
    } catch (error) { log("skipped " + photo.file + " " + error.message); }
  }
  await save(`spot-${lane}.bin`, new Blob(parts));
  await save(`spot-${lane}.json`, JSON.stringify(ids));
  log("spot");
}
run().then(() => (document.title = "done"), (error) => { console.error(error); document.title = "failed"; });
