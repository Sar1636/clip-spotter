// Component 5: the dashboard.
const $ = (id) => document.getElementById(id);
const PRESETS = {
  Coconuts: ["a ripe coconut", "an unripe coconut", "a palm tree"],
  Pets: ["a cat", "a dog", "a bird", "a rabbit"],
  Dinner: ["pizza", "a curry", "a salad", "a dessert"],
  Mood: ["a calm scene", "a chaotic scene", "a romantic scene"],
};
const OTHER = "something else";
let labels = [], photo = null, currentId = null;

async function api(path, options) {
  let answer;
  try { answer = await fetch("/api" + path, options); }
  catch { throw new Error("Couldn't connect. Check your internet and try again."); }
  const data = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Something went wrong. Try again.");
  return data;
}

/* Labels */
function drawLabels() {
  $("tags").querySelectorAll("button").forEach((b) => b.remove());
  for (const label of labels) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label + " ×";
    b.setAttribute("aria-label", "Remove " + label);
    b.onclick = () => { labels = labels.filter((l) => l !== label); drawLabels(); $("entry").focus(); };
    $("entry").before(b);
  }
}
function addLabels(text) {
  for (const l of text.split(",").map((s) => s.trim().slice(0, 60)).filter(Boolean))
    if (!labels.includes(l) && labels.length < 20) labels.push(l);
  $("entry").value = "";
  $("error").textContent = "";
  drawLabels();
}
$("entry").addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter" && e.target.value.trim()) { e.preventDefault(); addLabels(e.target.value); }
  if (e.key === "Backspace" && !e.target.value && labels.length) { labels.pop(); drawLabels(); }
});
$("entry").addEventListener("input", (e) => { if (e.target.value.includes(",")) addLabels(e.target.value); });
for (const [name, set] of Object.entries(PRESETS)) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = name;
  b.onclick = () => { labels = []; addLabels(set.join(",")); };
  $("presets").append(b);
}

/* Photo: turn it upright and shrink it, so the model starts faster */
async function usePhoto(file) {
  if (!file) return;
  $("error").textContent = "";
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    photo = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    URL.revokeObjectURL($("preview").src);
    $("preview").src = URL.createObjectURL(photo);
    $("preview").hidden = false;
    $("prompt").hidden = true;
    $("result").hidden = true;
  } catch {
    $("error").textContent = "That file couldn't be opened. Use a JPEG, PNG or WebP photo.";
  }
}
$("file").onchange = (e) => usePhoto(e.target.files[0]);
$("drop").ondragover = (e) => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = (e) => { e.preventDefault(); $("drop").classList.remove("over"); usePhoto(e.dataTransfer.files[0]); };

/* The model runs in model.js, on a background thread */
let model;
function spot(photo, labels) {
  model ??= new Worker("model.js", { type: "module" });
  return new Promise((done, failed) => {
    const problem = (e) => {
      e?.preventDefault?.();
      model.terminate();
      model = undefined; // start fresh next time
      failed(new Error("The model couldn't run. Check your connection, or try a newer browser or a computer."));
    };
    model.onerror = problem;
    model.onmessage = ({ data }) => {
      if (data.type === "progress") $("go").textContent = data.percent < 100 ? `Loading the model… ${data.percent}%` : "Starting the model…";
      if (data.type === "looking") $("go").textContent = "Looking…";
      if (data.type === "done") done(data);
      if (data.type === "error") problem();
    };
    model.postMessage({ photo, labels });
  });
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  if ($("go").disabled) return;
  if ($("entry").value.trim()) addLabels($("entry").value);
  const all = [...labels];
  if ($("other").checked && all.length < 20 && !all.includes(OTHER)) all.push(OTHER);
  if (!photo) return void ($("error").textContent = "Choose a photo first.");
  if (!labels.length || all.length < 2) return void ($("error").textContent = "Add at least 2 labels.");

  $("error").textContent = "";
  $("go").disabled = true;
  $("go").textContent = "Starting the model…";
  try {
    const { results, model_ms } = await spot(photo, all);
    showResult(results);
    save(results, model_ms); // the answer is already on screen, so don't wait for this
  } catch (error) {
    $("error").textContent = error.message;
  } finally {
    $("go").disabled = false;
    $("go").textContent = "Spot it";
  }
};

let latest = 0;
async function save(results, model_ms) {
  const run = ++latest;
  try {
    const { id } = await api("/results", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ results, model_ms }),
    });
    if (run === latest) { currentId = id; $("rate").hidden = false; }
    loadStats();
  } catch (error) { console.warn("Not saved:", error.message); }
}

const percent = (n) => (n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0) + "%";
function showResult(results) {
  const [top] = results;
  $("answer").textContent = top.label === OTHER ? "None of those, I think"
    : top.score < 0.5 ? `Not sure, but maybe: ${top.label}` : `I spot: ${top.label}`;
  $("scores").replaceChildren(...results.map(({ label, score }) => {
    const li = document.createElement("li"), name = document.createElement("span"), value = document.createElement("b");
    const bar = document.createElement("div"), fill = document.createElement("i");
    name.textContent = label;
    value.textContent = percent(score);
    bar.className = "bar";
    fill.style.width = score * 100 + "%";
    bar.append(fill);
    li.append(name, value, bar);
    return li;
  }));
  $("rate").hidden = true; // shown once the result is saved
  $("rateText").textContent = "Did it get it right?";
  $("rate").querySelectorAll("button").forEach((b) => (b.hidden = false));
  $("result").hidden = false;
  $("result").scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
$("rate").onclick = async (e) => {
  const correct = e.target.dataset?.correct;
  if (!correct) return;
  try {
    await api(`/predictions/${currentId}/rating`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: `{"correct":${correct}}`,
    });
    $("rateText").textContent = "Thanks, that's saved.";
    $("rate").querySelectorAll("button").forEach((b) => (b.hidden = true));
  } catch (error) { $("rateText").textContent = error.message; }
};

/* Totals */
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
