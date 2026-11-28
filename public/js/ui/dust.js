/*
 * dust.js — star sparkles and the atmosphere layers every screen shares.
 *
 * Two fields and nothing else: sparkles inside the top-right light ray, and a
 * halo of sparkles hugging the orb. Both are bright pinpoints rather than soft
 * dots, so the dust reads as lit air inside the beam, and nothing is drawn in
 * the empty middle of the screen (no sparkles over the title, the prompt or the
 * controls). History and Setup have no orb, so they get the ray only, aimed at
 * the search bar and kept inside the top quarter where their light lives.
 *
 * Each screen owns one full-screen canvas, created with its glow layer by
 * `createAtmosphere`.
 */

/* --- G4 knobs: the only tuning values; change these, not the maths ------ */
export const DUST_RAY_COUNT = 150;
export const DUST_ORB_COUNT = 70;
export const DUST_MAX_ALPHA = 1;
export const DUST_MAX_SIZE = 1.8;

/* Total particle budget; kept as an export for callers that report it. */
export const DUST_COUNT = DUST_RAY_COUNT + DUST_ORB_COUNT;

/* Ray geometry: density falls off along the beam, so most dust stays near the
   bright corner. `1.05` runs just past the orb's centre, where the disc test
   starts rejecting the particles that would land on the sphere. */
const RAY_REACH = 1.05;
const RAY_SIGMA_NEAR = 0.05; // perpendicular spread at the corner, × width
const RAY_SIGMA_FAR = 0.15; // …and at the far end
const RAY_ATTEMPTS = 40;

/* Orb halo: a ring of dust starting just clear of the sphere. It is denser on
   the side facing the corner because that is where the light comes from. */
const ORB_CLEARANCE = 6;
const ORB_SPREAD = 0.9; // × radius
const ORB_REACH = 1.5; // the gaussian tail is capped: dust must stay *around* the orb
const ORB_FACING_SHARE = 0.45; // acceptance on the dark side
const ORB_FACING_BOOST = 0.55; // …plus this much toward the corner
const BELOW_ORB = 1.5; // never further than 1.5 R under the centre

/* Look: 1px pinpoints, 12% of them warm pink, 20% carrying the soft glow. */
const DUST_RGB = '235, 225, 255';
const PINK_RGB = '255, 205, 235';
const PINK_SHARE = 0.12;
const GLOW_SHARE = 0.2;
const MIN_SIZE = 0.6;
const MIN_ALPHA = 0.5;
const WOBBLE_PX = 0.4;
const SPRITE_PX = 24;
const MAX_DPR = 2;

/* Where the dust may appear. `full` follows the orb (Voice Home); `top` has no
   orb and aims at the search bar on Dose History and Family Setup. */
const SCOPES = {
  full: { orb: true },
  top: { orb: false, aimX: 0.62, aimY: 0.16, yEnd: 0.28 }
};

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/**
 * One full-screen atmosphere: the corner glow plus its sparkle canvas.
 * Returns a fragment to prepend to a screen root, and the teardown for them.
 * @param {'full' | 'top'} scope
 */
export function createAtmosphere(scope = 'full') {
  const glow = document.createElement('div');
  glow.className = scope === 'top' ? 'screen-glow screen-glow--history' : 'screen-glow';

  const canvas = document.createElement('canvas');
  canvas.className = 'screen-dust';
  canvas.setAttribute('aria-hidden', 'true');

  const fragment = document.createDocumentFragment();
  fragment.append(glow, canvas);

  const dust = startDust(canvas, { scope });
  return { el: fragment, stop: () => dust.stop(), relayout: () => dust.relayout() };
}

/** One 24×24 glow sprite, rendered once per field instead of per particle. */
function makeGlowSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = SPRITE_PX;
  const ctx = sprite.getContext('2d');
  if (!ctx) return null;
  const half = SPRITE_PX / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.3, 'rgba(190, 150, 255, 0.45)');
  gradient.addColorStop(1, 'rgba(190, 150, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  return sprite;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ scope?: 'full' | 'top' }} options
 */
export function startDust(canvas, { scope = 'full' } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('[dust] 2d context unavailable');
    return { stop() {}, relayout() {} };
  }

  const zone = SCOPES[scope] || SCOPES.full;
  const sprite = makeGlowSprite();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;

  let particles = [];
  let width = 0;
  let height = 0;
  let raf = 0;

  /* The orb's box, in canvas coordinates — every rejection test uses it. */
  let orb = { cx: 0, cy: 0, r: 0 };
  let aim = { x: 0, y: 0 };
  let yEnd = Infinity;

  /* Gaussian-ish: three uniforms beat a normal distribution into shape, and it
     is much cheaper than Box–Muller for the thousands of spawns a resize does. */
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

  /**
   * Read the orb and the beam's aim point from the DOM. Called on resize and
   * whenever the running state changes the orb's size.
   */
  function layout() {
    const canvasBox = canvas.getBoundingClientRect();
    const orbEl = zone.orb ? document.querySelector('.orb-wrap') : null;
    const orbBox = orbEl ? orbEl.getBoundingClientRect() : null;

    if (orbBox && orbBox.width > 0) {
      orb = {
        cx: orbBox.left - canvasBox.left + orbBox.width / 2,
        cy: orbBox.top - canvasBox.top + orbBox.height / 2,
        r: orbBox.width / 2
      };
      aim = { x: orb.cx, y: orb.cy };
      yEnd = Infinity;
      return;
    }

    // No sphere on this screen: aim the beam at the search bar header and keep
    // the field inside the top band, where that screen's glow sits.
    orb = { cx: canvasBox.width / 2, cy: canvasBox.height * 0.45, r: 0 };
    aim = {
      x: (zone.aimX ?? 0.62) * canvasBox.width,
      y: (zone.aimY ?? 0.16) * canvasBox.height
    };
    yEnd = (zone.yEnd ?? 0.28) * canvasBox.height;
  }

  function makeParticle(x, y) {
    return {
      x,
      y,
      r: (MIN_SIZE + Math.random() * (DUST_MAX_SIZE - MIN_SIZE)) / 2,
      alpha: MIN_ALPHA + Math.random() * (DUST_MAX_ALPHA - MIN_ALPHA),
      speed: 0.8 + Math.random() * 1.6, // twinkle, radians per second
      phase: Math.random() * Math.PI * 2,
      wobble: 0.8 + Math.random() * 2,
      wobblePhase: Math.random() * Math.PI * 2,
      glow: Math.random() < GLOW_SHARE,
      pink: Math.random() < PINK_SHARE
    };
  }

  /** A particle inside the beam, clear of the orb and of the text zones. */
  function spawnRayParticle() {
    const dx = aim.x - width;
    const dy = aim.y;
    const len = Math.hypot(dx, dy) || 1;

    for (let attempt = 0; attempt < RAY_ATTEMPTS; attempt++) {
      const t = Math.pow(Math.random(), 1.6) * RAY_REACH;
      const sigma = (RAY_SIGMA_NEAR + (RAY_SIGMA_FAR - RAY_SIGMA_NEAR) * t) * width;
      const offset = gauss() * sigma;
      const x = width + dx * t + (-dy / len) * offset;
      const y = dy * t + (dx / len) * offset;

      if (y > yEnd) continue;
      if (y > orb.cy + orb.r * BELOW_ORB) continue;
      if (orb.r && Math.hypot(x - orb.cx, y - orb.cy) < orb.r + ORB_CLEARANCE) continue;
      return makeParticle(x, y);
    }
    return null;
  }

  /** A particle hugging the sphere, denser on the corner-facing side. */
  function spawnOrbParticle() {
    if (!orb.r) return null;
    const toCorner = Math.atan2(-orb.cy, width - orb.cx);

    for (let attempt = 0; attempt < RAY_ATTEMPTS; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const facing = Math.max(0, Math.cos(angle - toCorner));
      if (Math.random() > ORB_FACING_SHARE + ORB_FACING_BOOST * facing) continue;

      const spread = Math.min(Math.abs(gauss()), ORB_REACH) * orb.r * ORB_SPREAD;
      const radius = orb.r + ORB_CLEARANCE + spread;
      const x = orb.cx + Math.cos(angle) * radius;
      const y = orb.cy + Math.sin(angle) * radius;
      if (y > orb.cy + orb.r * BELOW_ORB) continue;
      return makeParticle(x, y);
    }
    return null;
  }

  function spawnParticles() {
    particles = [];
    for (let i = 0; i < DUST_RAY_COUNT; i++) {
      const particle = spawnRayParticle();
      if (particle) particles.push(particle);
    }
    if (!zone.orb) return;
    for (let i = 0; i < DUST_ORB_COUNT; i++) {
      const particle = spawnOrbParticle();
      if (particle) particles.push(particle);
    }
  }

  /* Time drives the twinkle and the ±0.4px wobble only: positions never drift,
     so the field stays where the light is. */
  function paint(time) {
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    for (const p of particles) {
      const alpha = clamp(p.alpha * (0.55 + 0.45 * Math.sin(time * p.speed + p.phase)));
      if (alpha <= 0.01) continue;

      const x = p.x + Math.sin(time * p.wobble + p.wobblePhase) * WOBBLE_PX;
      const y = p.y + Math.cos(time * p.wobble * 0.9 + p.wobblePhase) * WOBBLE_PX;

      if (p.glow && sprite) {
        // 4× the dot, so the glow bleeds out without a hard core.
        const size = p.r * 8;
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
        continue;
      }

      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(${p.pink ? PINK_RGB : DUST_RGB}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function step(ts) {
    // Rebuilt shell (language change) or route change: stop instead of leaking.
    if (!canvas.isConnected) {
      raf = 0;
      return;
    }
    raf = window.requestAnimationFrame(step);
    if (document.hidden) return;
    paint(ts / 1000);
  }

  function stop() {
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
  }

  function start() {
    stop();
    if (reduce.matches) {
      paint(0.4);
      return;
    }
    raf = window.requestAnimationFrame(step);
  }

  function resize() {
    // `clientWidth` is 0 until the screen is inserted; the observer calls back.
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    layout();
    spawnParticles();
    start();
  }

  /* The orb changes size mid-route (idle → call), so the caller re-reads the
     geometry instead of waiting for a canvas resize that may never come. */
  function relayout() {
    if (!width || !height) return;
    layout();
    spawnParticles();
    if (reduce.matches) paint(0.4);
  }

  const onMotionChange = () => start();
  observer?.observe(canvas);
  reduce.addEventListener('change', onMotionChange);
  resize();

  return {
    relayout,
    stop() {
      stop();
      observer?.disconnect();
      reduce.removeEventListener('change', onMotionChange);
    }
  };
}
