# RULES.md — Rules for every AI working on DawaiSaathi

## 0. First actions in EVERY session (non-negotiable)
1. Read `docs/MEMORY.md` and `docs/TASKS.md` fully **before** doing anything.
2. Work only on the **current phase** named in MEMORY.md.
3. After finishing, update `docs/MEMORY.md` (status, log, decisions, bugs) and tick boxes in `docs/TASKS.md`.

## 1. Always do
- Follow `docs/DESIGN.md` exactly for every visual choice (colors, fonts, radii, gradients). Use CSS variables from `tokens.css`; never hardcode a hex outside tokens.
- Use the canonical names (features F1–F14, pages Voice Home / Dose History / Family Setup, phases 0–8) exactly as written in the docs.
- Keep each change small: **≤ 3 files and ≤ 150 new lines per step.** One feature at a time.
- After each step run the check commands listed in the task (`node --test`, `docker compose up --build`, curl).
- Keep the app startable with `docker compose up` and **no keys, no .env**.
- Show the user the exact commands to run and the expected output.
- Write readable code: small functions, descriptive names, comments explaining *why*.
- Log errors with `console.error('[module] message', err)`.

## 2. Never do
- Never add a dependency not in the allowed list. Never use a framework (React/Vue/Next), bundler, ORM, UI kit, Tailwind, jQuery.
- Never use native-compiled modules (e.g. better-sqlite3).
- Never commit secrets, `.env`, or `data/db.json`.
- Never invent files, functions, libraries, endpoints, or CSS variables. If it is not in the docs or repo, **ask** or check by listing files first.
- Never use `localStorage` for core data (server owns data). Small UI prefs (language) may use `localStorage` inside try/catch.
- Never give medical advice or change doses in any spoken line. Emergency line only says call family and dial 108.
- Never log a dose as `taken` when confidence is below threshold (see Guard rules).
- Never silently swallow errors (`catch {}` is forbidden).
- Never rewrite whole files to make a small change — edit the minimal region.
- Never skip a phase or start the next one before the current phase passes its checks.

## 3. Allowed / forbidden libraries
| Allowed | Version |
|---|---|
| node | 20.x |
| express | 4.19.2 |
| dotenv | 16.4.5 |
| node:test, node:assert, fs, path, crypto | built-in |
| Inter font | Google Fonts `<link>` (fallback system-ui) |
**Forbidden:** react, vue, svelte, next, vite, webpack, parcel, tailwind, bootstrap, jquery, axios, lodash, moment, sqlite/better-sqlite3, mongoose, prisma, socket.io, any icon package (use inline SVG).

## 4. Coding standards and naming
- JS: ES2022, ES modules in `public/js` (`type="module"`), CommonJS in `server/` (`require`) — be consistent.
- 2-space indent, single quotes, semicolons, `const` by default.
- Files: `camelCase.js` for modules, `kebab-case.css`. Functions `camelCase`, constants `UPPER_SNAKE`, CSS classes `kebab-case` with BEM-light (`.orb`, `.orb--listening`).
- IDs: `elder_1`, `med_bp`, `dose_<timestamp>`, `alert_<timestamp>`.
- Dates: ISO 8601 strings, UTC in storage; display in `Asia/Kolkata`.
- Language codes exactly: `hi-IN`, `kn-IN`, `en-IN`.
- Status enums exactly: dose `pending|taken|missed|unconfirmed`; alert type `MISSED_DOSE|EMERGENCY|STOCK_LOW|STOP_REQUESTED|UNCONFIRMED|FAMILY_MESSAGE|CALL_REQUEST`; intent `DOSE_TAKEN|DOSE_NOT_YET|CONFUSED_WHICH|STOCK_LOW|UNWELL|STOP_CALLS|WRONG_PERSON|NEXT_TABLET|TODAY_STATUS|WHICH_MEDICINES|WHO_ARE_YOU|YOUR_NAME|TIME_NOW|MESSAGE_FAMILY|CALL_REQUEST|MEDICAL_QUESTION|GREETING|THANKS|HELP|UNKNOWN`.

## 5. Error handling protocol
1. **Read the whole error** (message + stack + file/line) before touching code.
2. Identify the **root cause**; state it in one sentence.
3. Fix the cause, not the symptom. Do not disable checks or wrap in empty try/catch.
4. Re-run the failing command and the earlier checks to confirm nothing else broke.
5. Add/adjust a test if the bug was logic-related.
6. Record the bug and fix in `MEMORY.md` → Known issues / Log.
If the same error persists after 2 attempts: stop, summarise what you tried, and ask for help.

## 6. Edge cases to always handle
Empty/whitespace transcript; STT unsupported browser; mic permission denied; TTS voice missing; network failure on fetch; double-tap on mic; user presses X mid-speech (cancel speech + recognition); invalid JSON body; unknown `doseId`; db.json missing/corrupt (reseed); Kannada/Devanagari script input; Hinglish in Roman letters; negations ("nahi li" ≠ taken).

## 7. Avoiding hallucination
- Before using any function/file, confirm it exists (list files / open it).
- Do not guess browser API support — feature-detect (`window.SpeechRecognition || window.webkitSpeechRecognition`).
- If a requirement is unclear, ask one precise question; do not assume silently. Mark assumptions in MEMORY.md.
- Quote the doc section you are following when you implement it.

## 8. Comments and clean code
Comment the *why* and any non-obvious rule (e.g. thresholds). No dead code, no commented-out blocks, no console.log noise in committed code (use `console.error`/`console.info` with `[module]` prefix).

## 9. Guard thresholds (single source of truth)
`STT_MIN = 0.6` (below → ask to repeat) · `CONFIRM_BELOW = 0.8` (for DOSE_TAKEN, ask yes/no) · `MAX_ATTEMPTS = 3` · `SILENCE_MS = 6000` · demo retry `15 s`, real retry `900 s` · emergency intents always escalate regardless of confidence.

## 10. Definition of a finished step
Code runs · checks pass · docs updated (MEMORY.md, TASKS.md, CHANGELOG.md if a phase ended) · no new warnings.
