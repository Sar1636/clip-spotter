"""Every setting in one place, read from api/.env or the environment."""
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

MODEL_API_KEY = os.getenv("MODEL_API_KEY", "")
DATABASE_URL = os.getenv("DATABASE_URL", "")
MODEL_NAME = os.getenv("MODEL_NAME", "openai/clip-vit-base-patch32")
STATS_TIMEZONE = os.getenv("STATS_TIMEZONE", "Australia/Brisbane")

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_BODY_BYTES = MAX_IMAGE_BYTES + 64 * 1024  # the photo plus the form fields
MAX_PIXELS = 60_000_000
MIN_LABELS, MAX_LABELS = 2, 20
MAX_LABEL_LENGTH = 60
REQUESTS_PER_MINUTE = int(os.getenv("REQUESTS_PER_MINUTE", "20"))
MAX_WAITING = 5  # photos allowed to queue for the model, including the one running
