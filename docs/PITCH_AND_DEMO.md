# PITCH_AND_DEMO.md — Deck text + demo video script

> Judges read **only the text** of the PDF (not images). Write every key point as real text. PDF ≤ 10 MB, ≤ 30 pages. Export from Google Slides/PowerPoint as PDF; verify text is selectable. Items marked **[VERIFY]** must be checked against a source before submitting.

## Deck outline (10 slides, text-first)
**1. Title** — DawaiSaathi: a phone call, not an app. Voice-first medicine reminders for elders in India. Theme: Healthcare access. Team, Karnataka.

**2. Problem** — Elders with BP, diabetes, heart disease miss, double or stop medicines; can't read strips; run out unnoticed. Children in other cities can only call repeatedly. Missed doses → avoidable emergency visits. Happens 2–3 times daily, every day, for years. Apps fail them: need smartphone, reading, typing, login.

**3. Solution** — The product phones the elder at medicine time in Hindi/Kannada, asks "did you take it?", listens, logs the dose, retries politely, and alerts the family on missed doses, emergencies and low stock. Elder only answers and speaks. Family gets facts and a weekly summary.

**4. Why voice first** — Elders who can't read/type can still answer a call. No screen, app or login. Works on keypad phones/landlines. Tone of voice reveals confusion/distress. Without voice, the product would not reach the people who need it.

**5. Users and market** — Primary: elders 60+ living apart from working children, Tier 1–3 cities. India has about **150 million** people aged 60+ [VERIFY: India Ageing Report 2023]; about 4 in 10 elders have hypertension [VERIFY: LASI]. Serviceable market: elders with a family member who pays/cares + a basic phone (tens of millions) [VERIFY]. Year-1 goal: 10,000 elders.

**6. What the prototype does (live)** — Voice Reminder Call (simulated), Voice Check-in, Noise & Confidence Guard, Language Switch (hi/kn/en), Emergency Phrase Alert, Stock Request, Dose History, Family Alerts, Weekly Summary, Family Setup. One core flow end to end; runs with `docker compose up`, no keys.

**7. How it works (tech)** — Browser mic + Web Speech API → Express server → rule-based intent classifier (optional Gemini fallback) → Noise & Confidence Guard → JSON store → spoken reply via speechSynthesis. Never logs "taken" on low-confidence speech.

**8. Dependencies and risks** — Table as text: Web Speech API (browser vendor; Chrome/Edge best; fallback: text input) · Gemini API (optional; fallback: rule-based; cost ~pay-per-use; free tier limits) · Telephony Twilio/Exotel for production (per-minute cost [VERIFY]; fallback: other providers/IVR partners) · Indic STT/TTS quality for Kannada (fallback: Bhashini/Sarvam-type providers [VERIFY]) · Data privacy (DPDP Act; audio not stored) · Mishearing risk (confidence thresholds, confirm step, "unconfirmed" status).

**9. Business and launch plan** — Phase 1: pilot with 50 families via college/alumni networks and local clinics in Bengaluru; Phase 2: partner with pharmacies/diagnostic labs/RWAs; Phase 3: B2B2C with insurers and hospitals (post-discharge adherence). Pricing idea: ₹99–199/month paid by the family [VERIFY willingness]. Growth: family referral ("add your parent"), doctor prescriptions as entry point.

**10. Impact and metrics** — 85% doses confirmed within 30 min; missed doses ↓ 40% in 3 months; 80% retention at day 90; family check-in calls ↓ 50%; emergency alert < 2 min. Ask: feedback, pilot partners, Round 3 build.

## Demo video script (target 2:45, record in Chrome, 1080p, voice-over)
| Time | Show | Say |
|---|---|---|
| 0:00–0:20 | Title + elder photo-less slide | "Millions of Indian elders miss medicines. Apps need a smartphone and reading. DawaiSaathi is a phone call — the elder only speaks." |
| 0:20–0:40 | Voice Home (orb), language pill | "Here is the elder-side screen in Hindi. Nothing to read or tap." |
| 0:40–1:15 | Tap wave → greeting spoken → say "haan, le li" → TAKEN | "At medicine time it calls, asks, listens. 'Haan, le li' — logged as taken." |
| 1:15–1:45 | Wave again → "nahi" → retry card → (cut) → missed + alert | "If not yet, it retries politely. After three tries, it marks missed and alerts the family." |
| 1:45–2:10 | Play TV noise / mumble → "repeat" prompt; then say "chakkar aa raha hai" → emergency | "We never guess. In noise it asks again. Dizziness triggers an immediate family alert." |
| 2:10–2:30 | Switch to Kannada, say "ಹೌದು ತಗೊಂಡೆ"; show Dose History + weekly summary | "Kannada works too. The family sees every dose and a weekly summary." |
| 2:30–2:45 | Closing slide | "DawaiSaathi: no app, no typing, any phone, own language. Next: real phone calls and pilots in Bengaluru." |
Tips: speak slowly; pre-warm mic permission; use Demo Mode (15 s retry); trim waits in editing; keep under 3:00 (YouTube rejects nothing but the form checks length).

## Upload and submit checklist
- [ ] YouTube → Upload → Visibility **Unlisted** or Public (not Private); copy link
- [ ] Repo public; links work in incognito
- [ ] Deck PDF text-selectable, ≤ 10 MB
- [ ] Choose theme **Healthcare access**, state **Karnataka**, build type **extension of Round 1 idea**
- [ ] Tick the 4 confirmation boxes; Submit **once**; keep links alive until 2 Dec
