// CLIP itself, shared by the page (model.js) and the evaluation (../eval).
//
// CLIP has two halves: one turns a picture into a list of 512 numbers, the other does the same
// for text. The closer two lists are, the better the text describes the picture.
import {
  AutoImageProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage, env,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
import { NEUTRAL, dot } from "./maths.js";
import { THINGS } from "./words.js";

// Get the model files through our own Worker (see modelFile in worker.js).
env.allowLocalModels = false;
env.remoteHost = self.location.origin + "/api/";
env.remotePathTemplate = "{model}/";

const MODEL = "model"; // the folder under /api
const SIZE = 224; // CLIP looks at 224 x 224 pixels

/** A progress reporter for a model with one big file of a known size. */
const progress = (stage, bytes, report) => (p) => {
  if (p.status === "progress" && p.file.endsWith(".onnx")) report({ stage, percent: Math.min(99, Math.floor((p.loaded / bytes) * 100)) });
};
const once = (start) => {
  let kept;
  return (report = () => {}) => (kept ??= start(report).catch((error) => { kept = undefined; throw error; })); // allow another try
};

/** The picture half, compressed to 8 bits (89 MB). Every visitor needs it. */
export const loadEyes = once((report) => Promise.all([
  AutoImageProcessor.from_pretrained(MODEL),
  CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: "q8", device: "wasm", progress_callback: progress("download", 89_100_000, report) }),
]));
/**
 * The text half (73 MB), needed only for words that aren't in words.bin. The 8-bit version of this
 * half is badly damaged (32% on ImageNet photos against 59%), so this is the 4-bit one.
 */
export const loadReader = once((report) => Promise.all([
  AutoTokenizer.from_pretrained(MODEL),
  CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: "q4f16", device: "wasm", progress_callback: progress("reader", 72_500_000, report) }),
]));

export const unit = (v) => {
  const length = Math.sqrt(dot(v, v));
  return Float32Array.from(v, (x) => x / length);
};
export const waysToSay = (phrase) => `This is a photo of ${phrase}.`;

const texts = new Map();
/** The 512 numbers for a phrase the word list doesn't have. */
export async function readText(phrase, report) {
  if (!texts.has(phrase)) {
    const [tokenizer, textModel] = await loadReader(report);
    const { text_embeds } = await textModel(tokenizer([waysToSay(phrase)], { padding: true, truncation: true }));
    if (texts.size > 500) texts.clear();
    texts.set(phrase, unit(text_embeds.data));
  }
  return texts.get(phrase);
}

/** The numbers for the word list, worked out in advance with the uncompressed text half. */
export const loadWords = once(async () => {
  const [words, person] = await Promise.all(["words.bin", "person.bin"].map(async (file) => {
    const answer = await fetch(new URL(file, import.meta.url));
    if (!answer.ok) throw new Error(file);
    return answer.arrayBuffer();
  }));
  const packed = new Int8Array(words), all = [];
  for (let i = 0; i < packed.length; i += 512) all.push(unit(packed.subarray(i, i + 512)));
  return { things: all.slice(0, THINGS.length), neutral: all.slice(THINGS.length, THINGS.length + NEUTRAL.length), person: new Float32Array(person) };
});

const canvas = new OffscreenCanvas(SIZE, SIZE);
const pen = canvas.getContext("2d", { willReadFrequently: true });
/** The 512 numbers for a rectangle of a picture. */
export async function look(bitmap, [x, y, width, height = width]) {
  const [processor, visionModel] = await loadEyes();
  pen.imageSmoothingQuality = "high";
  pen.drawImage(bitmap, x, y, width, height, 0, 0, SIZE, SIZE);
  const { data } = pen.getImageData(0, 0, SIZE, SIZE);
  const { image_embeds } = await visionModel(await processor(new RawImage(data, SIZE, SIZE, 4).rgb()));
  return unit(image_embeds.data);
}
export const middle = ({ width, height }) => {
  const side = Math.min(width, height);
  return [(width - side) / 2, (height - side) / 2, side];
};
