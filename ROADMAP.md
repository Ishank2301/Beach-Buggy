# Tiki Buggy engineering roadmap

[Setup and current behavior](README.md) · [Live application](https://ishank-tiki-buggy.vercel.app/) · [API health](https://ishank-tiki-buggy.vercel.app/api/health)

Preserve a playable race when connectivity deteriorates and make every confirmed save recoverable. The React client serializes saves in `src/App.tsx`. FastAPI checks revisions against PostgreSQL in `api/index.py`. These proposed milestones build on those contracts.

## Phase 1 · Immediate hardening and technical debt

- [x] Pause queued writes after a 409. Fetch the latest garage revision, show the differences and let the player choose whether to reload. Replaying stale totals can overwrite newer progress.
- [x] Handle a lost response after a successful PUT. Reconcile the next GET with the pending save before allowing a retry. Keep the race usable, mark unconfirmed progress and avoid a second reward for the same finish.
- [x] Add an explicit erase control with confirmation. Define inactivity using a last-seen timestamp because the cookie renews on reads while the current database timestamp follows writes. Introduce a documented expiry policy and a dry-run cleanup report.

**Acceptance** — Test two tabs racing to save, a dropped response, a database outage, an expired cookie and deletion. One finish increments coins once. A second browser never observes the first player’s garage.

**Phase 1 verification** — Run `npm test` for dropped acknowledgments, racing writers and retry safety. With an isolated PostgreSQL database set TEST_DATABASE_URL and run `python -m unittest discover -s checks`. Run `python checks/browser.py` for Chrome against production.

## Phase 2 · Production infrastructure and CI/CD

- [x] Build Vite assets with Node 24 and assemble a Python 3.12 runtime with pinned dependencies in a multi-stage Dockerfile. Serve assets and API behind one origin. Docker Compose should start a disposable PostgreSQL instance, the API and a web proxy. Test the exact origin used by the middleware.
- [x] Parameterize the production URL in `checks/browser.py`. Require an explicit opt-in for live writes and guarantee cleanup on failure. GitHub Actions should run `npm ci`, `npm run lint`, `npm test`, `npm run build` and the browser suite against an ephemeral database.
- [ ] Separate the shared Neon connection across Vercel production, preview and development. Rehearse the change against preview data. Promote only after the selected buggy survives reload. Retain the previous deployment and use backward-compatible schema changes for rollback.

**Acceptance** — A fresh clone starts through Compose. A preview write is absent from production. Reject a build that omits the copied game assets or breaks the save contract.

**Phase 2 verification** — The Compose browser verified the exact loopback origin and persisted a vehicle selection. A separate preview save returned revision 1 while the same cookie in production returned 0. The fixture was deleted. Restriction of the original integration binding remains outstanding.

## Phase 3 · Observability and benchmarking

- [ ] Record route, request ID, status, database duration and conflict count in structured logs. Exclude cookies, player hashes and save payloads. Report save confirmation rate and p95 duration separately from graphics performance.
- [ ] Replay a fixed steering sequence through `src/game/simulation.ts`. Track checkpoint order, finish time and coin delta. Measure p95 frame time over three laps on a named mobile device and desktop browser. Keep software-rendered CI timings separate.

**Acceptance** — Publish comparison results for the same device and build settings. Require identical lap and reward outcomes and investigate a frame-time regression over 15% before promotion.

## Phase 4 · Advanced feature expansion

- [ ] Add private time trials with a versioned replay of a personal best. Store sparse checkpoints, course version and elapsed time. Reject incompatible replays and let the player erase them with the garage.
- [ ] Show sector splits and the time gained or lost against the saved run. Derive splits from the simulator’s checkpoint events. Keep client-reported scores out of public rankings.

**Acceptance** — A three-lap run replays on the same course, a newer best replaces it once and deleting the garage removes its replay. Changing the course version hides incompatible data.
