# ARCHITECTURE.md — DawaiSaathi

## 1. Overall flow
1. Browser loads `public/index.html` (Voice Home). Server seeds data on first boot.
2. User taps **wave** button → `POST /api/call/start` → server creates a pending dose event, returns greeting text + language.
3. Browser speaks greeting (speechSynthesis), then listens (SpeechRecognition).
4. Final transcript + STT confidence → `POST /api/call/turn`.
5. Server classifies intent (rule-based; optional Gemini), applies Noise & Confidence Guard, updates dose/alerts, returns `{reply, state, ...}`.
6. Browser shows reply in glass card (word-highlighting) and speaks it. Loop until state is terminal.
7. Family views Dose History / Alerts at `#/history`.

## 2. Tech stack and reasons
| Layer | Choice | Reason |
|---|---|---|
| Runtime | **Node.js 20 (LTS)** | Single language, tiny Docker image |
| Server | **Express 4.19.2** | Simple, well known to weak coding models |
| Frontend | **Vanilla HTML/CSS/JS (ES modules), no bundler** | No build step = fewer failures, fast Docker |
| Storage | **JSON file** `data/db.json` (atomic write via `fs`) | No native modules, no DB container, trivial reset |
| Voice in | **Web Speech API** `SpeechRecognition` | Free, no key, supports hi-IN/kn-IN/en-IN in Chrome |
| Voice out | **speechSynthesis** | Free, no key |
| Intent | **Rule-based keyword classifier** (+ optional Gemini REST) | Works offline with no keys |
| Env | **dotenv 16.4.5** | `.env` optional |
| Tests | **node:test** (built-in) | Zero deps |
| Container | **Docker + Compose**, `node:20-alpine`, port **3000** | Hackathon requirement |
| Font | **Inter** via Google Fonts `<link>` with system fallback | Matches reference design |

## 3. Components and connections
```mermaid
flowchart LR
  Elder((Elder voice)) --> Mic[Browser mic + SpeechRecognition]
  Mic --> UI[public/js voice/callFlow.js]
  UI -->|fetch JSON| API[Express /api/*]
  API --> INT[lib/intent.js rule-based]
  INT -.optional.-> GEM[lib/gemini.js Gemini REST]
  API --> GUARD[Noise & Confidence Guard in lib/dialogue.js]
  GUARD --> STORE[lib/store.js db.json]
  API --> STORE
  STORE --> API
  API -->|reply text| UI
  UI --> TTS[speechSynthesis]
  TTS --> Elder
  Family((Family)) --> HIST[Dose History / Setup pages]
  HIST -->|fetch JSON| API
```
- **Authentication:** none (prototype, single demo household). See SECURITY.md.
- **Third-party services:** all optional: Gemini (intent fallback), Twilio (future; shown as "key not set").

## 4. Data flow (one turn)
`speech → transcript+sttConfidence → POST /api/call/turn → classify → guard → mutate store → {reply,state,doseStatus,alert} → UI renders + speaks → next listen or end`.

## 5. Folder and file structure
```
dawaisaathi/
├─ Dockerfile
├─ docker-compose.yml
├─ .env.example
├─ .dockerignore
├─ .gitignore
├─ package.json
├─ README.md
├─ docs/                      (all project .md files)
├─ server/
│  ├─ index.js                (Express bootstrap, static, routes)
│  ├─ routes/
│  │  ├─ health.js  profile.js  call.js  doses.js  alerts.js  demo.js
│  ├─ lib/
│  │  ├─ store.js             (load/save db.json, seed)
│  │  ├─ intent.js            (classify)
│  │  ├─ phrases.js           (spoken lines hi/kn/en)
│  │  ├─ dialogue.js          (turn state machine + guard)
│  │  ├─ summary.js           (weekly summary)
│  │  └─ gemini.js            (optional fallback)
│  └─ data/seed.json
├─ data/                      (runtime db.json — gitignored, Docker volume)
├─ public/
│  ├─ index.html
│  ├─ css/ tokens.css base.css components.css screens.css
│  ├─ js/
│  │  ├─ app.js router.js api.js state.js
│  │  ├─ voice/ stt.js tts.js callFlow.js
│  │  └─ ui/ orb.js dust.js  screens/ home.js history.js setup.js
│  └─ assets/icons/*.svg      (inline-able SVGs)
└─ tests/ intent.test.js dialogue.test.js api.test.js
```

## 6. Pages and routes
| Hash route | Page | Purpose |
|---|---|---|
| `#/` | **Voice Home** | Orb, mic, conversation, text fallback |
| `#/history` | **Dose History** | Alerts, weekly summary, dose list, search/filter |
| `#/setup` | **Family Setup** | Elder, language, family contact, medicines, demo controls |
API routes: see API.md.

## 7. State management
- Single plain object in `public/js/state.js` with `subscribe(fn)`/`set(partial)`.
- Keys: `lang`, `profile`, `callState` (`idle|listening|thinking|speaking|error`), `currentDoseId`, `attempt`, `transcript`, `replyText`, `alerts`, `doses`.
- Server is source of truth for doses/alerts; UI refetches after each turn.

## 8. Scale and performance
Prototype: single process, JSON file, <50 ms per request. Production path: Postgres, queue (BullMQ/Cloud Tasks) for scheduled calls, Twilio/Exotel for telephony, streaming STT (Indic models), per-elder timezone scheduler, horizontal API scaling. Documented in the pitch deck.

## 9. Error handling surfaces
Server returns `{error:{code,message}}`; UI shows a toast and keeps orb in `error` state for 2 s then `idle`. Never a blank screen.
