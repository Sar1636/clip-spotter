// Draw the light: darken the photo, then let it through where the match is strongest.
const DARK = "8, 10, 18";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let running = 0;

export function lightsUp(canvas) {
  running++;
  canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
}

/** Darkness with soft holes, for when there is no outline. */
function softened(pen, spot, width, height) {
  const small = new OffscreenCanvas(spot.columns, spot.rows), smallPen = small.getContext("2d");
  const pixels = smallPen.createImageData(spot.columns, spot.rows);
  spot.light.forEach((v, i) => {
    const t = Math.min(1, Math.max(0, (v - 0.12) / 0.55)), open = t * t * (3 - 2 * t);
    pixels.data.set([8, 10, 18, 225 * (1 - open)], i * 4);
  });
  smallPen.putImageData(pixels, 0, 0);
  return (strength) => {
    pen.globalAlpha = strength;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(small, 0, 0, width, height);
    pen.globalAlpha = 1;
  };
}

/** Darkness everywhere except the thing itself, with a yellow line round it. */
function outlined(pen, { mask, width: w, height: h }, width, height) {
  const picture = (colour) => {
    const c = new OffscreenCanvas(w, h), p = c.getContext("2d"), pixels = p.createImageData(w, h);
    for (let i = 0; i < mask.length; i++) if (mask[i] ? colour === "shape" : colour === "dark") pixels.data.set(colour === "shape" ? [255, 210, 46, 255] : [8, 10, 18, 215], i * 4);
    p.putImageData(pixels, 0, 0);
    return c;
  };
  const dark = picture("dark"), line = picture("shape"), linePen = line.getContext("2d");
  // Spread the shape a little in every direction, then cut the shape itself out: what's left is the line.
  const shape = picture("shape"), thick = Math.max(2, Math.round(Math.max(w, h) / 260));
  for (let a = 0; a < 16; a++) linePen.drawImage(shape, Math.cos((a / 8) * Math.PI) * thick, Math.sin((a / 8) * Math.PI) * thick);
  linePen.globalCompositeOperation = "destination-out";
  linePen.drawImage(shape, 0, 0);
  return (strength) => {
    pen.globalAlpha = strength;
    pen.drawImage(dark, 0, 0, width, height);
    pen.drawImage(line, 0, 0, width, height);
    pen.globalAlpha = 1;
  };
}

export function shine(canvas, spot) {
  const run = ++running;
  const pen = canvas.getContext("2d"), { width, height } = canvas;

  const settled = spot.mask ? outlined(pen, spot, width, height) : softened(pen, spot, width, height);
  const beam = (x, y, radius, strength) => {
    const hole = pen.createRadialGradient(x, y, radius * 0.45, x, y, radius);
    hole.addColorStop(0, `rgba(${DARK}, 0)`);
    hole.addColorStop(1, `rgba(${DARK}, ${0.88 * strength})`);
    pen.fillStyle = hole;
    pen.fillRect(0, 0, width, height);
  };

  if (calm()) {
    pen.clearRect(0, 0, width, height);
    settled(1);
    return;
  }
  const start = performance.now(), radius = Math.min(width, height) * 0.36;
  const frame = (now) => {
    if (run !== running) return;
    const t = Math.min(1, Math.max(0, (now - start) / 1500));
    const travel = 1 - (1 - Math.min(1, t / 0.75)) ** 3, settle = Math.max(0, (t - 0.7) / 0.3);
    const sway = Math.sin(travel * Math.PI) * height * 0.25;
    pen.clearRect(0, 0, width, height);
    if (settle < 1) beam(width * (0.1 + (spot.x - 0.1) * travel), height * (0.15 + (spot.y - 0.15) * travel) + sway, radius, Math.min(1, t * 6) * (1 - settle));
    if (settle > 0) settled(settle);
    if (t < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
