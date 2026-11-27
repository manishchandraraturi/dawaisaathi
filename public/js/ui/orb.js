/*
 * orb.js — hero orb + ring (DESIGN.md §4, §9).
 *
 * The sphere is drawn on a HiDPI canvas instead of a flat CSS gradient: a near
 * black-indigo core with four soft, slowly sliding iridescent bands reads as a
 * liquid soap bubble, which a static gradient cannot. State changes only the
 * flow speed, brightness and swell — never the layout — so a state swap mid-call
 * does not repaint the whole screen.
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
  night: '--orb-night',
  indigo: '--indigo-900',
  cyan: '--cyan-300',
  blue: '--blue-500',
  azure: '--conic-blue',
  fuchsia: '--fuchsia-500',
  violet: '--violet-600',
  violetLight: '--violet-400',
  pink: '--pink-300',
  prism: '--prism-white',
  ink: '--bg-0'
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
 * One band per ribbon: radius/width are fractions of the orb radius, squash
 * flattens the annulus into an ellipse, drift is its rotation speed. Two colours
 * per band give the iridescent edge.
 */
const RIBBONS = [
  { radius: 0.95, width: 0.26, squash: 0.5, tilt: 0.4, drift: 0.16, alpha: 0.55, a: 'cyan', b: 'blue' },
  { radius: 0.8, width: 0.3, squash: 0.36, tilt: 2.1, drift: -0.12, alpha: 0.52, a: 'fuchsia', b: 'violet' },
  { radius: 0.62, width: 0.24, squash: 0.66, tilt: 3.7, drift: 0.22, alpha: 0.45, a: 'violetLight', b: 'pink' },
  { radius: 1.02, width: 0.18, squash: 0.42, tilt: 5.2, drift: -0.19, alpha: 0.5, a: 'azure', b: 'cyan' }
];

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

/** Soft annulus band: alpha fades out on both radial edges, so no hard seams. */
function drawRibbon(ctx, { radius, width, squash, angle, alpha, from, to }) {
  ctx.save();
  ctx.rotate(angle);
  ctx.scale(1, squash);

  const grad = ctx.createRadialGradient(0, 0, Math.max(0, radius - width), 0, 0, radius + width);
  grad.addColorStop(0, withAlpha(from, 0));
  grad.addColorStop(0.34, withAlpha(from, alpha * 0.34));
  grad.addColorStop(0.62, withAlpha(from, alpha));
  grad.addColorStop(0.84, withAlpha(to, alpha * 0.78));
  grad.addColorStop(1, withAlpha(to, 0));

  ctx.beginPath();
  ctx.arc(0, 0, radius + width, 0, TAU);
  ctx.arc(0, 0, Math.max(1, radius - width), 0, TAU, true);
  ctx.fillStyle = grad;
  ctx.fill();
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

  // 1. Deep indigo black core — most of the sphere stays dark.
  const core = ctx.createRadialGradient(c + r * 0.18, c + r * 0.12, r * 0.05, c, c, r * 1.05);
  core.addColorStop(0, palette.core);
  core.addColorStop(0.55, palette.night);
  core.addColorStop(1, withAlpha(palette.indigo, 0.9));
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, px, px);

  // 2. Liquid ribbons: additive so overlaps light up like soap film.
  const swell = 1 + profile.swell * Math.sin(t * 3.4);
  const ox = c + Math.cos(t * 0.6) * r * 0.05;
  const oy = c + Math.sin(t * 0.5) * r * 0.04;

  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(c, c);
  ctx.scale(swell, swell);
  ctx.translate(-c, -c);

  RIBBONS.forEach((ribbon, index) => {
    const wobble = Math.sin(t * 0.55 + index * 1.7);
    ctx.save();
    ctx.translate(ox, oy);
    drawRibbon(ctx, {
      radius: r * (ribbon.radius + wobble * 0.03),
      width: r * ribbon.width,
      squash: ribbon.squash + wobble * 0.06,
      angle: ribbon.tilt + t * ribbon.drift,
      alpha: ribbon.alpha * brightness,
      from: palette[ribbon.a],
      to: palette[ribbon.b]
    });
    ctx.restore();
  });

  // 3. Warm pink bloom low in the bubble, as in the reference sphere.
  const bloom = ctx.createRadialGradient(ox + r * 0.28, oy + r * 0.4, 0, ox + r * 0.28, oy + r * 0.4, r * 0.85);
  bloom.addColorStop(0, withAlpha(palette.pink, 0.38 * brightness));
  bloom.addColorStop(0.5, withAlpha(palette.fuchsia, 0.2 * brightness));
  bloom.addColorStop(1, withAlpha(palette.fuchsia, 0));
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, px, px);

  // 4. Keep the upper half dark like the reference sphere: light lives low/right.
  ctx.globalCompositeOperation = 'source-over';
  const topShade = ctx.createLinearGradient(0, c - r, 0, c + r * 0.35);
  topShade.addColorStop(0, withAlpha(palette.ink, 0.7));
  topShade.addColorStop(0.55, withAlpha(palette.ink, 0.3));
  topShade.addColorStop(1, withAlpha(palette.ink, 0));
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, px, px);

  // 5. Prismatic specular streaks hugging the inner rim.
  ctx.globalCompositeOperation = 'lighter';
  drawSpecular(ctx, ox, oy, r, {
    x: -0.44, y: -0.42, rx: 0.3, ry: 0.12, rotation: -0.72, alpha: 0.42 * brightness, color: palette.prism
  });
  drawSpecular(ctx, ox, oy, r, {
    x: 0.38, y: 0.46, rx: 0.3, ry: 0.1, rotation: -0.5, alpha: 0.3 * brightness, color: palette.prism
  });
  drawSpecular(ctx, ox, oy, r, {
    x: 0.34, y: -0.34, rx: 0.22, ry: 0.09, rotation: 0.9, alpha: 0.2 * brightness, color: palette.cyan
  });

  // 6. Vignette: keeps the edges dark so the rim light reads as glass.
  ctx.globalCompositeOperation = 'source-over';
  const shade = ctx.createRadialGradient(c, c, r * 0.55, c, c, r);
  shade.addColorStop(0, withAlpha(palette.ink, 0));
  shade.addColorStop(0.8, withAlpha(palette.ink, 0.24));
  shade.addColorStop(1, withAlpha(palette.ink, 0.52));
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, px, px);

  // 7. Glass rim + bright inner arcs (top-left, bottom-right).
  ctx.globalCompositeOperation = 'screen';
  const rimWidth = Math.max(1, px * 0.01);
  drawRimArc(ctx, c, c, r - rimWidth / 2, 0, TAU, palette.prism, 0.3 * brightness, rimWidth, 0);
  drawRimArc(ctx, c, c, r - px * 0.026, Math.PI * 1.08, Math.PI * 1.62, palette.prism, 0.55 * brightness, Math.max(1, px * 0.015), px * 0.05);
  drawRimArc(ctx, c, c, r - px * 0.026, Math.PI * 0.1, Math.PI * 0.5, palette.cyan, 0.34 * brightness, Math.max(1, px * 0.013), px * 0.04);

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
    return true;
  }

  function paintStatic() {
    if (!resize()) return;
    paint(ctx, cssSize, 0.6, palette, profile, brightness);
  }

  function frame(ts) {
    if (!canvas.isConnected) {
      // The screen was replaced: stop drawing and drop the observers.
      frameId = null;
      resizeObserver?.disconnect();
      return;
    }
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
