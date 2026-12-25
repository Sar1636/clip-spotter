// The model. CLIP runs here, in the visitor's browser, on a background thread so
// the page stays responsive. The photo is never sent anywhere.
import { env, pipeline, RawImage } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

// Get the model files through our own Worker (see modelFile in worker.js).
env.allowLocalModels = false;
env.remoteHost = self.location.origin + "/api/";
env.remotePathTemplate = "model/";

let loading;
function load() {
  loading ??= pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", {
    dtype: "q8", // the compressed version, about 154 MB
    device: "wasm",
    progress_callback: (p) => {
      if (p.status === "progress" && p.file.endsWith(".onnx"))
        postMessage({ type: "progress", percent: Math.floor(p.progress) });
    },
  }).catch((error) => { loading = undefined; throw error; }); // allow another try
  return loading;
}

onmessage = async ({ data: { photo, labels } }) => {
  try {
    const spot = await load();
    postMessage({ type: "looking" });
    const image = await RawImage.fromBlob(photo);
    const start = performance.now();
    const results = await spot(image, labels);
    postMessage({ type: "done", results, model_ms: Math.round(performance.now() - start) });
  } catch (error) {
    console.error(error);
    postMessage({ type: "error" });
  }
};
