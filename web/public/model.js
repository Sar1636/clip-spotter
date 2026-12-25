// The model. CLIP runs here, in the visitor's browser, on a background thread so the
// page stays responsive. Photos and camera frames are never sent anywhere.
//
// CLIP has two halves: one turns a picture into a list of 512 numbers, the other does
// the same for text. We keep those lists, so changing a label never reruns the photo.
import {
  AutoImageProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage, env,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
import { NEUTRAL, dot, findSpot, judge, sameThing, softmax, windowsFor } from "./maths.js";
import { PERSON, THINGS } from "./things.js";

// Get the model files through our own Worker (see modelFile in worker.js).
env.allowLocalModels = false;
env.remoteHost = self.location.origin + "/api/";
env.remotePathTemplate = "model/";

const MODEL = "Xenova/clip-vit-base-patch32";
const DOWNLOAD_BYTES = 153_600_000; // both halves, compressed to 8 bits
const SIZE = 224; // CLIP looks at 224 x 224 pixels

let loading;
function load(report) {
  const loaded = {};
  const options = {
    dtype: "q8",
    device: "wasm",
    progress_callback: (p) => {
      if (p.status !== "progress" || !p.file.endsWith(".onnx")) return;
      loaded[p.file] = p.loaded;
      const total = Object.values(loaded).reduce((a, b) => a + b, 0);
      report({ stage: "download", percent: Math.min(99, Math.floor((total / DOWNLOAD_BYTES) * 100)) });
    },
  };
  loading ??= Promise.all([
    AutoTokenizer.from_pretrained(MODEL),
    AutoImageProcessor.from_pretrained(MODEL),
    CLIPTextModelWithProjection.from_pretrained(MODEL, options),
    CLIPVisionModelWithProjection.from_pretrained(MODEL, options),
  ]).catch((error) => { loading = undefined; throw error; }); // allow another try
  return loading;
}

const unit = (v) => {
  const length = Math.sqrt(dot(v, v));
  return Float32Array.from(v, (x) => x / length);
};

const texts = new Map();
async function readTexts(phrases) {
  const [tokenizer, , textModel] = await loading;
  for (const phrase of phrases) {
    if (texts.has(phrase)) continue;
    const { text_embeds } = await textModel(tokenizer([`This is a photo of ${phrase}.`], { padding: true, truncation: true }));
    if (texts.size > 500) texts.clear();
    texts.set(phrase, unit(text_embeds.data));
  }
  return phrases.map((phrase) => texts.get(phrase));
}

const canvas = new OffscreenCanvas(SIZE, SIZE);
const pen = canvas.getContext("2d", { willReadFrequently: true });
async function look(bitmap, [x, y, side]) {
  const [, processor, , visionModel] = await loading;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(bitmap, x, y, side, side, 0, 0, SIZE, SIZE);
  const { data } = pen.getImageData(0, 0, SIZE, SIZE);
  const { image_embeds } = await visionModel(await processor(new RawImage(data, SIZE, SIZE, 4).rgb()));
  return unit(image_embeds.data);
}
const middle = ({ width, height }) => {
  const side = Math.min(width, height);
  return [(width - side) / 2, (height - side) / 2, side];
};

// Read the everyday things once (a few seconds), then keep the result in the browser.
let things;
async function readThings(report) {
  if (things) return things;
  const words = THINGS.join();
  let mark = 0;
  for (let i = 0; i < words.length; i++) mark = (mark * 31 + words.charCodeAt(i)) | 0;
  const shelf = await caches.open("spot-it").catch(() => null);
  const key = `${self.location.origin}/things/${THINGS.length}${mark}`;
  const kept = await shelf?.match(key).then((r) => r?.arrayBuffer()).catch(() => null);
  let numbers = kept && new Float32Array(kept);
  if (!numbers?.length || numbers.length % THINGS.length) {
    const [tokenizer, , textModel] = await loading;
    let size;
    for (let i = 0; i < THINGS.length; i += 16) {
      report({ stage: "words", percent: Math.round((i / THINGS.length) * 100) });
      const batch = THINGS.slice(i, i + 16).map((t) => `This is a photo of ${t}.`);
      const { text_embeds } = await textModel(tokenizer(batch, { padding: true, truncation: true }));
      size = text_embeds.dims[1];
      numbers = i ? numbers : new Float32Array(THINGS.length * size);
      batch.forEach((_, j) => numbers.set(unit(text_embeds.data.slice(j * size, (j + 1) * size)), (i + j) * size));
    }
    await shelf?.put(key, new Response(numbers)).catch(() => {});
  }
  const size = numbers.length / THINGS.length;
  return (things = THINGS.map((_, i) => numbers.subarray(i * size, (i + 1) * size)));
}

async function score(picture, labels, report) {
  const like = (t) => 100 * dot(picture, t);
  const everyday = (await readThings(report)).map(like);
  const own = (await readTexts(labels)).map(like);
  const neutral = (await readTexts(NEUTRAL)).map(like).reduce((a, b) => a + b, 0) / NEUTRAL.length;
  const top = own.indexOf(Math.max(...own));
  const person = Math.max(...(await readTexts(PERSON)).map(like));
  const check = judge(labels[top], own[top], everyday, neutral, person);

  // One label has nothing to compete with, so put it beside the closest everyday things.
  const names = [...labels], scores = [...own];
  if (labels.length === 1) {
    const rivals = THINGS.map((name, i) => ({ name, score: everyday[i] })).sort((a, b) => b.score - a.score);
    const first = rivals.findIndex((r) => r.name === check.better);
    if (first > 0) rivals.unshift(...rivals.splice(first, 1));
    for (const r of rivals.filter((r) => !sameThing(r.name, labels[0])).slice(0, 3)) { names.push(r.name); scores.push(r.score); }
  }
  const shares = softmax(scores);
  const results = names.map((label, i) => ({ label, score: shares[i] })).sort((a, b) => b.score - a.score);
  return { results, check, asked: labels[top], alone: labels.length === 1 };
}

let photo; // { key, bitmap, whole, windows, pieces }
const jobs = {
  async score({ key, blob, labels }, report) {
    if (blob) {
      photo?.bitmap.close();
      photo = { key, bitmap: await createImageBitmap(blob) };
    }
    if (photo?.key !== key) return null; // a newer photo has replaced this one
    await readThings(report);
    const start = performance.now();
    photo.whole ??= await look(photo.bitmap, middle(photo.bitmap));
    const answer = await score(photo.whole, labels, report);
    return { ...answer, model_ms: Math.round(performance.now() - start) };
  },

  async frame({ bitmap, labels }, report) {
    const picture = await look(bitmap, middle(bitmap));
    bitmap.close();
    return score(picture, labels, report);
  },

  // Look at overlapping pieces of the photo and see which ones match the phrase best.
  async find({ key, blob, phrase }, report) {
    if (blob && photo?.key !== key) {
      photo?.bitmap.close();
      photo = { key, bitmap: await createImageBitmap(blob) };
    }
    if (photo?.key !== key) return null;
    const mine = photo;
    mine.windows ??= windowsFor(mine.bitmap.width, mine.bitmap.height);
    mine.pieces ??= [];
    while (mine.pieces.length < mine.windows.length) {
      report({ stage: "search", percent: Math.round((mine.pieces.length / mine.windows.length) * 100) });
      mine.pieces.push(await look(mine.bitmap, mine.windows[mine.pieces.length]));
    }
    const [wanted, ...neutral] = await readTexts([phrase, ...NEUTRAL]);
    const margins = mine.pieces.map((p) =>
      100 * (dot(p, wanted) - neutral.reduce((sum, n) => sum + dot(p, n), 0) / neutral.length));
    return findSpot(mine.windows, margins, mine.bitmap.width, mine.bitmap.height);
  },
};

let queue = Promise.resolve(); // one job at a time
onmessage = ({ data: { id, job, ...input } }) => {
  const report = (progress) => postMessage({ id, progress });
  queue = queue.then(async () => {
    try {
      await load(report);
      report({ stage: "looking" });
      postMessage({ id, done: await jobs[job](input, report) });
    } catch (error) {
      console.error(error);
      postMessage({ id, failed: true });
    }
  });
};
