# SECURITY.md — DawaiSaathi

Prototype scope: single demo household, no accounts. Still follow these rules so the repo is safe to make public.

## 1. Authentication and authorization
- Prototype: **none**; all data is demo data. Documented as a limitation.
- Production plan: family members sign in with phone-OTP; elder identified only by their registered phone number; each family sees only its own elder(s); role split `family` vs `admin`.

## 2. Protection of user data
- Health-related data (medicines, adherence) is sensitive. Store only what is needed; no real names/numbers in the repo — seed uses placeholders.
- No third-party analytics, no cookies, no tracking scripts.
- Audio is **never uploaded or stored by our server**. Speech recognition runs in the user's browser (provider: the browser vendor, e.g. Google for Chrome). State this in the README/deck.
- Transcripts stored are short text only (`lastTranscript`); reset button deletes all.
- Production plan: encrypt at rest, India-region hosting, consent screen, DPDP Act 2023 alignment (consent, purpose limitation, deletion on request).

## 3. Input validation (server)
- `express.json({ limit: '10kb' })`.
- Validate every body field type/length/enum (see API.md). Reject unknown `lang`, oversized text (> 300 chars), bad `doseId`.
- Escape/encode all user text when rendering: use `textContent`, never `innerHTML` with user data.
- Query params whitelisted (`range`, `status`, `q` ≤ 40 chars).

## 4. Secret handling
- Secrets only via environment variables; `.env` is gitignored; `.env.example` has placeholders only.
- Never log keys or full request bodies. Never expose keys to the browser (Gemini is called server-side only).
- If a key is missing, the feature shows "key not set" — it must not crash.

## 5. Attacks to guard against
| Attack | Guard |
|---|---|
| XSS via transcript/medicine name | `textContent`, CSP header |
| Injection into JSON store | No string-built JSON; use `JSON.stringify` |
| Prompt injection to Gemini fallback | System prompt fixes the task to classify into the intent enum; output validated against enum; never execute model text |
| DoS / large payload | 10kb limit; simple rate limit (in-memory, 300 req/min/IP) |
| Path traversal | Static serving only from `public/`; no user-controlled file paths |
| Clickjacking | `X-Frame-Options: DENY` (set via small middleware) |
| Mic abuse | Mic starts only after a user tap; stops on X / end of call |

## 6. Headers (middleware in `server/index.js`)
`Content-Security-Policy: default-src 'self'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'` · `X-Content-Type-Options: nosniff` · `Referrer-Policy: no-referrer`.

## 7. Safety (health)
Spoken lines never advise doses or diagnose. Emergency phrases always notify the family and mention 108. The product is a reminder tool, not a medical device.
