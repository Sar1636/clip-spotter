"""Component 2: the API. Checks each request, runs the model, saves the result."""
import hmac
import io
import logging
import threading
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps
from pydantic import BaseModel

from . import config, db
from .model import Busy, Spotter

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app):
    if len(config.MODEL_API_KEY) < 32:
        raise RuntimeError("Set MODEL_API_KEY in api/.env (32 characters or more).")
    app.state.pool = db.open_pool()
    app.state.spotter = Spotter()
    app.state.recent = defaultdict(deque)
    app.state.stats = (0.0, None)
    app.state.lock = threading.Lock()
    yield
    if app.state.pool:
        app.state.pool.close()


app = FastAPI(title="Describe it and I'll spot it", lifespan=lifespan,
              docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(request: Request, call_next):
    """Runs before the upload is read, so strangers can't fill up your computer."""
    sent = request.headers.get("x-api-key", "")
    if not hmac.compare_digest(sent.encode(), config.MODEL_API_KEY.encode()):
        return JSONResponse({"detail": "Missing or wrong key."}, 401)
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return JSONResponse({"detail": "Content-Length is required."}, 411)
        if int(length) > config.MAX_BODY_BYTES:
            return JSONResponse({"detail": "The photo must be under 5 MB."}, 413)
    return await call_next(request)


def limit(request):
    """Allow each visitor a set number of photos per minute."""
    # Only our own Cloudflare Worker has the key, so this header can be trusted.
    visitor = request.headers.get("x-visitor-ip") or request.client.host
    now = time.monotonic()
    recent = app.state.recent
    with app.state.lock:
        for key in [k for k, hits in recent.items() if hits and now - hits[-1] > 60]:
            del recent[key]
        hits = recent[visitor]
        while hits and now - hits[0] > 60:
            hits.popleft()
        if len(hits) >= config.REQUESTS_PER_MINUTE:
            raise HTTPException(429, "That's a lot of photos. Wait a minute and try again.",
                                headers={"Retry-After": "60"})
        hits.append(now)


def read_labels(text):
    labels = list(dict.fromkeys(l.strip() for l in text.split(",") if l.strip()))
    if not config.MIN_LABELS <= len(labels) <= config.MAX_LABELS:
        raise HTTPException(422, f"Use {config.MIN_LABELS} to {config.MAX_LABELS} different labels.")
    if any(len(l) > config.MAX_LABEL_LENGTH or not l.isprintable() for l in labels):
        raise HTTPException(422, f"Keep each label under {config.MAX_LABEL_LENGTH} characters.")
    return labels


def read_image(upload):
    data = upload.file.read(config.MAX_IMAGE_BYTES + 1)
    if len(data) > config.MAX_IMAGE_BYTES:
        raise HTTPException(413, "The photo must be under 5 MB.")
    try:
        image = Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"])
        if image.width * image.height > config.MAX_PIXELS:
            raise HTTPException(422, "That photo has too many pixels.")
        return ImageOps.exif_transpose(image).convert("RGB")  # turn phone photos upright
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Use a JPEG, PNG or WebP photo.")


@app.get("/health")
def health():
    return {"ok": True, "saving": app.state.pool is not None}


@app.post("/classify")
def classify(request: Request, image: UploadFile = File(...), labels: str = Form(...)):
    limit(request)
    names = read_labels(labels)
    photo = read_image(image)
    start = time.perf_counter()
    try:
        results = app.state.spotter.spot(photo, names)
    except Busy:
        raise HTTPException(503, "The model is busy. Try again in a few seconds.",
                            headers={"Retry-After": "5"})
    model_ms = round((time.perf_counter() - start) * 1000)

    saved_id = None
    if app.state.pool:
        try:
            new_id = uuid.uuid4()
            db.save(app.state.pool, new_id, results, model_ms)
            saved_id = str(new_id)
            app.state.stats = (0.0, None)  # show the new total straight away
        except Exception:  # a database problem must not lose the visitor's answer
            log.exception("Could not save the result")
    return {"id": saved_id, "results": results, "model_ms": model_ms}


class Rating(BaseModel):
    correct: bool


@app.post("/predictions/{prediction_id}/rating")
def rate(prediction_id: uuid.UUID, rating: Rating):
    if not app.state.pool:
        raise HTTPException(503, "Ratings are off because no database is connected.")
    if not db.rate(app.state.pool, prediction_id, rating.correct):
        raise HTTPException(404, "That result wasn't found.")
    app.state.stats = (0.0, None)
    return {"ok": True}


@app.get("/stats")
def stats():
    """Totals only. Labels people typed are never shown to other visitors."""
    if not app.state.pool:
        raise HTTPException(503, "Stats are off because no database is connected.")
    made, cached = app.state.stats
    if cached is None or time.monotonic() - made > 15:
        cached = db.stats(app.state.pool)
        app.state.stats = (time.monotonic(), cached)
    return cached
