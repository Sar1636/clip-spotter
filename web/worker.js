// The go-between. The browser runs the model and sends the scores here, and this
// Worker saves them in Neon. The database password never reaches a visitor's browser.
import { neon } from "@neondatabase/serverless";

const MAX_BODY = 8 * 1024;
const TIMEZONE = "Australia/Brisbane";
// CLIP, fixed to one exact version. Only these files can be fetched through this Worker.
const MODEL = "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/";
const MODEL_FILES = ["config.json", "preprocessor_config.json", "tokenizer.json", "tokenizer_config.json", 
  "onnx/text_model_quantized.onnx", "onnx/vision_model_quantized.onnx"];
const reply = (status, data) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status, detail) => reply(status, { detail });

/** Return clean results, or null. Anyone can call this address, so trust nothing. */
export function readResults(data) {
  if (!Array.isArray(data?.results) || data.results.length < 2 || data.results.length > 20) return null;
  const results = [];
  for (const row of data.results) {
    const label = typeof row?.label === "string" ? row.label.trim() : "";
    if (!label || label.length > 60 || /\p{C}/u.test(label)) return null;
    if (typeof row.score !== "number" || !(row.score >= 0 && row.score <= 1)) return null;
    results.push({ label, score: Math.round(row.score * 1e4) / 1e4 });
  }
  if (new Set(results.map((r) => r.label)).size !== results.length) return null;
  if (!Number.isInteger(data.model_ms) || data.model_ms < 0 || data.model_ms > 600_000) return null;
  return { results: results.sort((a, b) => b.score - a.score), model_ms: data.model_ms };
}

async function save(sql, { results, model_ms }) {
  const id = crypto.randomUUID();
  await sql`INSERT INTO predictions (id, top_label, top_score, results, model_ms)
            VALUES (${id}, ${results[0].label}, ${results[0].score}, ${JSON.stringify(results)}::jsonb, ${model_ms})`;
  return reply(201, { id });
}

async function rate(sql, id, correct) {
  // A result can be rated once, so nobody can change an earlier answer.
  const rows = await sql`UPDATE predictions SET correct = ${correct}
                         WHERE id = ${id} AND correct IS NULL RETURNING id`;
  return rows.length ? reply(200, { ok: true }) : fail(404, "That result wasn't found or is already rated.");
}

/** Totals only. Labels people typed are never shown to other visitors. */
async function stats(sql) {
  const [totals, days] = await sql.transaction([
    sql`SELECT count(*)::int AS total,
               count(correct)::int AS rated,
               (count(*) FILTER (WHERE correct))::int AS correct,
               percentile_cont(0.5) WITHIN GROUP (ORDER BY model_ms) AS median_ms
        FROM predictions`,
    sql`WITH d AS (
          SELECT (now() AT TIME ZONE ${TIMEZONE})::date - n AS day FROM generate_series(0, 13) AS n)
        SELECT d.day::text AS day, count(p.id)::int AS photos
        FROM d LEFT JOIN predictions p
          ON p.created_at >= d.day::timestamp AT TIME ZONE ${TIMEZONE}
         AND p.created_at < (d.day + 1)::timestamp AT TIME ZONE ${TIMEZONE}
        GROUP BY d.day ORDER BY d.day`,
  ], { readOnly: true });
  return reply(200, { ...totals[0], days });
}

/**
 * Pass a model file from Hugging Face to the browser. Hugging Face doesn't let this
 * site's pages read its files directly (CORS), but a Worker may.
 */
async function modelFile(name, range) {
  if (!MODEL_FILES.includes(name)) return fail(404, "Not found.");
  const headers = { "Accept-Encoding": "identity" };
  if (range) headers.Range = range;
  const source = await fetch(MODEL + name, { headers, cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 2592000, "300-599": 0 } } });
  if (!source.ok) {
    console.error("Hugging Face answered", source.status, "for", name);
    return fail(502, "The model couldn't be downloaded. Try again soon.");
  }
  const out = new Headers({ "Cache-Control": "public, max-age=31536000, immutable" });
  for (const h of ["Content-Type", "Content-Range", "Accept-Ranges", "ETag"])
    if (source.headers.has(h)) out.set(h, source.headers.get(h));
  if (!source.headers.has("Content-Encoding") && source.headers.has("Content-Length"))
    out.set("Content-Length", source.headers.get("Content-Length")); // lets the page show progress
  return new Response(source.body, { status: source.status, headers: out });
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (request.method === "GET" && pathname.startsWith("/api/model/"))
      return modelFile(pathname.slice("/api/model/".length), request.headers.get("Range"));
    const rating = pathname.match(/^\/api\/predictions\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/rating$/);
    const route = `${request.method} ${rating ? "/rating" : pathname}`;
    if (!["GET /api/stats", "POST /api/results", "POST /rating"].includes(route)) return fail(404, "Not found.");

    let data;
    if (request.method === "POST") {
      // Stops other websites from posting through a visitor's browser.
      if (request.headers.get("Origin") !== origin) return fail(403, "Use the dashboard.");
      if (!(Number(request.headers.get("Content-Length") ?? NaN) <= MAX_BODY)) return fail(413, "That's too much data.");
      data = await request.json().catch(() => null);
    }
    const visitor = request.headers.get("CF-Connecting-IP") ?? "local";
    if (env.LIMITER && !(await env.LIMITER.limit({ key: visitor })).success)
      return fail(429, "That's a lot of requests. Wait a minute and try again.");
    if (!env.DATABASE_URL) return fail(503, "Saving is off because no database is connected.");

    try {
      const sql = neon(env.DATABASE_URL);
      if (route === "GET /api/stats") return await stats(sql);
      if (route === "POST /rating")
        return typeof data?.correct === "boolean" ? await rate(sql, rating[1], data.correct) : fail(422, "Send true or false.");
      const clean = readResults(data);
      return clean ? await save(sql, clean) : fail(422, "Those results aren't valid.");
    } catch (error) {
      console.error("Database problem:", error.code ?? "", error.name); // never log the address
      return fail(502, "The database couldn't be reached. Try again soon.");
    }
  },
};
