# PRD.md — DawaiSaathi (Product Requirements)

> Context for any AI: Read this first. Project name: **DawaiSaathi** ("medicine companion"). Hackathon: Wispr Flow x Scaler, Round 2 (voice-first prototype for India). Theme: **Healthcare access**. Build deadline: **30 Nov 2026, 11:59 pm IST**. Team state: Karnataka (Bengaluru).

## 1. What we are making
A **voice-first medicine reminder for elderly people in India**. The product *phones the elder* at medicine time, speaks in their language, listens to a spoken reply ("haan, le li"), logs the dose, and alerts the family when something is wrong. The elder never installs, taps, reads, types or logs in.

**Prototype scope (Round 2):** a web app that *simulates the phone call in the browser* (mic button + text-to-speech) and a family-side dashboard. Real telephony is a documented future step, not built now.

## 2. Problem and why it matters
- Elders (60+) with BP, diabetes, heart conditions miss, double or stop medicines.
- They cannot read small print, mix up tablets, run out of stock unnoticed.
- Children live in other cities; their only tool is repeated "did you take it?" calls.
- Missed doses cause avoidable emergency visits. The problem repeats 2–3 times a day, every day, for years.
- Apps fail this group: they need a smartphone, reading, typing, login, internet.

## 3. Vision and goals
- **Vision:** every elder in India, on any phone, in their own language, never misses a dose unnoticed.
- **Round 2 goals:** (1) one core flow works end to end by voice; (2) runs with `docker compose up` and no keys; (3) handles noise, accents, mixed language, silence; (4) polished UI matching DESIGN.md; (5) demo video + deck delivered.

## 4. Target users and personas
| Persona | Description | Needs | Pain points |
|---|---|---|---|
| **Elder — "Papa"** (primary) | 60+, takes 1–5 daily medicines, low literacy, keypad phone/landline, speaks Hindi/Kannada (+English words) | Be reminded gently, in own language, by simply talking | Forgets, can't read strips, fears technology, feels nagged |
| **Family — "Rahul"** (setup user) | Adult child, smartphone, in another city, English/Hinglish | Know the truth about doses without nagging; be alerted on problems | Constant worry, repeated check-in calls |
| **Judge/Evaluator** | Runs the repo via Docker, watches 3-min video, reads deck | Working voice flow fast, no keys needed | Broken setup, unclear voice value |

## 5. Features
Feature names below are **canonical** and used identically in every document.

### Must-have
| ID | Feature | Description |
|---|---|---|
| F1 | **Voice Reminder Call (Simulated)** | Start a reminder; app speaks the greeting in the elder's language and asks "did you take it?"; elder answers by voice; dose is logged. Up to 3 attempts. |
| F2 | **Voice Check-in** | Elder speaks anytime ("my tablets are finishing", "I feel dizzy"); intent detected; family alerted when needed. |
| F3 | **Noise & Confidence Guard** | Never guess. Low confidence → ask again; medium → confirm yes/no; repeated failure → `unconfirmed` + alert. Handles silence, Hinglish, accents. |
| F4 | **Language Switch** | `hi-IN`, `kn-IN`, `en-IN` for recognition, replies, and spoken output. |
| F5 | **Dose History** | List of dose events grouped Today/Yesterday with status chips, search, filter. |
| F6 | **Family Alerts** | Alerts for missed dose, emergency, stock low, stop request, unconfirmed. Shown at top of Dose History. |
| F8 | **Family Setup** | Form: elder name, language, family contact, medicines with time, colour, shape. Seeded with demo data. |
| F9 | **Emergency Phrase Alert** | Words like dizzy / chest pain / fell / can't breathe → immediate high-severity alert + spoken "call 108" advice line. No medical advice. |
| F10 | **Stock Request** | "Tablets finishing" → medium alert to family (refill is a message, not an order). |
| F11 | **Text Fallback** | Chat button opens a text box so the demo works without a mic/in unsupported browsers. |
| F12 | **Demo Mode** | Retry gap compressed to 15 s (real: 15 min); "Reset demo data" button. |

### Should-have
| ID | Feature | Description |
|---|---|---|
| F7 | **Weekly Summary** | "Papa took 19 of 21 doses" shown as card and speakable. |
| F13 | **Voice Setup** | Speak the schedule: "Papa takes BP tablet at 8 am…" → prefilled form. |
| F14 | **Optional Gemini Fallback** | If `GEMINI_API_KEY` set and rule-based confidence < 0.6, ask Gemini to classify intent. Otherwise show "key not set". |

### Later (not in Round 2)
Real outbound phone calls (Twilio/Exotel), WhatsApp/SMS alerts, Tamil/Telugu, automatic pharmacy refill, doctor dashboard, offline IVR on landlines, multiple elders per family.

## 6. User stories
- As an elder, I want my phone to ring and a calm voice to ask about my tablet so that I don't need to read or press anything.
- As an elder, I want to say "tablets khatam ho rahi hain" so that my family knows without my calling them.
- As an elder, I want to say "chakkar aa raha hai" so that help is alerted immediately.
- As a family member, I want one setup, then silence unless something is wrong.
- As a family member, I want a list of every dose (taken/missed) so that I can stop nagging.
- As a judge, I want `docker compose up` to show the main screen with no keys.

## 7. Success metrics
**Prototype (Round 2):** app boots in <10 s via Docker; core flow completes in <60 s; ≥ 90% of scripted test phrases classified correctly (TESTING.md); zero crashes in the 3-min demo; ≥ 300 lines of own code.
**Product (pitch):** ≥ 85% doses confirmed within 30 min; missed doses ↓ 40% in 3 months; 80% elders still answering at day 90; family check-in calls ↓ 50%; emergency alert < 2 min.

## 8. Out of scope
Real phone calls; diagnosis; dose advice or changes; payments; pharmacy integration; user accounts/login; elder-facing smartphone app; languages beyond hi/kn/en; native mobile builds.

## 9. Constraints and risks
| Risk / Constraint | Mitigation |
|---|---|
| ~3 days to build | Small phases (TASKS.md), no bundler, minimal deps |
| Web Speech API only reliable in Chrome/Edge | Text Fallback (F11); record demo in Chrome; state in README |
| Mic needs HTTPS or localhost | Docker serves on localhost:3000; live link must be HTTPS |
| Kannada TTS voice may be missing on device | Always show text; fall back to `hi-IN`/`en-IN` voice, show notice |
| Mishearing logs false "taken" | Confidence thresholds; confirm step; `unconfirmed` status |
| No API keys at grading | Rule-based intents work offline; keys optional |
| Free coding model (Nemotron 3.5 Lightning) is weak on big tasks | Tiny prompts, strict RULES.md |

## 10. Competitors and differentiation
| Product | What it is | Gap |
|---|---|---|
| Medisafe, Round Health, pill apps | Smartphone reminder apps | Need smartphone, reading, setup by elder |
| Google Assistant / Alexa routines | Smart speakers | Need device, Wi-Fi, English-first |
| Practo / pharmacy apps | Booking/ordering | Not adherence; typing-heavy |
| Family WhatsApp calls | Human nagging | Doesn't scale, stressful |
**Difference:** call-based, voice-only for the elder; any phone; regional languages; family gets facts, not nagging; honest failure handling.
