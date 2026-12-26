// Make a picture of the result to save or share. It is drawn on the visitor's device.
import { percent } from "./maths.js";

const FONT = '"Bricolage Grotesque", system-ui, sans-serif';

function wrap(pen, text, width, most) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (pen.measureText(next).width <= width) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  const kept = lines.filter(Boolean).slice(0, most);
  if (lines.filter(Boolean).length > most) kept[most - 1] += "…";
  return kept.map((line) => clip(pen, line, width));
}
function clip(pen, text, width) {
  if (pen.measureText(text).width <= width) return text;
  while (text && pen.measureText(text + "…").width > width) text = text.slice(0, -1);
  return text + "…";
}

export async function makeCard(photo, { headline, note, wrong }, results) {
  await document.fonts.ready;
  const card = document.createElement("canvas");
  card.width = 1200;
  card.height = 630;
  const pen = card.getContext("2d");
  pen.fillStyle = "#0c0f18";
  pen.fillRect(0, 0, 1200, 630);

  const side = Math.min(photo.width, photo.height);
  pen.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 0, 0, 630, 630);

  const left = 678, width = 474;
  pen.textBaseline = "alphabetic";
  pen.fillStyle = "#fff";
  pen.font = `700 44px ${FONT}`;
  let y = 92;
  for (const line of wrap(pen, headline, width, 3)) { pen.fillText(line, left, y); y += 50; }

  if (wrong) {
    pen.fillStyle = "#ffd22e";
    pen.font = `400 26px ${FONT}`;
    for (const line of wrap(pen, note, width, 2)) { pen.fillText(line, left, y); y += 32; }
  }
  y += 18;
  for (const [i, { label, score }] of results.slice(0, 4).entries()) {
    pen.font = `400 24px ${FONT}`;
    pen.fillStyle = "#e8ecf6";
    pen.fillText(clip(pen, label, width - 90), left, y);
    pen.font = `600 24px ${FONT}`;
    pen.textAlign = "right";
    pen.fillText(percent(Math.min(0.99, score)), left + width, y);
    pen.textAlign = "left";
    for (const [length, colour] of [[1, "#2a3145"], [score, i ? "#8ea2d8" : "#ffd22e"]]) {
      pen.fillStyle = colour;
      pen.beginPath();
      pen.roundRect(left, y + 12, Math.max(12, width * length), 12, 6);
      pen.fill();
    }
    y += 66;
  }
  pen.fillStyle = "#aab4c8";
  pen.font = `400 22px ${FONT}`;
  pen.fillText(location.host, left, 590);
  return new Promise((done) => card.toBlob(done, "image/png"));
}
