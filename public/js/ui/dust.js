/*
 * dust.js — star-dust particles and the atmosphere layers every screen shares.
 *
 * 85% of the particles sit in the diagonal band that runs from the top-right
 * corner towards the middle of the screen, with a gaussian spread across the
 * band, so the dust reads as lit air inside the beam rather than as an overlay.
 * The other 15% are scattered sparsely over the right half. Nothing is drawn in
 * the empty zone between the title and the controls: the band's alpha fades out
 * before it (and History/Setup use only the top quarter of the screen, because
 * their cards start right below the title).
 *
 * Each screen owns one full-screen canvas, created with its glow layer by
 * `createAtmosphere`.
 */

/* --- U6 knobs: the only tuning values; change these, not the maths ------ */
const DUST_COUNT = 240;
const DUST_MAX_ALPHA = 0.9;
const DUST_MAX_SIZE = 1.6;

/* Band: from just past the top-right corner to the middle of the screen. */
const BAND_END = { x: 0.45, y: 0.42 };
const BAND_SIGMA = 0.14; // perpendicular spread, fraction of the screen width
const BAND_SHARE = 0.85;
const FADE_FROM = 0.32; // alpha starts dropping here (fraction of the height)

/* A handful of larger, very faint dots give the field some depth. */
const LARGE_DOTS = 8;
const LARGE_SIZE = 2.5;
const LARGE_ALPHA = 0.15;

const DRIFT_MIN = 0.02; // px per 60fps frame, diagonally up-right
const DRIFT_MAX = 0.06;
const DUST_RGB = '214, 196, 255';
const PINK_RGB = '255, 200, 230';
const MAX_DPR = 2;
const FRAME_MS = 1000 / 60;

/* Where dust may appear: the whole beam on Voice Home, the top quarter on the
   screens whose content starts higher. */
const SCOPES = {
  full: { yEnd: 0.46, bandY: BAND_END.y },
  top: { yEnd: 0.25, bandY: 0.25 }
};

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * One full-screen atmosphere: the corner glow plus its star-dust canvas.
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
  return { el: fragment, stop: () => dust.stop() };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ scope?: 'full' | 'top' }} options
 */
export function startDust(canvas, { scope = 'full' } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('[dust] 2d context unavailable');
    return { stop() {} };
  }

  const zone = SCOPES[scope] || SCOPES.full;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;

  let dots = [];
  let bigDots = [];
  let width = 0;
  let height = 0;
  let raf = 0;
  let lastTs = 0;

  /* Box–Muller, called once per particle at spawn — never in the frame loop. */
  function gauss() {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function spawnPoint() {
    const endX = width * BAND_END.x;
    const endY = height * zone.bandY;

    // 15% scatter sparsely over the right half instead of following the beam.
    if (Math.random() > BAND_SHARE) {
      return { x: width * (0.5 + Math.random() * 0.5), y: Math.random() * endY };
    }

    // Density falls off along the beam: most dust stays near the bright corner.
    const t = Math.pow(Math.random(), 1.7);
    const bx = width + (endX - width) * t;
    const by = endY * t;

    // Offset perpendicular to the beam with a gaussian, so it thins out evenly.
    const dx = endX - width;
    const dy = endY;
    const len = Math.hypot(dx, dy) || 1;
    const offset = gauss() * BAND_SIGMA * width;
    return { x: bx + (-dy / len) * offset, y: by + (dx / len) * offset };
  }

  /* 1 inside the band, 0 past its fade — keeps the text zone clean. */
  function fadeAt(y) {
    return 1 - smooth(FADE_FROM * height, zone.yEnd * height, y);
  }

  function randomSize() {
    return (0.5 + Math.random() * (DUST_MAX_SIZE - 0.5)) / 2; // diameter → radius
  }

  function makeDot() {
    const point = spawnPoint();
    return {
      x: point.x,
      y: point.y,
      r: randomSize(),
      alpha: 0.25 + Math.random() * (DUST_MAX_ALPHA - 0.25),
      speed: 0.6 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      drift: DRIFT_MIN + Math.random() * (DRIFT_MAX - DRIFT_MIN),
      pink: Math.random() < 0.1
    };
  }

  function spawnDots() {
    dots = Array.from({ length: DUST_COUNT }, makeDot);
    bigDots = Array.from({ length: LARGE_DOTS }, () => {
      const point = spawnPoint();
      return { x: point.x, y: point.y, r: LARGE_SIZE / 2, alpha: LARGE_ALPHA };
    });
  }

  function paint(time) {
    ctx.clearRect(0, 0, width, height);

    for (const dot of dots) {
      const fade = fadeAt(dot.y);
      if (fade <= 0) continue;
      const alpha = dot.alpha * (0.6 + 0.4 * Math.sin(time * dot.speed + dot.phase)) * fade;
      ctx.fillStyle = `rgba(${dot.pink ? PINK_RGB : DUST_RGB}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const dot of bigDots) {
      const fade = fadeAt(dot.y);
      if (fade <= 0) continue;
      ctx.fillStyle = `rgba(${DUST_RGB}, ${(dot.alpha * fade).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function recycle(dot) {
    const fresh = makeDot();
    dot.x = fresh.x;
    dot.y = fresh.y;
    dot.r = fresh.r;
    dot.alpha = fresh.alpha;
    dot.pink = fresh.pink;
  }

  function step(ts) {
    // Rebuilt shell (language change) or route change: stop instead of leaking.
    if (!canvas.isConnected) {
      raf = 0;
      return;
    }
    raf = window.requestAnimationFrame(step);
    if (document.hidden) return;

    const dt = lastTs ? Math.min((ts - lastTs) / FRAME_MS, 3) : 1;
    lastTs = ts;

    for (const dot of dots) {
      dot.x += dot.drift * dt;
      dot.y -= dot.drift * 0.8 * dt;
      // Wrap back into the band from the top-right, so the field never empties.
      if (dot.x > width + 2 || dot.y < -2) recycle(dot);
    }
    for (const dot of bigDots) {
      dot.x += DRIFT_MIN * dt;
      dot.y -= DRIFT_MIN * 0.8 * dt;
      if (dot.x > width + 2 || dot.y < -2) {
        const fresh = spawnPoint();
        dot.x = fresh.x;
        dot.y = fresh.y;
      }
    }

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
    lastTs = 0;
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

    spawnDots();
    start();
  }

  const onMotionChange = () => start();
  observer?.observe(canvas);
  reduce.addEventListener('change', onMotionChange);
  resize();

  return {
    stop() {
      stop();
      observer?.disconnect();
      reduce.removeEventListener('change', onMotionChange);
    }
  };
}
