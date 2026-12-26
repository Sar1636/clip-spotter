import { chromium } from "playwright-core";
import { serve } from "./server.mjs";

const words = process.argv.includes("--words"), lanes = words ? 1 : 4; // --words: only the extra phrases
await serve(8790);
const browser = await chromium.launch({ channel: "chrome" });
await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
  const page = await browser.newPage();
  page.on("console", (m) => { if (!/content-length/.test(m.text())) console.log(m.text().slice(0, 300)); });
  await page.goto(`http://localhost:8790/eval/extract.html?lane=${lane}&lanes=${lanes}${words ? "&words" : ""}`);
  await page.waitForFunction(() => document.title === "done" || document.title === "failed", null, { timeout: 0 });
  if ((await page.title()) === "failed") throw new Error("lane " + lane);
}));
await browser.close();
process.exit(0);
