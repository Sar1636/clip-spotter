# CLIP Spotter: describe it and I'll spot it

[![Test](https://github.com/Sar1636/clip-spotter/actions/workflows/test.yml/badge.svg)](https://github.com/Sar1636/clip-spotter/actions/workflows/test.yml)

A zero-shot image classifier that runs entirely in the browser. Upload a photo, say what you think it
is, and CLIP tells you whether you are right. Call a cat a goat and it answers: "No, that doesn't look
like a goat. It looks more like a cat." Or give it several labels to compare. No training needed.

**Live demo: [spot-it.t-shele.workers.dev](https://spot-it.t-shele.workers.dev)**

## Highlights

- **Private by design.** Inference happens on the visitor's device. The photo is never uploaded.
- **No model server.** Compressed CLIP ViT-B/32 runs in WebAssembly on a background thread.
- **Spotlight.** Type a phrase such as "a spoon" and the photo dims around the best matching area.
- **Live labels.** Photo and text embeddings are cached, so scores update as labels change.
- **Checks a guess.** One label is judged on its own against 326 everyday things, not just ranked.
- **Honest uncertainty.** It can say no, not sure or too close to call.
- **Feedback loop.** Scores and user ratings are stored in PostgreSQL and summarised on the dashboard.
- **Continuous deployment.** Every push is tested, and every push to `main` goes live.
- **Runs on free plans.** Cloudflare Workers, Neon and GitHub Actions.

## Features

| Feature | How it works |
|---|---|
| Spotlight | Scores about 40 overlapping crops against the phrase, minus neutral phrases, and builds a light map |
| Live label playground | Reuses the photo's embedding, so only new label text is processed |
| Guess checker | Compares the label with 326 everyday things, using categories so "an animal" is right for a cat |
| Too close to call | Shown when the top two labels are within 10 percentage points |
| Guess first | Visitors choose an answer before the model's result is revealed |
| Live camera | Scores camera frames continuously. Frames are not stored or sent |
| Result card | Draws a 1200 x 630 image on the device to save or share |
| Sample photos | Three openly licensed photos for a quick try |

## Example

A photo of a blue and red betta fish, compared with five labels:

| Label | Score |
|---|---|
| a betta fish | 52.3% |
| a goldfish | 44.4% |
| a parrot | 2.3% |
| a flower | 0.7% |
| something else | 0.3% |

The model is sure it is a fish (96.7% across both fish labels) but only just prefers the right one.
Scores are relative to the labels supplied, so the choice of labels matters as much as the photo.

## Evaluation

The guess checker was tested on 81 photos from
[ImageNet sample images](https://github.com/EliSchwartz/imagenet-sample-images), one per class. Cut-offs
were chosen on 41 photos. These are the results on the other 40:

| Label given | Yes | Not sure | No | Total |
|---|---|---|---|---|
| Correct ("a cat" for a cat) | 59 | 6 | 0 | 65 |
| Similar but wrong ("a dog" for a wolf) | 3 | 14 | 64 | 81 |
| Clearly wrong ("a bus" for a cat) | 0 | 1 | 159 | 160 |

This is a small test. Categories and synonyms were written by hand and refined after seeing results from
all 81 photos, so expect somewhat lower numbers on new photos.

**People.** CLIP can make offensive mistakes about people, so the app does not rate them. When it detects a
person it says so, and only checks everyday objects such as clothing. It recognised people in 15 of 18 test
photos and wrongly saw a person in 1 of 81 others.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Dashboard] -->|photo and labels| M[CLIP in a Web Worker]
        M -->|scores| UI
    end
    HF[Hugging Face] -->|model files| W[Cloudflare Worker]
    W -->|model files| M
    UI -->|labels and scores only| W
    W <-->|SQL over HTTPS| DB[(Neon PostgreSQL)]
    GH[GitHub main] -->|deploy| W
```

| Component | Location | Responsibility |
|---|---|---|
| Dashboard | `web/public/index.html`, `app.js`, `style.css` | Photo, camera and label input, results, ratings and totals |
| Model | `web/public/model.js` | Load CLIP and create embeddings on a background thread |
| Scoring | `web/public/maths.js` | Guess checker, softmax, light map and headlines |
| Everyday things | `web/public/things.js` | The 326 things, categories and synonyms |
| Visuals | `web/public/spotlight.js`, `card.js` | Spotlight animation and result card |
| Worker | `web/worker.js` | Load the text and image halves separately | Labels can change without rerunning the photo | Two model files instead of one |
| Serve model files, validate results, query the database |
| Database | `api/schema.sql` | One table of predictions and ratings |
| Python API | `api/` | Optional FastAPI service with the full model |
| CI | `.github/workflows/test.yml` | Test the Worker and API against PostgreSQL |

**Stack:** JavaScript, Transformers.js, ONNX Runtime Web, Cloudflare Workers, Neon PostgreSQL,
Python, FastAPI, PyTorch, GitHub Actions.

## Design decisions

| Decision | Reason | Trade-off |
|---|---|---|
| Run the model in the browser | No server cost, and photos stay private | The first visit downloads about 160 MB |
| Use 8-bit weights | 154 MB instead of 606 MB | Scores can differ slightly from the full model |
| Serve model files through the Worker | Direct browser requests to Hugging Face were blocked by CORS | Model downloads count as Worker requests |
| Pin the model to one commit | The same model for every visitor | Upgrades are manual |
| Query Neon from the Worker | The database password never reaches the browser | Results depend on the database being awake |

## Security and privacy

- The database connection string is an encrypted Worker secret and is not in this repository.
- The Worker accepts posts from the dashboard's own origin only, limits their size and validates every field.
- SQL queries are parameterised, and requests are rate limited per visitor.
- Labels, scores and ratings are stored. Photos are not. Labels are never shown to other visitors.

## Run locally

Requires Node.js 22 or newer.

```bash
git clone https://github.com/Sar1636/clip-spotter.git
cd clip-spotter/web
npm install
npm run dev
```

The dashboard works without a database. To save results, copy `.dev.vars.example` to `.dev.vars`
and set `DATABASE_URL` to a Neon connection string. Git ignores that file.

### Tests

The save and stats tests need an empty PostgreSQL database. Without one, they are skipped.
**The Worker tests replace the `predictions` table, so never point them at real data.**

```bash
cd web
TEST_DATABASE_URL=postgresql://postgres:test@localhost:5432/postgres npm test
```

## Deploy your own

1. **Neon:** create a project and run `api/schema.sql` in the SQL Editor. Copy the connection string.
2. **Cloudflare:** in **Workers & Pages**, import the repository. Set the name to `spot-it`, the path to
   `web` and the deploy command to `npx wrangler deploy`. Leave the build command empty.
3. **Secret:** in the Worker's **Settings**, add the runtime variable `DATABASE_URL` and tick **Secret**.
   Plain text variables are removed by the next deploy.
4. **Address:** under **Domains**, enable the production `workers.dev` URL.

<details>
<summary>Troubleshooting</summary>

| Symptom | Fix |
|---|---|
| Scores appear, but no totals or rating buttons | Check that `DATABASE_URL` exists as a secret and that the table was created |
| "The model couldn't run" | Try a current desktop browser, then look for "Hugging Face answered" in the Worker's logs |
| The Cloudflare build fails | Check that the name is `spot-it` and the path is `web` |

</details>

## Python API (optional)

`api/` serves the full-precision model behind a FastAPI endpoint with key authentication, per-client
rate limits and a bounded inference queue. The live site does not use it.

```bash
cd api
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # set MODEL_API_KEY (32 characters or more)
uvicorn app.main:app --port 8000
```

```bash
curl -H "X-API-Key: YOUR_KEY" \
     -F "image=@photo.jpg" -F "labels=a cat,a dog" \
     http://127.0.0.1:8000/classify
```

## Limitations

- Scores rank the supplied labels against each other. They are not calibrated probabilities.
- The guess checker has only been tested on 81 photos. The dashboard's accuracy figure comes from user ratings.
- It can only suggest things on its list of 326.
- Results are submitted by the browser, so the public totals can be manipulated.
- The Spotlight shows a rough area, not an outline. Its "seen" threshold was set on 15 phrases across
  three photos, so it will sometimes be wrong.
- Older phones may not have enough memory to run the model.
- Not suitable for identifying people or for decisions that affect them.

## Roadmap

- Evaluate on a larger public dataset, including easily confused classes
- Compare 8-bit and full-precision scores
- Search a personal photo library by text

## Acknowledgements

- [CLIP](https://github.com/openai/CLIP) by OpenAI
- [Browser-ready CLIP weights](https://huggingface.co/Xenova/clip-vit-base-patch32) by Xenova
- [Transformers.js](https://github.com/huggingface/transformers.js) by Hugging Face

## Sample photos

Cat by Stefan van der Walt and coffee by Rachel Michetti (both CC0), and a Falcon 9 launch photo by SpaceX
(public domain), all from the scikit-image collection.

## License

Released under the [MIT License](LICENSE). The CLIP model and the libraries have their own licenses.
