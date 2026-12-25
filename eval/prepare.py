"""Choose the test photos: ImageNet samples (one per class) and COCO val2017, with a fixed seed."""
import json
import os
import random
import urllib.request
from concurrent.futures import ThreadPoolExecutor

random.seed(2026)
imagenet = sorted(f for f in os.listdir("data/imagenet") if f.endswith(".JPEG"))
coco = json.load(open("data/annotations/instances_val2017.json"))
names = {c["id"]: c["name"] for c in coco["categories"]}
found = {i["id"]: {"file": i["file_name"], "w": i["width"], "h": i["height"], "boxes": []} for i in coco["images"]}
for a in coco["annotations"]:
    found[a["image_id"]]["boxes"].append({
        "name": names[a["category_id"]], "box": [round(v) for v in a["bbox"]], "area": round(a["area"]),
        "crowd": a["iscrowd"], "outline": a["segmentation"] if not a["iscrowd"] else None})
photos = [p for p in found.values() if p["boxes"]]
random.shuffle(photos)
guess = photos[:1500]

# For the spotlight: photos outside the first set with one clear object of some kind.
spot = []
for p in photos[1500:]:
    size = p["w"] * p["h"]
    single = [b for b in p["boxes"] if not b["crowd"] and b["name"] != "person" and 0.02 < b["area"] / size < 0.45
              and sum(o["name"] == b["name"] for o in p["boxes"]) == 1]
    if single:
        spot.append({**p, "target": max(single, key=lambda b: b["area"])})
    if len(spot) == 400:
        break

os.makedirs("data/coco", exist_ok=True)
def fetch(p):
    target = "data/coco/" + p["file"]
    for _ in range(4):
        try:
            urllib.request.urlretrieve("http://images.cocodataset.org/val2017/" + p["file"], target)
            return True
        except OSError:
            pass
    return False
with ThreadPoolExecutor(16) as pool:
    ok = list(pool.map(fetch, guess + spot))
print(sum(ok), "of", len(ok), "COCO photos")
slim = lambda p: {**p, "boxes": [{k: b[k] for k in ("name", "box", "area", "crowd")} for b in p["boxes"]]}
os.makedirs("out", exist_ok=True)
for where in ("data", "out"):
    json.dump({"imagenet": imagenet, "coco": [slim(p) for p in guess], "spot": [slim(p) for p in spot]},
              open(where + "/photos.json", "w"), separators=(",", ":"))
