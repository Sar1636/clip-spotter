import { readdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { serve } from "./server.mjs";
writeFileSync("data/list.json", JSON.stringify(readdirSync("data/imagenet").filter((f) => f.endsWith(".JPEG")).sort()));
await serve(8790);
const jobs = [["vision", "fp32"], ["vision", "q4"], ["vision", "q4f16"], ["vision", "fp16"], ["vision", "bnb4"], ["vision", "uint8"], ["text", "fp32"], ["text", "q4"], ["text", "q4f16"], ["text", "q8"], ["text", "uint8"]];
const log = [];
const browser = await chromium.launch({ channel: "chrome" });
await Promise.all([0, 1, 2].map(async () => {
  for (let job; (job = jobs.shift()); ) {
    const page = await browser.newPage();
    page.on("console", (m) => { if (/^(vision|text) /.test(m.text())) { console.log(m.text()); log.push(m.text()); } });
    await page.goto(`http://localhost:8790/eval/variants.html?half=${job[0]}&dtype=${job[1]}`);
    await page.waitForFunction(() => document.title === "done" || document.title === "failed", null, { timeout: 0 });
    await page.close();
  }
}));
writeFileSync("out/log.txt", log.join("\n"));
process.exit(0);
