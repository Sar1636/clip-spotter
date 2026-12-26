// The model's side of the page. It runs on a background thread, so the page stays responsive.
// Photos and camera frames are never sent anywhere.
import { loadEyes, loadWords, look, middle, readText } from "./clip.js";
import { relatives } from "./family.js";
import { assess, dot, findSpot, windowsFor } from "./maths.js";
import { chooseShape, cropFor, peaksOf } from "./shapes.js";

const like = (picture, words) => 100 * dot(picture, words);

/** How a picture compares with the word list, and with any labels that aren't on it. */
async function judgePicture(picture, labels, report) {
  const words = await loadWords();
  const own = [];
  for (const label of labels) own.push(relatives(label).known ? 0 : like(picture, await readText(label, report)));
  const person = words.person, sum = dot(picture, person) + person[person.length - 1];
  return assess(labels, own, words.things.map((t) => like(picture, t)),
    words.neutral.reduce((total, n) => total + like(picture, n), 0) / words.neutral.length, 1 / (1 + Math.exp(-sum)));
}

let photo; // { key, bitmap, whole, windows, pieces, studied }
async function take(key, blob) {
  if (blob && photo?.key !== key) {
    photo?.bitmap.close();
    photo = { key, bitmap: await createImageBitmap(blob) };
  }
  return photo?.key === key ? photo : null; // null: a newer photo has replaced this one
}

const jobs = {
  async score({ key, blob, labels }, report) {
    const mine = await take(key, blob);
    if (!mine) return null;
    const start = performance.now();
    mine.whole ??= await look(mine.bitmap, middle(mine.bitmap));
    const model_ms = Math.round(performance.now() - start);
    return { ...(await judgePicture(mine.whole, labels, report)), model_ms };
  },

  async frame({ bitmap, labels }, report) {
    const picture = await look(bitmap, middle(bitmap));
    bitmap.close();
    return judgePicture(picture, labels, report);
  },

  // Look at overlapping pieces of the photo, find where the phrase fits best, then outline what's there.
  async find({ key, blob, phrase }, report) {
    const mine = await take(key, blob);
    if (!mine) return null;
    const { bitmap } = mine, { width, height } = bitmap;
    const words = await loadWords(), { known, inside } = relatives(phrase);
    const wanted = known ? [...inside].map((i) => words.things[i]) : [await readText(phrase, report)];
    const margin = (p) => Math.max(...wanted.map((w) => like(p, w))) - words.neutral.reduce((sum, n) => sum + like(p, n), 0) / words.neutral.length;

    mine.windows ??= windowsFor(width, height);
    mine.pieces ??= [];
    while (mine.pieces.length < mine.windows.length) {
      report({ stage: "search", percent: Math.round((mine.pieces.length / mine.windows.length) * 100) });
      mine.pieces.push(await look(bitmap, mine.windows[mine.pieces.length]));
    }
    const spot = findSpot(mine.windows, mine.pieces.map(margin), width, height);
    if (spot.chance < 0.5) return spot;

    try {
      report({ stage: "outline" });
      const { dimmed, shapesAt, study } = await import("./outline.js");
      mine.studied ??= await study(bitmap);
      const shapes = [];
      for (const [x, y] of peaksOf(spot))
        for (const shape of await shapesAt(mine.studied, x, y))
          shapes.push({ ...shape, margin: margin(await look(dimmed(bitmap, shape.mask), cropFor(shape, width, height))) });
      const best = chooseShape(shapes, spot, width, height);
      if (best) return { ...spot, mask: best.mask, width, height, x: (best.box[0] + best.box[2] / 2) / width, y: (best.box[1] + best.box[3] / 2) / height };
    } catch (error) { console.warn("No outline:", error); } // the soft light still works
    return spot;
  },
};

// Clear out what earlier versions of the site kept: the damaged text model and a word list.
caches.delete("spot-it").catch(() => {});
caches.open("transformers-cache").then((c) => c.delete(self.location.origin + "/api/model/onnx/text_model_quantized.onnx")).catch(() => {});

let queue = Promise.resolve(); // one job at a time
onmessage = ({ data: { id, job, ...input } }) => {
  const report = (progress) => postMessage({ id, progress });
  queue = queue.then(async () => {
    try {
      await loadEyes(report);
      report({ stage: "looking" });
      postMessage({ id, done: await jobs[job](input, report) });
    } catch (error) {
      console.error(error);
      postMessage({ id, failed: true });
    }
  });
};
