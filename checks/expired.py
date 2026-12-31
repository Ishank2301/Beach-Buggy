"""Read-only retention report. No identifiers or game data are printed."""
import os
import psycopg

with psycopg.connect(os.environ["DATABASE_URL"]) as db:
    db.execute("SET TRANSACTION READ ONLY")
    count = db.execute("SELECT count(*) FROM buggy_saves WHERE last_seen < now() - interval '365 days'").fetchone()[0]
    print(f"Dry run only. {count} inactive garage records eligible for cleanup.")
