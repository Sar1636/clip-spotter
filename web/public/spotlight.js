// Draw the light: darken the photo, then let it through where the match is strongest.
const DARK = "8, 10, 18";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let running = 0;

export function lightsUp(canvas) {
  running++;
  canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
}

export function shine(canvas, spot) {
  const run = ++running;
  const pen = canvas.getContext("2d"), { width, height } = canvas;

  const small = new OffscreenCanvas(spot.columns, spot.rows), smallPen = small.getContext("2d");
  const pixels = smallPen.createImageData(spot.columns, spot.rows);
  spot.light.forEach((v, i) => {
    const t = Math.min(1, Math.max(0, (v - 0.12) / 0.55)), open = t * t * (3 - 2 * t);
    pixels.data.set([8, 10, 18, 225 * (1 - open)], i * 4);
  });
  smallPen.putImageData(pixels, 0, 0);

  const settled = (strength) => {
    pen.globalAlpha = strength;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(small, 0, 0, width, height);
    pen.globalAlpha = 1;
  };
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
