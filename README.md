# Describe it and I'll spot it

Upload a photo, type any labels you like, and CLIP says which one fits best.

```
Browser -> Cloudflare Worker (dashboard, holds the key)
        -> Cloudflare Tunnel -> FastAPI + CLIP on your computer
                             -> PostgreSQL on Neon (scores and ratings)
```

CLIP needs PyTorch, which is too large for a Cloudflare Worker. So Cloudflare hosts the
dashboard, and the model runs on your computer behind a tunnel. The dashboard only gives
answers while your computer, the API and `cloudflared` are running.

| Component | File | Job |
|---|---|---|
| 1. Model | `api/app/model.py` | Score a photo against labels |
| 2. API | `api/app/main.py` | Check the key, limits, photo and labels |
| 3. Database | `api/app/db.py`, `api/schema.sql` | Save scores and ratings |
| 4. Worker | `web/worker.js` | Add the secret key to each request |
| 5. Dashboard | `web/public/` | The page people use |

Do the steps in order. Each one ends with a check, so you know it works before moving on.

## Before you start

Install Python 3.11 or newer, Node.js 22 or newer, Git, the
[GitHub CLI](https://cli.github.com) and cloudflared
(`brew install cloudflared` on Mac, `winget install Cloudflare.cloudflared` on Windows).
Create free accounts on GitHub, Cloudflare and Neon.

## Step 1. Run the model alone

```bash
cd api
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app.model photo.jpg "a ripe coconut" "a palm tree" "a dog"
```

The first run downloads about 600 MB. Replace `photo.jpg` with one of your photos.

**Check:** you see a percentage beside each label.
**Learn:** change the wording of a label and watch the scores move.

## Step 2. Run the API with a key

```bash
cp .env.example .env               # Windows: copy .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Paste the printed key after `MODEL_API_KEY=` in `api/.env`, then:

```bash
uvicorn app.main:app --port 8000
```

**Check:** in a second terminal, the first command gives 401 and the second gives an answer.

```bash
curl http://127.0.0.1:8000/health
curl -H "X-API-Key: YOUR_KEY" -F "image=@photo.jpg" -F "labels=a cat,a dog" http://127.0.0.1:8000/classify
```

On Windows PowerShell, type `curl.exe` instead of `curl`.

## Step 3. Save results in Neon

1. In the Neon console, create a project.
2. Click **Connect** and copy the connection string.
3. Paste it after `DATABASE_URL=` in `api/.env`.
4. Create the table, then restart the API:

```bash
python -m app.db
uvicorn app.main:app --port 8000
```

**Check:** repeat the second `curl`. The answer now has an `id`. In Neon's SQL Editor, run
`SELECT * FROM predictions;` to see the row.

## Step 4. Run the dashboard on your computer

Leave the API running. In a second terminal, from the project folder:

```bash
cd web
npm install
cp .dev.vars.example .dev.vars     # Windows: copy .dev.vars.example .dev.vars
```

Put the same key after `MODEL_API_KEY=` in `web/.dev.vars`, then:

```bash
npm run dev
```

**Check:** open http://localhost:8787, upload a photo, rate the answer and see the totals change.

## Step 5. Put the code on GitHub

From the project folder:

```bash
git init -b main
git add .
git status
```

**Check before you commit:** `.env` and `.dev.vars` must not be in the list. They hold your secrets.

```bash
git commit -m "Describe it and I'll spot it"
gh auth login
gh repo create spot-it --public --source . --push
```

GitHub then runs the tests by itself. Look for a green tick under **Actions**.

## Step 6. Open the tunnel

**To try it now** (no domain needed), leave the API running and use a second terminal:

```bash
cloudflared tunnel --url http://localhost:8000
```

Copy the `https://....trycloudflare.com` address. It changes every time you restart it.

**To keep one address**, you need a domain that uses Cloudflare. Do this once:

```bash
cloudflared tunnel login
cloudflared tunnel create spot-it
cloudflared tunnel route dns spot-it model.YOURDOMAIN.com
```

Then start it with `cloudflared tunnel run --url http://localhost:8000 spot-it`.

**Check:** `curl https://YOUR-TUNNEL/health` gives 401. The tunnel works and the key protects it.

## Step 7. Put the dashboard on Cloudflare

```bash
cd web
npx wrangler login
npx wrangler deploy
npx wrangler secret put API_URL          # paste the tunnel address
npx wrangler secret put MODEL_API_KEY    # paste the key from api/.env
```

**Check:** open the `workers.dev` address that `deploy` printed on your phone, with Wi-Fi off.
Share that address. Visitors don't need a key.

If you use the quick tunnel, run `npx wrangler secret put API_URL` again whenever its address changes.

## Starting it again later

```bash
cd api && source .venv/bin/activate && uvicorn app.main:app --port 8000
cloudflared tunnel run --url http://localhost:8000 spot-it     # second terminal
```

Stop your computer from sleeping while people are using it.

## If something goes wrong

| What you see | Fix |
|---|---|
| "The model is offline" | Start the API and tunnel, and check `API_URL` |
| "The dashboard isn't set up correctly yet" | The two copies of `MODEL_API_KEY` differ |
| Answers work but there are no totals | Check `DATABASE_URL`, run `python -m app.db`, read the API terminal |
| You put a secret on GitHub | Make a new key and reset the Neon password. Deleting the file isn't enough |

## Good to know

- Photos are never stored. Labels, scores and ratings are saved in Neon.
- Anyone with the dashboard address can use your model. Each visitor gets 20 photos a minute
  (`REQUESTS_PER_MINUTE` in `api/.env`).
- Scores only compare the labels given. A high score doesn't prove that a label is right.
- Don't use this to identify people or to make decisions about them.

## Run the tests

```bash
cd api
pip install -r requirements-dev.txt
python -m pytest
```
