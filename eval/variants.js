// Compare compressed versions of CLIP on the ImageNet sample photos.
import { AutoImageProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage, env } from
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
import { THINGS } from "/words.js";
env.allowLocalModels = false;
env.remoteHost = location.origin + "/hub/";
env.remotePathTemplate = "";
env.useBrowserCache = false;
const id = "Xenova/clip-vit-base-patch32", query = new URLSearchParams(location.search), half = query.get("half"), dtype = query.get("dtype");
const save = (name, data) => fetch("/save/" + name, { method: "POST", body: data });
const unit = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s); return Float32Array.from(v, (x) => x / s); };
async function run() {
  if (half === "text") {
    const [tokenizer, model] = await Promise.all([AutoTokenizer.from_pretrained(id), CLIPTextModelWithProjection.from_pretrained(id, { dtype, device: "wasm" })]);
    const all = new Float32Array(THINGS.length * 512), start = performance.now();
    for (let i = 0; i < THINGS.length; i++) all.set(unit((await model(tokenizer([`This is a photo of ${THINGS[i]}.`], { padding: true, truncation: true }))).text_embeds.data), i * 512);
    console.log(`text ${dtype}: ${((performance.now() - start) / THINGS.length).toFixed(0)} ms each`);
    return save(`text-${dtype}.bin`, all);
  }
  const photos = await (await fetch("/data/list.json")).json();
  const [processor, model] = await Promise.all([AutoImageProcessor.from_pretrained(id), CLIPVisionModelWithProjection.from_pretrained(id, { dtype, device: "wasm" })]);
  const canvas = new OffscreenCanvas(224, 224), pen = canvas.getContext("2d", { willReadFrequently: true });
  const all = new Float32Array(photos.length * 512); let time = 0;
  for (let i = 0; i < photos.length; i++) {
    const b = await createImageBitmap(await (await fetch("/data/imagenet/" + photos[i])).blob()), side = Math.min(b.width, b.height);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(b, (b.width - side) / 2, (b.height - side) / 2, side, side, 0, 0, 224, 224);
    const start = performance.now();
    all.set(unit((await model(await processor(new RawImage(pen.getImageData(0, 0, 224, 224).data, 224, 224, 4).rgb()))).image_embeds.data), i * 512);
    time += performance.now() - start;
  }
  console.log(`vision ${dtype}: ${(time / photos.length).toFixed(0)} ms each`);
  return save(`vision-${dtype}.bin`, all);
}
run().then(() => (document.title = "done"), (error) => { console.log(`${half} ${dtype} failed: ${error}`); document.title = "failed"; });
