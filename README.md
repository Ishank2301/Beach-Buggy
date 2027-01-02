# Tiki Buggy

**[Live Demo](https://ishank-tiki-buggy.vercel.app/) · [API health](https://ishank-tiki-buggy.vercel.app/api/health)**

Race around an island against computer-controlled buggies. Pick a buggy and press Enter to start. Steer and accelerate with WASD or the arrow keys, trigger a power-up with Space, pause with P, restart with R and mute with M. Touch controls are built in.

## Next-stage engineering

[Engineering roadmap](ROADMAP.md)

1. **Hardening** — Reconcile concurrent saves and ambiguous retries without duplicating rewards.
2. **Delivery** — Isolate databases and run browser tests against a disposable Compose stack.
3. **Measurement** — Compare save reliability and three-lap frame times on fixed devices.
4. **Expansion** — Add private personal-best replays and sector splits.

## Saved progress

React loads the garage from a same-origin FastAPI service. PostgreSQL stores the selected buggy, best race time, total coins, wins and a revision number. The service rejects writes based on an older revision. A conflict freezes writes and displays the stored values. Reload to adopt them or continue unsaved. After a lost response, **Check and retry** compares the server revision and totals before retrying. This is personal progress, with no competitive rankings.

A random HttpOnly session cookie identifies this browser. Clearing cookies or switching devices loses access to that save. The cookie lifetime is renewed for 365 days on successful loads and saves. Expiry does not remove the database row. An authenticated same-origin `DELETE /api/progress` removes the save and cookie. Pause the race and choose **Erase saved progress** to remove the current garage after confirmation. Reads and writes renew the 365-day inactivity period. Expired saves become inaccessible. Run `python checks/expired.py` with the service database environment for a read-only count of eligible rows. The report never deletes records.

For database regression tests install HTTPX and set `TEST_DATABASE_URL` to a disposable PostgreSQL instance with schema creation permission. Run `python -m unittest checks.test_progress`. Previous browser-only saves are not uploaded.

## Development

Use Node.js 24, Python 3.12, PostgreSQL and a WebGL 2 browser. The game uses TypeScript, Three.js, Tailwind CSS and Vite. Set `DATABASE_URL` in the Python process environment to a private PostgreSQL database where the service can create its table. Keep the connection string out of the frontend and version control.

```sh
python -m pip install -r requirements.txt
python -m uvicorn api.index:app --host 127.0.0.1 --port 8000
```

In a separate terminal run `npm ci` and `npm run dev`. Open http://localhost:3000. Vite proxies API requests to port 8000. Optionally set `DISABLE_HMR=true` during development. Run `npm test` for simulator tests, `npm run lint` for type checks and `npm run build` for a production bundle.

## Hosting and verification

Build with Vite and deploy `dist/`, `api/index.py`, `vercel.json` and `requirements.txt` together on Vercel. The current Neon connection spans deployment environments. Configure a separate `DATABASE_URL` for each environment before testing with untrusted builds. Keep the server and client on the same origin. Confirm that `/api/health` returns HTTP 200 and reports a connected database.

Install Playwright for Python and Chrome to run `python checks/browser.py`. The test uses a fresh browser session on the live deployment. It changes one selection, reloads, checks isolation and stale-write protection, then removes only its own save.

## Phase 2 operations

Export a disposable alphanumeric POSTGRES_PASSWORD. Run `docker compose up -d --build --wait proxy` and `docker compose --profile test run --rm --build browser`. Use http://localhost:3000 exactly. PostgreSQL is temporary. Run `docker compose down -v` when done. The browser suite defaults to this isolated origin. Set GAME_URL and explicitly opt into ALLOW_LIVE_WRITES=1 only for a trusted HTTPS deployment.

Use the verified garage artifact in a linked Vercel release directory. Production uses DATABASE_URL. Preview and development require ISOLATED_DATABASE_URL. The application does not fall back to the shared integration. Until the original Neon binding is restricted to production, do not expose previews to untrusted code. Verify cookie isolation and save reload in preview, stage a production candidate with the same files and promote only after health succeeds. Roll back by promoting the previous good deployment with a compatible schema.

### Verified delivery workflow

Run the workflow on the default branch. Dispatch builds a protected preview after tests pass. Select the promotion input only for a production release. The delivery job uses the same tested artifact, checks the preview, stages production without moving the alias, verifies readiness and promotes the candidate. Set VERCEL_PROJECT_ID and VERCEL_ORG_ID as GitHub variables and provide a scoped VERCEL_TOKEN secret through the selected preview or production environment. These credentials are unnecessary for pull-request checks. If a release must be reversed, promote the previous verified deployment with its compatible storage settings.
