// Needs an empty PostgreSQL database in TEST_DATABASE_URL. Neon's driver talks to
// Neon over HTTPS, so fetch is swapped for one that runs the same SQL locally.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import pg from "pg";
import worker, { readResults } from "../worker.js";

const SITE = "https://spot-it.example";
const env = { DATABASE_URL: "postgresql://user:pass@ep-test.neon.tech/neondb" };
const good = { results: [{ label: "a dog", score: 0.1 }, { label: "a cat", score: 0.9 }], model_ms: 120 };
const skip = !process.env.TEST_DATABASE_URL && "TEST_DATABASE_URL is not set";
const raw = { getTypeParser: () => (text) => text };
let db;

export async function fakeNeon(db, options) {
  const run = async ({ query, params }) => {
    const r = await db.query({ text: query, values: params, rowMode: "array", types: raw });
    return { command: r.command, rowCount: r.rowCount, rows: r.rows, rowAsArray: true,
             fields: r.fields.map(({ name, dataTypeID }) => ({ name, dataTypeID })) };
  };
  const body = JSON.parse(options.body);
  if (!body.queries) return Response.json(await run(body));
  const results = [];
  for (const q of body.queries) results.push(await run(q));
  return Response.json({ results });
}

const call = (path, body, { headers = {}, vars = env, method } = {}) => {
  const text = body && JSON.stringify(body);
  return worker.fetch(new Request(SITE + path, {
    method: method ?? (body ? "POST" : "GET"), body: text,
    headers: body ? { Origin: SITE, "Content-Length": String(text.length), ...headers } : headers,
  }), vars);
};

before(async () => {
  if (skip) return;
  db = new pg.Client(process.env.TEST_DATABASE_URL);
  await db.connect();
  await db.query("DROP TABLE IF EXISTS predictions");
  await db.query(await readFile(new URL("../../api/schema.sql", import.meta.url), "utf8"));
  globalThis.fetch = (url, options) => fakeNeon(db, options);
});
after(() => db?.end());

test("bad results are refused", () => {
  assert.equal(readResults(good).results[0].label, "a cat"); // sorted, best first
  const row = { label: "x", score: 0.5 };
  for (const results of [null, [], [row], [row, row], Array(21).fill(row), [row, { label: "", score: 0.5 }],
    [row, { label: "y".repeat(61), score: 0.5 }], [row, { label: "a\nb", score: 0.5 }],
    [row, { label: "y", score: 2 }], [row, { label: "y", score: "0.5" }], [row, null]])
    assert.equal(readResults({ results, model_ms: 1 }), null);
  assert.equal(readResults({ ...good, model_ms: -1 }), null);
  assert.equal(readResults(null), null);
});

test("only the dashboard's own requests are accepted", async () => {
  assert.equal((await call("/api/results", good, { headers: { Origin: "https://evil.example" } })).status, 403);
  assert.equal((await call("/api/results", { x: "y".repeat(9000) })).status, 413);
  assert.equal((await call("/api/other")).status, 404);
  assert.equal((await call("/api/stats", null, { vars: {} })).status, 503);
  const LIMITER = { limit: async () => ({ success: false }) };
  assert.equal((await call("/api/stats", null, { vars: { ...env, LIMITER } })).status, 429);
});

test("save, rate once and count", { skip }, async () => {
  assert.equal((await call("/api/results", { results: [], model_ms: 1 })).status, 422);
  const saved = await call("/api/results", good);
  assert.equal(saved.status, 201);
  const { id } = await saved.json();
  assert.equal((await call(`/api/predictions/${id}/rating`, { correct: "yes" })).status, 422);
  assert.equal((await call(`/api/predictions/${id}/rating`, { correct: true })).status, 200);
  assert.equal((await call(`/api/predictions/${id}/rating`, { correct: false })).status, 404);

  const stats = await (await call("/api/stats")).json();
  assert.deepEqual([stats.total, stats.rated, stats.correct, stats.median_ms], [1, 1, 1, 120]);
  assert.equal(stats.days.length, 14);
  assert.equal(stats.days.at(-1).photos, 1);
  const { rows } = await db.query("SELECT top_label, results FROM predictions");
  assert.equal(rows[0].top_label, "a cat");
  assert.equal(rows[0].results.length, 2);
});

test("a database problem gives a clear message", { skip }, async () => {
  const response = await call("/api/stats", null, { vars: { DATABASE_URL: "nonsense" } });
  assert.equal(response.status, 502);
});

test("only the listed model files are passed on", async () => {
  const before = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, { headers }) => {
    asked.push([url, headers.Range]);
    return new Response("abc", { headers: { "Content-Length": "3", "Set-Cookie": "x=1" } });
  };
  try {
    const ok = await call("/api/model/onnx/vision_model_quantized.onnx", null, { headers: { Range: "bytes=0-2" } });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("Content-Length"), "3");
    assert.equal(ok.headers.get("Set-Cookie"), null);
    assert.equal((await call("/api/model/onnx/model.onnx")).status, 404);
    assert.equal((await call("/api/model/../../other")).status, 404);
    assert.equal(asked.length, 1);
    assert.match(asked[0][0], /^https:\/\/huggingface\.co\/Xenova\/clip-vit-base-patch32\/resolve\/[0-9a-f]{40}\/onnx/);
    assert.equal(asked[0][1], "bytes=0-2");
    globalThis.fetch = async () => new Response("no", { status: 403 });
    assert.equal((await call("/api/model/config.json")).status, 502);
  } finally { globalThis.fetch = before; }
});
