# DawaiSaathi — voice-first medicine reminder for elders in India

| Voice Home | Dose History | Family Setup |
|---|---|---|
| ![Voice Home](docs/img/1.png) | ![Dose History](docs/img/2.png) | ![Family Setup](docs/img/3.png) |
| Voice-first elder home with glowing orb, language switcher, reminder call, and mic. | Family alerts, spoken weekly adherence summary, and filterable dose log. | One-tap Speak setup, elder language, family contact, and medicine schedule. |

The product **phones the elder**, speaks in their language (Hindi / Kannada / English), listens to a spoken reply ("haan, le li"), logs the dose, and alerts the family when something is wrong. No app, no typing, no login for the elder.

**Round 2 prototype:** the phone call is simulated in the browser (mic + text-to-speech). Theme: Healthcare access.

## Quick start (no keys needed)
```bash
git clone https://github.com/manishchandraraturi/dawaisaathi.git dawaisaathi
cd dawaisaathi
docker compose up --build
```
Open **http://localhost:3000** in **Chrome or Edge** (microphone + speech recognition work best there). The app starts without a `.env` file.

## Demo in 60 seconds
1. Choose a language (top pill).
2. Tap the **wave** button (top-right) → "Voice Reminder Call (Simulated)".
3. Allow the microphone. Say: **"haan, le li"** → dose logged as *Taken*.
4. Tap wave again, say **"nahi"** → retry in 15 s (demo mode) → after 3 tries the dose is *Missed* and the family is alerted.
5. Hold mic any time and say **"chakkar aa raha hai"** → emergency alert.
6. Open **Dose History** (top-left) to see doses, alerts, weekly summary.
No microphone? Use the **chat** button (bottom-left) and type the same phrases.

## What the elder can say
| Intent | Examples (Hindi / Kannada / English) | What happens |
|---|---|---|
| Dose taken / not yet | `haan le li` / `ಹೌದು ತಗೊಂಡೆ` / `yes I took it` · `nahi` / `ಇನ್ನೂ ಇಲ್ಲ` | Logs dose or schedules 15 s demo retry |
| Next tablet & schedule | `अगली दवाई` / `ಮುಂದಿನ ಮಾತ್ರೆ` / `next tablet` · `मेरी दवाइयाँ` / `my medicines` | Reads next dose time or full schedule |
| Today's progress & clock | `आज कितनी` / `ಇಂದು ಎಷ್ಟು` / `how many tablets` · `kitne baje` / `what time` | Counts today's taken doses or tells IST time |
| Identity & small talk | `tum kaun ho` · `mera naam kya` · `namaste` · `thank you` · `help` | Introduces DawaiSaathi, elder's name, or help |
| Family message / call | `घरवालों को बताओ` / `tell my son` · `फोन लगा दो` / `call my son` | Creates `FAMILY_MESSAGE` or `CALL_REQUEST` alert |
| Medicine low / confused | `goli khatam ho rahi hai` / `ಮುಗಿಯುತ್ತಿದೆ` · `kaunsi goli` | Flags low stock + alerts family or describes tablet |
| Medical safety / unwell | `can I take double` / `दुगनी` · `chakkar aa raha hai` / `ತಲೆ ಸುತ್ತು` | Refuses dosing advice or triggers emergency alert + 108 |

## Optional environment variables
Copy `.env.example` to `.env` only if you want extras.
| Variable | Purpose | Without it |
|---|---|---|
| `PORT` | Server port (default 3000) | uses 3000 |
| `GEMINI_API_KEY` | Smarter intent fallback | shows "Gemini: key not set" |
| `GEMINI_MODEL` | Gemini model name | default in `.env.example` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Future real phone calls | shows "Real calls: key not set" |
| `RATE_LIMIT_MAX` | Max `/api` requests per minute per IP | defaults to 300 |

## Commands
| Command | What it does |
|---|---|
| `docker compose up --build` | Build and run on port 3000 |
| `docker compose down` | Stop |
| `npm install && npm start` | Run without Docker (Node 20) |
| `npm test` | Run unit/API tests (`node --test`) |
| `POST /api/demo/reset` | Reset demo data (also in Family Setup) |

## Tech
Node 20 · Express 4.19 · vanilla JS (no bundler) · JSON file store · Web Speech API · rule-based intents (+ optional Gemini).

## Project docs
All design and build documents live in `/docs` (PRD, ARCHITECTURE, RULES, DESIGN, TASKS, MEMORY, DATABASE, API, SECURITY, TESTING, DEPLOYMENT, DECISIONS, CHANGELOG, PITCH_AND_DEMO).

## Limitations (honest)
Browser speech recognition varies by browser; Kannada voice output depends on the device's installed voices (text is always shown); real telephony is future work; not a medical device and gives no medical advice. Tap-to-interrupt: tapping the mic or X cancels speech immediately (hands-free barge-in is avoided to prevent speaker echo); use headphones for best voice recognition in noisy rooms.
