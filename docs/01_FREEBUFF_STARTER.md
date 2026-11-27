# 01_FREEBUFF_STARTER.md — How to start Freebuff (read once, then copy-paste)

## Setup (10 minutes)
1. Create folder `dawaisaathi/` and `git init`.
2. Create `dawaisaathi/docs/` and copy **all 15 .md docs** (PRD … PITCH_AND_DEMO) into it. Keep `README.md` in the repo root too (copy).
3. Open a terminal in `dawaisaathi/` and start Freebuff there (so it can read the repo).
4. Paste the **FIRST MESSAGE** below into Freebuff.
5. Open Gemini with `00_GEMINI_STARTER.md` pasted + the docs attached. Gemini gives you the numbered prompts (0.1, 0.2 …). Paste each one into Freebuff.
6. After every step that works: `git add -A && git commit -m "phase N step x"` (easy rollback if the model breaks something).

## FIRST MESSAGE (paste into Freebuff)
```
You are the coding agent for DawaiSaathi, a voice-first medicine reminder web app (Node 20 + Express 4.19.2 + vanilla JS, no bundler, JSON file storage, Docker Compose on port 3000, must start with NO keys and NO .env).

Before writing any code:
1. Read every file in /docs. Priority order: RULES.md, MEMORY.md, TASKS.md, DESIGN.md, ARCHITECTURE.md, API.md, DATABASE.md, PRD.md.
2. Reply with: (a) the current phase from MEMORY.md, (b) the 5 most important rules from RULES.md in your own words, (c) the folder structure you will create (from ARCHITECTURE.md), (d) any question you have. Do not write code yet.

Standing rules for this whole session:
- Work only on the step I give you. Max 3 files and 150 new lines per step.
- Never add libraries other than express 4.19.2 and dotenv 16.4.5. No frameworks, no bundlers, no native modules.
- Never invent files, functions, endpoints or CSS variables. Check the repo or the docs; if unsure, ask me.
- Follow docs/DESIGN.md exactly for all visuals (use the CSS variables, exact gradients).
- After each step: run the checks, show me the output, tick docs/TASKS.md, update docs/MEMORY.md.
- If you hit an error: read it fully, state the root cause in one sentence, fix the cause, re-run all earlier checks. After 2 failed attempts, stop and ask.
```

## PER-STEP PROMPT TEMPLATE (Gemini fills this in for you)
```
Read docs/RULES.md, docs/MEMORY.md and docs/TASKS.md first. Current phase: <N>, step <N.x>.

GOAL: <one sentence>
FILES: create/edit only <path1>, <path2>.
FOLLOW: docs/<doc>.md → <section>.
DETAILS: <exact values, JSON shapes, snippets>
DO NOT: add libraries, touch other files, add extra features, refactor.
CHECKS: run `<command>` → expect <result>.

When done, tick the boxes in docs/TASKS.md, add a log entry to docs/MEMORY.md, and show me the exact commands to test.
```

## If Freebuff goes off the rails
- Paste: "Stop. Revert your last change (`git checkout -- .`). Re-read docs/RULES.md. Redo only step <N.x>, touching only <files>."
- If it keeps failing: split the step in half, or paste the exact code skeleton and ask it only to fill the gaps.
- If context gets long/laggy: start a fresh Freebuff session and paste the FIRST MESSAGE again (MEMORY.md carries the state).

## Daily rhythm
Day 1: Phases 0–3 · Day 2: Phases 4–6 · Day 3: Phases 7–8 · 30 Nov: buffer + submit before evening.
