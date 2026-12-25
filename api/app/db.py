"""Component 3: the database. Plain SQL on PostgreSQL (Neon)."""
from pathlib import Path

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from . import config


def open_pool():
    if not config.DATABASE_URL:
        return None
    return ConnectionPool(
        config.DATABASE_URL,
        min_size=0,  # hold no idle connections, so Neon can go to sleep
        max_size=4,
        max_idle=60,
        timeout=10,
        check=ConnectionPool.check_connection,  # replace connections Neon has closed
        # prepare_threshold=None keeps this working with Neon's pooled address
        kwargs={"row_factory": dict_row, "prepare_threshold": None, "connect_timeout": 10},
        open=True,
    )


def save(pool, prediction_id, results, model_ms):
    with pool.connection() as conn:
        conn.execute(
            "INSERT INTO predictions (id, top_label, top_score, results, model_ms)"
            " VALUES (%s, %s, %s, %s, %s)",
            (prediction_id, results[0]["label"], results[0]["score"], Jsonb(results), model_ms),
        )


def rate(pool, prediction_id, correct):
    with pool.connection() as conn:
        cur = conn.execute(
            "UPDATE predictions SET correct = %s WHERE id = %s", (correct, prediction_id)
        )
        return cur.rowcount == 1


def stats(pool):
    with pool.connection() as conn:
        totals = conn.execute(
            """SELECT count(*) AS total,
                      count(correct) AS rated,
                      count(*) FILTER (WHERE correct) AS correct,
                      percentile_cont(0.5) WITHIN GROUP (ORDER BY model_ms) AS median_ms
               FROM predictions"""
        ).fetchone()
        days = conn.execute(
            """WITH d AS (
                 SELECT (now() AT TIME ZONE %(tz)s)::date - n AS day
                 FROM generate_series(0, 13) AS n)
               SELECT d.day::text AS day, count(p.id) AS photos
               FROM d LEFT JOIN predictions p
                 ON p.created_at >= d.day::timestamp AT TIME ZONE %(tz)s
                AND p.created_at < (d.day + 1)::timestamp AT TIME ZONE %(tz)s
               GROUP BY d.day ORDER BY d.day""",
            {"tz": config.STATS_TIMEZONE},
        ).fetchall()
    return {**totals, "days": days}


if __name__ == "__main__":
    # Create the table:  python -m app.db
    db = open_pool()
    if db is None:
        raise SystemExit("DATABASE_URL is empty. Add it to api/.env first.")
    with db.connection() as connection:
        connection.execute((Path(__file__).resolve().parent.parent / "schema.sql").read_text())
    db.close()
    print("Database is ready.")
