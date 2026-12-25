# Describe it and I'll spot it

**Try it live: [spot-it.t-shele.workers.dev](https://spot-it.t-shele.workers.dev)**

Upload a photo, type any labels you like, and CLIP says which one fits best.
It runs on free plans, and photos never leave the visitor's device.

```
GitHub --(every push to main)--> Cloudflare Worker --> dashboard
Visitor's browser: runs CLIP on the photo
        | labels and scores only
        v
Cloudflare Worker --> PostgreSQL on Neon
```

| Component | File | Job |
|---|---|---|
| 1. Model | `web/public/model.js` | Run CLIP in the browser |
| 2. Dashboard | `web/public/index.html`, `app.js`, `style.css` | The page people use |
| 3. Worker | `web/worker.js` | Pass on the model files, check the scores and save them |
| 4. Database | `api/schema.sql` | One table of results on Neon |
| 5. Tests | `web/tests`, `.github/workflows` | Run on every push |

## Put it online

**1. Neon.** Create a project, open the **SQL Editor** and run everything in `api/schema.sql`.
Click **Connect** and copy the connection string. It contains a password, so keep it private.

**2. Cloudflare.** Open **Workers & Pages**, create a Worker by importing this repository, and use:

| Setting | Value |
|---|---|
| Name | `spot-it` (must match `web/wrangler.jsonc`) |
| Production branch | `main` |
| Root directory | `web` |
| Build command | leave empty |
| Deploy command | `npx wrangler deploy` |

**3. The secret.** After the first deploy, open the Worker's **Settings > Variables and Secrets**.
Add `DATABASE_URL`, paste the Neon string and tick **Secret**. A plain text variable is removed
by the next deploy. Add it there, not in the build settings.

**4. Check.** Open the `workers.dev` address, spot a photo and rate the answer. The totals go up,
and `SELECT * FROM predictions;` in Neon shows the row.

From then on, every push to `main` updates the site.

## If something goes wrong

| What you see | Fix |
|---|---|
| Answers appear, but no totals or Yes/No buttons | Check that `DATABASE_URL` is there and is a secret and that the table exists, then read the Worker's logs |
| "The model couldn't run" | Check the connection, or try a newer browser or a computer. Then look in the Worker's logs for "Hugging Face answered" |
| The Cloudflare build fails | Check that the name is `spot-it` and the root directory is `web` |
| A password was pushed to GitHub | Reset it in Neon. Deleting the file isn't enough |

## Good to know

- The first visit downloads about 160 MB. The browser normally keeps it for next time.
- This is the compressed version of CLIP, so scores can differ a little from the full model.
- Scores only compare the labels given. A high score doesn't prove that a label is right.
- Scores come from visitors' browsers, so someone could send made-up ones. Treat the totals as a demo.
- Don't use this to identify people or to make decisions about them.

## Work on the dashboard locally

```bash
cd web
npm install
cp .dev.vars.example .dev.vars     # Windows: copy .dev.vars.example .dev.vars
npm run dev
```

Put a Neon string in `.dev.vars` to save results, or leave it empty. Git ignores that file.

## The API version (optional)

`api/` holds a separate Python version: the full CLIP model behind a FastAPI endpoint with a
secret key, rate limits and a queue. The live site doesn't use it. To run it:

```bash
cd api
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # then set MODEL_API_KEY to a long random value
uvicorn app.main:app --port 8000
```

```bash
curl -H "X-API-Key: YOUR_KEY" -F "image=@photo.jpg" -F "labels=a cat,a dog" http://127.0.0.1:8000/classify
```

To let others call it while your computer is on, run
`cloudflared tunnel --url http://localhost:8000` and share the address and key.
Test it with `pip install -r requirements-dev.txt` and `python -m pytest`.
