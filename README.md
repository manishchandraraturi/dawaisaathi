<p align="center">
  <img src="docs/img/hero.png" alt="DawaiSaathi: a phone call, not an app" width="100%">
</p>

<p align="center">
  <b>A voice-first medicine reminder for elders in India.</b><br>
  The elder just answers and speaks. The family hears only when something is wrong.
</p>

<p align="center">
  Team Dhwani &nbsp;|&nbsp; Wispr Flow x Scaler, Round 2 &nbsp;|&nbsp; Theme: Healthcare access &nbsp;|&nbsp; Karnataka
</p>

---

## The problem, in one minute

- Elders with BP, diabetes or heart conditions **forget, double or stop** their medicines. Many cannot read the print on the strip.
- Their children live in another city or abroad, so the only tool is calling again and again: "Did you take it?"
- Apps need a smartphone, reading, typing and a login. That is exactly what many elders do not have.

<p align="center">
  <img src="docs/img/story.png" alt="Today the family nags. With DawaiSaathi the elder just talks." width="100%">
</p>

## What DawaiSaathi does

| For the elder | For the family |
|---|---|
| Phone rings at medicine time and a calm voice asks, in their language, "Did you take it?" | Set up once: name, language, medicines and times (typed or spoken). |
| Answer by speaking: "haan, le li" or "not yet". Hindi, Kannada, English and Hinglish all work. | Dose history, alerts and a weekly summary instead of constant check-in calls. |
| Ask anything simple, any time: "when is my next tablet?", "my tablets are finishing", "I feel dizzy". | Alerted for a missed dose, an emergency phrase, low stock, or a stop request. |
| No app, no screen, no typing, no login. | Never gives medical advice. Emergency words say "dial 108". |

## Try it in 2 minutes

You need **Docker** and **Chrome or Edge** (best speech support). No API keys, no `.env` file.

```bash
git clone https://github.com/manishchandraraturi/dawaisaathi.git
cd dawaisaathi
docker compose up --build
```

Open **http://localhost:3000**. No Docker? Run `npm install && npm start` (Node 20).

> This is a prototype. The phone call is **simulated in your browser** with the microphone and speaker. Real phone calls are the Round 3 build.

## 60-second demo

| Step | Do this | What happens |
|---|---|---|
| 1 | Pick a language in the top pill. | Hindi, Kannada or English. |
| 2 | Tap the **wave** button (top right). | The app speaks first and asks about your tablet. |
| 3 | Say **"haan, le li"**. | Dose logged as Taken. |
| 4 | Start another call, say **"nahi"**. | It calls back (15 seconds in demo mode). After 3 tries: Missed, family alerted. |
| 5 | Say **"chakkar aa raha hai"** (I feel dizzy). | Emergency alert for the family. Elder told to dial 108. |
| 6 | Say **"agli goli kab hai"** (next tablet?). | Answers from the real schedule. |
| 7 | Open **Dose History** (top left). | Doses, alerts and the weekly summary. |

**No microphone?** Use the chat button (bottom left) to type the same words, or open **Demo scripts** (Family Setup page, or the menu during a call): normal yes, noisy room, Hinglish mix, emergency.
**Tip:** use headphones so the app does not hear itself. **Reset demo data** is on the Family Setup page.

<p align="center">
  <img src="docs/img/ui-pieces.png" alt="The orb listens, you tap and speak, the screen shows what it heard" width="100%">
</p>

## What the elder can say

| Intent | Hindi / Hinglish | English | Result |
|---|---|---|---|
| Took it | haan, le li, ho gaya | yes, I took it | Taken |
| Not yet | nahi, abhi nahi | not yet | Calls back, up to 3 tries |
| Next tablet | agli goli kab hai | when is my next tablet | Answers from the schedule |
| Today's count | aaj kitni goli li | how many tablets today | Taken of total, and how many left |
| Stock low | goli khatam ho rahi hai | my tablets are finishing | Family told |
| Unwell | chakkar aa raha hai, seene mein dard | I feel dizzy, chest pain | Family alerted at once, dial 108 |
| Message | bete ko bolo main theek hoon | tell my son I am fine | Message sent to family |
| Medical question | double dose le lu? | can I take two? | "Ask your doctor". No dose advice |
| Stop | mat karo phone | stop calling | Calls stop, family told |
| Someone else answers | dada so rahe hain | he is sleeping | Calls back later |

Kannada works too (for example "ಹೌದು ತಗೊಂಡೆ"). Tamil and Telugu yes/no words are recognised.

## How a reminder call works

<p align="center">
  <img src="docs/img/flow.png" alt="Flowchart of a reminder call" width="100%">
</p>

The key rule: **it never guesses.**

<p align="center">
  <img src="docs/img/guard.png" alt="Confidence meter: below 0.6 ask again, 0.6 to 0.8 confirm, above 0.8 log it" width="100%">
</p>

## How it fits together

<p align="center">
  <img src="docs/img/architecture.png" alt="Architecture: elder, browser, Express server, family dashboard, and the Round 3 phone-call layer" width="100%">
</p>

| Part | Choice | Why |
|---|---|---|
| Server | Node 20, Express 4.19 | Small and quick to start |
| Front end | Plain JavaScript, no bundler | Nothing to build, fewer things to break |
| Voice | Web Speech API (listen) and speechSynthesis (speak) | Free, no key |
| Understanding | Rule-based intents in Hindi, Kannada, English; optional Gemini fallback | Works offline, easy to test, never needs a key |
| Data | JSON file store | No database to run |
| Packaging | Docker Compose, port 3000 | One command |

## Why voice comes first

- Anyone who can answer a phone call can use it. No reading, typing or app.
- Regional languages and Hinglish are how elders really speak. Menus and forms are what shut them out.
- Voice carries tone, so confusion or distress can be noticed. A button tap cannot show that.

## Honest limits

- The call is simulated in the browser. Real telephony is next.
- Speech recognition runs through your browser's speech service (in Chrome, provided by Google). Chrome and Edge work best. Kannada voice output depends on the voices installed on your device. The text is always shown.
- The elder needs any working phone. We state this openly.
- It understands a defined set of everyday requests. Anything else gets a polite "I did not understand" and a hint of what to ask.
- Not a medical device. No diagnosis, no dose advice.

## Configuration (all optional)

The app starts with none of these. A feature that needs a key shows "key not set".

| Variable | Purpose |
|---|---|
| `PORT` | Server port (default 3000) |
| `RATE_LIMIT_MAX` | Requests per minute per IP (default 300) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional smarter fallback for unclear sentences |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Reserved for real phone calls (not used in the prototype) |

Copy `.env.example` to `.env` only if you want these.

| Command | What it does |
|---|---|
| `docker compose up --build` | Build and run on port 3000 |
| `docker compose down` | Stop |
| `npm test` | Run the automated tests (intents, dialogue, API) |

## Project docs

| Doc | What is inside |
|---|---|
| [PRD](docs/PRD.md) | Product, users, features |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | How the pieces connect |
| [API](docs/API.md) | Endpoints and spoken lines |
| [DESIGN](docs/DESIGN.md) | Look and feel |
| [DATABASE](docs/DATABASE.md) | Data model |
| [SECURITY](docs/SECURITY.md) | Privacy and safety |
| [TESTING](docs/TESTING.md) | Test plan and checklist |
| [DECISIONS](docs/DECISIONS.md) | Why we chose what we chose |

## What comes next

| Now | Round 3 | After that |
|---|---|---|
| Browser-simulated call, Hindi, Kannada, English | Real phone calls, Indic speech services, a scheduler, WhatsApp or SMS alerts | Pilot with families in Bengaluru, then Tamil and Telugu |

## Team

**Team Dhwani**, Karnataka. Lead: Manish Raturi. Built for the Wispr Flow x Scaler hackathon, 27 to 30 November 2026.
