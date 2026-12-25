# Evaluation

Every threshold and confidence figure on the site comes from here. It uses the site's own code, in a real browser,
with the real models. Even-numbered photos are used for fitting and odd-numbered photos only for checking.

Photos: 1,000 [ImageNet samples](https://github.com/EliSchwartz/imagenet-sample-images) (one per class) and
1,900 from [COCO val2017](https://cocodataset.org). They are downloaded for the test and not kept in this repository.

Run it from **Actions > Evaluate > Run workflow** on GitHub, which takes about an hour and saves the results as a
download. On your own computer, follow the steps in `.github/workflows/evaluate.yml`.

| File | Job |
|---|---|
| `live.mjs` | Use the whole site like a visitor, with the real models |
| `words.mjs` | Work out the word list's numbers (`web/public/words.bin`) with the uncompressed text model |
| `variants.mjs` | Compare compressed versions of CLIP |
| `prepare.py` | Choose and download the photos |
| `extract.mjs` | Turn the photos into CLIP's numbers |
| `spots.mjs` | Try the spotlight on photos with hand-drawn outlines |
| `seen.mjs` | Count how often the spotlight sees things that are, or are not, there |
| `score.mjs` | Judge about 18,000 right and wrong guesses |
| `fit.py` | Fit the constants and check them |
