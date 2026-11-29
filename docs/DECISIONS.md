# DECISIONS.md — Decisions and assumptions

## Decisions
| ID | Decision | Reason | Alternatives rejected |
|---|---|---|---|
| D-01 | Vanilla JS + Express, no bundler | Fastest to build/debug; weak coding model handles it; trivial Docker | React/Vite (build step, more failure modes) |
| D-02 | JSON file storage | No native modules, easy reset, volume-persistent | SQLite (native build risk), Postgres (extra container) |
| D-03 | Web Speech API for STT/TTS | Free, no keys, supports hi/kn/en in Chrome | Whisper/Google STT (needs keys → violates "no keys" rule) |
| D-04 | Rule-based intents first, Gemini optional | Works offline; deterministic tests; keys optional | LLM-only (breaks without key) |
| D-05 | Simulated call in browser | Meets "voice-first prototype" in 3 days; real telephony is a dependency/cost risk | Twilio build (needs keys, numbers, DLT approvals) |
| D-06 | Server owns dialogue logic | Testable, UI stays thin | Logic in browser |
| D-07 | Demo Mode compresses retry to 15 s | Makes 3-min video feasible | Real 15-min wait |
| D-08 | Port 3000 | Hackathon example; Compose requirement | — |
| D-09 | UI copied from reference screenshot | Team requirement: exact look | Own design |
| D-10 | Theme: Healthcare access | Best fit for medicine adherence | Everyday access for all |
| D-11 | Confidence thresholds 0.6 / 0.8 | Never log false "taken"; matches Round 1 risk statement | Single threshold |
| D-12 | Emergency intents bypass confidence | Safety over precision | Require confirmation |
| D-13 | Cut order if behind schedule | F13 Voice Setup → F14 Gemini → F7 Weekly Summary → live link | — |
| D-14 | Tap-to-interrupt instead of hands-free barge-in | Browser Web Speech API picks up its own speaker output and causes echo loops; tapping the mic or X cancels speech in <300 ms | Continuous listening during TTS |
| D-15 | Rule-based Elder Companion first, Gemini open chat optional | Grounded deterministic replies from store.js (`companion.js`) work offline with zero keys and never hallucinate doses; Gemini `chatFallback` runs only on inbound `UNKNOWN` when `GEMINI_API_KEY` is set and passes length/dosage guards | LLM-only open chat (breaks offline and risks medical/schedule hallucination) |

## Assumptions (please confirm — "Assumption" items)
| ID | Assumption |
|---|---|
| A-01 | Round 2 is an **extension of the Round 1 idea** (the elderly medicine reminder). |
| A-02 | Theme = **Healthcare access**; State = **Karnataka**. |
| A-03 | Product name **DawaiSaathi** (not given earlier; change freely). |
| A-04 | Stack = Node 20 + Express + vanilla JS + JSON store (chosen for speed/reliability with Freebuff + Nemotron 3.5 Lightning). |
| A-05 | Target browser = Chrome/Edge (desktop + Android); Safari/Firefox use Text Fallback. |
| A-06 | Gemini model default `gemini-3.8-flash` in `.env.example` — verify the model name available to you. |
| A-07 | Real phone calls are out of scope; shown as "key not set" and described in the deck. |
| A-08 | On Voice Home the top-left button shows a **history** icon (opens Dose History) instead of the reference's back chevron; chevron is used on other pages. |
| A-09 | Languages: Hindi, Kannada, English only. |
| A-10 | Colour/size values are **estimated from the screenshot**; Inter is the closest font match. Market numbers in the deck are marked [VERIFY] until sourced. |

## Open questions
1. Is the team ≥ 2 people (who records the demo, who writes the deck)?
2. Do you want a live link (needs HTTPS host account)?
3. Any preferred GitHub repo name?
