// Measure the spotlight on COCO photos that have hand-drawn outlines: every shape it could choose.
import { loadEyes, loadWords, look } from "/clip.js";
import { dot, findSpot, windowsFor } from "/maths.js";
import { shapesAt, study } from "/outline.js";
import { peaksOf } from "/shapes.js";
import { relatives } from "/family.js";

const query = new URLSearchParams(location.search), lane = +query.get("lane"), lanes = +query.get("lanes"), limit = +query.get("limit");
const save = (name, data) => fetch("/save/" + name, { method: "POST", body: data });
async function run() {
  await loadEyes();
  const words = await loadWords(), photos = await (await fetch("/data/photos.json")).json(), out = [];
  for (let n = lane; n < Math.min(limit, photos.spot.length); n += lanes) {
    const { file, target } = photos.spot[n], inside = [...relatives(target.name).inside];
    if (!inside.length) continue;
    const bitmap = await createImageBitmap(await (await fetch("/data/coco/" + file)).blob()), { width, height } = bitmap;
    const margin = (p) => 100 * (Math.max(...inside.map((i) => dot(p, words.things[i]))) - words.neutral.reduce((s, v) => s + dot(p, v), 0) / words.neutral.length);
    const windows = windowsFor(width, height), margins = [];
    for (const w of windows) margins.push(margin(await look(bitmap, w)));
    const spot = findSpot(windows, margins, width, height);

    const truthPen = new OffscreenCanvas(width, height).getContext("2d");
    for (const ring of target.outline) { truthPen.beginPath(); for (let i = 0; i < ring.length; i += 2) truthPen.lineTo(ring[i], ring[i + 1]); truthPen.fill(); }
    const truth = truthPen.getImageData(0, 0, width, height).data;
    const cellOf = (i) => { const x = i % width, y = (i - x) / width; return Math.min(spot.rows - 1, Math.floor((y / height) * spot.rows)) * spot.columns + Math.min(spot.columns - 1, Math.floor((x / width) * spot.columns)); };
    let both = 0, either = 0;
    for (let i = 0; i < width * height; i++) { const t = truth[i * 4 + 3] > 127, l = spot.light[cellOf(i)] > 0.4; both += t && l; either += t || l; }

    const start = performance.now(), studied = await study(bitmap), studyTime = performance.now() - start, shapes = [];
    const peaks = peaksOf(spot);
    for (const [k, [x, y, light]] of peaks.entries())
      for (const { mask, area, quality, box } of await shapesAt(studied, x, y)) {
        let hit = 0, all = 0, glow = 0;
        for (let i = 0; i < mask.length; i++) { const t = truth[i * 4 + 3] > 127; hit += t && mask[i]; all += t || mask[i]; if (mask[i]) glow += spot.light[cellOf(i)]; }
        const pad = 0.08 * Math.max(box[2], box[3]), bx = Math.max(0, box[0] - pad), by = Math.max(0, box[1] - pad);
        const cut = [bx, by, Math.min(width, box[0] + box[2] + pad) - bx, Math.min(height, box[1] + box[3] + pad) - by];
        const plain = margin(await look(bitmap, cut));
        const pen = new OffscreenCanvas(width, height).getContext("2d");
        pen.drawImage(bitmap, 0, 0);
        const px = pen.getImageData(0, 0, width, height);
        for (let i = 0; i < mask.length; i++) if (!mask[i]) for (let c = 0; c < 3; c++) px.data[i * 4 + c] = px.data[i * 4 + c] * 0.15 + 110;
        pen.putImageData(px, 0, 0);
        const alone = margin(await look(pen.canvas, cut));
        shapes.push([k, +light.toFixed(2), +area.toFixed(4), +quality.toFixed(3), +(hit / all).toFixed(3), +(glow / (area * mask.length)).toFixed(3), +plain.toFixed(2), +alone.toFixed(2)]);
      }
    const at = Math.floor(spot.y * height) * width + Math.floor(spot.x * width), [bx, by, bw, bh] = target.box;
    out.push({ n, name: target.name, area: target.area / (width * height), chance: spot.chance, onShape: truth[at * 4 + 3] > 127, inBox: spot.x * width >= bx && spot.x * width <= bx + bw && spot.y * height >= by && spot.y * height <= by + bh, light: both / either, ms: Math.round(studyTime), shapes });
    bitmap.close();
  }
  await save(`shapes-${lane}.json`, JSON.stringify(out));
}
run().then(() => (document.title = "done"), (error) => { console.log("failed " + error + error.stack); document.title = "failed"; });
