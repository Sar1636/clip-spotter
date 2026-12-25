// Choosing between the shapes the outline model offers.

/** The brightest separate places in a light map: [x, y, brightness], positions from 0 to 1. */
export function peaksOf({ light, columns, rows }, most = 2) {
  const left = Float32Array.from(light), peaks = [];
  while (peaks.length < most) {
    let top = 0;
    left.forEach((v, i) => { if (v > left[top]) top = i; });
    if (left[top] < 0.25) break;
    const cx = top % columns, cy = Math.floor(top / columns);
    peaks.push([(cx + 0.5) / columns, (cy + 0.5) / rows, left[top]]);
    left.forEach((_, i) => { if (Math.hypot((i % columns) - cx, Math.floor(i / columns) - cy) < 8) left[i] = 0; });
  }
  return peaks;
}

/** The rectangle to look at when checking a shape: its box with a little room around it. */
export function cropFor({ box: [x, y, w, h] }, width, height) {
  const pad = 0.08 * Math.max(w, h), left = Math.max(0, x - pad), top = Math.max(0, y - pad);
  return [left, top, Math.min(width, x + w + pad) - left, Math.min(height, y + h + pad) - top];
}

/** Average brightness of the light map inside a shape. */
export function glowIn({ mask }, { light, columns, rows }, width, height) {
  let sum = 0, count = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) {
    const x = i % width, y = (i - x) / width;
    sum += light[Math.min(rows - 1, Math.floor((y / height) * rows)) * columns + Math.min(columns - 1, Math.floor((x / width) * columns))];
    count++;
  }
  return count ? sum / count : 0;
}

/**
 * Pick the shape that fits the phrase best. margin: how well the shape alone matches the phrase, with
 * everything round it dimmed. The weights were chosen on half of the test photos (see eval/fit.py).
 */
export function chooseShape(shapes, spot, width, height) {
  let best = null, top = -Infinity;
  for (const shape of shapes) {
    const value = 0.9 * shape.margin + 5.8 * shape.quality + 7.4 * glowIn(shape, spot, width, height) + 1.7 * Math.log(shape.area);
    if (value > top) { top = value; best = shape; }
  }
  return best;
}
