import { chromium } from "playwright-core";
import { serve } from "./server.mjs";
await serve(8790);
const browser = await chromium.launch({ channel: "chrome" }), limit = +(process.argv[2] ?? 240);
await Promise.all([0, 1, 2, 3].map(async (lane) => {
  const page = await browser.newPage();
  page.on("console", (m) => { if (/failed/.test(m.text())) console.log(m.text()); });
  await page.goto(`http://localhost:8790/eval/spots.html?lane=${lane}&lanes=4&limit=${limit}`);
  await page.waitForFunction(() => document.title === "done" || document.title === "failed", null, { timeout: 0 });
}));
process.exit(0);
