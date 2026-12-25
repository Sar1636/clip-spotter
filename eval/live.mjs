// Use the whole site as a visitor would, with the real models. First start it: cd ../web && npx wrangler dev
//   node live.mjs http://localhost:8787
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const address = process.argv[2] ?? "http://localhost:8787";
mkdirSync("out", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" }), page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
const problems = [];
page.on("pageerror", (e) => problems.push(String(e)));
page.on("console", (m) => { if (/No outline|failed|Error/.test(m.text()) && !/503/.test(m.text())) problems.push(m.text().slice(0, 300)); });
page.setDefaultTimeout(240_000);
const text = async (s) => (await page.innerText(s)).replace(/\s*\n\s*/g, " | ");

async function guess(photo, words, phrase, name) {
  await page.goto(address);
  if (photo === "sample cat") await page.click("#samples button >> nth=0");
  else if (photo === "sample coffee") await page.click("#samples button >> nth=1");
  else await page.setInputFiles("#file", photo);
  await page.waitForTimeout(800);
  while (await page.locator("#tags button").count()) await page.click("#tags button >> nth=0");
  for (const word of words) { await page.fill("#entry", word); await page.press("#entry", "Enter"); }
  const start = Date.now();
  if (await page.locator("#go").isEnabled()) await page.click("#go");
  await page.waitForSelector("#result:not([hidden])");
  await page.waitForTimeout(1500);
  console.log(`${name}, ${words.join(" + ")} (${((Date.now() - start) / 1000).toFixed(0)} s): ${await text("#answer")}. ${await text("#note")} || ${await text("#scores")}`);
  if (phrase) {
    await page.fill("#phrase", phrase);
    const from = Date.now();
    await page.click("#findGo");
    await page.waitForFunction(() => /found|can't see/i.test(document.querySelector("#findNote").textContent));
    console.log(`  spotlight on "${phrase}" (${((Date.now() - from) / 1000).toFixed(0)} s): ${await text("#findNote")}`);
    await page.waitForTimeout(2500);
  }
  await page.screenshot({ path: `out/live-${name.replace(/\W+/g, "-")}.png` });
}
const fish = "data/imagenet/n01443537_goldfish.JPEG";
await guess("sample cat", ["goat"], "a nose", "cat as goat");
await guess("sample cat", ["cat"], "a bicycle", "cat as cat");
await guess("sample coffee", ["cup of coffee"], "a spoon", "coffee");
await guess(fish, ["lizard"], "a fish", "fish as lizard");
await guess(fish, ["goldfish", "parrot"], null, "fish labels");
await guess(fish, ["a glow-in-the-dark toaster"], null, "unknown words");
console.log(problems.length ? "PROBLEMS " + JSON.stringify(problems) : "no errors");
await browser.close();
process.exit(problems.length ? 1 : 0);
