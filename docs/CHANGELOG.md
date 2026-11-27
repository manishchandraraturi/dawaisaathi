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

## [Phase 3, 4 & 6] — 2026-11-27
### Added
- `server/lib/phrases.js`: the 12 spoken lines in hi-IN / kn-IN / en-IN exactly as API.md lists them, the five English family alert templates, `renderPhrase(key, lang, vars)` and `renderAlert(type, vars)`; the emergency line always names 108.
- `server/lib/intent.js`: ordered rule classifier (UNWELL → STOP_CALLS → STOCK_LOW → CONFUSED_WHICH → DOSE_NOT_YET → DOSE_TAKEN → UNKNOWN) over Devanagari, Kannada and Roman keywords, with a negation rule (nahi / नहीं / illa / ಇಲ್ಲ / no / not / didn't) and confidence 0.9 exact, 0.7 keyword-in-sentence, 0.3 nothing.
- `server/lib/gemini.js`: optional F14 fallback, only when `GEMINI_API_KEY` is set and rule confidence < 0.6; strict enum prompt, 4 s abort, validates the answer, returns `null` on any failure and never throws.
- `server/lib/dialogue.js`: `handleStart`, `handleTurn`, `handleInbound` — the turn state machine plus the Noise & Confidence Guard (`STT_MIN` 0.6, `CONFIRM_BELOW` 0.8, `MAX_ATTEMPTS` 3, demo retry 15 s, real retry 900 s), confirmation step, silence reprompt, missed/unconfirmed alerts, emergency escalation (always), stock, stop, describe and unknown paths.
- `server/routes/call.js`: `POST /api/call/start`, `/turn`, `/inbound` with the documented 400/404 shapes; mounted at `/api/call`.
- `public/js/voice/stt.js`: feature-detected recognition, `lang` from state, interim results, 6 s silence timer → `silence`, double-start guard, and `unsupported` / `not-allowed` / `network` error codes for the fallback UI.
- `public/js/voice/tts.js`: voice chosen by language with hi-IN → en-IN fallback plus a one-time notice, `onboundary` word progress, `speak()` / `cancel()`.
- `public/js/voice/callFlow.js`: the full loop (start → greet → listen → turn → speak → repeat/end), auto-retry on `RETRY_SCHEDULED`, Voice Check-in, text fallback, and instant cancel on X / Esc / leaving the screen.
- `tests/intent.test.js` (all 23 TESTING.md §2 phrases + negation, emergency precedence, Hinglish) and `tests/dialogue.test.js` (S1–S17 plus the HTTP shapes).

### Changed
- `public/js/screens/home.js`: wave button starts the reminder call, mic starts/toggles listening or the check-in, X and Esc stop everything, Space toggles the mic, the chat button opens the text fallback which submits through `/api/call/turn`, and reply words highlight as they are spoken. The shell is now rebuilt only on structural changes so animations and input focus survive.
- `public/js/screens/history.js`: the weekly-summary speak buttons speak the summary in the current language (tap again to stop) and cancel on leaving the screen.
- `public/js/{api,state}.js`: `callStart` / `callTurn` / `callInbound` helpers and `spokenWordIndex`.
- `server/lib/store.js`: atomic temp file is per-process (`db.json.<pid>.tmp`) so parallel test files cannot collide.

### Notes
- tests: 37/37 pass (11 API, 5 intent covering 23/23 phrases, 21 dialogue covering S1–S17) · docker boot: ok
- `curl /api/call/start` and `/api/call/turn` return the documented JSON (`ASKED` → `TAKEN`).
- F13 (voice setup) and the F14 "key not set" chip are still open.

## [Phase 1 — Design System & Screens] — 2026-11-27
### Added
- `public/css/tokens.css`: every DESIGN.md §3 token verbatim (palette, gradients, radii, shadows) plus the un-tokenised values the spec uses (`--backdrop-1..4`, `--backdrop-sheen`, `--shadow-phone`, `--conic-blue`, `--conic-cyan`, `--btn-text`, type/spacing scale).
- `public/css/base.css`: desktop pastel-violet backdrop, 390×844 phone frame (radius 48, dark shadow), 9:41 status bar with signal/wifi/battery SVGs, §4 screen gradient, §5 Inter scale (34/600 hero → 11/500 pill, 1.4 body line-height), `:focus-visible` violet-300 ring, reduced-motion block, ≤480px full-screen rules with safe-area padding.
- `public/css/components.css`: orb at 140/104/14px with the `::before` iridescent conic swirl and ring, all 5 states (idle/listening/thinking/speaking/error), 82px mic with rotating dotted halo, 40/56px round buttons, pills and split pill, glass and 72px list cards, 44px search field, 48px primary button, 15%-alpha status chips, form fields, switch, menus and toasts.
- `public/css/screens.css`: Voice Home (idle + running), Dose History and Family Setup layouts from §6–§7.
- `public/js/ui/icons.js`: 12 Lucide-style 22px stroke-1.75 inline SVGs, no emoji.
- `public/js/ui/dust.js`: 140-dot canvas (1–2px, `rgba(196,181,253,.6)` at 0.2–0.7 alpha, top-right biased) drifting 0.1px/frame, static frame under `prefers-reduced-motion`.
- `public/js/ui/orb.js`: `createOrb({size})` → `{el, setState, getState}` driving the 5 state classes.
- `public/js/state.js`, `public/js/api.js`, `public/js/router.js`, `public/js/app.js`: plain store with subscribe, fetch wrapper for every non-call endpoint, hash router for `#/` `#/history` `#/setup`, and boot (dust, profile + health preload, toasts).
- `public/js/screens/home.js`: §7.1 idle (history button, language dropdown persisted through `PUT /api/profile`, Demo chip, split pill, 140px orb, localised hero, chat/mic/X row) and §7.2 running state (104px orb, transcript, glass reply card with mini-orb and word spans).
- `public/js/screens/history.js`: live doses/alerts/summary, debounced search, cycling status filter, alert acknowledge, IST Today/Yesterday/Earlier sections, 72px cards with pill avatar, chips and relative time.
- `public/js/screens/setup.js`: elder + family fields, add/edit/delete medicine rows (max 8), demo-mode switch, reset demo data, Gemini/Twilio integration chips from `/api/health`, save via `PUT /api/profile`.

### Changed
- `public/index.html` now loads Inter 400/500/600, the four stylesheets, the phone frame with status bar, dust canvas, `#app` and `#toast-container`, and boots `/js/app.js` as a module.

### Notes
- tests: 11/11 pass · docker boot: ok · `/`, `/css/*`, `/js/*` all 200 · console clean on all three routes.
- No Web Speech API and no `/api/call/*` yet (Phase 3/4); the mic and wave buttons surface an explanatory toast.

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
