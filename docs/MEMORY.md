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
- **Current phase:** Phase 3 — Voice Engine (next); Phase 1 UI is complete and wired to the API
- **Completed phases:** Phase 0 — Foundation · Phase 1 — Design System & Screens · Phase 2 — Data & API · Phase 5 UI (History + Setup)
- **In progress:** none
- **Remaining:** Phases 3, 4, 6, 7, 8; Phase 5 voice setup (F13) and the summary speak button wait on TTS

## Phase tracker
| Phase | Status |
|---|---|
| 0 Foundation | ✅ done |
| 1 Design System & Screens | ✅ done |
| 2 Data & API | ✅ done |
| 3 Voice Engine | ☐ |
| 4 Core Reminder Call Flow | ☐ |
| 5 Family Side | 🟡 UI done, voice setup + summary speech pending |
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

### Log entry — 2026-11-27 23:05 IST (Phase 1 + Phase 5 UI)
- Done: the whole DESIGN.md system (tokens, base, components, screens), the 140px orb with all 5 states, the 140-dot star-dust canvas, 12 inline SVG icons, the hash router, and all three screens wired to the live API (home idle + running, history, setup).
- Files touched: `public/index.html`, `public/css/{tokens,base,components,screens}.css`, `public/js/ui/{icons,dust,orb}.js`, `public/js/{state,api,router,app}.js`, `public/js/screens/{home,history,setup}.js`, `docs/TASKS.md`, `docs/MEMORY.md`, `docs/CHANGELOG.md`.
- Decisions (and why):
  - Every colour lives in `tokens.css`; other stylesheets only reference `var(--…)`. Tokens that DESIGN.md uses but does not name (`--backdrop-1..4`, `--backdrop-sheen`, `--shadow-phone`, `--conic-blue`, `--conic-cyan`, `--btn-text`, type/spacing scales) were added there so no hex leaks into a component file.
  - `state.js` exports `showToast()`, which dispatches a `dawai:toast` CustomEvent; `app.js` renders it into `#toast-container`. Keeps the store small instead of adding a module outside the requested file list.
  - Each screen keeps a tiny local `el()` DOM helper and builds nodes with `textContent` only — no `innerHTML` anywhere, so API strings (names, alert messages) can never inject markup.
  - The running conversation screen is reachable through the text-fallback input (chat button): submitting sets `transcript` + `callState:'thinking'` + a placeholder reply, because Web Speech and `/api/call/*` are the next phase. Mic and wave buttons explain this with a toast rather than doing nothing.
  - History groups doses by IST calendar day via `Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata'})`, so grouping never depends on the browser's timezone.
  - Setup sends only the documented `PUT /api/profile` subset; it re-renders from the response so server-generated medicine ids come back into the form.
- Bugs found / fixed: the language menu needed its absolutely positioned `.home__lang` parent to be the containing block — `.home__lang { position: relative }` was overriding `.topbar__center { position: absolute }`, so that rule was removed and the absolute parent now anchors the menu.
- Verified: `npm test` 11/11 · `docker compose up --build -d` ok · `/` serves the new `index.html` · `/css/tokens.css` and `/js/*.js` all 200 · browser console clean on all three routes, history and setup rendered live seeded data.
- Not verified: pixel-level side-by-side comparison with the reference screenshot (Phase 7) and the Lighthouse accessibility target.
- Next: Phase 3 — Web Speech STT/TTS, intent engine, `/api/call/*`.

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
