// Work out the numbers for the word list with the uncompressed text half of CLIP.
import { AutoTokenizer, CLIPTextModelWithProjection, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
import { waysToSay } from "/clip.js";
import { NEUTRAL, PERSON } from "/maths.js";
import { THINGS } from "/words.js";
env.allowLocalModels = false;
env.remoteHost = location.origin + "/hub/";
env.remotePathTemplate = "";
env.useBrowserCache = false;
const id = "Xenova/clip-vit-base-patch32", query = new URLSearchParams(location.search), dtype = query.get("dtype");
const unit = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s); return Float32Array.from(v, (x) => x / s); };
const largest = {};
async function run() {
  const [tokenizer, model] = await Promise.all([AutoTokenizer.from_pretrained(id), CLIPTextModelWithProjection.from_pretrained(id, { dtype, device: "wasm" })]);
  const list = [...THINGS, ...NEUTRAL, ...PERSON], all = new Float32Array(list.length * 512);
  for (let i = 0; i < list.length; i++) all.set(unit((await model(tokenizer([waysToSay(list[i])], { padding: true, truncation: true }))).text_embeds.data), i * 512);
  // Eight bits are plenty for storing the result, though not for working it out.
  const packed = Int8Array.from(all, (x, i) => { const row = Math.floor(i / 512) * 512; largest[row] ??= Math.max(...all.subarray(row, row + 512).map(Math.abs)); return Math.round((x / largest[row]) * 127); });
  await fetch(`/save/words-${dtype}.bin`, { method: "POST", body: packed });
}
run().then(() => (document.title = "done"), (error) => { console.log("failed " + error); document.title = "failed"; });
