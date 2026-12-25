// The sums behind the results, kept apart from the page and the model so they can be tested.

export const OTHER = "something else";
export const NEUTRAL = ["a photo", "a background", "something"];

export const dot = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

export function softmax(values) {
  const top = Math.max(...values);
  const powers = values.map((v) => Math.exp(v - top));
  const total = powers.reduce((a, b) => a + b, 0);
  return powers.map((p) => p / total);
}

/** Overlapping squares that cover the photo at two sizes: [x, y, side]. */
export function windowsFor(width, height) {
  const windows = [];
  for (const share of [0.65, 0.4]) {
    const side = Math.max(Math.min(width, height) * share, Math.max(width, height) / 8);
    const steps = (length) => Math.max(1, Math.ceil((length - side) / (side * 0.5)) + 1);
    const [nx, ny] = [steps(width), steps(height)];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        windows.push([nx > 1 ? ((width - side) * i) / (nx - 1) : 0, ny > 1 ? ((height - side) * j) / (ny - 1) : 0, side]);
  }
  return windows;
}

// How far the best piece must beat the neutral words before we say we see it. Set by trying
// 15 phrases on the three sample photos: things in the photo reached 2.1 or more, others 1.3 or less.
export const SEEN = 1.7;

/**
 * Turn each piece's margin into a map of light. Every strong piece adds a soft glow at its
 * centre. Returns a small grid of values from 0 to 1, plus the brightest point (0 to 1 each way).
 */
export function findSpot(windows, margins, width, height) {
  const best = Math.max(...margins);
  const smallest = Math.min(...windows.map((w) => w[2]));
  const cell = Math.max(width, height) / 48;
  const columns = Math.max(1, Math.round(width / cell)), rows = Math.max(1, Math.round(height / cell));
  const light = new Float32Array(columns * rows);
  windows.forEach(([x, y, side], n) => {
    const strength = Math.exp((margins[n] - best) / 0.5) * (smallest / side) ** 2;
    if (strength < 1e-3) return;
    const spread = 2 * (0.3 * side) ** 2;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const dx = ((i + 0.5) / columns) * width - x - side / 2, dy = ((j + 0.5) / rows) * height - y - side / 2;
        light[j * columns + i] += strength * Math.exp(-(dx * dx + dy * dy) / spread);
      }
  });
  let peak = 0;
  light.forEach((v, i) => { if (v > light[peak]) peak = i; });
  const top = light[peak];
  return {
    seen: best >= SEEN, columns, rows, light: light.map((v) => v / top),
    x: ((peak % columns) + 0.5) / columns, y: (Math.floor(peak / columns) + 0.5) / rows,
  };
}

/** Where a point is, in words, for people who can't see the light. */
export function placeName(x, y) {
  const row = y < 0.36 ? "top" : y > 0.64 ? "bottom" : "";
  const column = x < 0.36 ? "left" : x > 0.64 ? "right" : "";
  return row && column ? `${row} ${column}` : row || column ? `${row || column} side` : "middle";
}

/** The headline for a set of results, best first. */
export function verdict(results) {
  const [first, second] = results;
  const gap = (first.score - second.score) * 100;
  if (gap < 10)
    return {
      close: true, headline: `Too close to call: ${first.label} or ${second.label}`,
      note: `Only ${gap.toFixed(gap < 1 ? 1 : 0)} points apart. Add detail to those labels to separate them.`,
    };
  if (first.label === OTHER) return { headline: "None of those, I think", note: "" };
  if (first.score < 0.5) return { headline: `Not sure, but maybe: ${first.label}`, note: "" };
  return { headline: `I spot: ${first.label}`, note: "" };
}

export const percent = (n) => (n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0) + "%";
