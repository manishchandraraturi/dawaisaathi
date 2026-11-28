# CHANGELOG.md

Format: [Keep a Changelog](https://keepachangelog.com). Add one entry **per completed phase** (and per release tag). Newest on top.

## [Phase 7.9c — Pre-Freeze Bug-Fix Pass] — 2026-11-28
### Fixed
- `server/lib/companion.js`: `todayDoseStats()` counts `total` against `db.medicines` so unstarted scheduled medicines are not omitted from `TODAY_STATUS`.
- `server/lib/setupParser.js`: `buildConfirmText()` preserves single-medicine summaries (`parts.length <= 1`).
- `public/js/voice/callFlow.js`: idle text fallback (`sendText`) routes to `sendInbound()` (Voice Check-in); `toggleMic()` interrupts inbound TTS; `AUTO_LISTEN_AFTER_REPLY` adds 350 ms cooldown and `INBOUND_MAX_TURNS = 6`; `catch` blocks guard on `session.epoch`.
- `public/js/screens/home.js` + `screens.css`: idle Demo scripts hint and no-STT banner pill open the Demo scripts menu directly on click.
- `docker-compose.yml`, `server/lib/intent.js`, `README.md`, `docs/TASKS.md`: replaced `env_file` with `${VAR:-}` `environment:` defaults, guarded `TIME_NOW` against medicine words, documented `RATE_LIMIT_MAX`, ticked F14 chip.

## [Phase 7.9b — Companion Polish] — 2026-11-28
### Added / Changed
- `server/lib/companion.js` + `phrases.js` + `dialogue.js` (F1): added `formatSpokenTime(hhmm, lang)` (`रात 9 बजे`, `सुबह 8 बजकर 30 मिनट`, `ರಾತ್ರಿ 9 ಗಂಟೆ`, `9 pm`), capitalised spoken elder names, and removed duplicate `बजे`/`ಗಂಟೆ` from `greeting`, `nextTablet`, `timeNow`.
- `server/lib/phrases.js` + `dialogue.js` (F2): added short `askAgain` phrase after companion answers inside reminder calls instead of repeating the full greeting.
- `server/lib/dialogue.js` + `phrases.js` + `intent.js` (F3): handled `DOSE_TAKEN` + `TODAY_STATUS`/`NEXT_TABLET`/`WHICH_MEDICINES` in `/api/call/turn` and added `{remaining}` to `todayStatus` plus remaining-count keywords.
- `server/lib/intent.js` (F4–F6): expanded `WHO_ARE_YOU` assistant-name queries, widened `MEDICAL_QUESTION` permission/extra/skip phrases (preserving `ले ली` → `DOSE_TAKEN`), and normalised both transcripts and keywords (Unicode NFC, punctuation strip, nukta removal, `ँ`→`ं`, `दवाई/दवाइयाँ/दवाइयों`→`दवा`, `गोलियाँ/गोलियां`→`गोली`).
- `tests/{intent,dialogue}.test.js`: 61/61 tests passing.

## [Phase 7.9 — Elder Companion] — 2026-11-28
### Added
- `server/lib/intent.js`: 12 Elder Companion intents (`NEXT_TABLET`, `TODAY_STATUS`, `WHICH_MEDICINES`, `WHO_ARE_YOU`, `YOUR_NAME`, `TIME_NOW`, `MESSAGE_FAMILY`, `CALL_REQUEST`, `MEDICAL_QUESTION`, `GREETING`, `THANKS`, `HELP`) and `classifyAll(text)` with whole-word token matching.
- `server/lib/phrases.js`: companion spoken lines (`nextTablet`, `todayStatus`, `medicineList`, `whoAmI`, `yourName`, `timeNow`, `companionGreeting`, `thanks`, `help`, `notUnderstood`, `medicalRefusal`, `messageFamily`, `callRequest`) and family alerts (`FAMILY_MESSAGE`, `CALL_REQUEST`).
- `server/lib/companion.js` + `server/lib/dialogue.js`: grounded companion answers, multi-intent inbound alerts/replies (max 2 lines, emergency first), compound `STOCK_LOW`/`UNWELL` + `DOSE_NOT_YET` turn handling, and companion query repeat-question replies without consuming dose attempts.
- `public/js/voice/callFlow.js`: `AUTO_LISTEN_AFTER_REPLY = true` auto-listens after inbound TTS ends (stops on 6 s silence, X, Esc, or terminal states).
- `server/lib/gemini.js`: optional `chatFallback()` on inbound `UNKNOWN` with 6 s timeout, ≤200 char and dosage-unit regex safety guard.
- `tests/intent.test.js` & `tests/dialogue.test.js`: 58/58 tests passing.

## [Phase 7.4 — Quick Wins] — 2026-11-28
### Added
- 0.9x female-preferred TTS: `DEFAULT_RATE` reduced to 0.9 for every reply, `FEMALE_VOICE_RE` voice picker for hi-IN/kn-IN/en-IN
- `WRONG_PERSON` intent (15 s demo / 1800 s real retry, no attempt consumed): added `so rahe hain` / `सो रहे हैं`, `ಮಲಗಿದ್ದಾರೆ`, `sleeping`, `not at home` as new classifier rule; placed after `STOP_CALLS` and before `STOCK_LOW`/`DOSE_NOT_YET`
- Tamil/Telugu yes-no keywords: `aamam`/`ஆமாம்` → `DOSE_TAKEN`, `illai`/`இல்லை` → `DOSE_NOT_YET`, `avunu`/`అవును` → `DOSE_TAKEN`, `ledu`/`లేదు` → `DOSE_NOT_YET`
- `/api` in-memory rate limiter (60 req/min/IP): 429 `{ error: { code: "RATE_LIMITED" } }`, configurable via `RATE_LIMIT_MAX`, headers `X-RateLimit-Limit`/`X-RateLimit-Remaining`, `Retry-After`
- Tap-to-interrupt decision `D-14`: Web Speech API echoes its own speaker output; mic/X cancels speech in <300 ms; continuous listening during TTS rejected
- 44/44 tests passing, `npm test` → **44 pass / 0 fail**, `TEST_EXIT=0` (api 12, dialogue 21, intent 11)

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

## [Phase 7.3 — Judge-Visible Demo Layer] — 2026-11-29
### Added
- `public/js/voice/demoScripts.js`: four one-tap judge demos — Normal yes, Noisy room, Hinglish, Emergency — each driving the real `POST /api/call/start` then one `POST /api/call/turn` per scripted line (no shortcut, no microphone needed). Reachable from a **Demo scripts** picker in the running `…` menu and from four buttons in the Family Setup Demo card.
- Speech confidence + detected intent line directly under the user transcript (`Heard · Speech 92% · Intent DOSE_TAKEN`), banded 80+/60–79/<60 against `--success` / `--warning` / `--error`.

### Fixed
- Live-call cancellation guard: `runDemoScript()` calls `callFlow.stop()` before it writes any state, so an active TTS utterance, an open speech recognition and a pending 15 s retry timer are all cancelled before the script starts. `startReminderCall()` / `startCheckIn()` call `stopDemoScript()` symmetrically, and a new per-session `epoch` makes a turn already in flight return instead of overwriting the other side's transcript/reply.

### Notes
- tests: `npm test` 37/37 · docker: `docker compose up --build -d` ok on port 3000 · console clean
- No CSS, tokens, backend routes or libraries touched.

## [Phase 7.2 — Seamless orb halo, pure-black top-left, deeper velvet orb, clean mic glow] — 2026-11-28
### Changed
- `public/css/tokens.css`: core deepened to `#040114`; ray warm hue strengthened (dusty rose → peach); new `--ray-warm`, `--ray-plum`, `--ray-violet` variables refined.
- `public/css/base.css`: top-left corner rigorously black ray (`radial-gradient` at `100% 0%` trimmed); top-right ray narrowed from `34%` to `31%` at `96% 2%` with `transparent 68%` fade so edge dissolves cleanly; plum and violet gradients tightened toward the orb.
- `public/css/components.css`: halo `::before` inset increased to `-68px` with `filter: blur(2px)` so gradients fade transparently by 68% radius (zero visible circle edge); mic `.halo` dotted border removed; only soft glow + sparkles remain; menu `border-color` cleaned up.
- `public/js/ui/orb.js`: core pocket radius expanded to 0.44 with alpha 0.55 for deeper liquid-glass centre; fluid blobs re-tuned for icy-cyan top-left crest, vivid electric-blue left rim, magenta/fuchsia right/bottom rim; caustic softened (12 segments, gentler fade, no sharp "smile"); vignette darkening reduced; outer rim strokes removed so no dark inner stroke survives.
- `public/js/ui/dust.js`: fade-weighted resample at dot creation still enforced; no changes to raw code but thresholds confirmed consistent with new 68% halo fade.

### Fixed
- Halo gradients now dissolve to transparent at ~68% radius instead of showing a hard circular boundary at 72%/74%/76%.
- Mic dotted ring removed entirely from `.mic-halo`; three-layer luminous button + soft violet glow + ultra-fine sparkle pinpoints retained.
- Core colour token updated from `#050214` to `#040114` for a deeper velvet pocket.

### Notes
- tests: `npm test` 37/37 · docker: `docker compose up --build -d` ok · `/api/health` ok
- browser: zero dust pixels below 48% height; halo fades transparently by 68% radius (no hard circle); mic has no dotted border; core is deeper liquid glass; 0 horizontal scroll; console clean

## [Phase 7.1 — Visual Polish] — 2026-11-28
### Changed
- `public/js/ui/orb.js`: the orb is no longer four revolving ellipses. It is a midnight-navy core (`--orb-core: #050214`) under six large morphing fluid blobs — icy cyan on the top-left rim, sky/electric blue down the left, magenta on the right shoulder, violet and fuchsia pooling bottom-right — plus a drifting dark pocket, a warm 11 o'clock sheen, a tapered lower-right caustic and three rim arcs. Each blob drifts on two non-harmonic sines so nothing orbits.
- `public/js/ui/dust.js`: star-dust is restricted to the upper-right beam and fade-weighted out between 33% and 47% of the screen height, so no particle reaches the hero title; recycled dots get a fresh fade-weighted alpha.
- `public/css/base.css`: the top-right ray is warm at the corner (dusty rose), mauve/plum through the beam and deep violet near the orb, falling to pure black on the left and bottom.
- `public/css/components.css`: multi-tone halo behind the orb (warm lavender top, violet-indigo lower right, cool blue left), directional three-tone `box-shadow` glow, iridescent 1.5px ring painted with a masked gradient, error flash via `drop-shadow`, mic sparkles grouped into a 58–67px band, near-opaque frosted menu surface.
- `public/css/screens.css`: top bar at `z-index: 100` (the dropdown can no longer paint under the sphere), menu centred under the pill, hero title 22px lower.
- `public/css/tokens.css`: ray/halo/ring/menu tokens and the seven-colour liquid palette (`--orb-cyan`, `--orb-sky`, `--orb-blue`, `--orb-magenta`, `--orb-fuchsia`, `--orb-violet`, `--orb-peach`).

### Fixed
- `palette.peach` was never defined, so the warm rim arc drew nothing (now `palette.orbPeach`); the orb palette was pruned to the keys actually read.
- A cold load could leave the orb canvas permanently blank: the first animation frame ran before insertion, the loop stopped itself and nothing restarted it. The loop now survives until the canvas is attached and `resize()` restarts it.

### Notes
- tests: `npm test` 37/37 · docker: `docker compose up --build -d` ok · `/api/health` ok
- browser: 0 dust pixels below 48% height, sparkles 58–67px from the mic centre, dropdown (hindi/kannada/English) at `z-index: 100` painted above the orb, 0 horizontal scroll, console clean

## [Phase 7 — Visual Fidelity & Verification] — 2026-11-28
### Added
- `public/js/ui/orb.js`: the hero orb is now a HiDPI `<canvas>` liquid soap bubble — deep `#060314` core, four additive iridescent ribbons (cyan, electric blue, magenta, violet, pink prismatics), rim specular streaks and glass rim; 5 states drive flow speed/brightness/swell and a static frame under `prefers-reduced-motion`.
- `public/js/ui/dust.js`: star-dust is now 1–2px crisp white-lavender dots sampled along the diagonal top-right beam, with a perpendicular scatter that tightens near the source, a slow upward drift and a per-dot twinkle.
- `public/css/tokens.css`: `--orb-core`, `--prism-white`, `--prism-tint`, `--ray-hot`, `--ray-core`, `--ray-soft`, `--mic-core`.
- `public/css/base.css`: `.screen::before` diagonal violet ray (radial `88% -4%` + 214deg linear) with explicit stacking order for ray → dust → app.

### Changed
- `public/css/components.css`: `.orb__canvas` layer, orb ring pulled to 12px, mic rebuilt as three luminous layers (6px white-lavender gradient ring via `border-box`/`padding-box`, 1.5px lavender inner line, `--mic-core → --violet-600` core) with a strong violet glow and scattered sparkle dots; the Demo chip is restyled for use inside the language pill.
- `public/js/screens/home.js`: the Demo chip moved inside the single top-centre language pill, and a `.mic-sparkles` layer was added around the mic.
- `README.md` + `docs/README.md`: `git clone https://github.com/manishchandraraturi/dawaisaathi.git` replaces the placeholder URL.

### Fixed
- Mobile ≤480 px collapsed the phone frame to 0 width: the media query switched `body` to `display: block` but kept the desktop `place-items: center`, and `justify-items` also aligns block-level children. Resetting `place-items: normal` on `body`/`.backdrop` restores the full-width app and the dust canvas sizing.

### Notes
- tests: `npm test` 37/37 pass · docker boot: ok (`docker compose up --build -d`, container Up on :3000) · `/api/health` ok
- a11y: every button has an accessible name, reply card `aria-live="polite"`, focus ring `--violet-300`, 0 horizontal scroll at 390 px and below
- own lines: 6,966 across `server/` (1,807), `public/` (4,494), `tests/` (665)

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

## [Phase 7.5 — F13 Voice Setup] — 2026-11-28
- Created `server/routes/setup.js` with POST /parse endpoint validating text ≤ 300 chars and calling parseSetupText
- Edited `server/index.js` to mount setup router at `/api/setup` (after rate limiter)
- Edited `public/js/screens/setup.js`: added "Speak setup" btn using stt.js, POST /api/setup/parse, confirmation block with zero innerHTML, Yes/No buttons, TTS en-IN, PUT /api/profile save, form refresh
- All 53 tests pass (44 existing + 8 setupParser + 1 minimal), 0 fail
- `docker compose up --build -d` container running on port 3000, zero console errors
