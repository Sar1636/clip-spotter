"""Fast checks with a stand-in model, so no download is needed.

Set TEST_DATABASE_URL to an empty PostgreSQL database to test saving too.
"""
import io
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import config, db, main

KEY = "test-key-" + "x" * 32
HEADERS = {"X-API-Key": KEY}
TEST_DB = os.getenv("TEST_DATABASE_URL", "")


class FakeSpotter:
    def spot(self, image, labels):
        assert image.mode == "RGB"
        return [{"label": l, "score": round(1 / len(labels), 4)} for l in labels]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(config, "MODEL_API_KEY", KEY)
    monkeypatch.setattr(config, "DATABASE_URL", "")
    monkeypatch.setattr(main, "Spotter", FakeSpotter)
    with TestClient(main.app) as c:
        yield c


def photo(size=(64, 48), fmt="JPEG"):
    out = io.BytesIO()
    Image.new("RGB", size, "green").save(out, fmt)
    return out.getvalue()


def send(client, data=None, labels="cat, dog", headers=HEADERS):
    return client.post("/classify", headers=headers, data={"labels": labels},
                       files={"image": ("p.jpg", photo() if data is None else data)})


def test_key_is_required_everywhere(client):
    assert send(client, headers={}).status_code == 401
    assert send(client, headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.get("/health").status_code == 401
    assert client.get("/stats").status_code == 401


def test_classify(client):
    r = send(client, labels="cat, dog, dog, ")
    assert r.status_code == 200
    assert [x["label"] for x in r.json()["results"]] == ["cat", "dog"]


@pytest.mark.parametrize("labels", ["cat", "cat, cat", ",".join(map(str, range(21))), "a, " + "b" * 61])
def test_bad_labels(client, labels):
    assert send(client, labels=labels).status_code == 422


def test_bad_photos(client):
    assert send(client, data=b"not a photo").status_code == 422
    assert send(client, data=photo(fmt="GIF")).status_code == 422
    assert send(client, data=b"x" * (6 * 1024 * 1024)).status_code == 413


def test_rate_limit_is_per_visitor(client, monkeypatch):
    monkeypatch.setattr(config, "REQUESTS_PER_MINUTE", 2)
    a, b = {**HEADERS, "X-Visitor-IP": "1.1.1.1"}, {**HEADERS, "X-Visitor-IP": "2.2.2.2"}
    assert [send(client, headers=a).status_code for _ in range(3)] == [200, 200, 429]
    assert send(client, headers=b).status_code == 200


def test_works_without_database(client):
    assert send(client).json()["id"] is None
    assert client.get("/stats", headers=HEADERS).status_code == 503


@pytest.mark.skipif(not TEST_DB, reason="TEST_DATABASE_URL is not set")
def test_save_rate_and_stats(monkeypatch):
    monkeypatch.setattr(config, "MODEL_API_KEY", KEY)
    monkeypatch.setattr(config, "DATABASE_URL", TEST_DB)
    monkeypatch.setattr(main, "Spotter", FakeSpotter)
    with TestClient(main.app) as c:
        with main.app.state.pool.connection() as conn:
            conn.execute((Path(__file__).parent.parent / "schema.sql").read_text())
            before = conn.execute("SELECT count(*) AS n FROM predictions").fetchone()["n"]
        assert c.get("/stats", headers=HEADERS).json()["total"] == before
        saved = send(c).json()["id"]
        url = f"/predictions/{saved}/rating"
        assert c.post(url, headers=HEADERS, json={"correct": True}).status_code == 200
        assert c.post(url.replace(saved, "0" * 8 + saved[8:]), headers=HEADERS,
                      json={"correct": True}).status_code == 404
        s = c.get("/stats", headers=HEADERS).json()
        assert s["total"] == before + 1 and s["correct"] >= 1
        assert len(s["days"]) == 14 and s["days"][-1]["photos"] >= 1
