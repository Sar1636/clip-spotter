# CLIP Spotter: describe it and I'll spot it

[![Test](https://github.com/Sar1636/clip-spotter/actions/workflows/test.yml/badge.svg)](https://github.com/Sar1636/clip-spotter/actions/workflows/test.yml)

Upload a photo and say what you think it is. The app tells you whether you are right, how sure it is and
what the photo looks like instead. Everything runs in the browser, so photos never leave the device.

**[Try it live](https://spot-it.t-shele.workers.dev)** · [Results](#evaluation) · [How it works](#architecture) · [Run it yourself](#run-locally) · [Limitations](#limitations)

![The app confirming a cup of coffee and outlining the spoon in the photo](docs/screenshot.jpg)

## Try it

1. Choose a photo, use the camera or pick a sample. The first visit downloads the model, about 90 MB.
2. Type one guess to have it checked, or several to compare.
3. Type something under **Put the spotlight on** to have it outlined in the photo.

Some answers from the live site:

| Photo | Guess | Answer |
|---|---|---|
| Cat | goat | No, that doesn't look like a goat. It looks more like a tabby. |
| Goldfish | lizard | No, that doesn't look like a lizard. It looks more like a goldfish. |
| Coffee | cup of coffee | Yes, that looks like a cup of coffee. I'm about 84% sure. |

## Results at a glance

Measured on more than 750 photos that were not used for tuning. [Full results](#evaluation).

| Question | Result |
|---|---|
| Does it accept right guesses? | 83% of the time |
| Does it accept clearly wrong ones, such as "a bus" for a cat? | Less than 1% of the time |
| Does it accept look-alikes, such as "a wolf" for a dog? | 11% of the time |
| When it is over 90% sure, is it right? | 98% of the time |

## Features

| Feature | How it works |
|---|---|
| Guess checker | Gives each label its own chance of being right, judged against 1,846 things. WordNet tells it that "an animal" is right for a cat |
| Honest answers | Can say no, not sure or too close to call |
| Spotlight | Scores overlapping crops against a phrase, then SlimSAM outlines the best match |
| Live labels | Reuses the photo's embedding, so results update as labels change |
| Live camera | Scores camera frames continuously. Frames are not stored or sent |
| Guess first | Visitors choose an answer before the model's is revealed |
| Result card | Draws an image on the device to save or share |
| Dashboard | Totals and ratings from all visitors, stored in PostgreSQL |

It runs on the free plans of Cloudflare Workers, Neon and GitHub Actions. Every push is tested, and every
push to `main` goes live.

## Evaluation

Tested with the site's own code in a real browser, on photos the settings were not tuned on:
half of 1,000 [ImageNet samples](https://github.com/EliSchwartz/imagenet-sample-images) (one per class)
and half of 1,900 [COCO](https://cocodataset.org) photos. [`eval/`](eval) has the scripts, and
**Actions > Evaluate** reruns everything.

### Checking a guess

| Guess | Photos from | Yes | Not sure | No | Not judged (person) | Total |
|---|---|---|---|---|---|---|
| Right ("a cat" for a cat) | ImageNet | 85% | 9% | 2% | 3% | 472 |
| | COCO | 71% | 18% | 6% | 4% | 293 |
| Right but broader ("an animal") | ImageNet | 89% | 6% | 1% | 4% | 939 |
| | COCO | 72% | 19% | 4% | 4% | 293 |
| Similar but wrong ("a wolf" for a dog) | ImageNet | 12% | 26% | 58% | 3% | 803 |
| | COCO | 7% | 33% | 58% | 2% | 191 |
| Clearly wrong ("a bus" for a cat) | ImageNet | 0.2% | 4% | 88% | 8% | 1,416 |
| | COCO | 0.7% | 11% | 85% | 3% | 583 |

- **Confidence.** Guesses it scored over 90% were right 98% of the time (1,453 guesses). In the middle it is
  rougher and leans optimistic: of guesses scored 60 to 70%, 47% were right in this test.
- **Suggestions.** When it rejected a clearly wrong guess, what it offered instead was right, or a broader or
  narrower word for the right thing, 64% of the time (961 of 1,498).

### Spotlight

| Measure (COCO) | Result |
|---|---|
| Says it can see a thing that is there | 89% of 200 |
| Says it can see a thing that is not there | 10% of 800 |
| Outline overlap with a hand-drawn outline (IoU) | median 0.69, mean 0.56 |
| Outlines overlapping by more than half | 57% of 86, against 16% for the old soft light |

### People

CLIP can make offensive mistakes about people, so the app does not rate them. When it detects a person it says
so, and only checks everyday objects such as clothing. The detector found a person in 96% of COCO photos where
people fill more than 15% of the frame, and wrongly saw one in 2.8% of photos without people.

### Why the word list ships as numbers

The 8-bit text half of CLIP turned out to be badly damaged by compression: naming ImageNet photos fell from
59% to 33%. The word list is now worked out in advance with the uncompressed text half and shipped as a 1 MB
file. A better compressed text half (58%) is downloaded only for words that are not on the list.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Dashboard] -->|photo and labels| M[CLIP and SlimSAM in a Web Worker]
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
| Model | `web/public/model.js`, `clip.js`, `outline.js` | Run CLIP and SlimSAM on a background thread |
| Scoring | `web/public/maths.js`, `shapes.js` | Guess checker, chances, light map, choice of outline and headlines |
| Word list | `web/public/words.js`, `words.bin`, `family.js` | 1,846 things, how they relate, and their embeddings. Built by `tools/` |
| People detector | `web/public/person.bin` | A small classifier on top of CLIP |
| Visuals | `web/public/spotlight.js`, `card.js` | Spotlight animation and result card |
| Worker | `web/worker.js` | Serve model files, sign tickets, validate results, query the database |
| Database | `api/schema.sql` | One table of predictions and ratings |
| Python API | `api/` | Optional FastAPI service with the full model |
| CI | `.github/workflows/` | Test the Worker and API against PostgreSQL, and rerun the evaluation on request |

**Stack:** JavaScript, Transformers.js, ONNX Runtime Web, Cloudflare Workers, Neon PostgreSQL,
Python, FastAPI, PyTorch, GitHub Actions.

## Design decisions

| Decision | Reason | Trade-off |
|---|---|---|
| Run the model in the browser | No server cost, and photos stay private | The first visit downloads about 90 MB |
| Compress the image half to 8 bits | 89 MB, and as accurate as the other compressed versions tested | Slightly different numbers from the original |
| Ship the word list as numbers | Uncompressed accuracy without the download | Changing the list means rebuilding `words.bin` |
| Load the outline model on first use | Most visits never need it | The first spotlight takes longer |
| Load the text half only for unlisted words | Most guesses are on the list | The first such word downloads another 73 MB |
| Serve model files through the Worker | Direct browser requests to Hugging Face were blocked by CORS | Model downloads count as Worker requests |
| Pin the model to one commit | The same model for every visitor | Upgrades are manual |
| Query Neon from the Worker | The database password never reaches the browser | Results depend on the database being awake |

## Security and privacy

- The database connection string is an encrypted Worker secret and is not in this repository.
- The Worker accepts posts from the dashboard's own origin only, limits their size and validates every field.
- SQL queries are parameterised, and requests are rate limited per visitor.
- Each saved result needs a signed ticket that works once, for one visitor, within an hour. A visitor can save
  60 results a day, and only their first 10 ratings a day count.
- To apply those limits, results carry a scrambled code for the visitor that changes every day. The network
  address itself is not stored.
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
   The file is safe to run again on an existing table, which is how to update an older one.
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
| Everything works, but the `visitor` column is missing | Run `api/schema.sql` again. Daily limits are off until then |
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

- **It makes mistakes.** Look-alikes are the hardest: about 1 in 9 similar but wrong guesses is accepted.
- **Suggestions come from 1,846 things.** Visitors can type anything, but words that are not on the list are
  judged with less certainty.
- **Public totals are not proof.** The model runs in the visitor's browser, so a determined person could still
  submit made-up results, slowly. Accuracy should be read from the evaluation above, not from visitor ratings.
- **Outlines can be wrong**, mostly for small or partly hidden things. Asking for a part, such as "a nose", may
  outline the whole cat.
- **Test photos are not every photo.** Dark, blurred or unusual photos may do worse.
- Older phones may not have enough memory to run the model.

**Intended use.** This is a demonstration. It does not identify people, by design, and must not be used for
decisions that affect them.

## Roadmap

- A larger image model, for telling look-alikes apart
- Search a personal photo library by text

## Acknowledgements

- [CLIP](https://github.com/openai/CLIP) by OpenAI
- [Browser-ready CLIP weights](https://huggingface.co/Xenova/clip-vit-base-patch32) by Xenova
- [SlimSAM](https://github.com/czg1225/SlimSAM) (Apache 2.0), [browser-ready weights](https://huggingface.co/Xenova/slimsam-77-uniform) by Xenova
- [WordNet 3.1](https://wordnet.princeton.edu) by Princeton University, for how words relate ([licence](web/public/licences.txt))
- [ImageNet samples](https://github.com/EliSchwartz/imagenet-sample-images) and [COCO](https://cocodataset.org), used for testing only
- [Transformers.js](https://github.com/huggingface/transformers.js) by Hugging Face

## Sample photos

Cat by Stefan van der Walt and coffee by Rachel Michetti (both CC0), and a Falcon 9 launch photo by SpaceX
(public domain), all from the scikit-image collection.

## License

Released under the [MIT License](LICENSE). The CLIP model and the libraries have their own licenses.
