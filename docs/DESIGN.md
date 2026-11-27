# DESIGN.md — DawaiSaathi UI (matches the reference screenshot EXACTLY)

> **Source of truth.** The reference image shows 3 dark phone screens: (1) Voice Home with a glowing orb, (2) Running conversation with glass reply card, (3) Chat History list. Reproduce this look exactly. Values below are measured/estimated from that image; treat them as authoritative. Only placement and copy change for our app.

## 1. Look and feel
Dark, premium, "glass + glow". Pure-black screens with deep-violet atmospheric glow in the top-right, floating star-dust particles, a luminous iridescent **orb** as the hero, translucent **glass cards**, circular **icon buttons**, and one bright **violet mic button**. Calm, minimal, lots of black space. Dark mode only.

## 2. Backdrop and phone frame (desktop ≥ 481 px)
- Page backdrop: `linear-gradient(135deg, #F4D6CF 0%, #E6C3DB 35%, #CDB5E3 70%, #E9D8F0 100%)` plus `radial-gradient(60% 40% at 50% 100%, rgba(255,255,255,0.65), transparent 70%)`.
- Phone frame: **390 × 844 px**, radius **48px**, background `#000`, shadow `0 30px 80px rgba(80,40,120,0.25)`.
- Fake status bar inside frame (desktop only): "9:41" left (15px/600 white), signal/wifi/battery right; height 48px.
- Mobile (≤ 480 px): no frame, no backdrop, full-screen black app, real safe-area padding.

## 3. Color palette (CSS variables in `tokens.css`)
| Token | Hex / value | Use |
|---|---|---|
| `--bg-0` | `#000000` | Screen base |
| `--bg-1` | `#07040D` | Top of screen gradient |
| `--glow-violet` | `rgba(139,92,246,0.28)` | Top-right atmospheric glow |
| `--glow-plum` | `rgba(88,28,135,0.22)` | Left/centre soft glow |
| `--surface-glass` | `linear-gradient(135deg, rgba(255,255,255,0.10), rgba(255,255,255,0.03))` | Reply card, list cards |
| `--surface-pill` | `rgba(40,32,60,0.65)` | Top pills |
| `--surface-btn` | `#1A1426` | Round side buttons |
| `--surface-input` | `rgba(40,32,70,0.60)` | Search field |
| `--border` | `rgba(255,255,255,0.10)` | Card/pill borders |
| `--border-soft` | `rgba(255,255,255,0.08)` | Round buttons, list cards |
| `--border-ring` | `rgba(196,181,253,0.55)` | Orb ring, mic halo |
| `--text-1` | `#FFFFFF` | Primary text, spoken words |
| `--text-2` | `#A09BB0` | Muted previews |
| `--text-3` | `#77718A` | Not-yet-spoken words |
| `--text-4` | `#CFCADB` | Labels ("You"), times |
| `--violet-300` | `#C4B5FD` | Focus ring, halo |
| `--violet-400` | `#A78BFA` | Mic gradient mid |
| `--violet-500` | `#8B5CF6` | Mic gradient end, glow |
| `--violet-600` | `#7C3AED` | Orb swirl |
| `--indigo-900` | `#1E1B4B` | Orb deep core |
| `--orb-night` | `#0B0720` | Orb darkest |
| `--blue-500` | `#3B82F6` | Orb blue |
| `--cyan-300` | `#67E8F9` | Orb highlight |
| `--fuchsia-500` | `#D946EF` | Orb magenta |
| `--pink-300` | `#F9A8D4` | Orb specular |
| `--success` | `#34D399` | Dose taken |
| `--warning` | `#FBBF24` | Dose pending |
| `--error` | `#F87171` | Dose missed / emergency |
| `--neutral-chip` | `#94A3B8` | Dose unconfirmed |
| `--badge-bg` / `--badge-text` | `#F2F2F7` / `#111111` | Count badge |

Status chip = text in status colour + background at 15% alpha of same colour, radius 999px, padding 4×10px, 12px/600.

## 4. Gradients (exact)
**Screen background**
```css
background:
  radial-gradient(60% 40% at 85% 12%, var(--glow-violet), transparent 70%),
  radial-gradient(50% 35% at 20% 30%, var(--glow-plum), transparent 70%),
  linear-gradient(180deg, var(--bg-1) 0%, var(--bg-0) 55%);
```
**Orb** (diameter 140px on Voice Home, 104px on running state, 14px logo mini-orb in reply card)
```css
.orb { position:relative; width:140px; height:140px; border-radius:50%;
  background:
    radial-gradient(circle at 70% 80%, rgba(249,168,212,0.85) 0%, transparent 45%),
    radial-gradient(circle at 30% 25%, #67E8F9 0%, #3B82F6 18%, #1E1B4B 45%, #0B0720 72%);
  box-shadow: inset 0 0 18px rgba(255,255,255,0.35), 0 0 60px rgba(139,92,246,0.45); }
.orb::before { /* iridescent swirl */ content:""; position:absolute; inset:0; border-radius:50%;
  background: conic-gradient(from 200deg, #D946EF, #7C3AED, #2563EB, #06B6D4, #D946EF);
  mix-blend-mode: screen; opacity:.7; filter: blur(8px);
  animation: orb-swirl 20s linear infinite; }
.orb-ring { position:absolute; inset:-14px; border-radius:50%;
  border:1.5px solid var(--border-ring);
  box-shadow: 0 0 24px rgba(139,92,246,0.35), inset 0 0 18px rgba(139,92,246,0.25); }
```
**Mic button** (82px circle)
```css
.mic { width:82px; height:82px; border-radius:50%;
  background: radial-gradient(circle at 50% 30%, #C4B5FD 0%, #A78BFA 45%, #8B5CF6 100%);
  box-shadow: inset 0 0 0 1px rgba(196,181,253,0.5),
              0 0 40px rgba(139,92,246,0.65), 0 0 90px rgba(139,92,246,0.35); }
```
Halo: faint dotted ring (1.5px dots, `rgba(196,181,253,0.5)`, radius 56px) rotating at 30s/rev.
**Star-dust:** ~140 dots, 1–2px, `rgba(196,181,253,0.6)`, opacity 0.2–0.7, concentrated top-right, drifting upward 0.1 px/frame (canvas in `ui/dust.js`).

## 5. Typography
Font: **Inter** (400/500/600). Fallback: `system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Devanagari', 'Noto Sans Kannada', sans-serif`.
| Role | Size/Line | Weight | Color |
|---|---|---|---|
| Hero title ("How can I help you today?") | 34/40 | 500, -0.01em, centered | `--text-1` |
| "Say Something" prompt | 15/20 | 500 | `--text-1` |
| Top pill label | 15/20 | 500 | `--text-1` |
| "You" label | 14/20 | 400 | `--text-4` |
| User transcript | 24/30 | 500 | `--text-1` |
| Assistant name | 14/20 | 500 | `--text-4` |
| Assistant reply (card) | 26/34 | 500 | spoken `--text-1`, upcoming `--text-3` |
| Section header (Today/Yesterday) | 22/28 | 500 | `--text-1` |
| List title | 16/22 | 600 | `--text-1` |
| List preview | 14/20 | 400 | `--text-2` |
| Time ago | 12/16 | 400 | `--text-4` |
| Badge number | 12/16 | 600 | `--badge-text` |
| Status chip | 12/16 | 600 | status colour |
Minimum body text on any screen: 14px. Elder-facing text never below 24px.

## 6. Spacing and layout
Scale (px): 4, 8, 12, 16, 20, 24, 32, 48. Horizontal screen padding **16px**. Top bar height 44px, sits 8px under status bar. Radii: phone 48, cards 20, list cards 18, pills 999, round buttons 50%. Orb centred horizontally at ~y=380 on Voice Home; title 32px below orb; "Say Something" 80px below title; control row bottom-anchored 56px from bottom.

## 7. Pages (placement changes, style does not)
### 7.1 Voice Home (`#/`) — reference screen 1
- Top-left: 40px round button **History icon** (opens `#/history`). Style identical to reference chevron button.
- Top-centre: pill with **language dropdown** (e.g. "हिन्दी ▾") + small "BETA"-style chip reading "Demo". Opens menu: हिन्दी, ಕನ್ನಡ, English.
- Top-right: split pill — [active circle with **wave icon** = Start Reminder Call (F1)] + [**edit icon** → `#/setup`]. Active circle: `#C4B5FD → #A78BFA` gradient.
- Centre: orb + ring; below it hero title (localised).
- Prompt text "Say Something" (localised).
- Bottom row: left **chat** round button (Text Fallback F11), centre **mic** (82px), right **X** round button (cancel/end).
### 7.2 Running conversation — reference screen 2 (same route, state ≠ idle)
- Top-centre pill: "DawaiSaathi is Listening / Thinking / Speaking" (localised).
- Top-right: round "…" button (menu: History, Setup, Reset demo).
- Orb shrinks to 104px, aligned top-centre.
- Below: "You" label + transcript (24px). Below: **glass reply card** (radius 20, padding 18, border `--border`, gradient `--surface-glass`, soft violet top-right tint) with mini-orb + "DawaiSaathi" and reply text with **word-by-word highlight** as TTS speaks.
- Bottom: same row; mic icon becomes **pause icon** while listening/speaking.
### 7.3 Dose History (`#/history`) — reference screen 3
- Top: back chevron button (to `#/`), pill title "Dose History", right round button (chevron-style) = "Speak weekly summary".
- Search field (44px, radius 22) with placeholder "Search medicine…" + 44px round filter button (sliders icon; cycles status filter).
- Alerts block (if any): glass cards with red/amber dot, message, time.
- Section headers **Today / Yesterday**.
- List cards (72px): 44px circular avatar (pill icon on violet→indigo gradient), title = medicine ("BP tablet"), preview = "Taken at 8:02 am · Hindi", right: "1 Min Ago" style time + status chip (or count badge for attempts>1).
### 7.4 Family Setup (`#/setup`)
Same dark glass language: stacked glass cards — Elder (name, language select), Family contact, Medicines (rows: name, time, colour, shape, delete; "Add medicine"), Demo controls (retry seconds toggle, **Reset demo data**), Integrations status chips ("Gemini: key not set", "Real calls (Twilio): key not set"). Primary button = violet gradient (same as mic, pill-shaped, 48px high).

## 8. Components and states
| Component | Spec | States |
|---|---|---|
| Round icon button | 40px (top) / 56px (bottom), `--surface-btn`, border `--border-soft`, icon 22px white 90% | hover: border `--border`; active: scale .94 (120ms); focus: 2px `--violet-300` ring; disabled: 40% opacity |
| Pill | height 40px, `--surface-pill`, border `--border`, backdrop-filter blur(12px), padding 0 16px | default, open |
| Mic | see §4 | idle, listening (pulse ring), disabled (no STT → greyed + tooltip "Use chat") |
| Glass card | §7.2 | default, speaking (border `--border-ring`) |
| List card | §7.4 | default, pressed (bg +4% white) |
| Search input | 44px, radius 22, `--surface-input`, placeholder `--text-2` | focus ring |
| Primary button | pill 48px, mic gradient, text 15/600 black-ish `#120A24` | hover brighten 6%, active scale .98, loading spinner, disabled |
| Toast | bottom 120px, glass card, auto-hide 2.5s | info, error (red left border) |
| Menu | glass card under pill, items 44px | hover bg 6% white |
| Form fields | 48px, `--surface-input`, radius 14, label 12/16 `--text-4` | focus, error (border `--error`) |
| Status chip | §3 | taken, pending, missed, unconfirmed |

## 9. Orb states and animation
| State | Behaviour |
|---|---|
| idle | breathe: scale 1→1.04, 6s ease-in-out infinite; swirl 20s |
| listening | expanding ring pulse 1.4s ease-out (`rgba(167,139,250,0.4)`), swirl 12s |
| thinking | swirl 4s, slight brightness pulse |
| speaking | gentle scale pulse 0.9s, glow +15% |
| error | ring flashes `--error` once, then idle |
Screen transitions: fade + translateY(8px), 280ms ease-out. Button press 120ms. Word highlight: colour change 120ms. All motion off under `prefers-reduced-motion` (keep state colour changes only).

## 10. Icons and imagery
Inline SVG, stroke 1.75px, round caps/joins, 22px, Lucide-like style: `chevron-left`, `history`, `audio-lines`, `square-pen`, `message-circle`, `mic`, `pause`, `x`, `search`, `sliders-horizontal`, `more-horizontal`, `pill`. No photos; avatars are gradient circles with icon. No emoji in UI.

## 11. Responsiveness
| Width | Behaviour |
|---|---|
| ≤ 480 | Full-screen app, no frame/backdrop, orb 140px, safe-area padding |
| 481–1023 | Centred 390×844 phone frame on backdrop |
| ≥ 1024 | Same frame, centred; optional left-side caption text (Demo steps) hidden by default |
Use `100dvh`; never horizontal scroll.

## 12. Accessibility
Tap targets ≥ 48px (side buttons 56px). All spoken text also shown on screen (captions). `aria-live="polite"` on reply card; buttons have `aria-label`; visible focus ring `--violet-300`; contrast ≥ 4.5:1 for text (`--text-2` on black ≈ 7:1; `--text-3` is decorative-only for upcoming words); `prefers-reduced-motion` respected; keyboard: Space toggles mic, Esc cancels; `lang` attribute updates with language switch; text scales with browser font size.
