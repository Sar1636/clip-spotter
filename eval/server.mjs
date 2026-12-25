// Serves the site's own files, the test photos and the model files to a real browser.
import http from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname } from "node:path";
import worker from "../web/worker.js";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".JPEG": "image/jpeg", ".bin": "application/octet-stream" };
const kept = new Map();
export const serve = (port) => new Promise((ready) => http.createServer(async (request, answer) => {
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  try {
    if (/^\/api\/(model|outline)\//.test(path)) {
      if (!kept.has(path)) kept.set(path, worker.fetch(new Request("http://localhost" + path), {}).then(async (r) => ({ status: r.status, body: Buffer.from(await r.arrayBuffer()) })));
      const { status, body } = await kept.get(path);
      answer.writeHead(status, { "Content-Length": body.length });
      return answer.end(body);
    }
    if (path.startsWith("/hub/")) { // any version of the model, for comparing them
      const source = await fetch("https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/" + path.slice(5).replace(/^\/+/, ""));
      const body = Buffer.from(await source.arrayBuffer());
      answer.writeHead(source.status, { "Content-Length": body.length });
      return answer.end(body);
    }
    if (request.method === "POST" && path.startsWith("/save/")) {
      const parts = [];
      for await (const part of request) parts.push(part);
      const file = "out/" + path.slice(6).replaceAll("..", "");
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, Buffer.concat(parts));
      return answer.end("ok");
    }
    const file = path.startsWith("/data/") ? "." + path : path.startsWith("/eval/") ? "." + path.slice(5) : "../web/public" + path;
    const body = await readFile(file);
    answer.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "text/plain" });
    answer.end(body);
  } catch (error) {
    answer.writeHead(404);
    answer.end(String(error));
  }
}).listen(port, ready));
