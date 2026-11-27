# MEMORY.md — Living project state (update after EVERY phase)

> **RULE:** Every AI session must read this file and `TASKS.md` before starting, and must update this file when a phase (or major step) is finished, so the next session does not repeat work or contradict earlier decisions.

## Template for updates
```
### Log entry — YYYY-MM-DD HH:MM (Phase N)
- Done: …
- Files touched: …
- Decisions (and why): …
- Bugs found / fixed: …
- Next: …
```

## Current status
- **Project:** DawaiSaathi (voice-first medicine reminder, Wispr Flow x Scaler Round 2)
- **Deadline:** 30 Nov 2026, 11:59 pm IST (submit once)
- **Current phase:** Phase 1 — Design System & Screens (next), Phase 3 Voice Engine after it
- **Completed phases:** Phase 0 — Foundation · Phase 2 — Data & API
- **In progress:** none
- **Remaining:** Phases 1, 3–8 (Phase 2 finished ahead of Phase 1)

## Phase tracker
| Phase | Status |
|---|---|
| 0 Foundation | ✅ done |
| 1 Design System & Screens | ☐ |
| 2 Data & API | ✅ done |
| 3 Voice Engine | ☐ |
| 4 Core Reminder Call Flow | ☐ |
| 5 Family Side | ☐ |
| 6 Robustness | ☐ |
| 7 Polish & Verify | ☐ |
| 8 Submission Package | ☐ |

## Important decisions (see DECISIONS.md for reasons)
Vanilla JS + Express, JSON file store, Web Speech API, rule-based intents with optional Gemini, simulated call, port 3000, design copied from reference screenshot.

## Known bugs / issues
None open. Note: `npm audit` reports the known advisories in express 4.19.2's dependency tree; express is pinned to 4.19.2 by RULES.md §3 so no upgrade is possible.

## Assumptions awaiting confirmation
See bottom of the assistant's handoff message / `docs/DECISIONS.md` (A-01…A-10).

## Change log

### Log entry — 2026-11-27 21:15 IST (Phase 0 + Phase 2)
- Done: project skeleton, Docker setup, JSON store with atomic writes and reseeding, all `/api/*` routes except `call/*`, and an 11-case API test suite.
- Files touched: `.gitignore`, `.dockerignore`, `package.json`, `Dockerfile`, `docker-compose.yml`, `.env.example`, `public/index.html`, `server/data/seed.json`, `server/lib/store.js`, `server/routes/{health,profile,doses,alerts,demo}.js`, `server/index.js`, `tests/api.test.js`, `docs/TASKS.md`, `docs/MEMORY.md`, `docs/CHANGELOG.md`.
- Decisions (and why):
  - `server/index.js` exports the Express app and only listens when `require.main === module`, so tests can start it on port 0 (random) without spawning a process.
  - Test script is `node --test` (no path argument): Node 20 accepts `tests/` as a directory but Node 22+ dropped directory arguments, so the bare form is the one that discovers `tests/**/*.test.js` on both.
  - PUT `/api/profile` replaces `medicines` wholesale when supplied, keeps a medicine's existing `stockLow` by id, and generates `med_<ms>_<index>` ids for new rows.
  - `range` windows are computed on IST day boundaries (`+05:30`) because reminders are scheduled in IST; `week` = last 7 IST days including today.
  - Seed placeholders (`<today 08:00 IST ISO>`) are resolved at seed time against the current IST calendar day, then stored as UTC ISO strings.
- Bugs found / fixed: `node --test tests/` failed with `MODULE_NOT_FOUND` on the local Node v24 — root cause was the removed directory-argument support, fixed by switching the script to `node --test`.
- Next: Phase 1 (tokens.css, base.css, orb, dust, icons, 3 screens, router) per DESIGN.md.
