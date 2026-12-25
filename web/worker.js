// Component 4: the go-between. The browser talks to this Worker, and the Worker
// adds the secret key. The key never reaches a visitor's browser.
const ROUTES = [
  ["GET", /^\/health$/],
  ["GET", /^\/stats$/],
  ["POST", /^\/classify$/],
  ["POST", /^\/predictions\/[0-9a-f-]{36}\/rating$/],
];
const MAX_BYTES = 5 * 1024 * 1024 + 64 * 1024;
const fail = (status, detail) => Response.json({ detail }, { status });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api/, "");
    if (!ROUTES.some(([method, re]) => method === request.method && re.test(path)))
      return fail(404, "Not found.");

    const headers = {
      "X-API-Key": env.MODEL_API_KEY,
      "X-Visitor-IP": request.headers.get("CF-Connecting-IP") ?? "local",
    };
    let body;
    if (request.method === "POST") {
      // Only our own page may post, so other sites can't spend your model's time.
      if (request.headers.get("Origin") !== url.origin) return fail(403, "Use the dashboard.");
      if (!(Number(request.headers.get("Content-Length")) <= MAX_BYTES))
        return fail(413, "The photo must be under 5 MB.");
      body = await request.arrayBuffer();
      headers["Content-Type"] = request.headers.get("Content-Type") ?? "";
    }

    try {
      const answer = await fetch(env.API_URL.replace(/\/$/, "") + path, {
        method: request.method, headers, body, signal: AbortSignal.timeout(60_000),
      });
      // The tunnel answers in HTML when your computer is off, so only pass JSON on.
      if (!answer.headers.get("Content-Type")?.includes("application/json")) throw new Error("not JSON");
      if (answer.status === 401) {
        console.error("MODEL_API_KEY here doesn't match the one in api/.env");
        return fail(502, "The dashboard isn't set up correctly yet.");
      }
      return new Response(answer.body, {
        status: answer.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    } catch (error) {
      console.error("Could not reach the model:", error.message);
      return fail(502, "The model is offline right now. Try again later.");
    }
  },
};
