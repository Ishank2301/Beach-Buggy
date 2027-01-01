"""Per-browser saves. Scores are private and never used for rankings."""
import hashlib
import os
import re
import secrets
from typing import Literal

import psycopg
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
production = bool(os.environ.get("VERCEL"))
cookie = "__Host-buggy" if production else "dev-buggy"
ready = False


class Save(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    bestTime: float | None = Field(default=None, gt=0, le=1_000_000)
    selectedBuggy: Literal["sandripper", "tikicrusher", "coraldart"] = "sandripper"
    wins: int = Field(default=0, ge=0, le=2_000_000_000)
    totalCoins: int = Field(default=0, ge=0, le=2_000_000_000)
    revision: int = Field(default=0, ge=0, le=2_000_000_000)


def database():
    global ready
    # Fail closed on staged deployments. Never fall back to the production store.
    key = "ISOLATED_DATABASE_URL" if os.getenv("VERCEL_ENV") in {"preview", "development"} else "DATABASE_URL"
    if not os.environ.get(key):
        raise psycopg.OperationalError("Missing database binding")
    connection = psycopg.connect(os.environ[key], connect_timeout=8, prepare_threshold=None)
    if not ready:
        try:
            with connection.transaction():
                connection.execute("SELECT pg_advisory_xact_lock(52831)")
                connection.execute("""CREATE TABLE IF NOT EXISTS buggy_saves (
                    player text PRIMARY KEY, data jsonb NOT NULL, revision integer NOT NULL,
                    updated_at timestamptz NOT NULL DEFAULT now())""")
                connection.execute("""ALTER TABLE buggy_saves ADD COLUMN IF NOT EXISTS
                    last_seen timestamptz NOT NULL DEFAULT now()""")
            ready = True
        except Exception:
            connection.close()
            raise
    return connection


def player(request: Request, response: Response):
    token = request.cookies.get(cookie, "")
    if not re.fullmatch("[A-Za-z0-9_-]{43}", token):
        if request.method != "GET":
            raise HTTPException(401, "Load your profile first")
        token = secrets.token_urlsafe(32)
    response.set_cookie(cookie, token, httponly=True, secure=production,
                        samesite="strict", max_age=365 * 86400, path="/")
    return hashlib.sha256(token.encode()).hexdigest()


@app.middleware("http")
async def protect(request, call_next):
    if request.method in ("PUT", "DELETE"):
        expected = "https://" + request.headers.get("host", "") if production else "http://localhost:3000"
        if request.headers.get("origin") != expected:
            return Response(status_code=403)
        if len(await request.body()) > 1024:
            return Response(status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(psycopg.Error)
async def unavailable(request, exc):
    return JSONResponse({"detail": "Saves temporarily unavailable"}, status_code=503)


@app.get("/api/health")
def health():
    with database() as db:
        db.execute("SELECT 1 FROM buggy_saves LIMIT 1")
    return {"status": "ok", "database": "connected"}


@app.get("/api/progress")
def load(request: Request, response: Response):
    key = player(request, response)
    with database() as db:
        row = db.execute("""UPDATE buggy_saves SET last_seen=now()
            WHERE player=%s AND last_seen >= now()-interval '365 days'
            RETURNING data,revision""", (key,)).fetchone()
        if not row and db.execute("SELECT 1 FROM buggy_saves WHERE player=%s", (key,)).fetchone():
            response.set_cookie(cookie, secrets.token_urlsafe(32), httponly=True, secure=production,
                                samesite="strict", max_age=365 * 86400, path="/")
    return Save(**row[0], revision=row[1]) if row else Save()


@app.put("/api/progress")
def update(save: Save, request: Request, response: Response):
    key = player(request, response)
    payload = save.model_dump_json(exclude={"revision"})
    with database() as db:
        if save.revision == 0:
            row = db.execute("""INSERT INTO buggy_saves(player,data,revision)
                VALUES(%s,%s::jsonb,1) ON CONFLICT DO NOTHING RETURNING revision""",
                (key, payload)).fetchone()
        else:
            row = db.execute("""UPDATE buggy_saves SET data=%s::jsonb,
                revision=revision+1, updated_at=now(), last_seen=now()
                WHERE player=%s AND revision=%s AND last_seen >= now()-interval '365 days'
                RETURNING revision""",
                (payload, key, save.revision)).fetchone()
        if not row:
            raise HTTPException(409, "Reload to read your newer save")
    return {"revision": row[0]}


@app.delete("/api/progress")
def remove(request: Request, response: Response):
    key = player(request, response)
    with database() as db:
        expected = request.headers.get("if-match")
        if expected is not None:
            row = db.execute("SELECT revision FROM buggy_saves WHERE player=%s FOR UPDATE", (key,)).fetchone()
            if expected != str(row[0] if row else 0):
                raise HTTPException(409, "Garage changed. Reload before erasing.")
        db.execute("DELETE FROM buggy_saves WHERE player=%s", (key,))
    response.delete_cookie(cookie, secure=production, httponly=True, samesite="strict")
    return {"deleted": True}
