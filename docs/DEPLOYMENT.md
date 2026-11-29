# DEPLOYMENT.md — DawaiSaathi

## 1. Hosting
- **Graders run it locally** with Docker Compose (required). Port **3000**.
- **Optional live link** (small bonus): any HTTPS host that runs a Node/Docker container — Render, Railway, or Fly.io free tier. **HTTPS is mandatory**: browsers block the microphone on plain HTTP (except localhost).
- No domain needed; the host's default URL is fine.

## 2. Files to create
**Dockerfile**
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server/index.js"]
```
**docker-compose.yml**
```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - PORT=3000
    env_file:
      - path: .env
        required: false
    volumes:
      - ./data:/app/data
    restart: unless-stopped
```
(`env_file` with `required: false` lets the app start without a `.env`; if the Compose version in use rejects this syntax, remove `env_file` and pass variables under `environment:` using `${VAR:-}` defaults.)

**.env.example**
```
PORT=3000
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.8-flash
TWILIO_ACCOUNT_SID=your_sid_here
TWILIO_AUTH_TOKEN=your_token_here
TWILIO_FROM=+10000000000
```
**.dockerignore**: `node_modules`, `.git`, `.env`, `data/db.json`, `docs` (optional).
**.gitignore**: `node_modules`, `.env`, `data/db.json`.

## 3. Environment variables
| Variable | Required | Meaning |
|---|---|---|
| PORT | no | default 3000 |
| GEMINI_API_KEY | no | enables Gemini intent fallback (F14) |
| GEMINI_MODEL | no | model name |
| TWILIO_* | no | reserved for future real calls; UI shows "key not set" |

## 4. Build and run steps
1. `docker compose up --build`
2. Wait for log `[server] listening on 3000`.
3. Open `http://localhost:3000` (Chrome/Edge).
4. Stop: `docker compose down`. Reset data: delete `data/db.json` or press **Reset demo data**.

## 5. Optional live deploy (Render example)
1. Push repo to GitHub (public).
2. Render → New → Web Service → connect repo → Runtime **Docker** → port 3000.
3. Add env vars only if you want extras. Deploy.
4. Open the HTTPS URL in Chrome; test the mic. Paste URL in the submit form.
5. Free tiers sleep when idle — open the link once just before submitting and keep it reachable until 2 Dec.

## 6. Pre-submit verification
Clean clone → compose up → main screen without keys → docs/TESTING.md §6 all ticked.
