# TASKS.md — Phased plan for DawaiSaathi

**Rule:** Start the next phase **only after** the current phase is complete and its checks pass. Update `MEMORY.md` after every phase. Budget ≈ 22 h over 3 days (deadline 30 Nov, 11:59 pm IST; aim to submit by evening of 30 Nov).

| Phase | Name | Depends on | Budget |
|---|---|---|---|
| 0 | Foundation | — | 1 h |
| 1 | Design System & Screens | 0 | 3 h |
| 2 | Data & API | 0 | 1.5 h |
| 3 | Voice Engine | 1, 2 | 2.5 h |
| 4 | Core Reminder Call Flow (F1, F2) | 3 | 3 h |
| 5 | Family Side (F5, F6, F7, F8) | 2, 4 | 2.5 h |
| 6 | Robustness (F3, F4, F9, F10, F11) | 4 | 2.5 h |
| 7 | Polish & Verify | 5, 6 | 2 h |
| 8 | Submission Package | 7 | 4 h |

Suggested schedule: Day 1 (27 Nov) Phases 0–3 · Day 2 (28 Nov) Phases 4–6 · Day 3 (29 Nov) Phases 7–8 · 30 Nov buffer + submit.

## Phase 0 — Foundation
- [x] `package.json` (express 4.19.2, dotenv 16.4.5; scripts `start`, `test`)
- [x] `server/index.js` serving `public/` and `/api/health`
- [x] `public/index.html` with black screen + text "DawaiSaathi"
- [x] `Dockerfile` (node:20-alpine), `docker-compose.yml` (ports `3000:3000`, volume `./data:/app/data`)
- [x] `.env.example`, `.dockerignore`, `.gitignore`
- [x] Copy all docs into `docs/`
**Done when:** `docker compose up --build` → open `http://localhost:3000` shows main screen with no `.env`; `curl localhost:3000/api/health` returns `{"status":"ok"}`.
**Checks:** compose boots <30 s; no secrets in repo.

## Phase 1 — Design System & Screens
- [x] `css/tokens.css` (every token in DESIGN.md §3)
- [x] `css/base.css` (font, backdrop, phone frame, status bar, mobile fallback)
- [x] `ui/orb.js` + orb CSS with 5 states
- [x] `ui/dust.js` star-dust canvas
- [x] Inline SVG icons (12 listed)
- [x] Voice Home static layout (pills, orb, title, controls)
- [x] Running state layout (transcript + glass reply card)
- [x] Dose History static layout (search, sections, list cards with live data)
- [x] Family Setup static layout
- [x] Hash router `#/`, `#/history`, `#/setup`
**Done when:** screens visually match the reference image side by side at 390×844.
**Checks:** no console errors; Lighthouse accessibility ≥ 90; mobile ≤ 480 px full-screen works.

## Phase 2 — Data & API
- [x] `lib/store.js` (load, atomic save, reseed if missing/corrupt)
- [x] `server/data/seed.json` (see DATABASE.md)
- [x] Routes: `profile`, `doses`, `alerts`, `demo` (reset)
- [x] Input validation (SECURITY.md)
- [x] `tests/api.test.js` for each route
**Done when:** all routes in API.md (except `call/*`) respond with documented shapes.
**Checks:** `node --test` passes; deleting `data/db.json` and restarting reseeds.

## Phase 3 — Voice Engine
- [x] `voice/stt.js` (feature-detect, `lang`, `interimResults`, confidence, 6 s silence timer, error events)
- [x] `voice/tts.js` (voice pick by lang, fallback voice, `onboundary` events, cancel)
- [x] Language switch wired to state + `html lang`
- [x] Mic permission-denied and unsupported-browser handling (enables F11)
- [x] Orb state wired to `callState`
**Done when:** on Voice Home, tapping mic shows live transcript; a test sentence is spoken aloud in hi-IN and en-IN; Kannada falls back with notice if no voice.
**Checks:** test in Chrome desktop + Android Chrome; denied-permission toast shown.

## Phase 4 — Core Reminder Call Flow (F1, F2)
- [x] `lib/phrases.js` (hi/kn/en lines from API.md)
- [x] `lib/intent.js` rule-based classifier (keywords hi/kn/en, script + Roman, negations)
- [x] `lib/dialogue.js` turn state machine (attempts, retry, taken, missed)
- [x] Routes `POST /api/call/start`, `/api/call/turn`, `/api/call/inbound`
- [x] `voice/callFlow.js` loop: start → speak → listen → turn → render → repeat/end
- [x] Word-by-word highlight in reply card
- [x] Wave button starts Voice Reminder Call (Simulated)
- [x] `tests/intent.test.js`, `tests/dialogue.test.js`
**Done when:** full flow works by voice: reminder → "haan le li" → dose `taken` → "Bahut accha". "Nahi" → retry in 15 s (demo) → after 3 → `missed` + alert.
**Checks:** ≥ 90% of phrases in TESTING.md table classified right; flow completes in < 60 s.

## Phase 5 — Family Side (F5, F6, F7, F8)
- [x] Dose History live data, grouping Today/Yesterday, search, status filter
- [x] Alerts block + acknowledge
- [x] Weekly Summary card + speak button (`GET /api/doses/summary`) — speaks through `voice/tts.js`
- [x] Family Setup form → `PUT /api/profile`; add/remove medicine
- [x] (Should-have) Voice Setup F13 simple regex parse
**Done when:** a completed call appears in Dose History within 1 s; setup edits change the next reminder.
**Checks:** edits persist after container restart (volume).

## Phase 6 — Robustness (F3, F4, F9, F10, F11)
- [x] Noise & Confidence Guard thresholds (RULES.md §9)
- [x] Silence handling (reprompt once)
- [x] Hinglish/mixed-language tests; script + Roman keywords
- [x] Emergency phrases always escalate (F9); stock request alert (F10)
- [x] Text Fallback input (F11) calls the same `/api/call/turn`
- [x] "Wrong person answers" and "stop calling" intents
- [x] (Should-have) `lib/gemini.js` optional fallback + "key not set" chip (F14) — fallback shipped and unit-tested (S16); setup chip rendered on `#/setup`
**Done when:** every scenario in TESTING.md §3 behaves as specified.
**Checks:** full test suite green; manual noisy-room test (play TV audio) shows repeat prompt.

## Phase 7 — Polish & Verify
- [x] Pixel pass vs reference image (DESIGN.md) — canvas liquid orb, diagonal light ray + star-dust, 3-ring luminous mic, single Demo pill
- [x] (7.2b) UI fidelity pass vs `refer.png` — Noto Sans Devanagari/Kannada fonts, per-pixel fluid orb (res 160/64/32, one 1.5px ring), corner-ray `.screen-glow` layer instead of the disc, banded star-dust on one canvas per screen, reference glass cards + accent summary button
- [x] Reduced-motion, focus rings, aria labels — all icon buttons labelled, reply card `aria-live="polite"`, `--violet-300` focus ring, orb/dust freeze under reduced motion, 0 horizontal scroll at ≤480 px (fixed the `place-items` mobile collapse)
- [x] README complete (README.md) — public repo URL in README + docs/README
- [x] Clean-clone test: fresh folder → `docker compose up --build` → main screen, no keys
- [x] ≥ 300 own lines confirmed (`git ls-files | xargs wc -l`) — 6,966 lines in server/public/tests
- [x] (7.3.1) Speech confidence + detected intent line under the user transcript on the running screen (`Heard · Speech 92% · Intent DOSE_TAKEN`), bands 80+/60–79/<60
- [x] (7.3.2) Four one-tap demo scripts — `voice/demoScripts.js` drives the real `/api/call/start` + `/api/call/turn` for Normal yes (92% → TAKEN), Noisy room (40% reprompt → 90% TAKEN), Hinglish (90% → TAKEN), Emergency (30% → UNWELL + alert); picker in the running `…` menu and four buttons in the Setup Demo card
- [x] (7.2c) Three targeted visual fixes vs `refer.png` — warm→plum ray tube on `.screen-glow` (30px bar, 32° rotation, blur 16px), stronger orb ambient bloom (inset −52px, blur 18px), 20 faint random mic sparkles (1–1.5px, 0.18–0.42 alpha, 44–68px)
- [x] (7.2d) Ray-to-orb connection + mic polish — 96px/48%/34° ray tube with its own 26px blur and a 4-stop warm→plum→violet ramp (end lands inside the orb bloom, no dark gap), bloom `inset −64px`/`blur 22px`, mic glow tightened to 18px/36px with a 7px white-lavender ring + 6px lavender inset ring + violet core, and 20 sparkles orbiting at 28s inside a clipped 136px circle
- [x] (7.2e) Mic sparkles no longer spin — `mic-sparkle-orbit` removed; 20 dots split into `.mic-sparkles` (`mic-drift-a`, 14s) and `.mic-sparkles::before` (`mic-drift-b`, 19s, −5s delay), each drifting on 3px non-circular translate paths with its own opacity twinkle, frozen under reduced motion
- [x] (7.2c rev) Aura + ray/orb sparkles + mic spark canvas — `.orb-aura` haze (2.7× orb, blur 10px, leans 4% into the ray; ray end stop now `rgba(122,58,180,0.30)`), 150 ray + 70 orb-halo pinpoints with a 20% glow sprite and no drift, and 34 canvas sparks around the mic replacing the `.mic-sparkles` dot ring
- [ ] Friend test: someone else clones and runs
- [x] **7.4** Docs sync: WRONG_PERSON intent in API.md/RULES.md, Tamil/Telugu yes-no keywords, /api rate limiter (60 req/min/IP), CHANGELOG entry, 44/44 tests passing, Docker rebuild
[x] **7.5.1** voice-setup parser: parseSetupText and tests completed/
[x] **7.6.1** restore Speak setup button, fix time input clip, polish confirmText
[x] **7.5.2** Voice Setup route, UI & wrap-up/
- [x] **7.9** Elder Companion (C1–C6): 12 companion intents, `classifyAll`, grounded `companion.js`, multi-intent inbound/turn, `AUTO_LISTEN_AFTER_REPLY`, guarded Gemini `chatFallback`, 58/58 tests passing
- [x] **7.9b** Companion Polish (F1–F6): `formatSpokenTime`, `askAgain`, `DOSE_TAKEN` + side question, assistant-name queries, wider `MEDICAL_QUESTION`, Indic speech normalization, 61/61 tests passing
**Done when:** TESTING.md final checklist 100% ticked.

## Phase 8 — Submission Package
- [ ] Push to **public** GitHub repo; verify in incognito window
- [ ] Pitch deck PDF (≤ 10 MB, text-based; PITCH_AND_DEMO.md)
- [ ] Demo video ≤ 3 min recorded in Chrome, uploaded to YouTube (public/unlisted)
- [ ] (Optional) deploy HTTPS live link (DEPLOYMENT.md)
- [ ] Tick the 4 checkboxes on the submit form; submit **once**; keep everything public until 2 Dec
**Done when:** submission accepted and verification email (if any) handled.
