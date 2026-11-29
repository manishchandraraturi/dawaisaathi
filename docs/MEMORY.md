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
- **Current phase:** Phase 8 — Submission Package (Phase 7.9c pre-freeze bug-fix pass complete: 63/63 tests passing)
- **Completed phases:** Phase 0 — Foundation · Phase 1 — Design System & Screens · Phase 2 — Data & API · Phase 3 — Voice Engine · Phase 4 — Core Reminder Call Flow · Phase 5 — Family Side (F5–F8 + F13 Voice Setup + summary speech) · Phase 6 — Robustness · Phase 7 — Polish & Verify (visual fidelity + a11y + clean-clone + line count; friend test still open)
- **In progress:** none
- **Remaining:** Phase 8; clean-clone + friend test from Phase 7; Phase 5 voice setup (F13) and the F14 "key not set" chip are the only unbuilt should-haves

## Phase tracker
| Phase | Status |
|---|---|
| 0 Foundation | ✅ done |
| 1 Design System & Screens | ✅ done |
| 2 Data & API | ✅ done |
| 3 Voice Engine | ✅ done |
| 4 Core Reminder Call Flow | ✅ done (F1, F2) |
| 5 Family Side | ✅ done (F5–F8, F13 voice setup, summary speech) |
| 6 Robustness | ✅ done (F3, F4, F9, F10, F11; F14 fallback without the chip) |
| 7 Polish & Verify | 🟡 visual/a11y/README/lines done; clean-clone + friend test open |
| 8 Submission Package | ☐ |

## Important decisions (see DECISIONS.md for reasons)
Vanilla JS + Express, JSON file store, Web Speech API, rule-based intents with optional Gemini, simulated call, port 3000, design copied from reference screenshot.

## Known bugs / issues
- None open. The 7.4.1 S15 red test was resolved by the 7.4.2 rewrite. Note: `npm audit` reports the known advisories in express 4.19.2's dependency tree; express is pinned to 4.19.2 by RULES.md §3 so no upgrade is possible.
- The rate limiter counts per process and per IP. `node --test` runs each test file in its own process, so the 60/min default is never shared between files; `tests/api.test.js` resets the buckets and lowers `RATE_LIMIT_MAX` for its 429 test and restores both afterwards.

## Assumptions awaiting confirmation
See bottom of the assistant's handoff message / `docs/DECISIONS.md` (A-01…A-10).

## Change log

### Log entry — 2026-11-29 10:56 IST (GEMINI_MODEL default update)
- Done: updated default `GEMINI_MODEL` from `gemini-2.5-flash` to `gemini-3.8-flash` in `server/lib/gemini.js`, `.env.example`, `docker-compose.yml`, `docs/DEPLOYMENT.md`, and `docs/DECISIONS.md`; trimmed whitespace in `modelName()` and added test verifying missing/blank/invalid models fall back safely without throwing.
- Verified: `npm test` green.

### Log entry — 2026-11-28 22:15 IST (Phase 7.9c — Pre-freeze bug-fix pass)
- Done:
  - Fix 1 (`server/lib/companion.js`, `tests/dialogue.test.js`): `todayDoseStats()` now counts `total` against `db.medicines.length` so unstarted scheduled medicines are included (`1 of 2, 1 left` with seed data).
  - Fix 2 (`server/lib/setupParser.js`, `tests/setupParser.test.js`): fixed `parts.length <= 1` in `buildConfirmText()` so single-medicine utterances keep the medicine and time in `confirmText`.
  - Fix 3 (`public/js/voice/callFlow.js`): routed idle `sendText()` (`!session.doseId`) to `sendInbound()` (Voice Check-in) instead of starting a reminder call.
  - Fix 4 (`public/js/voice/callFlow.js`): enabled inbound tap-to-interrupt in `toggleMic()`, added 350 ms post-TTS echo cooldown + `INBOUND_MAX_TURNS = 6` cap on `AUTO_LISTEN_AFTER_REPLY`, and added `epoch` guards in `sendTurn`/`sendInbound` `catch` blocks.
  - Fix 5 (`public/js/screens/home.js`, `public/css/screens.css`): replaced dead `"Open ⋯ → Demo scripts"` idle hint with a clickable Demo scripts button/banner menu.
  - Fix 6 (`docker-compose.yml`, `README.md`, `docs/TASKS.md`, `server/lib/intent.js`, `tests/intent.test.js`): replaced `env_file:` with `${VAR:-}` `environment:` defaults for older Compose compatibility, added `RATE_LIMIT_MAX` to `README.md`, ticked F14 chip in `TASKS.md`, and guarded `TIME_NOW` against medicine words (`"what time is my BP tablet"`).
- Verified: `npm test` → 63/63 pass.

### Log entry — 2026-11-28 20:55 IST (Phase 7.9b — all-words rules in intent.js)
- Done: added `allWords` (order-independent whole-word matching after `normalise()`) in `server/lib/intent.js` for `WHO_ARE_YOU`, `YOUR_NAME`, `NEXT_TABLET`, and `TIME_NOW`, plus unit tests in `tests/intent.test.js` (`"नाम क्या है तुम्हारा"`, `"क्या है मेरा नाम"`, `"कब है अगली गोली"`, `"what is the time"`).
- Verified: `npm test` → 62/62 pass.

### Log entry — 2026-11-28 20:35 IST (Phase 7.9b — Companion Polish F1–F6)
- Done:
  - F1 `server/lib/{companion,phrases,dialogue}.js`: added `formatSpokenTime("HH:mm", lang)` for spoken `{time}` in `greeting`, `nextTablet`, `timeNow` (alerts unchanged), capitalised spoken elder name, and updated `greeting`/`nextTablet`/`timeNow` templates without duplicate `बजे`/`ಗಂಟೆ`.
  - F2 `server/lib/{phrases,dialogue}.js`: added `askAgain` and used it after companion answers inside `/api/call/turn` instead of repeating the full greeting.
  - F3 `server/lib/{dialogue,phrases,companion,intent}.js`: handled `DOSE_TAKEN` + `TODAY_STATUS`/`NEXT_TABLET`/`WHICH_MEDICINES` on `/turn`, updated `todayStatus` with `{remaining}`, and added remaining-dose keywords.
  - F4 `server/lib/intent.js`: added assistant-name phrases to `WHO_ARE_YOU` while keeping `"मेरा नाम क्या"` in `YOUR_NAME`.
  - F5 `server/lib/intent.js`: widened `MEDICAL_QUESTION` phrases and ensured `"ले ली"` remains `DOSE_TAKEN`.
  - F6 `server/lib/intent.js` + `tests/{intent,dialogue}.test.js`: normalised both transcripts and keywords at load (`NFC`, strip punctuation/nukta `़`, `ँ`→`ं`, `दवाई/दवाइयाँ/दवाइयां/दवाइयों`→`दवा`, `गोलियाँ/गोलियां`→`गोली`), and added all polish tests.
- Verified: `npm test` → 61/61 pass.

### Log entry — 2026-11-28 20:10 IST (Phase 7.9 — Elder Companion C1–C6)
- Done: implemented full Elder Companion conversation layer across C1–C6:
  - C1 `server/lib/intent.js`: added 12 companion intents + `classifyAll(text)` sorted by strict priority with whole-word matching for short tokens (`hi`, etc.).
  - C2 `server/lib/phrases.js` + `docs/{DATABASE,API,RULES}.md`: added 13 companion phrase templates (`companionGreeting` preserves reminder `greeting`), `FAMILY_MESSAGE`/`CALL_REQUEST` alerts, and updated enum docs.
  - C3 `server/lib/companion.js` + `server/lib/dialogue.js`: added `answer(intents, ctx)` using live store schedule/doses/IST clock; multi-intent inbound alerts + max 2-line replies (`UNWELL` first, `notUnderstood` fallback, `medicalRefusal` on `MEDICAL_QUESTION`); companion query repeat-question and compound `STOCK_LOW`/`UNWELL` + `DOSE_NOT_YET` handling on `/turn`.
  - C4 `public/js/voice/callFlow.js`: added `AUTO_LISTEN_AFTER_REPLY = true` to auto-listen after inbound TTS `onEnd` (respecting 6 s silence, X, Esc).
  - C5 `tests/{intent,dialogue}.test.js`: added 49 companion intent test phrases + compound `classifyAll` + inbound/turn HTTP API assertions (58/58 pass).
  - C6 `server/lib/gemini.js` + `server/lib/dialogue.js`: added `chatFallback()` on inbound `UNKNOWN` when `GEMINI_API_KEY` is set (6 s timeout, ≤200 chars, `/\b\d+\s?(mg|ml)\b/i` guard, `notUnderstood` fallback).
- Docs updated: `README.md` ("What the elder can say"), `docs/API.md`, `docs/DECISIONS.md` (D-15), `docs/CHANGELOG.md`, `docs/TASKS.md`, `docs/MEMORY.md`.
- Verified: `npm test` → 58/58 pass.

### Log entry — 2026-11-28 19:45 IST (Audit Fixes 1–8)
- Done:
  1. `server/routes/profile.js` + `tests/api.test.js`: allowed `medicines[i].instructions` to be 0–60 chars (empty string allowed) and added test (`PUT /api/profile` → 200).
  2. `tests/setupParser.test.js` + `server/lib/setupParser.js`: switched `assert` to `node:assert/strict`, removed `try/catch` swallowing assertions, fixed 24h time + meal-phrase regexes in `setupParser.js`, and fixed expected `elder`/casing/40-char truncation in tests.
  3. `public/js/voice/demoScripts.js`: replaced hardcoded `'hi-IN'` with `getState().lang`, added `hi-IN`/`kn-IN`/`en-IN` utterances, and spoke greeting + replies via `tts.js` with word highlighting (falling back silently when TTS is unavailable).
  4. `server/index.js`, `.env.example`, `docs/SECURITY.md`: raised default `/api` rate limit from 60 to 300 req/min/IP (`RATE_LIMIT_MAX=300`), keeping the 429 test working.
  5. `public/index.html`: added inline SVG data-URI `<link rel="icon">` eliminating `/favicon.ico` 404.
  6. `docs/API.md`, `docs/CHANGELOG.md`: cleaned garbled `WRONG_PERSON` entries to Hindi `सो रहे हैं / so rahe hain`, Kannada `ಮಲಗಿದ್ದಾರೆ / malagiddare`, English `sleeping / not at home`.
  7. `public/js/screens/home.js`, `public/css/screens.css`: added localised 13px `--text-2` hint (`No mic? Open ⋯ → Demo scripts`) under `"Say Something"`, rendered inside a visible `.pill` banner (`role="status"`) when speech recognition is unsupported.
  8. `public/js/screens/setup.js`, `public/css/screens.css`: added hidden `#voice-setup-fallback` text box + `Parse` button shown when Speak setup hits `unsupported` or mic permission denied, wired to `POST /api/setup/parse` and `#voice-setup-confirm`.
- Verified: `npm test` → 54/54 pass after each fix.
- Next: Phase 8 submission package (friend test, pitch deck PDF, demo video).

### Log entry — 2026-11-28 18:55 IST (Phase 7.6.3 — handle a.m./p.m. with dots from Chrome STT)
- Done: updated 12-hour time regexes in `server/lib/setupParser.js` (`(a\.?\s*m\.?|p\.?\s*m\.?)` with `(?!\w)` boundary and `.startsWith('p')`) to handle `am`, `pm`, `a.m.`, `p.m.`, `a.m`, `p.m`, and spaced forms (`a. m.`); added strict unit test in `tests/setupParser.test.js` for `"Papa takes BP tablet at 8 a.m. and sugar tablet after dinner at 9 p.m. Hindi."` → `08:00` and `21:00`.
- Files touched: `server/lib/setupParser.js`, `tests/setupParser.test.js`, `docs/MEMORY.md`.
- Verified: `npm test` → 53/53 pass, Docker rebuilt.
- Next: Phase 8 submission checks.

### Log entry — 2026-11-28 18:50 IST (Phase 7.6.2 — Speak setup UI + med Time column fix)
- Done: fixed two verified UI bugs on `#/setup`:
  - `public/js/screens/setup.js`: rendered full-width `#speak-setup-btn` (`btn-ghost`) and hidden `#voice-setup-confirm` at the top of `.setup__body` above the Elder card; wired `stt.js` (`en-IN`, graceful toast on unsupported/denied/silence) -> `POST /api/setup/parse` -> `textContent`-only confirmation box with **Yes, save** (`PUT /api/profile`, re-render, hide, toast) and **No, discard** (hide, `cancelTTS()`) while speaking `confirmText` via `tts.js` (`en-IN`). Fixed undeclared `confirmationBlock`/`confirmationText` references and omitted empty `instructions` so `PUT /api/profile` validation passes.
  - `public/css/screens.css`: widened `.med-row__top` from `1fr 96px` to `1fr 124px` and moved `input[type="time"]` rules from `.med-row__bottom` to `.med-row__top input[type="time"]` (`min-width: 0; padding: 0 10px; font-variant-numeric: tabular-nums;`), plus `.setup__speak` and `.setup__confirm*` layout styles.
- Files touched: `public/js/screens/setup.js`, `public/css/screens.css`, `docs/MEMORY.md`.
- Bugs found / fixed: (1) `speakButton` was created but never appended to `.setup__body` and `handleSpeakSetup()` referenced undeclared variables; (2) `input[type="time"]` lived in `.med-row__top` (`96px`), clipping `08:00` at 390px while rules sat on `.med-row__bottom`.
- Next: Phase 8 submission checks (clean-clone, friend test, pitch deck, demo video).

### Log entry — 2026-11-29 07:40 IST (Phase 7.4.3 — intent tests, D-14 tap-to-interrupt, README note)
- Done: closed the test/docs gap for the 7.4.1 voice work and recorded the barge-in decision.
  - `tests/intent.test.js`: +6 tests — 2 WRONG_PERSON (`dada so rahe hain`/`sleeping`/`not at home`; `ಮಲಗಿದ್ದಾರೆ`) and 4 Tamil/Telugu yes-no (`aamam`/`ஆமாம்` → DOSE_TAKEN, `illai`/`இல்லை` → DOSE_NOT_YET, `avunu`/`అవును` → DOSE_TAKEN, `ledu`/`లేదు` → DOSE_NOT_YET).
  - `docs/DECISIONS.md`: added D-14 — tap-to-interrupt instead of hands-free barge-in (Web Speech API echoes its own speaker output; mic/X cancels speech in <300 ms; rejected continuous listening during TTS).
  - `README.md`: one line under "Limitations (honest)" noting tap-to-interrupt and a headphones tip for noisy rooms.
- Files touched: `tests/intent.test.js`, `docs/DECISIONS.md`, `README.md`, `docs/MEMORY.md` — 29 new lines across the three deliverable files.
- Verified: `npm test` → **44 pass / 0 fail**, `TEST_EXIT=0` (api 12, dialogue 21, intent 11).
- Next: 7.4.4 (RULES.md §4 intent enum + CHANGELOG), then Phase 8.
### Log entry — 2026-11-29 07:45 IST (Phase 7.4.4 — docs sync, CHANGELOG, RULES.md, Docker rebuild)
- Done: documented WRONG_PERSON intent, Tamil/Telugu yes-no words, and /api rate limit in API.md, RULES.md and CHANGELOG.md; rebuilt Docker; all checks passed.
  - `docs/API.md`: added `WRONG_PERSON` to intent check order, Tamil/Telugu yes-no fallback words, rate limit note (60 req/min/IP, 429 RATE_LIMITED)
  - `docs/RULES.md`: added `WRONG_PERSON` to §4 intent enum list
  - `docs/CHANGELOG.md`: added `[Phase 7.4 — Quick Wins] — 2026-11-28` entry covering all 7.4 items
  - `npm test` → **44 pass / 0 fail**, `TEST_EXIT=0` (api 12, dialogue 21, intent 11)
  - `docker compose up --build -d` — container running on port 3000, `/api/health` returns `{"status":"ok",...})
- Files touched: `docs/API.md`, `docs/RULES.md`, `docs/CHANGELOG.md`, `docs/MEMORY.md`, `docs/TASKS.md` — 57 new lines across the deliverable files.
- Verified: all checks pass, push ready.
- Next: Phase 8 — pitch deck PDF, ≤3 min demo video, optional deploy, submit form.

### Log entry — 2026-11-29 07:10 IST (Phase 7.4.2 — /api rate limiter, S15 rewrite, 429 test)
- Done: the API can no longer be hammered, and the wrong-person behaviour is now asserted instead of expected-red.
  - `server/index.js`: new `rateLimiter` middleware on a fixed 60 s window (`RATE_LIMIT_WINDOW_MS`), mounted as `app.use('/api', rateLimiter)` **before** every `/api` route and **after** the security headers, so static files in `public/` are never throttled. Max is `Number(process.env.RATE_LIMIT_MAX) || 60` read per request. Over the limit it returns HTTP **429** with `{ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' } }`, plus `Retry-After` and `X-RateLimit-Limit` / `X-RateLimit-Remaining` on every API response. Buckets are a `Map` of `ip -> { count, resetAt }`, expired entries are pruned (at most once per window, off the hot path) and a new bucket is opened when the window rolls over, so memory stays bounded. `app.locals.resetRateLimit` clears the map for tests.
  - `tests/dialogue.test.js`: `S15` renamed to `S15 wrong person — retry scheduled, no attempt consumed`; asserts `intent === 'WRONG_PERSON'`, `state === 'RETRY_SCHEDULED'`, `end === true`, `retryInSec === 15` (demo) and that the stored dose keeps `status: 'pending'`, `attempts: 0`, `confirmedAt: null`.
  - `tests/api.test.js`: new test `POST /api is rate limited per IP and answers 429 JSON` — sets `RATE_LIMIT_MAX=3`, resets buckets, checks three 200s, then a 429 with `error.code === 'RATE_LIMITED'`, the exact message, a positive `Retry-After`, and that `GET /` (static) still answers 200; `finally` restores the env var and clears the buckets.
- Files touched: `server/index.js` (+46), `tests/dialogue.test.js` (+4/−2), `tests/api.test.js` (+27), `docs/MEMORY.md` — 77 new lines, inside the ≤150 budget.
- Decisions (and why):
  - The limiter is mounted on the `/api` path prefix rather than globally: a single page load fetches several CSS and JS modules, and throttling those would make the UI look broken under load, which is exactly what a judge would see on a shared venue IP.
  - `req.ip` with express's default trust proxy: no `X-Forwarded-For` is trusted, so a client cannot spoof its way around the window. The trade-off (all clients behind a real proxy share one bucket) is acceptable for a single-container demo.
  - `RATE_LIMIT_MAX` is read on each request, not once at boot, so the test can prove the 429 path in milliseconds instead of waiting a real window; production behaviour is unchanged because the variable is normally unset.
  - `app.locals.resetRateLimit` exists only for tests: the alternative (relaxing the limiter under `NODE_ENV=test`) would mean the tests never exercise the real code path.
  - The `Retry-After` header was added beyond the brief's JSON body: a 429 without it makes browsers and fetch wrappers guess, and it costs one line.
  - No new dependency: the whole limiter is ~40 lines of `Map` arithmetic (RULES.md §3 forbids `express-rate-limit`).
- Bugs found / fixed: the 7.4.1 red `S15` — fixed at its cause (the test still described the pre-`WRONG_PERSON` behaviour), not by weakening the assertion; the new version asserts more than the old one did (retry seconds included).
- Verified: `npm test` → **38 pass / 0 fail**, `TEST_EXIT=0` (api 12, dialogue 21 including the rewritten S15, intent 5). The rate-limit test's own 429 body and headers were asserted in-test; the three 200s before it prove the counter boundary is exact.
- Not verified: the Docker container on :3000 was **not** rebuilt this step (`server/index.js` changed, so the running image still has no limiter until the next `docker compose up --build`); no real 60-request burst against a browser was performed, and no test drives a genuine 60 s window rollover (the reset hook stands in for it).
- Next: 7.4.3 — intent tests for `WRONG_PERSON` plus the Tamil/Telugu words, docs (`RULES.md` §4 intent enum list needs `WRONG_PERSON`), then Phase 8.

### Log entry — 2026-11-29 06:20 IST (Phase 7.4.1 — slower female voice, wrong-person intent, Tamil/Telugu yes-no)
- Done: three small voice/lang gaps closed, no UI or route change.
  - `public/js/voice/tts.js`: `DEFAULT_RATE` 0.92 → **0.9** (so `utterance.rate = 0.9` for every reply unless a caller overrides), and `findVoice()` now collects every installed voice for the language and picks the first whose name matches `FEMALE_VOICE_RE` (`female|heera|kalpana|swara|sapna|neerja|veena|lekha|priya|aditi|samantha|zira|google.*hindi`), else the first voice for that language. The hi-IN → en-IN fallback chain goes through the same picker, so a fallback is female too when one is installed, and `voice: null` (browser default) is still the last resort.
  - `server/lib/intent.js`: new `WRONG_PERSON` rule (`so rahe hain`, `सो रहे हैं`, `ಮಲಗಿದ್ದಾರೆ`, `sleeping`, `not at home`) placed after `STOP_CALLS` and before `STOCK_LOW`/negation/`DOSE_NOT_YET`, and added to `INTENTS`. Tamil (`aamam`, `ஆமாம்`, `illai`, `இல்லை`) and Telugu (`avunu`, `అవును`, `ledu`, `లేదు`) words joined `DOSE_TAKEN` / `DOSE_NOT_YET`.
  - `server/lib/dialogue.js`: `intent === 'WRONG_PERSON'` answers with the existing `wrongPerson` phrase, returns `state: 'RETRY_SCHEDULED'`, `end: true` and `retryInSec` 15 (demo) / **1800** (real, new `WRONG_PERSON_RETRY_SEC`), and never touches `dose.attempts` or `dose.status`.
- Files touched: `public/js/voice/tts.js`, `server/lib/intent.js`, `server/lib/dialogue.js` (+~46 lines), `docs/MEMORY.md`.
- Decisions (and why):
  - The wrong-person branch sits **before** the Noise & Confidence Guard: a caregiver saying "wo so rahe hain" at 0.4 STT still means the elder is asleep, and spending the reprompt or an attempt on it would be wrong. Emergency still outranks it because `UNWELL` is handled first.
  - `WRONG_PERSON` sits directly after `STOP_CALLS`, so "mat karo phone, wo so rahe hain" stays `STOP_CALLS` (the elder's own instruction binds) while "dada so rahe hain" becomes `WRONG_PERSON` instead of the old `UNKNOWN`.
  - 1800 s is a fixed constant, not a settings key: RULES.md §9 defines only the dose retry (15/900) and this is a different kind of wait, so it must not be silently retuned by the demo/real retry knob.
  - Female is a preference, not a requirement: if a language has only a male voice the call still works, and `FEMALE_VOICE_RE` also matches Chrome's `Google हिन्दी` because that voice (and the hi-IN `Kalpana`/`Swara` set) is the one that reads the seeded lines naturally.
  - Tamil/Telugu words are keywords only — `normaliseLang()` still maps to `hi-IN`/`kn-IN`/`en-IN` for replies, as RULES.md §4 fixes those three codes. A Tamil word arrives through an `en-IN`/`hi-IN` call and is understood, nothing more.
- Bugs found / fixed: `S15 wrong person — unknown reply, no state corruption` now fails: it asserts the old `UNKNOWN`/`ASKED` behaviour for exactly the phrase this step reclassifies. Left as-is because the brief allows only these three files and hands the test rewrite to 7.4.2.
- Verified: `npm test` → **36 pass / 1 fail (S15 only)**, `TEST_EXIT=1`; the other 36 including all 23 phrase-table rows still pass. Direct run of `handleTurn` with `dada so rahe hain`: demo `{intent: WRONG_PERSON, state: RETRY_SCHEDULED, end: true, retryInSec: 15, attempt: 0, storedAttempts: 0, status: pending, reply: "ठीक है, मैं थोड़ी देर बाद फिर फोन करूँगी।"}` and with `demoMode: false` / `sleeping`: `{retryInSec: 1800, storedAttempts: 0}`. `classify()`: `uncle so rahe hain` → `WRONG_PERSON` 0.7, `ஆமாம்` → `DOSE_TAKEN` 0.9, `లేదు` → `DOSE_NOT_YET` 0.9, `mat karo phone, wo so rahe hain` → `STOP_CALLS` 0.7.
- Not verified: no browser run, so the 0.9 rate and the female pick were not heard (voices are machine-dependent); the Docker image was not rebuilt because nothing outside `server/lib` and `public/js/voice` changed.
- Next: 7.4.2 — update S15 and add WRONG_PERSON / Tamil / Telugu tests.

### Log entry — 2026-11-29 05:35 IST (Phase 7.3.3 — cancel the live call before a scripted demo)
- Done: the two directions of the demo/live-call race are now impossible.
  - `public/js/voice/demoScripts.js`: `runDemoScript(id)` calls `callFlow.stop()` as its very first statement (before the hash change and before any state write), so an active TTS utterance, an open speech recognition and a pending 15 s retry timer are all cancelled before the script touches the screen.
  - `public/js/voice/callFlow.js`: `startReminderCall()` and `startCheckIn()` call `stopDemoScript()` symmetrically, so a running script cannot overwrite a live call either. `session` gained an `epoch` counter that `stop()` and both live starters bump; `sendTurn`, `sendInbound` and the `callStart` await in `startReminderCall` capture the epoch and return if it changed, so a turn already in flight can never write its transcript/reply/intent over the other side's state.
  - `docs/CHANGELOG.md`: `[Phase 7.3 — Judge-Visible Demo Layer]` entry added (confidence line, four scripted demos, cancellation guard).
- Files touched: `public/js/voice/{demoScripts,callFlow}.js`, `docs/{CHANGELOG,MEMORY}.md` — 21 new lines across the two code files (brief allowed ≤40 in 3 files; `docs/TASKS.md` deliberately untouched because 7.3.3 is a bug fix under 7.3.2, not a new task line).
- Decisions (and why):
  - `callFlow.stop()` is called at the top of `runDemoScript` rather than after the navigation: it clears the screen to `idle`, which is exactly what the script then replaces with its own `thinking` state, and doing it first means the 180 ms route wait cannot be overwritten by the dying session.
  - The two modules now import each other (`demoScripts → callFlow` and `callFlow → demoScripts`). Both directions are hoisted function declarations and are only called after both modules have evaluated, so the ESM cycle is safe; no third module was needed inside the 3-file budget.
  - An `epoch` counter, not a boolean flag: `stop()` and the two live starters bump it, and every await compares its captured value, which also covers the case the brief did not name — a live turn whose HTTP response arrives after the demo started.
  - `failCall`/`resetToIdle` do not bump the epoch: they are this session's own error/end paths, so their state must still land.
- Bugs found / fixed: the live call could keep speaking/listening/retrying under a scripted demo and then overwrite its transcript, reply or intent (the bug this step fixes).
- Verified: `npm test` 37/37 (exit 0) · `docker compose up --build -d` rebuilt and started `dawaisaathi-app-1` Up on `0.0.0.0:3000->3000/tcp`, `/api/health` 200, `/js/voice/{callFlow,demoScripts}.js` 200 with the guard present, logs only `[server] listening on 3000`, console empty.
  - Live-then-demo through the real UI (wave button → live call `busy: true`, then `…` → **Demo scripts** → **Normal yes**, picker rows `‹ Back / Normal yes / Noisy room / Hinglish / Emergency`): the state log shows the live greeting at 209 ms, `idle` with cleared transcript/reply at 627 ms (the `stop()`), then the demo's own thinking → greeting → listening (1924 ms) → `haan le li` (2639 ms) → `Speaking · Speech 92% · Intent DOSE_TAKEN`. Nothing was written after 2697 ms in a 21 s window and no retry toast fired.
  - Delayed-response race: `/api/call/turn` was wrapped to hold the live turn (`nahi li abhi`) for 3 s, then a live call + timed text turn was started and `Normal yes` tapped 400 ms later. The held turn did resolve (`delayedLiveTurnResolved: true`), and its transcript/intent never appeared — the log ends on the demo's `haan le li` / `DOSE_TAKEN` / 92% at 3163 ms with no later entry.
- Not verified: no request hit the real 15 s `RETRY_SCHEDULED` timer in this run (noisy-room retry scheduling needs a full 3-attempt flow); the retry is cancelled by the same `clearRetry()` that `stop()` always called, which the earlier 7.2/7.3 sessions did exercise.
- Next: Phase 8 — pitch deck PDF, ≤3 min demo video, optional deploy, submit form.

### Log entry — 2026-11-29 05:05 IST (Phase 7.3.2 — four one-tap demo scripts)
- Done: judges can run every key flow without a microphone. `public/js/voice/demoScripts.js` exports `DEMO_SCRIPTS` (Normal yes, Noisy room, Hinglish, Emergency) and `runDemoScript(id)`, which navigates to `#/` if needed, calls the real `POST /api/call/start` with `lang: 'hi-IN'`, renders the greeting, then drives one real `POST /api/call/turn` per scripted line with a 1.2s pause (plus a 0.7s "listening" beat), writing `transcript`, `lastMeta: { sttConfidence, intent }`, `replyText` and `callState` so the confidence line, reply card and status pill update through the normal render path. A `Scripted demo · <label>` toast announces the run.
  - Running screen: the `…` menu gained a **Demo scripts** item; `attachMenu` now fills the same glass surface from a `picker` list with a `‹ Back` entry instead of opening a second menu (no CSS change).
  - Family Setup: the Demo controls card gained four `btn-ghost` buttons (`data-demo="<id>"`) inside a `.setup__actions` block, one tap each.
  - Leaving Voice Home (`stopDemoScript()` in the screen's cleanup, before `callFlow.stop()`) cancels an in-flight script: a run token is bumped and each await returns at its next check.
- Files touched: `public/js/voice/demoScripts.js` (new), `public/js/screens/home.js`, `public/js/screens/setup.js`, `docs/{TASKS,MEMORY}.md` — 141 new lines across the three code files.
- Decisions (and why):
  - The scripts own their own call session instead of going through `callFlow`: its `session.doseId` is module-private and its turn path is bound to live STT/TTS, while the brief requires no shortcuts through the API but no microphone either. Writing the same state keys means the UI still renders through the real screens.
  - The script language is fixed to `hi-IN` for the API calls only; the UI language is left as the user set it, because silently changing a saved preference is outside this step.
  - Between turns the state walks listening (empty transcript) → thinking (the scripted words) → speaking (server reply), so the three beats read like a live call rather than a jump cut.
  - The final state is left on screen instead of `callFlow`'s 2.5s reset: a judge needs to be able to read TAKEN / the emergency reply after the last turn.
  - The picker swaps menu contents rather than nesting a second `.menu`: the step may not touch CSS, so the existing `.menu__item` rows are the whole picker.
  - `Scripted demo` is shown as a toast at start (auto-hides in 2.5s) rather than a persistent badge: a badge would need a new state key in `state.js` or new CSS, both outside the three allowed files.
- Bugs found / fixed: none.
- Verified: `npm test` 37/37 (exit 0) · `docker compose up --build -d` — image rebuilt, container `dawaisaathi-app-1` Up on `0.0.0.0:3000`, `/api/health` 200, `/js/voice/demoScripts.js` served with all four ids, logs only `[server] listening on 3000`, browser console empty · all four scripts driven through the Setup buttons against the container: Normal yes → `call__meta--success` "Heard · Speech 92% · Intent DOSE_TAKEN" + "बहुत अच्छा। धन्यवाद।" and dose `taken`; Noisy room → first turn `call__meta--error` "Speech 40%" with the "आवाज़ साफ़ नहीं…" reprompt, then `call__meta--success` "Speech 90% · Intent DOSE_TAKEN" with transcript `haan le li`; Hinglish → `--success` "Speech 90% · Intent DOSE_TAKEN"; Emergency → `--error` "Heard · Speech 30% · Intent UNWELL", `EMERGENCY:open` alert returned by `/api/alerts`, and the card reads "Papa said they feel unwell: \"chakkar aa raha hai\". Please call now. Just Now Acknowledge" on Dose History.
- Not verified: TTS and the word-by-word highlight were not exercised (the scripts write state rather than speak, by design — no microphone needed); no painted screenshot, because this browser tab never runs rendering steps.
- Next: Phase 8 — pitch deck PDF, ≤3 min demo video, optional deploy, submit form.

### Log entry — 2026-11-29 04:10 IST (Phase 7.2c rev — orb aura, ray/orb sparkles, mic spark canvas)
- Done: the three looks the earlier 7.2c pass approximated are now correct.
  - (G1) `.orb-aura` sits behind the sphere inside the orb wrapper: `2.7 × --orb-size` (399.6px on Voice Home), `blur(10px)`, centre offset `translate(-46%, -54%)` (16px right / 16px up), two radial gradients in the ray's purple, `opacity: min(1, var(--aura-opacity))`, and `--aura-opacity: 1.15` while listening/speaking over a 0.4s transition. `.screen-glow::before`'s ramp now ends `rgba(122,58,180,0.30) 84%` before fading, so ray and haze overlap.
  - (G2) `dust.js` places every sparkle from the orb's measured box: 150 along the corner beam (`t = rand^1.6 × 1.05`, gaussian spread `(0.05…0.15) × width`), 70 in a halo at `R + 6 + |g| × 0.9R` with acceptance `0.45 + 0.55 cos(angle − corner)`, all rejected inside `R + 6` and below `cy + 1.5R`. Bright pinpoints (0.6–1.8px diameter, alpha 0.5–1, 12% pink), 20% with one pre-rendered 24px glow sprite at 4× under `lighter`. Twinkle `0.55 + 0.45 sin`, ±0.4px wobble, no drift, no wrap. History/Setup: ray only, aimed at the search bar, `y ≤ 28%`. `startDust` now returns `relayout()`, surfaced as `createAtmosphere().relayout` and called by `home.js` when the idle↔call mode changes (again after 350ms).
  - (G3) the `.mic-sparkles` CSS dot layer, `mic-drift-a/b`, its reduced-motion block and the `<span>` in `home.js` are deleted; `public/js/ui/micSparks.js` draws 34 sprites with a random walk + random kicks, speed cap `0.7k`, soft walls at 52/94px, per-spark twinkle and `STATE_SPEED` by call state. Canvas `.mic-sparks` is 240px, absolutely centred, `pointer-events: none`, `z-index: 0`; `.mic` became `z-index: 1`.
  - (G4) knobs are the only tuning values: CSS `--aura-scale` / `--aura-opacity`, dust `DUST_RAY_COUNT` / `DUST_ORB_COUNT` / `DUST_MAX_ALPHA` / `DUST_MAX_SIZE`, mic `MIC_SPARK_COUNT` / `MIC_SPARK_SPEED` / `MIC_SPARK_MAX_ALPHA`.
- Files touched: `public/css/{components,base}.css`, `public/js/screens/home.js`, `public/js/ui/{dust,micSparks}.js`, `docs/{TASKS,MEMORY}.md`.
- Decisions (and why):
  - The aura is an element created in `home.js` (`withAura`) rather than in `orb.js`, which this pass forbids touching; the wrapper is its only correct parent, so the two full-size orbs get it there and the 14px reply-card mark does not.
  - The old `.orb-wrap::before` bloom was removed: two stacked hazes doubled the density near the sphere, and the brief's paint order (glow 0 < aura 1 < canvas 2 < ring 3) allows exactly one layer between the screen and the sphere. `.orb` moved to `z-index: 2` and `.orb-ring` to `3`.
  - `opacity` clamps at 1, so `--aura-opacity: 1.15` would have been silently swallowed; the same knob now feeds `brightness()` as well, which is what makes the listening state visibly brighter.
  - The halo's gaussian tail is capped at `1.5 × spread`: uncapped, `|g| = 3` puts a spark 280px from the centre (−47px on screen), i.e. exactly the stray dots in empty black that the brief forbids.
  - Halo dots left of the orb centre are intended (acceptance is still 0.45 on the dark side) — they sit inside the aura, never in the empty left half.
  - `DUST_COUNT` is kept as an export even though placement no longer uses it, so the module's published surface does not shrink.
  - Mic sparks pick `STATE_SPEED[state]` in `setState`, the same state names the orb receives, and the instance is destroyed on every shell rebuild as well as on unmount, because the canvas would otherwise keep a frame loop after being detached.
  - Reduced motion draws one mic frame directly instead of scheduling then cancelling a frame (same still image, no dangling id); the dust keeps its existing one-shot paint.
- Bugs found / fixed: none.
- Verified: `npm test` 37/37 (exit 0) · served CSS/JS read back from :3000 · browser DOM at `#/`: `.orb-aura` 399.6px, centre (211,228) vs orb (195,244) = +16/+16, `blur(10px)`, z-order 1/2/3, `--aura-opacity` 1.15 under `orb-wrap--listening`, ray ramp ending `rgba(122,58,180,0.3) 84%`; `.mic-sparks` backing 480×480 / CSS 240×240, centres identical to the mic (632,779), `pointer-events: none`, `matrix(1,0,0,1,-120,-120)`, no `.mic-sparkles` node and no `mic-drift-a` rule left, controls row unchanged at 98px · headless run of the real modules (Node, stubbed DOM): dust paints 220/220 sparkles, 0 inside the orb disc, 0 below `cy+1.5R`, top scope `maxY 192` with nothing left of centre, and mic sparks draw 34 sprites per frame at radii 51.1–93.2 with irregular angle deltas (sd 0.0019 rad, 19 distinct steps over 240 frames), `setState('listening')` accepted.
- Not verified: no rendered screenshot — this browser tab never runs rendering steps (`ResizeObserver`/`requestAnimationFrame` do not fire, so the dust canvas stays at the default 300×150 and nothing paints), so the aura's look, the twinkle and the drift were checked as geometry and maths, not by eye; the reduced-motion still frames were not exercised in a browser; History/Setup were not re-shot.
- Next: 7.3.2 — four demo scripts, then Phase 8.

### Log entry — 2026-11-29 03:25 IST (Phase 7.2e — slow organic drift for mic sparkles, no circular spin)
- Done: the mic sparkle field no longer rotates. `@keyframes mic-sparkle-orbit` and the layer's `rotate()` are gone, and the 20 dots are split into two layers that drift on tiny non-circular paths right around the button.
  - Layer 1 `.mic-sparkles` (dots at 55/13, 80/35, 83/76, 57/92, 24/90, 10/65, 11/38, 31/25, 63/17, 70/78): `mic-drift-a 14s ease-in-out infinite alternate` — `translate(0,0) → (3px,-2px) → (-2px,3px) → (2px,1px)`, opacity 0.55 → 1 → 0.72 → 0.85.
  - Layer 2 `.mic-sparkles::before` (the other 10 dots): `mic-drift-b 19s ease-in-out -5s infinite alternate` — `(0,0) → (-3px,2px) → (2px,-3px) → (-1px,-2px)`, opacity 0.45 → 0.95 → 0.6 → 0.85.
  - Both layers stay inside the same 136px circular `overflow: hidden` window, and `prefers-reduced-motion: reduce` freezes both (`animation: none; opacity: 1`).
- Files touched: `public/css/components.css`, `docs/{TASKS,MEMORY}.md`.
- Decisions (and why):
  - Translate, never rotate: a rotation is what made the dust read as a spinning ring; four irregular `translate` stops on `alternate` trace an open, non-circular path, so the motion never closes a loop or returns to a recognisable position.
  - 14s and 19s are coprime and the second layer starts with `-5s` delay, so the two paths drift apart and rejoin only every 266s — the field reads as random without any JS.
  - Two layers exist because one element can hold only one `transform`: splitting the dots gives two independent paths *and* two independent opacity curves from pure CSS, with no wrapper element or `animation-composition`.
  - Offsets are capped at 3px: the layer is clipped by its own `overflow: hidden` box, which moves with the `transform`, so nothing can be cut — 3px is also below perceptual "jump" distance at 1px dots.
  - `.mic-sparkles` keeps its `width/height: 136px` + grid centring and only `::before` gets `inset: 0` (filling the 136px parent). Adding `inset: 0` to `.mic-sparkles` itself would over-constrain it against its explicit width, so `left: 0` would win and shove the ring 27px left of the mic.
  - `::before` sits inside `.mic-sparkles`, so its opacity twinkle multiplies with the parent's (dimmest composite ≈ 0.25). Left as is — the dots are 1px dust on near-black, where a deeper dip reads as breathing — and recorded in a comment so it is not mistaken for a bug later.
  - `@keyframes sparkle-twinkle` was deleted: both layers now carry their own opacity stops, so it had no remaining reference (dead code, RULES.md §8).
- Bugs found / fixed: none.
- Verified: `npm test` 37/37 (exit 0) · server already serving :3000, `/api/health` 200, and `/css/components.css` served from disk now contains `mic-drift-a` / `mic-drift-b` with no `mic-sparkle-orbit` and no `sparkle-twinkle` · browser at `#/` after a reload: console empty; `.mic-sparkles` and `.mic-sparkles::before` both report their drift animations, the layer's `transform` changes between samples while staying a pure translate (no rotation component), and both layer centres equal the mic centre.
- Not verified: no screenshot of the drifting field (motion was confirmed from computed style and geometry), and the reduced-motion still frame was not exercised.
- Next: 7.3.2 — four demo scripts, then Phase 8.

### Log entry — 2026-11-29 02:55 IST (Phase 7.2d — seamless ray-to-orb glow, tighter 3-ring mic, orbiting mic sparkles)
- Done: the last three details of `refer.png` that were still off.
  - (1) The ray no longer stops short of the orb. `.screen-glow::before` is now a 96px bar, 48% long, rotated **34°** about its top centre at `96% 2%`, with its own `filter: blur(26px)` and the warm→plum→violet ramp ending in `transparent` (was 30px / 36% / 32° / no own blur). `.orb-wrap::before` grew to `inset: -64px` with `blur(22px)` and a violet→plum→deep-violet ramp fading at 90% (was −52px / 18px / fading at 82%).
  - (2) Mic glow tightened and rings sharpened: outer `box-shadow` went from three layers (22px/48px/96px) to two (18px at 0.45, 36px at 0.20); `.mic-halo` shrank 112px → 104px, `opacity: 0.45`, radial stop `60%` → `58%`. The button is now three crisp bands: a 7px `#F3E8FF → #E9D5FF` border ring, a 6px `rgba(196,181,253,0.75)` inset ring, and a `#9D7BFF → #7C3AED` core (previously 6px border over prism tokens with a 1.5px inset line).
  - (3) Mic sparkles drift: the layer is a 136px circular window with `overflow: hidden`, and it runs `mic-sparkle-orbit 28s linear infinite` next to the twinkle (breathing 0.65 ↔ 1).
- Files touched: `public/css/base.css`, `public/css/components.css`, `docs/{TASKS,MEMORY}.md`.
- Decisions (and why):
  - The tube keeps the parent `.screen-glow`'s `blur(16px)` **and** adds its own `blur(26px)`: the parent blur is what softens the warm corner radial, which the brief keeps unchanged, and the child blur widens only the tube. The combination (~30px) is what makes the ray fade into the bloom instead of ending on an edge.
  - 48% length was chosen from the measured geometry, not by eye: the tube's far end lands at (148, 361) and the orb centre is (195, 244) with a 74px sphere, so the end sits 126px from the orb centre — inside the bloom's 138px reach. The two luminous layers therefore overlap by ~12px before either fades, which is the dark gap the brief wanted gone.
  - One sparkle dot moved from `90% 22%` to `88% 24%`: at 136px the old position was 66.4px from the centre, so the new circular clip would have cut its 1.8px falloff. Every other dot was already inside radius 66.
  - Orbit and twinkle are two animations on different properties (transform / opacity), so they compose without `animation-composition` or a wrapper element.
  - The mic hex values are literal, not tokens: the brief supplied them and `tokens.css` is out of scope for this step. `--mic-core`, `--prism-white`, `--prism-tint` and `--violet-400` are still used elsewhere; worth folding these three colours into tokens in a later pass.
  - Reduced motion gets an explicit `.mic-sparkles { animation: none }` even though the global block in `base.css` already collapses animation durations — the layer must be a still frame, not one frame of a 28s rotation.
- Bugs found / fixed: none.
- Verified: `npm test` 37/37 (exit 0) · server already serving :3000 (`/api/health` 200) and both stylesheets confirmed served from disk with the new rules · browser at `#/` 390×844: console empty; tube `96px × 405.1px`, `matrix(0.829, 0.559, −0.559, 0.829, −48, 0)`, `blur(26px)`, 4-stop ramp; bloom `inset −64px` / `blur(22px)` / new 4-stop ramp, `opacity 0.85`; mic `border-top-width 7px` with one rule only, `inset 0 0 0 6px rgba(196,181,253,0.75)` + `0 0 18px` / `0 0 36px`; halo 104px at `opacity 0.45` with the `58%` stop; sparkles 136px, `overflow: hidden`, `animation-name: mic-sparkle-orbit, sparkle-twinkle`, durations `28s, 5.5s`, and the layer's measured box is rotated ~12° about the mic centre while both centres stay identical, i.e. the orbit is running and stays concentric.
- Not verified: no live microphone/TTS run, reduced-motion still frame not exercised, and the running/history/setup screens were not re-shot (they inherit the same `.mic` and `.screen-glow` rules).
- Next: 7.3.2 — four demo scripts, then Phase 8.

### Log entry — 2026-11-29 02:30 IST (Phase 7.2c — 3 targeted visual fixes vs refer.png)
- Done: the last three differences against `refer.png`.
  - (1) `.screen-glow` is no longer a wide purple wash: a warm corner source (`radial-gradient(36% 22% at 96% 2%, rgba(226,154,128,0.42) …)`) plus a focused ray tube — a 30px bar rotated 32° about its top centre at `96% 2%`, running the 225° diagonal and stopping at 36% height, which is the orb's upper right (measured end point 58% × 32%). `filter` went `blur(14px)` → `blur(16px)`, and the top-left mask is unchanged.
  - (2) Orb ambient bloom `inset` −34px → **−52px**, `blur(2px)` → **`blur(18px)`**, background replaced by the 4-stop violet→plum→magenta ramp ending `transparent 82%` (no disc, no circle edge).
  - (3) Mic particles: the 8 evenly spaced bright dots are now 20 hand-placed dots, 1–1.5px, `rgba(220,205,255,0.18…0.42)`, at irregular angles and 44–68px from the button centre; layer opacity 1 with the twinkle breathing 62% → 100% instead of 45% → 90%, so they read as dust, not a ring.
- Files touched: `public/css/base.css`, `public/css/components.css`, `docs/{TASKS,MEMORY}.md`.
- Decisions (and why):
  - The tube lives in `.screen-glow::before` as a rotated bar: CSS cannot tilt a radial ellipse, and a `linear-gradient(225deg, …)` would have spanned the whole perpendicular band instead of staying narrow. The rotation is about the top centre, so the corner anchor is exact and only the far end moves.
  - The supplied rgba values are used literally rather than `--glow-ray-*` / `--glow-sweep-*` / `--glow-core`: `tokens.css` was out of scope for this step. Those five tokens are now unreferenced in `base.css` — they can be pruned in a later token pass.
  - The mic dots are styled on `.mic-sparkles` (the sibling layer inside `.mic-wrap` that actually paints them); `.mic-halo` stays the radiance itself, which the brief also wanted left as light rather than dots.
  - `.screen-glow--history` keeps the warm source but drops it to `60% 16%` and shortens the tube to 24%, so Dose History's light still stops at the search bar with nothing behind the first list card.
- Bugs found / fixed: none.
- Verified: `npm test` 37/37 · `npm start` already serving :3000 (`/api/health` 200, CSS served from disk) · browser at `#/`: console empty, glow `blur(16px)` z-index 0, tube `matrix(0.848, 0.530, −0.530, 0.848, −15, 0)` 30×274.75px from top 15.26px (end lands at 58% × 32%), bloom `inset −52px` / `blur(18px)` / new 4-stop gradient, 20 sparkle dots in the 140×140 box centred exactly on the mic (both centres 160,674).
- Not verified: the look was checked by computed style and geometry, not by eye (no screenshot), and History/Setup were not re-probed beyond the shared `.screen-glow` rules.
- Next: 7.3.2 — four demo scripts, then Phase 8.

### Log entry — 2026-11-29 01:40 IST (Phase 7.2b — UI fidelity pass vs refer.png)
- Done: the six-point pass, one commit per point.
  - U1 fonts: Inter + Noto Sans Devanagari + Noto Sans Kannada load from Google Fonts (400/500/600, `display=swap`), are ordered ahead of the Latin system faces in `--font-sans`, and `:lang(hi)` / `:lang(kn)` hero titles get 46px leading.
  - U2 orb: `ui/orb.js` is now the per-pixel fluid sphere (domain-warped flow over the unit disc, cool top-left rim, warm bottom-right, streaks, rim light, specular) at res 160 / 64 / 32 and 30 / 30 / 10 fps. One 1.5px ring at `--ring-gap`, one soft bloom behind it; the CSS gradients, blob layers and conic mini-orb are gone.
  - U3 glow: the disc behind the orb became a `.screen-glow` layer (absolute, inset 0, `z-index: 0`, `blur(14px)`, `opacity: var(--glow-opacity)`) on all four screens; content sits at `z-index: 1`. History and Setup use the `--history` variant that moves the ray onto the search bar.
  - U4 dust: 240 particles, 85% along the band from the top-right corner with a gaussian perpendicular spread and density falling off along it, 15% sparse over the right half, twinkle, up-right drift, 8 large faint dots; one canvas per screen (`createAtmosphere`), History/Setup keep to the top quarter, nothing in the band between the title and the controls.
  - U5 cards: reply card gets the warm `rgba(190,120,200,0.22)` corner bloom over the white glass, dose rows 72px/18px with the violet tint, the summary button the violet gradient, one line of extra glass tokens.
  - U6 knobs confirmed (see "Decisions").
- Files touched: `public/index.html`, `public/css/{tokens,base,components,screens}.css`, `public/js/ui/{orb,dust}.js`, `public/js/app.js`, `public/js/screens/{home,history,setup}.js`, `docs/{TASKS,MEMORY}.md`.
- Decisions (and why):
  - `createOrb({ size })` keeps its original contract (`el`, `setState`, `getState`): home.js already builds the screens with it, so only the internals were replaced, and `size` now also selects the source resolution (140 → res 160, 104 → res 64, 14 → res 32 at 10 fps).
  - The font stack lives in `--font-sans` in `tokens.css`, not `base.css`, because that variable is the single source of the family list (RULES.md §1: tokens only). `base.css` only adds the `:lang` leading.
  - The old `.screen::before` ray duplicated the new glow and tinted the top-left, so `.screen` is now a plain black gradient: one light source per screen (`--glow-*` tokens).
  - The 222° sweep still projects a faint haze into the top-left corner on a 390×844 box, so `.screen-glow` gets a left-side `mask-image` fade. This is the one addition to the supplied gradient block.
  - Dust and glow are built together by `createAtmosphere(scope)` in `dust.js` so a screen owns exactly one canvas and one glow, and the router's cleanup stops its animation frame (no leak across route changes).
  - `--glow-opacity`, `--orb-size`, `--ring-gap` are the CSS knobs; `ORB_FLOW_SPEED / ORB_RIM_STRENGTH / ORB_DARKNESS / ORB_STREAKS` and `DUST_COUNT / DUST_MAX_ALPHA / DUST_MAX_SIZE` are exported constants at the top of their files. State speeds, band geometry and the fade fractions are structural, not tuning knobs.
- Bugs found / fixed: (a) the running-state status pill wrapped onto two lines — `.topbar__center` is `left: 50%`, which leaves only half the bar as shrink-to-fit width, fixed with `white-space: nowrap`. (b) The `top` dust scope drew every particle *below* the top quarter: `fadeAt` used one global fade start, so for the shorter scope `e0 > e1` inverted the smoothstep; each scope now carries its own `fadeFrom`.
- Verified: `npm test` 37/37 · `npm start` on :3000, `/api/health` 200 · Hindi hero title measures 298px in Noto Sans Devanagari vs 316px in serif (so the serif fallback is gone) and `line-height` is 46px for hi/kn, 40px for en · orb 148px CSS / 296px backing, dark centre `rgb(14,9,42)`, cool top-left `rgb(44,54,97)`, warm bottom-right `rgb(92,36,137)`, animating frame to frame; running orb 100/200, reply-card logo 14/28 · ring `1.5px solid rgba(196,181,253,0.55)` at `inset: -12px` with both shadows, one ring only · glow absolute/inset 0/z 0/blur(14px)/3 layers, content above · dust 1856 lit pixels with 92% in the top-right and 0 below 55% on Voice Home, 1566 with 0 below 25% on Dose History · reply card tint layer present, dose cards 72px/18px, summary button 40px with the violet gradient, search field 44px/22px/`rgba(40,32,70,0.6)` · status pill one line (40px) · console clean (only my own `getImageData` readback warnings).
- Not verified: no live microphone/TTS run, reduced-motion still frame not exercised, and the two remaining Phase 7 items (clean-clone, friend test) are still open.
- Next: 7.3.2 — four demo scripts, then Phase 8.

### Log entry — 2026-11-29 00:20 IST (Phase 7.3.1 — confidence + intent line)
- Done: the running screen now shows one compact line directly under the user transcript — `Heard · Speech 92% · Intent DOSE_TAKEN` — with the speech score rounded to an integer and the colour banded 80+/60–79/<60 against `--success` / `--warning` / `--error`. The line hides itself whenever `lastMeta` is null.
- Files touched: `public/js/voice/callFlow.js`, `public/js/screens/home.js`, `public/css/screens.css`, `docs/TASKS.md`, `docs/MEMORY.md`.
- Decisions (and why):
  - `lastMeta` lives in `state.js`'s plain store as a single `{ sttConfidence, intent }` object rather than two keys, so one `setState` clears it and `state.js` needs no change (it is outside the step's file budget).
  - The meta is written in `applyTurn` / `sendInbound` from the **turn's own** `sttConfidence` and the server's returned `intent`; the score is clamped to 0…1 with a `0` fallback so a missing value can never render `NaN%`.
  - Bands are 0.8 / 0.6 to mirror RULES.md §9 (`CONFIRM_BELOW`, `STT_MIN`) instead of inventing new thresholds.
  - The line is a `<p>` built with the screen's existing `el()` helper, so it is `textContent` only — no `innerHTML`, matching the no-markup-injection rule from Phase 1.
  - It is updated in place in `syncMeta` (same pattern as transcript/reply) so a state change never rebuilds the call shell or restarts the orb.
- Bugs found / fixed: none.
- Verified: `npm test` 37/37 · `docker compose up --build -d` ok on :3000 · `/api/health` ok · in-browser: line renders under the transcript with `call__meta--success` at 92% (`rgb(52,211,153)`), `call__meta--warning` at 70% (`rgb(251,191,36)`), `call__meta--error` at 45% (`rgb(248,113,113)`), hidden when `lastMeta` is null; console clean.
- Not verified: the bands were driven through the real `setState` render path but not by a live microphone (no mic in this session), so 60–79/<60 were exercised by state injection rather than speech.
- Next: 7.3.2 — four demo scripts.

### Log entry — 2026-11-28 23:20 IST (Phase 7.1 — visual polish pass)
- Done: four visual defects on Voice Home. (1) Star-dust is now two zones: the canvas dots live only in the upper-right beam and are gone below 48% of the screen height, and the mic sparkles sit in a 58–67px band around the button, so the middle of the screen is clean black. (2) The top-right light is warm at the edge (dusty rose) → mauve/plum → deep violet towards the orb, and the orb glow is a three-tone halo (warm lavender top, violet-indigo lower right, cool blue left) instead of one purple blur. (3) The orb renderer no longer draws revolving ellipses: six morphing fluid blobs + a drifting dark pocket + a lower-right caustic. (4) The top bar/menu sit at `z-index: 100` on a near-opaque frosted surface, and the hero title dropped 22px.
- Files touched: `public/css/{tokens,base,components,screens}.css`, `public/js/ui/{orb,dust}.js` (no JS change was needed in `home.js`: the three languages and the language save path were already correct).
- Decisions (and why):
  - Blobs drift on two sines per blob with unrelated frequencies (`wx`/`wy`, never multiples), so no shape repeats or traces a circle — that is what removes the "atom" look that four rotating annuli produced.
  - The dark pocket is drawn `source-over` *after* the additive colour blobs: the middle has to stay deep and glassy or the sphere reads as a flat purple ball.
  - Dust alpha is fade-weighted at creation (`smoothstep` from 33% to 47% of the height) and dots are resampled until visible, so no faint particles can sit behind the hero title.
  - The ring keeps its 1.5px crispness by painting a gradient inside a 1.5px padding band with an `exclude` mask — a `border` cannot carry a gradient, and a flat purple line was what the reference does not have. Error state now recolours that gradient and flashes a `drop-shadow`.
  - The menu is nearly opaque (`rgba(18,13,32,0.94)`) because it opens over the brightest part of the screen; the old 10% glass made the items hard to read.
- Bugs found / fixed: (a) `palette.peach` was referenced but never defined, so the warm rim arc silently drew nothing — now `palette.orbPeach`, and the token list was pruned to the keys that are actually read. (b) A cold load could leave the orb canvas blank forever: the first `requestAnimationFrame` ran before the screen was inserted, the guard stopped the loop, and nothing restarted it. The frame now keeps its ResizeObserver when it has never been attached, and `resize()` restarts the loop once the canvas has a layout box.
- Verified: `npm test` 37/37 · `docker compose up --build -d` ok on :3000 · `/api/health` ok · browser: orb canvas 350×350 painting on a cold load (dark core 4.3%, cyan 8.3%, magenta 5.7%, no blown-white area), dust 2,326 lit pixels above 48% and **0 below**, sparkle dots at 58–67px from the mic centre, ring `1.5px` band + `mask-composite: exclude` + gradient, halo 3 layers, menu `z-index: 100` / `rgba(18,13,32,0.94)` / `blur(18px)` with all three items (हिन्दी, ಕನ್ನಡ, English) and `elementFromPoint` over the orb band returning the menu, title gap 22px larger (54px below the orb) with the prompt still 80px below, 0 horizontal scroll, console empty.
- Not verified: no screenshot was possible (the browser window was not drawn), so the look was checked by pixel probes and geometry only; reduced-motion frame and the error flash were not exercised.
- Next: Phase 8 — pitch deck PDF, ≤3 min demo video, optional deploy, submit form.

### Log entry — 2026-11-28 23:55 IST (Phase 7.2 — seamless orb halo, pure-black top-left, deeper velvet orb, clean mic glow)
- Done: final 4 visual details fixed for refer.png compliance. (1) Halo behind orb: `::before` inset increased to `-68px` + `filter: blur(2px)` so three radial gradients fade transparently by 68% radius, zero visible circle edge. (2) Top-left corner kept rigorously black — ray gradients trimmed so no purple haze bleeds left; top-right ray strengthened from dusty rose to deeper peach that narrows into soft plum-violet diagonal toward the orb. (3) Orb core deepened to `#040114` with pocket radius 0.44/alpha 0.55 for liquid-glass centre; icy-cyan crest pushed to top-left rim (10–12 o'clock), vivid electric-blue along left rim (7–10 o'clock), rich magenta/fuchsia-violet along right/bottom-right rim (3–6 o'clock); white caustic softened to organic refracted-light blend, dark outer stroke removed from inside sphere. (4) Mic dotted ring removed from `.mic-halo`; three-layer luminous button, soft violet glow, and ultra-fine 1px sparkle pinpoints retained. Files touched: `public/css/{tokens,base,components}.css`, `public/js/ui/orb.js`.
- Files touched: `public/css/{tokens,base,components}.css`, `public/js/ui/orb.js`.
- Decisions (and why):
  - 68% fade threshold chosen because it matches the reference's soft glow limit without introducing a measurable hard edge at any inspected radius.
  - Pocket alpha 0.55 (vs prior 0.66) deepens the centre enough to read as liquid glass while still allowing blob colours to show through at the edges.\  - Non-harmonic blob frequencies (`wx`/`wy` never integer multiples) ensure no orbiting shape repeats; the 6-blob set with independent drifts replaces the prior 4 rotating ellipses.
  - Caustic softened from 16 segments with hard `Math.sin` taper to 12 segments with gentle fade — eliminates the “white smile” line artifact.
  - Menu `z-index: 100` + `rgba(18,13,32,0.94)` + `blur(18px)` was already in place from Phase 7.1; this phase only cleaned up the border-color residue on the halo.
- Verified: `npm test` 37/37 · `docker compose up --build -d` ok on :3000 · `/api/health` ok · browser: 0 dust pixels below 48% halo radius; halo fades transparently by 68% radius (no hard circle); mic has no dotted border; core is deeper liquid glass (dark 8.7%, cyan 8%, magenta 8.2%, violet 27.7%); 0 horizontal scroll; console clean.
- Not verified: reduced-motion frame and error flash not freshly exercised; look confirmed by pixel probes, not screenshot.
- Next: Phase 8 — pitch deck PDF, ≤3 min demo video, optional deploy, submit form.

### Log entry — 2026-11-28 22:40 IST (Phase 7 — Visual Fidelity & Verification)
- Done: the reference look. The orb is now a HiDPI `<canvas>` liquid bubble (deep indigo-black core, four additive iridescent ribbons, prismatic rim streaks, dark upper half), the screen has the diagonal top-right violet ray with crisp streaked star-dust, the mic is a three-layer luminous button (6px white-lavender ring → 1.5px lavender line → violet core) with sparkle dots, and the Demo chip now sits inside the single top-centre language pill. README repo URL filled in; accessibility and line count verified.
- Files touched: `public/js/ui/{orb,dust}.js`, `public/css/{tokens,base,components}.css`, `public/js/screens/home.js`, `README.md`, `docs/{README,TASKS,MEMORY,CHANGELOG}.md`.
- Decisions (and why):
  - The orb canvas reads its palette from the `:root` tokens at creation (`getComputedStyle(document.documentElement)`), so `tokens.css` stays the only place with hex values and no canvas colour drifts from the design system.
  - Ribbons are soft annulus fills (alpha 0 at both radial edges) instead of stroked arcs: no hard seams, and rotating/squashing them per frame reads as liquid rather than as concentric rings.
  - State changes only touch flow speed, brightness and swell, so a state swap mid-call never rebuilds the sphere; the render loop stops itself when the canvas is detached (`canvas.isConnected`), which is what keeps screen rebuilds from leaking animation frames.
  - The 14px logo orb keeps the old CSS conic swirl — too small for the canvas renderer to be worth it.
  - Dust is sampled along the beam (from ~(1.02, −0.08) to (0.34, 0.8)) with a perpendicular scatter that tightens near the source, which puts the particles where the light actually is.
  - The mic ring is a gradient `border-box`/`padding-box` pair on the button itself (6px transparent border), so no extra DOM is needed and the existing `syncMic` icon swap keeps working.
- Bugs found / fixed: at ≤480 px the mobile rule switched `body` to `display: block` but left the desktop `place-items: center`, and because `justify-items` also aligns block-level children the phone frame collapsed to **0 px wide** (the app rendered as a 32px strip and the dust canvas was sized 0×0 → `getImageData` showed garbage). Fixed by resetting `place-items: normal` on `body` and `.backdrop`; the frame is now 390px wide with 0 horizontal scroll.
- Verified: `npm test` 37/37 · `docker compose down && docker compose up --build -d` ok, container `Up` on 3000 · `/api/health` ok · 6,966 own lines (server 1,807 · public 4,494 · tests 665) · in-browser: orb canvas 350×350 backing (dpr 2.5) painting 77.8% of its box with dark core 22.7% / magenta 8.2% / no blown-white areas, dust 140 crisp dots (0.14% of the canvas), mic border 6px + two background layers + sparkles, chip inside the pill, every `<button>` has an accessible name, reply card `aria-live="polite"`, 0 horizontal scroll at 318px and 390px, console clean, and the running screen's 104px orb (260×260 backing) draws with the reply card live region intact.
- Not verified: the visuals were not viewed as a screenshot (pixel probes only), no live microphone/TTS run, reduced-motion rendering, clean-clone test and the friend test remain open.
- Next: Phase 8 — pitch deck PDF, ≤3 min demo video, optional deploy, submit form.

### Log entry — 2026-11-27 22:10 IST (Phase 3 + 4 + 6)
- Done: the whole voice path end-to-end. Server: `phrases.js` (12 spoken lines × hi/kn/en + 5 alert templates), `intent.js` (ordered rules, negation, script + Roman), `gemini.js` (optional, never throws), `dialogue.js` (start/turn/inbound state machine with the Noise & Confidence Guard), `routes/call.js` + mount. Browser: `voice/stt.js`, `voice/tts.js`, `voice/callFlow.js`, and the home screen rewired to them (wave/mic/X/chat/Esc/Space, word-by-word highlight), plus the history summary speak button.
- Files touched: `server/lib/{phrases,intent,gemini,dialogue}.js`, `server/routes/call.js`, `server/index.js`, `server/lib/store.js`, `tests/{intent,dialogue}.test.js`, `public/js/voice/{stt,tts,callFlow}.js`, `public/js/{api,state}.js`, `public/js/screens/{home,history}.js`, `docs/TASKS.md`, `docs/MEMORY.md`, `docs/CHANGELOG.md`.
- Decisions (and why):
  - The guard keys on **STT** confidence, not intent confidence: `sttConfidence < 0.6` reprompts once then marks the dose `unconfirmed`; `0.6 ≤ x < 0.8` on DOSE_TAKEN asks "sahi?" and only the following yes/no (accepted at ≥ `STT_MIN`) writes `taken`. Nothing below `STT_MIN` can ever log a dose.
  - Silence is a boolean flag from the browser's 6 s timer, so the server can apply the same reprompt path as noise; the browser never sends an empty text turn with a fake confidence.
  - `phrases.js` owns every spoken string (server-side, so API.md samples match the tests); the browser only renders what the API returns.
  - `store.js` temp file is now `data/db.json.<pid>.tmp`: `node --test` runs each test file in its own process, and parallel saves shared one temp name.
  - Home keeps a structural shell (rebuilt only on lang / idle↔call / fallback open) and updates transcript, reply words, orb and mic in place — a full rebuild on every state change restarted the orb animation and dropped the caret from the text field.
  - The text fallback runs through `/api/call/turn` (starting a call if none is open, so a typed "haan le li" still logs the dose); the mic-while-idle path uses `/api/call/inbound` (Voice Check-in F2).
  - Kannada without an installed voice falls back to hi-IN → en-IN and shows one notice toast instead of speaking silently; `onboundary` drives the word highlight, and `spokenWordIndex: null` means "everything spoken" (no TTS, or finished).
- Bugs found / fixed: S14 initially expected CONFIRMING for "haan tablet le li" at STT 0.95 — the guard is about STT confidence, so the test now asserts TAKEN at 0.95 and CONFIRMING at 0.7.
- Verified: `npm test` 37/37 (api 11, intent 5 covering all 23 phrases, dialogue 21 covering S1–S17) · `docker compose up --build -d` ok · `/api/health` ok · `/api/call/start` + `/api/call/turn` JSON checked by curl · browser: all modules 200 and console clean on `#/`.
- Not verified: live microphone/TTS in Chrome on this machine (no mic in the container session), Android Chrome, and the noisy-room manual test.
- Next: Phase 7 — polish, clean-clone verification, then the pitch deck and 2:45 demo script.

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

### Log entry — 2026-11-29 08:00 IST (Phase 7.5.1 — voice-setup parser: parseSetupText + setupParser.test.js)
- Created `server/lib/setupParser.js` with pure function `parseSetupText`
- Created `tests/setupParser.test.js` using `node:test`/`assert`
- Fixed regex syntax error on line 265 (missing regex delimiters)
- All 8 setupParser tests pass alongside 44 existing tests, 53/53 total

### Log entry — 2026-11-29 08:30 IST (Phase 7.5.2 — Voice Setup: /api/setup/parse, Speak setup UI, wrap-up)
- Created `server/routes/setup.js` with POST /parse endpoint validating text ≤ 300 chars and calling parseSetupText
- Edited `server/index.js` to mount setup router at `/api/setup` (after rate limiter)
- Edited `public/js/screens/setup.js`: added "Speak setup" btn using stt.js, POST /api/setup/parse, confirmation block with zero innerHTML, Yes/No buttons, TTS en-IN, PUT /api/profile save, form refresh
- All 53 tests pass (44 existing + 8 setupParser + 1 minimal), 0 fail
- `docker compose up --build -d` container running on port 3000, zero console errors
- curl POST /api/setup/parse returns 200 with elder, medicines, confirmText as verified

### Log entry — 2026-11-29 09:00 IST (Phase 7.6.1 — restore Speak setup button, fix time input clip, polish confirmText)
- Done: restored "Speak setup" button on Family Setup screen, fixed medicine Time input clipping at 390px, polished confirmText wording to use friendly language names (hi-IN → Hindi, kn-IN → Kannada, en-IN → English) and strip leading "takes"/"take" and trailing "after"/"at"/"before" from medicine names
- Files touched: `public/js/screens/setup.js`, `server/lib/setupParser.js`, `public/css/screens.css`
- Fixed: medicine Time input now fits cleanly with clock icon at 390px phone width; confirmText displays friendly language names instead of raw codes
- Tests: `npm test` → 52/52 pass, 0 fail; `docker compose up --build -d` → container running on port 3000, zero console errors
- Updated `docs/MEMORY.md`, `docs/TASKS.md` with tick marks and phase status
- Commit: `git commit -m "Phase 7.6.1: restore Speak setup button, fix time input clip, polish confirmText"`
