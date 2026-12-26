// The dashboard: photo, labels, results, spotlight, camera and totals.
import { makeCard } from "./card.js";
import { percent, placeName, verdict } from "./maths.js";
import { lightsUp, shine } from "./spotlight.js";

const $ = (id) => document.getElementById(id);
const PRESETS = {
  Pets: ["a cat", "a dog", "a bird", "a rabbit"],
  Dinner: ["pizza", "a curry", "a salad", "a dessert"],
  Mood: ["a calm scene", "a chaotic scene", "a romantic scene"],
  Coconuts: ["a ripe coconut", "an unripe coconut", "a palm tree"],
};
const SAMPLES = [
  { file: "cat", name: "Cat", labels: ["a house cat", "a lynx", "a fox", "a dog"], phrase: "a nose" },
  { file: "coffee", name: "Coffee", labels: ["an espresso", "a cup of tea", "hot chocolate", "tomato soup"], phrase: "a spoon" },
  { file: "rocket", name: "Rocket", labels: ["a rocket", "a lighthouse", "a skyscraper", "a power station"], phrase: "a rocket" },
];

let labels = [];
let photo = null; // { key, blob, sent } while a photo is on stage
let shown = null; // the answer on screen
let ready = false; // the AI has been downloaded and started
let keys = 0;
let camera = null; // { stream } while the camera is on
let editing = false, edits = 0; // a result is on screen, so label changes update it

/* ---------- The model runs in model.js, on a background thread ---------- */
let model, ids = 0;
const waiting = new Map();
function ask(job, input, onProgress, transfer = []) {
  if (!model) {
    model = new Worker("model.js", { type: "module" });
    const broken = (e) => {
      e?.preventDefault?.();
      model.terminate();
      model = undefined; // start fresh next time
      ready = false;
      if (photo) photo.sent = false;
      for (const { failed } of waiting.values()) failed(problem());
      waiting.clear();
    };
    model.onerror = broken;
    model.onmessage = ({ data }) => {
      const call = waiting.get(data.id);
      if (!call) return;
      if (data.progress) return call.onProgress?.(data.progress);
      waiting.delete(data.id);
      if (data.failed) return waiting.set(data.id, call), broken();
      ready = true;
      $("privacy").hidden = true; // the download is done
      call.done(data.done);
    };
  }
  return new Promise((done, failed) => {
    const id = ++ids;
    waiting.set(id, { done, failed, onProgress });
    model.postMessage({ id, job, ...input }, transfer);
  });
}
const problem = () => new Error("The AI couldn't run. Check your connection, or try a newer browser or a computer.");
const describe = ({ stage, percent }) =>
  stage === "download" ? `Downloading the AI… ${percent}%` : stage === "search" ? `Searching… ${percent}%`
    : stage === "reader" ? `Learning a new word… ${percent}%` : stage === "outline" ? "Drawing round it…" : "Looking…";
const photoInput = () => {
  const input = { key: photo.key, blob: photo.sent ? undefined : photo.blob };
  photo.sent = true;
  return input;
};

async function api(path, options) {
  let answer;
  try { answer = await fetch("/api" + path, options); }
  catch { throw new Error("Couldn't connect. Check your internet and try again."); }
  const data = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Something went wrong. Try again.");
  return data;
}
const post = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/* ---------- Labels ---------- */
function button(text, onclick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.onclick = onclick;
  return b;
}
function drawLabels() {
  $("tags").querySelectorAll("button").forEach((b) => b.remove());
  for (const label of labels) {
    const b = button(label + " ×", () => { labels = labels.filter((l) => l !== label); labelsChanged(); $("entry").focus(); });
    b.setAttribute("aria-label", "Remove " + label);
    $("entry").before(b);
  }
}
function labelsChanged() {
  drawLabels();
  $("error").textContent = "";
  $("guess").hidden = true; // its choices are out of date
  updateLive();
}
function addLabels(text) {
  for (const l of text.split(",").map((s) => s.trim().slice(0, 60)).filter(Boolean))
    if (!labels.includes(l) && labels.length < 20) labels.push(l);
  $("entry").value = "";
  labelsChanged();
}
const wanted = () => (labels.length ? [...labels] : null);
$("entry").addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter" && e.target.value.trim()) { e.preventDefault(); addLabels(e.target.value); }
  if (e.key === "Backspace" && !e.target.value && labels.length) { labels.pop(); labelsChanged(); }
});
$("entry").addEventListener("input", (e) => { if (e.target.value.includes(",")) addLabels(e.target.value); });
for (const [name, set] of Object.entries(PRESETS))
  $("presets").append(button(name, () => { labels = [...set]; labelsChanged(); }));

/* ---------- Photo ---------- */
function drawBackdrop(source) {
  $("ambient").getContext("2d").drawImage(source, 0, 0, 24, 16); // tiny, so stretching it blurs it
}
function stageSize(width, height) {
  $("shot").style.setProperty("--ratio", width / height);
  for (const id of ["photo", "light"]) { $(id).width = width; $(id).height = height; }
  $("shot").hidden = false;
  $("drop").hidden = true;
  $("change").hidden = false;
  $("stage").classList.add("has-photo");
}
function clearResults() {
  shown = null;
  editing = false;
  $("stage").classList.remove("has-result");
  for (const id of ["result", "guess", "lights"]) $(id).hidden = true;
  $("findNote").textContent = "";
  lightsUp($("light"));
}
/** Turn the photo upright, shrink it and put it on stage. */
async function usePhoto(source) {
  if (!source) return false;
  $("error").textContent = "";
  try {
    const bitmap = await createImageBitmap(source, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
    stopCamera();
    clearResults();
    stageSize(width, height);
    const pen = $("photo").getContext("2d");
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, width, height);
    pen.drawImage(bitmap, 0, 0, width, height);
    drawBackdrop($("photo"));
    photo = { key: ++keys, sent: false, blob: await new Promise((done) => $("photo").toBlob(done, "image/jpeg", 0.92)) };
    $("find").hidden = false;
    return true;
  } catch {
    $("error").textContent = "That file couldn't be opened. Use a JPEG, PNG or WebP photo.";
    return false;
  }
}
$("file").onchange = (e) => { usePhoto(e.target.files[0]); e.target.value = ""; };
$("change").onclick = () => $("file").click();
const frame = $("frame");
frame.ondragover = (e) => { e.preventDefault(); frame.classList.add("over"); };
frame.ondragleave = () => frame.classList.remove("over");
frame.ondrop = (e) => { e.preventDefault(); frame.classList.remove("over"); usePhoto(e.dataTransfer.files[0]); };

for (const sample of SAMPLES) {
  const b = button("", async () => {
    const file = await fetch(`samples/${sample.file}.jpg`).then((r) => r.blob()).catch(() => null);
    if (!(await usePhoto(file))) return;
    $("phrase").value = sample.phrase;
    labels = [...sample.labels];
    labelsChanged();
    if (ready && !$("go").disabled) spot(); // don't start a 160 MB download without being asked
    else $("go").focus({ preventScroll: true });
  });
  const image = new Image();
  image.src = `samples/${sample.file}.jpg`;
  image.alt = "";
  const name = document.createElement("span");
  name.textContent = sample.name;
  b.append(image, name);
  $("samples").append(b);
}

/* ---------- Spot it ---------- */
async function spot() {
  if ($("go").disabled) return;
  if ($("entry").value.trim()) addLabels($("entry").value);
  if (camera && !(await freeze())) return;
  const all = wanted();
  if (!photo) return void ($("error").textContent = "Choose a photo first.");
  if (!all) return void ($("error").textContent = "Type what you think it is first.");

  $("error").textContent = "";
  $("go").disabled = true;
  $("go").textContent = "Starting the AI…";
  const { key } = photo;
  const ticket = api("/ticket").then((t) => ({ ...t, got: performance.now() }), () => null); // lets this one result be saved
  try {
    const answer = await ask("score", { ...photoInput(), labels: all }, (p) => ($("go").textContent = describe(p)));
    if (!answer || photo?.key !== key) return;
    if ($("guessFirst").checked && all.length > 1 && answer.answer !== "person") askForGuess(all, answer, key, ticket);
    else reveal(answer, ticket);
  } catch (error) {
    $("error").textContent = error.message;
  } finally {
    $("go").disabled = false;
    $("go").textContent = "Spot it";
  }
}
$("form").onsubmit = (e) => { e.preventDefault(); spot(); };

const tally = { agreed: 0, played: 0 };
function askForGuess(all, answer, key, ticket) {
  $("result").hidden = true;
  $("guesses").replaceChildren(...all.map((label) => button(label, () => {
    if (photo?.key !== key) return;
    $("guess").hidden = true;
    const same = answer.results[0].label === label;
    tally.played++;
    if (same) tally.agreed++;
    reveal(answer, ticket, `${same ? "You and the AI agree." : `You said ${label}. The AI disagrees.`} You've agreed ${tally.agreed} of ${tally.played} times.`);
  })));
  $("guess").hidden = false;
  $("guesses").firstChild.focus({ preventScroll: true });
  bringIntoView($("guess"));
}
const bringIntoView = (node) =>
  node.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

function reveal(answer, ticket, agree = "") {
  $("guess").hidden = true;
  draw(answer);
  $("agree").textContent = agree;
  $("live").hidden = true;
  $("rate").hidden = true; // shown once the result is saved
  $("share").hidden = false;
  editing = true;
  bringIntoView($("answer"));
  $("share").hidden = answer.answer === "person";
  if (answer.answer !== "person") save(answer.results, answer.model_ms, ticket); // the answer is already on screen, so don't wait for this
}

function draw(answer) {
  shown = answer;
  const { results } = answer, { headline, note, close, wrong, person } = verdict(answer);
  if ($("answer").textContent !== headline) $("answer").textContent = headline;
  $("note").textContent = note;
  $("scores").classList.toggle("close", !!close);
  $("result").classList.toggle("wrong", !!wrong);
  $("scores").hidden = !!person; // people aren't scored
  const rows = new Map([...$("scores").children].map((li) => [li.dataset.label, li]));
  $("scores").replaceChildren(...results.map(({ label, score }) => {
    let li = rows.get(label);
    if (!li) {
      li = document.createElement("li");
      li.dataset.label = label;
      const name = document.createElement("span"), bar = document.createElement("div");
      name.textContent = label;
      bar.className = "bar";
      bar.append(document.createElement("i"));
      li.append(name, document.createElement("b"), bar);
    }
    li.querySelector("b").textContent = percent(Math.min(0.99, score)); // never claim certainty
    li.querySelector("i").style.width = score * 100 + "%";
    return li;
  }));
  $("result").hidden = false;
  $("stage").classList.add("has-result");
}

/* Change the labels after a result and the bars move, without rerunning the photo */
async function updateLive() {
  if (!editing || camera || !photo) return;
  const edit = ++edits, all = wanted(), { key } = photo;
  saving++; // the edited result is not the saved one, so it can't be rated
  $("rate").hidden = true;
  $("agree").textContent = "";
  $("live").hidden = false;
  $("live").textContent = all ? "Updated live. Press Spot it to save this version." : "Add a label to see scores.";
  if (!all) return;
  try {
    const answer = await ask("score", { ...photoInput(), labels: all });
    if (answer && edit === edits && editing && photo?.key === key) draw(answer);
  } catch (error) { $("error").textContent = error.message; }
}

/* ---------- Save and rate ---------- */
let saving = 0, savedId = null;
async function save(results, model_ms, ticket) {
  const run = ++saving;
  try {
    const { id: number, time, mark, got } = (await ticket) ?? {};
    if (!number) return;
    await new Promise((done) => setTimeout(done, Math.max(0, got + 700 - performance.now()))); // tickets need a moment to ripen
    const { id } = await api("/results", post({ results, model_ms, ticket: { id: number, time, mark } }));
    if (run === saving) {
      savedId = id;
      $("rateText").textContent = "Did it get it right?";
      $("rate").querySelectorAll("button").forEach((b) => (b.hidden = false));
      $("rate").hidden = false;
    }
    loadStats();
  } catch (error) { console.warn("Not saved:", error.message); }
}
$("rate").onclick = async (e) => {
  const correct = e.target.dataset?.correct;
  if (!correct) return;
  try {
    await api(`/predictions/${savedId}/rating`, post({ correct: correct === "true" }));
    $("rateText").textContent = "Thanks, that's saved.";
    $("rate").querySelectorAll("button").forEach((b) => (b.hidden = true));
    loadStats();
  } catch (error) { $("rateText").textContent = error.message; }
};

/* ---------- Spotlight ---------- */
$("find").onsubmit = async (e) => {
  e.preventDefault();
  const phrase = $("phrase").value.trim();
  if ($("findGo").disabled || !photo) return;
  if (!phrase) return void ($("findNote").textContent = "Type something to look for.");
  const { key } = photo;
  $("findGo").disabled = true;
  try {
    const spot = await ask("find", { ...photoInput(), phrase }, (p) => ($("findNote").textContent = describe(p)));
    if (!spot || photo?.key !== key) return;
    const seen = spot.chance >= 0.5, sure = percent(Math.min(0.99, spot.chance));
    if (seen) shine($("light"), spot);
    else lightsUp($("light"));
    $("lights").hidden = !seen;
    $("findNote").textContent = !seen ? `I can't see “${phrase}” in this photo. Try other words.`
      : `I found “${phrase}”: ${placeName(spot.x, spot.y)}. I'm about ${sure} sure it's there.`;
  } catch (error) {
    $("findNote").textContent = error.message;
  } finally { $("findGo").disabled = false; }
};
$("lights").onclick = () => { lightsUp($("light")); $("lights").hidden = true; $("findNote").textContent = ""; $("phrase").focus(); };

/* ---------- Camera ---------- */
$("camera").onclick = async () => {
  if (camera) return void leaveCamera();
  $("error").textContent = "";
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
  } catch (error) {
    $("error").textContent = error.name === "NotAllowedError" ? "Camera access is off. Allow it in your browser to use this."
      : "No camera could be opened. Choose a photo instead.";
    return;
  }
  const video = $("video");
  camera = { stream };
  const mine = camera;
  video.srcObject = stream;
  await video.play().catch(() => {});
  if (camera !== mine) return;
  photo = null;
  clearResults();
  $("find").hidden = true;
  stageSize(video.videoWidth || 640, video.videoHeight || 480);
  video.hidden = false;
  $("freeze").hidden = false;
  $("camera").textContent = "Stop camera";
  watch(mine);
};
async function watch(mine) {
  const smooth = new Map(); // steady the numbers, so the bars don't jump
  while (camera === mine) {
    const all = wanted();
    if (!all || document.hidden || $("video").readyState < 2) {
      if (!all) $("error").textContent = "Type a label to see live scores.";
      await new Promise((r) => setTimeout(r, 300));
      continue;
    }
    try {
      const bitmap = await createImageBitmap($("video"));
      const answer = await ask("frame", { bitmap, labels: all }, ready ? null : (p) => ($("go").textContent = describe(p)), [bitmap]);
      if (!$("go").disabled) $("go").textContent = "Spot it";
      if (camera !== mine) return;
      $("error").textContent = "";
      const present = new Set(answer.results.map((r) => r.label));
      for (const label of smooth.keys()) if (!present.has(label)) smooth.delete(label);
      draw({ ...answer, results: answer.results.map(({ label, score }) => {
        const value = smooth.has(label) ? 0.6 * smooth.get(label) + 0.4 * score : score;
        smooth.set(label, value);
        return { label, score: value };
      }).sort((a, b) => b.score - a.score) });
      $("agree").textContent = "";
      $("rate").hidden = $("share").hidden = true;
      $("live").hidden = false;
      $("live").textContent = "Live from your camera. Nothing is saved.";
      drawBackdrop($("video"));
    } catch (error) {
      if (camera !== mine) return;
      leaveCamera();
      $("error").textContent = error.message;
    }
    await new Promise((r) => setTimeout(r, 60));
  }
}
function stopCamera() {
  if (camera && !$("go").disabled) $("go").textContent = "Spot it";
  camera?.stream.getTracks().forEach((t) => t.stop());
  camera = null;
  $("video").srcObject = null;
  $("video").hidden = $("freeze").hidden = true;
  $("camera").textContent = "Use camera";
}
function leaveCamera() {
  stopCamera();
  clearResults();
  $("error").textContent = "";
  $("shot").hidden = $("change").hidden = true;
  $("drop").hidden = false;
  $("stage").classList.remove("has-photo");
}
/** Keep the current camera picture as the photo. */
async function freeze() {
  const still = document.createElement("canvas");
  still.width = $("video").videoWidth;
  still.height = $("video").videoHeight;
  still.getContext("2d").drawImage($("video"), 0, 0);
  return usePhoto(still);
}
$("freeze").onclick = freeze;
addEventListener("pagehide", stopCamera);

/* ---------- Share ---------- */
async function card() {
  const blob = await makeCard($("photo"), verdict(shown), shown.results);
  return new File([blob], "spot-it-result.png", { type: "image/png" });
}
$("saveCard").onclick = async () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await card());
  link.download = "spot-it-result.png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
};
$("shareCard").hidden = !navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] });
$("shareCard").onclick = async () => {
  try { await navigator.share({ files: [await card()], text: `${verdict(shown).headline}. Try it: ${location.origin}` }); }
  catch (error) { if (error.name !== "AbortError") $("error").textContent = "Sharing didn't work. Use Save as picture instead."; }
};

/* ---------- Totals ---------- */
async function loadStats() {
  let s;
  try { s = await api("/stats"); } catch { return; }
  $("total").textContent = s.total.toLocaleString();
  $("accuracy").textContent = s.rated ? `${Math.round((s.correct / s.rated) * 100)}% of ${s.rated}` : "No ratings yet";
  $("speed").textContent = s.median_ms == null ? "–" : `${Math.round(s.median_ms)} ms`;
  const most = Math.max(1, ...s.days.map((d) => d.photos));
  $("chart").replaceChildren(...s.days.map((d) => {
    const bar = document.createElement("i");
    bar.style.height = (d.photos / most) * 100 + "%";
    bar.title = `${d.day}: ${d.photos}`;
    return bar;
  }));
  $("busiest").textContent = s.total ? `. Busiest day: ${most}` : "";
  $("chart").setAttribute("aria-label", s.days.map((d) => `${d.day}: ${d.photos}`).join(", "));
  $("from").textContent = new Date(s.days[0].day + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  $("stats").hidden = false;
}
loadStats();
