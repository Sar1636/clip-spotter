"""Fit every number the site relies on, using even-numbered photos, and check it on odd-numbered ones.

    python3 fit.py out      (after node extract.mjs, node spots.mjs and node score.mjs out)

Prints the constants for web/public/maths.js and shapes.js and writes person.bin.
"""
import glob
import json
import sys

import numpy as np

where = sys.argv[1] if len(sys.argv) > 1 else "out"


def logistic(x, y, weight, ridge=1e-3):
    middle, spread = x.mean(0), x.std(0)
    z = np.c_[(x - middle) / spread, np.ones(len(x))]
    b = np.zeros(z.shape[1])
    for _ in range(60):
        p = 1 / (1 + np.exp(-np.clip(z @ b, -30, 30)))
        b += np.linalg.solve((z * (weight * p * (1 - p))[:, None]).T @ z + ridge * np.eye(len(b)), z.T @ (weight * (y - p)) - ridge * b)
    return np.r_[b[:-1] / spread, b[-1] - (b[:-1] * middle / spread).sum()]


def balanced(y):
    return np.where(y == 1, 0.5 / np.mean(y == 1), 0.5 / np.mean(y == 0))


def chance(b, x):
    return 1 / (1 + np.exp(-np.clip(x @ b[:-1] + b[-1], -30, 30)))


def error(p, y, w):  # expected calibration error over ten bins
    bins = np.minimum((p * 10).astype(int), 9)
    return sum(w[bins == k].sum() * abs(np.average(y[bins == k], weights=w[bins == k]) - np.average(p[bins == k], weights=w[bins == k]))
               for k in set(bins)) / w.sum()


scored = json.load(open(f"{where}/rows.json"))
for known in (True, False):
    rows = [r for r in scored["rows"] if r["known"] == known and r["gap"] is not None]
    x = np.array([[min(6, max(-14, r["gap"])), r["margin"]] for r in rows])
    y = np.array([r["kind"] in ("own", "broad") for r in rows], float)
    held, w = np.array([r["id"] % 2 == 1 for r in rows]), balanced(y)
    b = logistic(x[~held], y[~held], w[~held])
    print("known" if known else "unknown", b.round(3), f"calibration error {error(chance(b, x[held]), y[held], w[held]):.3f} on {held.sum()} guesses")

photos = {}
for file in glob.glob(f"{where}/coco-*.json"):
    numbers = np.fromfile(file.replace("json", "bin"), dtype=np.float32).reshape(-1, 512)
    photos.update(zip(json.load(open(file)), numbers))
share = {p["id"]: p["share"] for p in scored["people"]}
ids = np.array(sorted(photos))
x, part = np.array([photos[i] for i in ids]), np.array([share[i] for i in ids])
use = (part == 0) | (part > 0.02)
held = ids % 2 == 1
z = np.c_[x, np.ones(len(x))]
y, b, ridge = (part > 0).astype(float), np.zeros(513), 0.3 * np.eye(513)
ridge[-1, -1] = 0
for _ in range(40):
    t = use & ~held
    p = 1 / (1 + np.exp(-np.clip(z[t] @ b, -30, 30)))
    b += np.linalg.solve((z[t] * (p * (1 - p))[:, None]).T @ z[t] + ridge, z[t].T @ (y[t] - p) - ridge @ b)
p = 1 / (1 + np.exp(-z @ b))
print(f"people: found {np.mean(p[held & (part > .15)] > .5):.0%} (over 15% of the photo), false alarms {np.mean(p[held & (part == 0)] > .5):.1%}")
b.astype(np.float32).tofile(f"{where}/person.bin")

spots = [s for f in glob.glob(f"{where}/shapes-*.json") for s in json.load(open(f))]
seen = [s for s in spots if s["chance"] >= 0.5]


def overlap(group, w):
    out = []
    for s in group:
        value = [w[0] * k["margin"] + w[1] * k["quality"] + w[2] * k["glow"] + w[3] * np.log(k["area"]) for k in s["shapes"]]
        out.append(s["shapes"][int(np.argmax(value))]["overlap"] if value else 0)
    return np.array(out)


random = np.random.default_rng(0)
tune, check = [s for s in seen if s["n"] % 2 == 0], [s for s in seen if s["n"] % 2]
tries = sorted(((overlap(tune, w).mean(), tuple(w)) for w in random.uniform(0, [1.5, 20, 12, 2.5], (3000, 4))), reverse=True)
w = np.mean([t[1] for t in tries[:25]], axis=0)
for name, weights in (("refitted", w), ("as shipped", [0.9, 5.8, 7.4, 1.7])):
    o = overlap(check, weights)
    print(f"outlines {name} {np.round(weights, 1)}: mean overlap {o.mean():.2f}, median {np.median(o):.2f}, over half {np.mean(o > .5):.0%} of {len(o)}")
print(f"soft light alone: mean overlap {np.mean([s['light'] for s in check]):.2f}, over half {np.mean([s['light'] > .5 for s in check]):.0%}")
