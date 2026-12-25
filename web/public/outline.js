// Draw round the thing the spotlight found. SlimSAM (14 MB) takes a point and returns the shape under it.
import { AutoProcessor, RawImage, SamModel, Tensor } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
import "./clip.js"; // sets where the model files come from

let loading;
const load = () => (loading ??= Promise.all([
  AutoProcessor.from_pretrained("outline"),
  SamModel.from_pretrained("outline", { dtype: "q8", device: "wasm" }),
]).catch((error) => { loading = undefined; throw error; }));

/** Study a photo once. The result can be asked about any number of points. */
export async function study(bitmap) {
  const [processor, model] = await load();
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), pen = canvas.getContext("2d");
  pen.drawImage(bitmap, 0, 0);
  const picture = new RawImage(pen.getImageData(0, 0, bitmap.width, bitmap.height).data, bitmap.width, bitmap.height, 4).rgb();
  const inputs = await processor(picture);
  return { sizes: inputs.original_sizes, reshaped: inputs.reshaped_input_sizes, seen: await model.get_image_embeddings(inputs), width: bitmap.width, height: bitmap.height };
}

/** The shapes under one point (0 to 1 each way): three guesses, from a part to the whole. */
export async function shapesAt({ sizes, reshaped, seen, width, height }, x, y) {
  const [processor, model] = await load();
  const [h, w] = reshaped[0];
  const { pred_masks, iou_scores } = await model({
    ...seen, input_points: new Tensor("float32", [x * w, y * h], [1, 1, 1, 2]), input_labels: new Tensor("int64", [1n], [1, 1, 1]),
  });
  const [masks] = await processor.post_process_masks(pred_masks, sizes, reshaped);
  const size = width * height;
  return [0, 1, 2].map((n) => {
    const mask = masks.data.slice(n * size, (n + 1) * size);
    let left = width, top = height, right = -1, bottom = -1, area = 0;
    for (let i = 0; i < size; i++) if (mask[i]) {
      const mx = i % width, my = (i - mx) / width;
      area++;
      if (mx < left) left = mx; if (mx > right) right = mx;
      if (my < top) top = my; if (my > bottom) bottom = my;
    }
    return { mask, area: area / size, quality: iou_scores.data[n], box: [left, top, right - left + 1, bottom - top + 1] };
  }).filter((s) => s.area > 0.001 && s.area < 0.95);
}

/** The photo with everything outside a shape turned dark grey, to check the shape by itself. */
export function dimmed(bitmap, mask) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), pen = canvas.getContext("2d");
  pen.drawImage(bitmap, 0, 0);
  const picture = pen.getImageData(0, 0, bitmap.width, bitmap.height), { data } = picture;
  for (let i = 0; i < mask.length; i++) if (!mask[i]) for (let c = i * 4; c < i * 4 + 3; c++) data[c] = data[c] * 0.15 + 110;
  pen.putImageData(picture, 0, 0);
  return canvas;
}
