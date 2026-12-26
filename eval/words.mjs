// Makes out/words-fp32.bin (shipped as web/public/words.bin) and out/words-q4f16.bin (how the site
// would read the same words itself, used in the evaluation).
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";
await serve(8790);
const browser = await chromium.launch({ channel: "chrome" });
await Promise.all(["fp32", "q4f16"].map(async (dtype) => {
  const page = await browser.newPage();
  page.on("console", (m) => { if (/failed/.test(m.text())) console.log(m.text()); });
  await page.goto(`http://localhost:8790/eval/words.html?dtype=${dtype}`);
  await page.waitForFunction(() => document.title === "done" || document.title === "failed", null, { timeout: 0 });
}));
process.exit(0);
