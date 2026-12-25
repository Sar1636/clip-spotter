"""Component 1: the model. CLIP scores a photo against any labels."""
import threading

from . import config


class Busy(Exception):
    """Too many photos are already waiting."""


class Spotter:
    def __init__(self):
        # Imported here so the tests can run without PyTorch installed.
        from transformers import pipeline

        self._pipe = pipeline("zero-shot-image-classification", model=config.MODEL_NAME)
        self._run = threading.Lock()  # one model run at a time
        self._slots = threading.BoundedSemaphore(config.MAX_WAITING)

    def spot(self, image, labels):
        """Return [{"label", "score"}], best match first. Scores add to 1."""
        if not self._slots.acquire(blocking=False):
            raise Busy
        try:
            with self._run:
                results = self._pipe(image, candidate_labels=labels)
        finally:
            self._slots.release()
        return [{"label": r["label"], "score": round(float(r["score"]), 4)} for r in results]


if __name__ == "__main__":
    # Try the model alone:  python -m app.model photo.jpg "a cat" "a dog"
    import sys

    from PIL import Image

    for row in Spotter().spot(Image.open(sys.argv[1]).convert("RGB"), sys.argv[2:]):
        print(f"{row['score']:.1%}  {row['label']}")
