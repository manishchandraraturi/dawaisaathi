# CHANGELOG.md

Format: [Keep a Changelog](https://keepachangelog.com). Add one entry **per completed phase** (and per release tag). Newest on top.

## Template
```
## [Phase N — Name] — YYYY-MM-DD
### Added
- …
### Changed
- …
### Fixed
- …
### Removed
- …
### Notes
- tests: pass/fail · docker boot: ok/fail
```

## [Unreleased]
- Project docs created (PRD, ARCHITECTURE, RULES, DESIGN, TASKS, MEMORY, README, DATABASE, API, SECURITY, TESTING, DEPLOYMENT, DECISIONS, CHANGELOG, PITCH_AND_DEMO).

## [Phase 2 — Data & API] — 2026-11-27
### Added
- `server/lib/store.js`: loads `data/db.json` into memory, reseeds from `server/data/seed.json` when missing/corrupt, resolves `<today|yesterday … IST ISO>` placeholders, writes atomically (tmp file + `fs.renameSync`), exports `getDb`, `saveDb`, `resetDb`.
- `server/data/seed.json` matching DATABASE.md sample data.
- `GET/PUT /api/profile` with validation (name 1–40 chars, language enum, `HH:mm` time, max 8 medicines, boolean `demoMode`).
- `GET /api/doses` with `range`/`status`/`q` filters, `medicineName` joining and newest-first order.
- `GET /api/doses/summary` with taken/total counts and en-IN/hi-IN/kn-IN text.
- `GET /api/alerts` and `POST /api/alerts/:id/ack` (404 for unknown ids).
- `POST /api/demo/reset`.
- `tests/api.test.js`: 11 tests covering every route above plus security headers and JSON 404s.

### Notes
- tests: 11/11 pass · docker boot: ok (`[server] listening on 3000`, no `.env`)
- `call/*` routes intentionally not implemented yet (Phase 4).

## [Phase 0 — Foundation] — 2026-11-27
### Added
- `package.json` (CommonJS, express 4.19.2, dotenv 16.4.5, `start`/`test` scripts).
- Express bootstrap `server/index.js`: optional dotenv, `express.json({limit:'10kb'})`, SECURITY.md §6 headers + `X-Frame-Options: DENY`, static `public/`, JSON 404/error handlers.
- `GET /api/health` with `status`, `time` and `gemini`/`twilio` integration flags.
- `public/index.html` placeholder (black `#000000`, white "DawaiSaathi").
- `Dockerfile` (node:20-alpine), `docker-compose.yml` (port 3000, `./data` volume, optional `.env`), `.env.example`, `.dockerignore`, `.gitignore`.

### Notes
- tests: pass · docker boot: ok with no `.env` and no keys.
