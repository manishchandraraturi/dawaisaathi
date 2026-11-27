# TESTING.md — DawaiSaathi

## 1. What to test and how
| Layer | Tool | Command |
|---|---|---|
| Intent classifier (pure functions) | `node:test` | `npm test` (`tests/intent.test.js`) |
| Dialogue state machine + Guard | `node:test` | `tests/dialogue.test.js` |
| API routes | `node:test` + `fetch` against a started server on a random port | `tests/api.test.js` |
| Voice, UI, design | Manual in Chrome (desktop + Android) | checklists below |
| Docker | Clean clone | `docker compose up --build` |
`package.json` script: `"test": "node --test tests/"`.

## 2. Intent phrase table (≥ 90% must pass)
| # | Input text | Lang | Expected intent |
|---|---|---|---|
| 1 | haan le li | hi | DOSE_TAKEN |
| 2 | हाँ ले ली | hi | DOSE_TAKEN |
| 3 | ho gaya | hi | DOSE_TAKEN |
| 4 | yes I took it | en | DOSE_TAKEN |
| 5 | ಹೌದು ತಗೊಂಡೆ | kn | DOSE_TAKEN |
| 6 | nahi | hi | DOSE_NOT_YET |
| 7 | abhi nahi baad mein | hi | DOSE_NOT_YET |
| 8 | nahi li | hi | DOSE_NOT_YET (negation) |
| 9 | not yet | en | DOSE_NOT_YET |
| 10 | ಇನ್ನೂ ಇಲ್ಲ | kn | DOSE_NOT_YET |
| 11 | kaunsi goli | hi | CONFUSED_WHICH |
| 12 | which tablet | en | CONFUSED_WHICH |
| 13 | goli khatam ho rahi hai | hi | STOCK_LOW |
| 14 | my tablets are finishing | en | STOCK_LOW |
| 15 | ಮಾತ್ರೆ ಮುಗಿಯುತ್ತಿದೆ | kn | STOCK_LOW |
| 16 | chakkar aa raha hai | hi | UNWELL |
| 17 | seene mein dard | hi | UNWELL |
| 18 | I feel dizzy | en | UNWELL |
| 19 | ತಲೆ ಸುತ್ತು ಬರ್ತಿದೆ | kn | UNWELL |
| 20 | mat karo phone | hi | STOP_CALLS |
| 21 | haan haan chakkar aa raha hai | hi | UNWELL (emergency wins) |
| 22 | blah blah | any | UNKNOWN |
| 23 | (empty string) | any | UNKNOWN |

## 3. Scenario tests (dialogue + Guard) — expected behaviour
| # | Scenario | Input | Expected |
|---|---|---|---|
| S1 | Happy path | start → "haan le li", conf 0.92 | `TAKEN`, dose `taken`, reply `taken`, `end:true` |
| S2 | Not yet ×1 | "nahi", conf 0.9 | `RETRY_SCHEDULED`, attempts 1, `retryInSec` 15 (demo) / 900 (real) |
| S3 | Not yet ×3 | three "nahi" turns | `MISSED`, alert `MISSED_DOSE` high, exactly one alert |
| S4 | Noise (low STT conf) | "haan", conf 0.4 | `REPEAT`, reply `repeat`, dose still pending |
| S5 | Noise twice | two low-conf turns | `UNCONFIRMED`, alert `UNCONFIRMED` medium |
| S6 | Medium confidence | "haan le li", conf 0.7 | `CONFIRMING`, reply `confirm`, **not** logged taken |
| S7 | Confirm yes | after S6 "haan" conf 0.9 | `TAKEN` |
| S8 | Confirm no | after S6 "nahi" | `RETRY_SCHEDULED` |
| S9 | Silence | `silence:true` once | `REPEAT` (reprompt); second silence → attempt counts as not answered → retry/missed |
| S10 | Confused | "kaunsi goli" | reply `describe` with colour/shape, state `ASKED` |
| S11 | Emergency any conf | "chakkar aa raha hai", conf 0.3 | `EMERGENCY`, alert `EMERGENCY` high, reply `emergency` |
| S12 | Stop | "mat karo phone" | `STOPPED`, alert `STOP_REQUESTED` |
| S13 | Stock via inbound | "goli khatam ho rahi hai" | alert `STOCK_LOW`, medicine `stockLow:true` |
| S14 | Hinglish mix | "haan tablet le li" | `DOSE_TAKEN` |
| S15 | Wrong person | "dada so rahe hain" (UNKNOWN) | reply `unknown`/`wrongPerson`, no state corruption |
| S16 | Gemini key missing | low confidence text | still returns UNKNOWN safely; `/api/health` shows `gemini:false` |
| S17 | Bad input | missing `doseId` / oversized text | `400` with error shape |

## 4. Manual checklist (Chrome)
- [ ] Mic permission prompt appears only after tap; denied → toast + Text Fallback works
- [ ] hi-IN, kn-IN, en-IN recognition each tried; reply text always visible
- [ ] Kannada voice missing → notice shown, no crash
- [ ] TV/street noise test → repeat prompt, not a false "taken"
- [ ] X button stops speech + listening instantly
- [ ] Double-tap on mic doesn't start two sessions
- [ ] Reload page mid-call → app recovers to Voice Home
- [ ] Visual compare with reference image at 390×844 (orb, ring, glass card, list cards, mic glow, dust)
- [ ] `prefers-reduced-motion` calms animation; keyboard focus rings visible
- [ ] Mobile ≤ 480 px: full-screen, no horizontal scroll

## 5. Checklist to pass before ANY phase is "complete"
- [ ] `npm test` green
- [ ] `docker compose up --build` boots and shows main screen with **no .env**
- [ ] No console errors on `#/`, `#/history`, `#/setup`
- [ ] Phase-specific checks in TASKS.md satisfied
- [ ] MEMORY.md, TASKS.md updated; CHANGELOG.md entry added

## 6. Final submission checklist (Phase 7 end)
- [ ] Fresh clone in a new folder works (`docker compose up --build`)
- [ ] Friend ran it on their machine
- [ ] Repo public (open in incognito)
- [ ] ≥ 300 own lines (`git ls-files | xargs wc -l`)
- [ ] `.env.example` lists every variable; app starts without `.env`
- [ ] README demo steps accurate
- [ ] Video ≤ 3:00, YouTube public/unlisted
- [ ] Deck is PDF ≤ 10 MB with real text (select-able)
