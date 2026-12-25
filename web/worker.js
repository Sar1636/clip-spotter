// The go-between. The browser runs the model and sends the scores here, and this
// Worker saves them in Neon. The database password never reaches a visitor's browser.
import { neon } from "@neondatabase/serverless";

const MAX_BODY = 8 * 1024;
const TIMEZONE = "Australia/Brisbane";
// The model files, each fixed to one exact version. Only these can be fetched through this Worker.
const HUB = "https://huggingface.co/Xenova/";
const MODELS = {
  model: { // CLIP: what is it?
    at: "clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/",
    files: ["config.json", "preprocessor_config.json", "tokenizer.json", "tokenizer_config.json",
      "onnx/text_model_q4f16.onnx", "onnx/vision_model_quantized.onnx"],
  },
  outline: { // SlimSAM: where exactly is it?
    at: "slimsam-77-uniform/resolve/d827ef090922d0c7b96fc6111908fb996ff3d1c1/",
    files: ["config.json", "preprocessor_config.json", "onnx/vision_encoder_quantized.onnx", "onnx/prompt_encoder_mask_decoder_quantized.onnx"],
  },
};
const reply = (status, data) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status, detail) => reply(status, { detail });

/** Return clean results, or null. Anyone can call this address, so trust nothing. */
export function readResults(data) {
  if (!Array.isArray(data?.results) || data.results.length < 1 || data.results.length > 20) return null;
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

/*
 * Keeping the totals fair. The model runs in the visitor's browser, so the scores can't be proved.
 * What can be done is to make cheating slow and pointless:
 *  - every result needs a ticket signed here, which works once, for one visitor, for an hour;
 *  - each visitor can save a limited number of results a day;
 *  - only a visitor's first few ratings a day count towards the totals.
 */
const DAILY_RESULTS = 60, DAILY_RATINGS = 10, TICKET_LIFE = 60 * 60_000, TICKET_WAIT = 500;

const bytes = (text) => new TextEncoder().encode(text);
async function sign(env, text) {
  const key = await crypto.subtle.importKey("raw", bytes("spot-it tickets " + env.DATABASE_URL), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** A code for this visitor that changes every day and can't be turned back into an address. */
const visitorCode = async (env, address) => (await sign(env, `visitor ${new Date().toISOString().slice(0, 10)} ${address}`)).slice(0, 20);

async function ticket(env, address) {
  const id = crypto.randomUUID(), time = Date.now();
  return reply(200, { id, time, mark: await sign(env, `ticket ${id} ${time} ${address}`) });
}
async function goodTicket(env, address, t) {
  if (typeof t?.id !== "string" || !/^[0-9a-f-]{36}$/.test(t.id) || !Number.isInteger(t.time) || typeof t.mark !== "string") return false;
  const age = Date.now() - t.time;
  if (age < TICKET_WAIT || age > TICKET_LIFE) return false;
  const right = bytes(await sign(env, `ticket ${t.id} ${t.time} ${address}`)), given = bytes(t.mark);
  let differs = right.length ^ given.length;
  for (let i = 0; i < right.length; i++) differs |= right[i] ^ given[i];
  return differs === 0;
}

const noColumn = (error) => error.code === "42703"; // the visitor column hasn't been added yet (see README)

async function save(sql, { results, model_ms }, id, visitor) {
  const [top] = results, all = JSON.stringify(results);
  let rows;
  try {
    rows = await sql`INSERT INTO predictions (id, top_label, top_score, results, model_ms, visitor)
      SELECT ${id}::uuid, ${top.label}, ${top.score}::real, ${all}::jsonb, ${model_ms}::int, ${visitor}::text
      WHERE (SELECT count(*) FROM predictions WHERE visitor = ${visitor}::text AND created_at > now() - interval '1 day') < ${DAILY_RESULTS}::int
      ON CONFLICT (id) DO NOTHING RETURNING id`;
  } catch (error) {
    if (!noColumn(error)) throw error;
    rows = await sql`INSERT INTO predictions (id, top_label, top_score, results, model_ms)
      VALUES (${id}, ${top.label}, ${top.score}, ${all}::jsonb, ${model_ms}) ON CONFLICT (id) DO NOTHING RETURNING id`;
  }
  return rows.length ? reply(201, { id }) : fail(409, "Not saved: this ticket was used, or you've reached today's limit.");
}

async function rate(sql, id, correct) {
  // A result can be rated once, so nobody can change an earlier answer.
  const rows = await sql`UPDATE predictions SET correct = ${correct}
                         WHERE id = ${id} AND correct IS NULL RETURNING id`;
  return rows.length ? reply(200, { ok: true }) : fail(404, "That result wasn't found or is already rated.");
}

/** Totals only. Labels people typed are never shown to other visitors. */
async function stats(sql) {
  const ask = (fair) => sql.transaction([
    fair
      ? sql`WITH r AS (
          SELECT correct, row_number() OVER (PARTITION BY coalesce(visitor, id::text), created_at::date ORDER BY created_at) AS nth
          FROM predictions WHERE correct IS NOT NULL)
        SELECT (SELECT count(*)::int FROM predictions) AS total,
               (count(*) FILTER (WHERE nth <= ${DAILY_RATINGS}::int))::int AS rated,
               (count(*) FILTER (WHERE nth <= ${DAILY_RATINGS}::int AND correct))::int AS correct,
               (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY model_ms) FROM predictions) AS median_ms
        FROM r`
      : sql`SELECT count(*)::int AS total, count(correct)::int AS rated, (count(*) FILTER (WHERE correct))::int AS correct,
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
  let answer;
  try { answer = await ask(true); }
  catch (error) { if (!noColumn(error)) throw error; answer = await ask(false); }
  return reply(200, { ...answer[0][0], days: answer[1] });
}

/**
 * Pass a model file from Hugging Face to the browser. Hugging Face doesn't let this
 * site's pages read its files directly (CORS), but a Worker may.
 */
async function modelFile(path, range) {
  const [, model, name] = path.match(/^\/api\/(model|outline)\/(.+)$/) ?? [];
  if (!MODELS[model]?.files.includes(name)) return fail(404, "Not found.");
  const headers = { "Accept-Encoding": "identity" };
  if (range) headers.Range = range;
  const source = await fetch(HUB + MODELS[model].at + name, { headers, cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 2592000, "300-599": 0 } } });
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
    if (request.method === "GET" && /^\/api\/(model|outline)\//.test(pathname))
      return modelFile(pathname, request.headers.get("Range"));
    const rating = pathname.match(/^\/api\/predictions\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/rating$/);
    const route = `${request.method} ${rating ? "/rating" : pathname}`;
    if (!["GET /api/stats", "GET /api/ticket", "POST /api/results", "POST /rating"].includes(route)) return fail(404, "Not found.");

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
      if (route === "GET /api/ticket") return await ticket(env, visitor);
      if (route === "POST /rating")
        return typeof data?.correct === "boolean" ? await rate(sql, rating[1], data.correct) : fail(422, "Send true or false.");
      const clean = readResults(data);
      if (!clean) return fail(422, "Those results aren't valid.");
      if (!(await goodTicket(env, visitor, data.ticket))) return fail(403, "This result's ticket isn't valid.");
      return await save(sql, clean, data.ticket.id, await visitorCode(env, visitor));
    } catch (error) {
      console.error("Database problem:", error.code ?? "", error.name); // never log the address
      return fail(502, "The database couldn't be reached. Try again soon.");
    }
  },
};
