// CLIP itself, shared by the page (model.js) and the evaluation (../eval).
//
// CLIP has two halves: one turns a picture into a list of 512 numbers, the other does the same
// for text. The closer two lists are, the better the text describes the picture.
import {
  AutoImageProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage, env,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
import { dot } from "./maths.js";

// Get the model files through our own Worker (see modelFile in worker.js).
env.allowLocalModels = false;
env.remoteHost = self.location.origin + "/api/";
env.remotePathTemplate = "model/";

const MODEL = "Xenova/clip-vit-base-patch32";
const DOWNLOAD_BYTES = 153_600_000; // both halves, compressed to 8 bits
const SIZE = 224; // CLIP looks at 224 x 224 pixels

let loading;
export function load(report = () => {}) {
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

export const unit = (v) => {
  const length = Math.sqrt(dot(v, v));
  return Float32Array.from(v, (x) => x / length);
};

const texts = new Map();
/** The 512 numbers for each phrase. Phrases are remembered. */
export async function readTexts(phrases) {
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
/** The 512 numbers for a rectangle of a picture. */
export async function look(bitmap, [x, y, width, height = width]) {
  const [, processor, , visionModel] = await loading;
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
