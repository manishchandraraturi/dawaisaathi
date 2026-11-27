/*
 * orb.js — hero orb + ring (DESIGN.md §4, §9).
 *
 * The sphere is drawn on a HiDPI canvas instead of a flat CSS gradient: a
 * midnight-navy core under 5–6 large, soft fluid blobs that drift on
 * independent non-harmonic sines. Because no two blobs share a period and none
 * of them follows a circle, the sphere reads as slow jelly/liquid (as in
 * refer.png) instead of a set of orbiting rings.
 *
 * State changes only the flow speed, brightness and swell — never the layout —
 * so a state swap mid-call does not repaint the whole screen.
 *
 * Colours are read from the :root tokens once, so no hex lives in this file.
 */

export const ORB_STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];

const TAU = Math.PI * 2;
const ERROR_FLASH_MS = 1000;
const MAX_DPR = 3;

/* Canvas cannot interpolate custom properties, so read the tokens up front. */
const TOKENS = {
  core: '--orb-core',
  indigo: '--indigo-900',
  cyan: '--cyan-300',
  prism: '--prism-white',
  ink: '--bg-0',
  orbCyan: '--orb-cyan',
  orbSky: '--orb-sky',
  orbBlue: '--orb-blue',
  orbMagenta: '--orb-magenta',
  orbFuchsia: '--orb-fuchsia',
  orbViolet: '--orb-violet',
  orbPeach: '--orb-peach'
};

/* Speed (flow units per second), brightness multiplier and breathing swell. */
const STATE_FLOW = {
  idle: { speed: 0.55, brightness: 1, swell: 0.012 },
  listening: { speed: 1.35, brightness: 1.24, swell: 0.03 },
  thinking: { speed: 2.1, brightness: 1.16, swell: 0.01 },
  speaking: { speed: 1.6, brightness: 1.3, swell: 0.05 },
  error: { speed: 0.9, brightness: 1, swell: 0 }
};

/*
 * Fluid blobs. `x`/`y` are offsets from the centre in orb radii, `radius` is the
 * blob's size in radii, `squash` flattens it into a soft sheet. Each blob drifts
 * on two sines with unrelated frequencies (`wx`/`wy`, never integer multiples),
 * so the shapes never settle into an orbit.
 */
const FLUID_BLOBS = [
  // Icy cyan wave hugging the top-left rim.
  { color: 'orbCyan', x: -0.36, y: -0.42, radius: 0.66, squash: 0.72, rotation: -0.7, alpha: 0.72,
    ax: 0.07, ay: 0.05, wx: 0.41, wy: 0.33, phase: 0.0, pulse: 0.1 },
  // Sky-blue mass along the left edge.
  { color: 'orbSky', x: -0.52, y: 0.1, radius: 0.55, squash: 1.15, rotation: 0.4, alpha: 0.66,
    ax: 0.06, ay: 0.08, wx: 0.29, wy: 0.44, phase: 2.1, pulse: 0.12 },
  // Electric blue pooling at the lower left.
  { color: 'orbBlue', x: -0.24, y: 0.52, radius: 0.5, squash: 0.85, rotation: -0.9, alpha: 0.62,
    ax: 0.08, ay: 0.05, wx: 0.35, wy: 0.27, phase: 4.3, pulse: 0.14 },
  // Magenta wave over the right shoulder.
  { color: 'orbMagenta', x: 0.5, y: -0.06, radius: 0.6, squash: 1.0, rotation: 0.2, alpha: 0.68,
    ax: 0.05, ay: 0.09, wx: 0.23, wy: 0.36, phase: 1.2, pulse: 0.12 },
  // Deep violet pool in the lower right.
  { color: 'orbViolet', x: 0.4, y: 0.46, radius: 0.6, squash: 0.78, rotation: -0.3, alpha: 0.72,
    ax: 0.07, ay: 0.06, wx: 0.31, wy: 0.19, phase: 3.4, pulse: 0.13 },
  // Fuchsia crest along the bottom.
  { color: 'orbFuchsia', x: 0.02, y: 0.64, radius: 0.45, squash: 0.65, rotation: 0.8, alpha: 0.6,
    ax: 0.06, ay: 0.05, wx: 0.26, wy: 0.41, phase: 5.2, pulse: 0.1 }
];

/* Dark navy pocket that keeps the middle of the sphere glassy and deep. */
const POCKET = { color: 'core', x: -0.18, y: 0.05, radius: 0.36, squash: 0.92, rotation: 0.5, alpha: 0.66,
  ax: 0.05, ay: 0.07, wx: 0.21, wy: 0.3, phase: 1.8, pulse: 0.08 };

/* Warm 11 o'clock specular on top of the fluid. */
const PEACH_SHEEN = { x: -0.34, y: -0.46, rx: 0.26, ry: 0.1, rotation: -0.8, alpha: 0.5, color: 'orbPeach' };

function readPalette() {
  const styles = window.getComputedStyle(document.documentElement);
  const palette = {};
  for (const [key, token] of Object.entries(TOKENS)) {
    palette[key] = styles.getPropertyValue(token).trim();
  }
  return palette;
}

/** `#rrggbb` / `#rgb` / `rgb()` token → the same colour with a new alpha. */
function withAlpha(color, alpha) {
  const value = String(color || '').trim();
  if (value.startsWith('#')) {
    const hex = value.length === 4 ? value.slice(1).replace(/./g, (c) => c + c) : value.slice(1);
    const int = Number.parseInt(hex, 16);
    if (Number.isNaN(int)) return 'transparent';
    return `rgba(${(int >> 16) & 255}, ${(int >> 8) & 255}, ${int & 255}, ${alpha})`;
  }
  if (value.startsWith('rgb')) {
    const parts = value.replace(/[^\d.,]/g, '').split(',').map(Number);
    return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`;
  }
  return value || 'transparent';
}

/**
 * One soft fluid blob: a radial gradient whose centre and radius both wander
 * on slow sines, squashed and slowly rotated so the edge never looks circular.
 */
function drawBlob(ctx, c, r, t, palette, brightness, blob) {
  const { color, x, y, radius, squash, rotation, alpha, ax, ay, wx, wy, phase, pulse } = blob;
  const cx = c + r * (x + ax * Math.sin(t * wx + phase));
  const cy = c + r * (y + ay * Math.sin(t * wy + phase * 1.7 + 1.3));
  const rad = r * radius * (1 + pulse * Math.sin(t * (wx * 0.8 + 0.17) + phase * 0.6));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation + 0.22 * Math.sin(t * 0.24 + phase));
  ctx.scale(1, squash);

  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, rad));
  grad.addColorStop(0, withAlpha(palette[color], alpha * brightness));
  grad.addColorStop(0.52, withAlpha(palette[color], alpha * 0.78 * brightness));
  grad.addColorStop(1, withAlpha(palette[color], 0));

  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, rad), 0, TAU);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

/**
 * Thin iridescent caustic gliding across the lower-right edge. Drawn as a run of
 * short arc segments whose alpha/size taper at both ends, so it has no blunt
 * start or end like a single stroked arc would.
 */
function drawCaustic(ctx, c, r, t, palette, brightness) {
  const segments = 16;
  const radius = 0.56 + 0.04 * Math.sin(t * 0.37);
  const start = (0.16 + 0.05 * Math.sin(t * 0.21)) * Math.PI;
  const span = 0.44 * Math.PI;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < segments; i += 1) {
    const a0 = start + (span * i) / segments;
    const a1 = start + (span * (i + 1)) / segments + 0.02;
    const fade = Math.sin((Math.PI * (i + 0.5)) / segments);
    ctx.beginPath();
    ctx.arc(c, c, r * radius, a0, a1);
    ctx.strokeStyle = withAlpha(palette.prism, 0.32 * fade * brightness);
    ctx.lineWidth = Math.max(1, r * 0.026 * fade);
    ctx.shadowBlur = r * 0.09;
    ctx.shadowColor = withAlpha(palette.prism, 0.26 * fade * brightness);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

/** Elongated prismatic specular streak, positioned relative to the orb radius. */
function drawSpecular(ctx, cx, cy, r, { x, y, rx, ry, rotation, alpha, color }) {
  ctx.save();
  ctx.translate(cx + x * r, cy + y * r);
  ctx.rotate(rotation);
  ctx.scale(1, ry / rx);

  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * r);
  grad.addColorStop(0, withAlpha(color, alpha));
  grad.addColorStop(0.5, withAlpha(color, alpha * 0.32));
  grad.addColorStop(1, withAlpha(color, 0));

  ctx.beginPath();
  ctx.arc(0, 0, rx * r, 0, TAU);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawRimArc(ctx, cx, cy, radius, from, to, color, alpha, lineWidth, glow) {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, from, to);
  ctx.strokeStyle = withAlpha(color, alpha);
  ctx.lineWidth = lineWidth;
  ctx.shadowBlur = glow;
  ctx.shadowColor = withAlpha(color, alpha * 0.9);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

/**
 * One frame. `t` is liquid time (advances at the state's speed), `brightness`
 * is eased towards the state target so listening/speaking glow in smoothly.
 */
function paint(ctx, px, t, palette, profile, brightness) {
  const c = px / 2;
  const r = c - 0.5;

  ctx.clearRect(0, 0, px, px);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, TAU);
  ctx.clip();

  // 1. Deep midnight-navy core; the fluid paints the colour on top.
  const core = ctx.createRadialGradient(c, c, r * 0.1, c, c, r * 1.05);
  core.addColorStop(0, palette.core);
  core.addColorStop(0.7, palette.core);
  core.addColorStop(1, withAlpha(palette.indigo, 0.85));
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, px, px);

  // 2. Jelly swell: the whole sphere breathes instead of orbiting.
  const swell = 1 + profile.swell * Math.sin(t * 2.7);
  ctx.translate(c, c);
  ctx.scale(swell, swell);
  ctx.translate(-c, -c);

  // 3. Luminous fluid: six blobs, each on its own pair of slow sines. Additive
  //    so overlaps read as soap film rather than as separate circles.
  ctx.globalCompositeOperation = 'lighter';
  for (const blob of FLUID_BLOBS) drawBlob(ctx, c, r, t, palette, brightness, blob);

  // 4. Dark navy pocket drifting through the middle keeps the centre glassy.
  ctx.globalCompositeOperation = 'source-over';
  drawBlob(ctx, c, r, t, palette, 1, POCKET);

  // 5. Cap shade: the reference sphere is dark along its top edge.
  const topShade = ctx.createLinearGradient(0, c - r, 0, c + r * 0.2);
  topShade.addColorStop(0, withAlpha(palette.ink, 0.42));
  topShade.addColorStop(0.45, withAlpha(palette.ink, 0.14));
  topShade.addColorStop(1, withAlpha(palette.ink, 0));
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, px, px);

  // 6. Warm 11 o'clock sheen, a soft prismatic highlight and the cruising
  //    caustic along the lower-right edge.
  ctx.globalCompositeOperation = 'lighter';
  drawSpecular(ctx, c, c, r, { ...PEACH_SHEEN, alpha: PEACH_SHEEN.alpha * brightness, color: palette[PEACH_SHEEN.color] });
  drawSpecular(ctx, c, c, r, {
    x: 0.46, y: 0.34, rx: 0.2, ry: 0.07, rotation: -0.35, alpha: 0.2 * brightness, color: palette.prism
  });
  drawCaustic(ctx, c, r, t, palette, brightness);

  // 7. Vignette: keeps the edges dark so the rim light reads as glass.
  ctx.globalCompositeOperation = 'source-over';
  const shade = ctx.createRadialGradient(c, c, r * 0.62, c, c, r);
  shade.addColorStop(0, withAlpha(palette.ink, 0));
  shade.addColorStop(0.78, withAlpha(palette.ink, 0.12));
  shade.addColorStop(1, withAlpha(palette.ink, 0.34));
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, px, px);

  // 8. Glass rim: a faint full circle plus brighter arcs where the light
  //    wraps the edge (icy white top-left, cyan bottom, warm peach opposite).
  ctx.globalCompositeOperation = 'screen';
  const rimWidth = Math.max(1, px * 0.009);
  drawRimArc(ctx, c, c, r - rimWidth / 2, 0, TAU, palette.prism, 0.22 * brightness, rimWidth, 0);
  drawRimArc(ctx, c, c, r - px * 0.022, Math.PI * 1.02, Math.PI * 1.56, palette.prism, 0.55 * brightness, Math.max(1, px * 0.016), px * 0.05);
  drawRimArc(ctx, c, c, r - px * 0.022, Math.PI * 0.12, Math.PI * 0.52, palette.cyan, 0.4 * brightness, Math.max(1, px * 0.014), px * 0.045);
  drawRimArc(ctx, c, c, r - px * 0.05, Math.PI * 1.3, Math.PI * 1.64, palette.orbPeach, 0.28 * brightness, Math.max(1, px * 0.01), px * 0.03);

  ctx.restore();
}

/**
 * @param {{ size?: 140 | 104 }} options
 * @returns {{ el: HTMLElement, setState: (state: string) => void, getState: () => string }}
 */
export function createOrb({ size = 140 } = {}) {
  const wrap = document.createElement('div');
  wrap.className = size === 104 ? 'orb-wrap orb-wrap--sm' : 'orb-wrap';

  const orb = document.createElement('div');
  orb.className = 'orb';

  const canvas = document.createElement('canvas');
  canvas.className = 'orb__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  orb.append(canvas);

  const ring = document.createElement('div');
  ring.className = 'orb-ring';

  wrap.append(orb, ring);

  const ctx = canvas.getContext('2d');
  const palette = readPalette();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;

  let cssSize = 0;
  let flow = 0;
  let brightness = STATE_FLOW.idle.brightness;
  let profile = STATE_FLOW.idle;
  let frameId = null;
  let lastTs = 0;
  let current = 'idle';
  let errorTimer = null;
  let attached = false;

  function resize() {
    const width = canvas.getBoundingClientRect().width || orb.clientWidth || size;
    if (!width) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const backing = Math.round(width * dpr);
    if (canvas.width !== backing) {
      canvas.width = backing;
      canvas.height = backing;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cssSize = width;
    // A cold load can run the first frame while the screen is still detached;
    // that frame stops the loop, so the observer restarts it once we have a box.
    if (frameId === null && !reducedMotion.matches && canvas.isConnected) {
      lastTs = 0;
      frameId = window.requestAnimationFrame(frame);
    }
    return true;
  }

  function paintStatic() {
    if (!resize()) return;
    paint(ctx, cssSize, 0.6, palette, profile, brightness);
  }

  function frame(ts) {
    if (!canvas.isConnected) {
      frameId = null;
      // Replaced by another screen → release the observer. Not inserted yet →
      // keep it, so the first layout restarts the loop instead of leaving the
      // canvas blank forever.
      if (attached) resizeObserver?.disconnect();
      return;
    }
    attached = true;
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    flow += dt * profile.speed;
    brightness += (profile.brightness - brightness) * Math.min(1, dt * 4);

    if (!cssSize && !resize()) {
      frameId = window.requestAnimationFrame(frame);
      return;
    }
    paint(ctx, cssSize, flow, palette, profile, brightness);
    frameId = window.requestAnimationFrame(frame);
  }

  function startAnimation() {
    stopAnimation();
    if (!ctx) {
      console.error('[orb] 2d context unavailable');
      return;
    }
    if (reducedMotion.matches) {
      paintStatic();
      return;
    }
    lastTs = 0;
    frameId = window.requestAnimationFrame(frame);
  }

  function stopAnimation() {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId);
      frameId = null;
    }
  }

  function onMotionChange() {
    startAnimation();
  }

  function clearStates() {
    for (const state of ORB_STATES) {
      if (state !== 'idle') wrap.classList.remove(`orb-wrap--${state}`);
    }
  }

  function setState(next) {
    const state = ORB_STATES.includes(next) ? next : 'idle';
    if (state === current) return;

    clearStates();
    if (errorTimer !== null) {
      window.clearTimeout(errorTimer);
      errorTimer = null;
    }

    current = state;
    profile = STATE_FLOW[state];
    if (state !== 'idle') wrap.classList.add(`orb-wrap--${state}`);

    // The error ring flashes once, then the orb returns to idle (§9).
    if (state === 'error') {
      errorTimer = window.setTimeout(() => {
        errorTimer = null;
        clearStates();
        current = 'idle';
        profile = STATE_FLOW.idle;
      }, ERROR_FLASH_MS);
    }
  }

  resizeObserver?.observe(orb);
  reducedMotion.addEventListener('change', onMotionChange);
  startAnimation();

  return {
    el: wrap,
    setState,
    getState: () => current
  };
}
