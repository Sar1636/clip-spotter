"""Print the ImageNet and COCO class names that build-words.mjs starts from (needs torchvision)."""
import json

from torchvision.models._meta import _COCO_CATEGORIES, _IMAGENET_CATEGORIES

print(json.dumps({"imagenet": _IMAGENET_CATEGORIES,
                  "coco": [c for c in _COCO_CATEGORIES if c not in ("__background__", "N/A")]}))
