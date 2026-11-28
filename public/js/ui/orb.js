/*
 * orb.js — hero orb + ring (DESIGN.md §4, §9).
 *
 * The sphere is a per-pixel fluid sphere: every frame is written into one small
 * offscreen ImageData (160px on Voice Home, 64px on the running screen, 32px in
 * the reply-card logo) and then scaled up with high smoothing. That upscale is
 * what produces the soft, glossy reference look — a domain-warped flow field
 * over the unit disc gives the ribbons, the rim is lit cool (blue/cyan) from the
 * top-left against warm violet/magenta at the bottom-right, and a specular dot
 * plus rim light close it off as glass.
 *
 * Nothing is allocated inside the pixel loop: the colour accumulators are three
 * module-scope buffers reused for every pixel of every frame.
 *
 * `createOrb({ size })` keeps its original contract (`el`, `setState`,
 * `getState`) because home.js builds the screens with it; only the internals
 * changed.
 */

export const ORB_STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];

/* --- U6 knobs: the only tuning values; change these, not the maths ------ */
export const ORB_FLOW_SPEED = 0.5;
export const ORB_RIM_STRENGTH = 1.25;
export const ORB_DARKNESS = 1.0;
export const ORB_STREAKS = 0.85;

/* How much faster the flow runs while the call is active. */
const STATE_SPEED = { idle: 1, listening: 1.8, thinking: 3.2, speaking: 1.4, error: 1 };

/* Sphere palette: `night` is the unlit glass, the rest are the lit ribbons. */
const P = {
  night: [4, 1, 20],
  blue: [59, 130, 246],
  cyan: [103, 232, 249],
  violet: [124, 58, 237],
  magenta: [217, 70, 239],
  pink: [249, 168, 212],
  lav: [214, 200, 255],
  white: [255, 255, 255]
};

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const mixTo = (o, a, b, t) => {
  o[0] = a[0] + (b[0] - a[0]) * t;
  o[1] = a[1] + (b[1] - a[1]) * t;
  o[2] = a[2] + (b[2] - a[2]) * t;
};

/* Source resolution and frame rate per rendered size. */
const SIZE_PRESETS = {
  140: { res: 160, fps: 30 },
  104: { res: 64, fps: 30 },
  14: { res: 32, fps: 10 }
};
const MINI_SIZE = 14;
const MAX_DPR = 2;
const ERROR_FLASH_MS = 1000;

/**
 * One sphere on one canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {{ res: number, fps: number }} preset
 */
function createSphere(canvas, { res, fps }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('[orb] 2d context unavailable');
    return { setState() {}, start() {}, stop() {}, resize() {} };
  }

  const off = document.createElement('canvas');
  off.width = off.height = res;
  const octx = off.getContext('2d');
  const img = octx.createImageData(res, res);

  /* Reused accumulators — the pixel loop must not allocate. */
  const col = [0, 0, 0];
  const cool = [0, 0, 0];
  const warm = [0, 0, 0];

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'idle';
  let phase = 3;
  let last = 0;
  let raf = 0;

  /** Fill `img` for flow time `t` (one pass over the unit disc). */
  function shade(t) {
    const d = img.data;
    let i = 0;
    for (let j = 0; j < res; j++) {
      const y = ((j + 0.5) / res) * 2 - 1;
      for (let k = 0; k < res; k++, i += 4) {
        const x = ((k + 0.5) / res) * 2 - 1;
        const r2 = x * x + y * y;
        if (r2 >= 1) {
          d[i + 3] = 0;
          continue;
        }
        const r = Math.sqrt(r2);
        const z = Math.sqrt(1 - r2);
        const sx = x * 1.5;
        const sy = y * 1.5;
        const sz = z * 1.5;
        // Domain-warped flow over the sphere: three sines feeding each other,
        // so the ribbons curl instead of sliding in straight lines.
        const wx = sx + 0.55 * Math.sin(sy * 2.1 + t * 1.3 + 1.7 * Math.sin(sz * 1.9 - t * 0.9));
        const wy = sy + 0.55 * Math.sin(sz * 2.3 - t * 1.1 + 1.3 * Math.sin(sx * 2.0 + t * 1.2));
        const wz = sz + 0.55 * Math.sin(sx * 1.9 + t * 1.5 + 1.5 * Math.sin(sy * 2.2 - t * 0.7));
        const v =
          (Math.sin(wx * 2.4 + wy * 1.7 + t * 1.7) +
            0.8 * Math.sin(wy * 2.2 - wz * 1.9 - t * 1.4) +
            0.6 * Math.sin(wz * 2.6 + wx * 1.5 + t * 1.2)) /
          2.4; // -1..1
        const u = 0.5 + 0.5 * v;
        const rim = Math.pow(r, 2.2);
        const dir = -(x + y) * 0.7; // + top-left, - bottom-right
        const m = clamp(0.5 + dir * 0.9 + v * 0.35); // 1 = cool, 0 = warm
        mixTo(cool, P.blue, P.cyan, smooth(0.45, 1, u));
        mixTo(warm, P.violet, P.magenta, smooth(0.35, 1, u));
        mixTo(warm, warm, P.pink, smooth(0.8, 1, u) * rim * 0.6);
        mixTo(col, warm, cool, m);
        const inten = clamp(
          0.1 * ORB_DARKNESS +
            0.95 * ORB_RIM_STRENGTH * rim * (0.35 + 0.65 * u) +
            0.3 * Math.max(0, v) * (0.4 + 0.6 * r)
        );
        mixTo(col, P.night, col, inten);
        const streak = Math.pow(1 - Math.abs(Math.sin(wx * 3.0 + wy * 2.2 + t * 1.6)), 14) * rim * ORB_STREAKS;
        mixTo(col, col, P.lav, streak);
        mixTo(col, col, P.lav, clamp(smooth(0.86, 1, r) * (0.3 + 0.45 * Math.abs(dir)))); // rim light
        const dx = x + 0.35;
        const dy = y + 0.45;
        mixTo(col, col, P.white, 0.16 * Math.exp(-(dx * dx + dy * dy) / 0.03)); // soft specular
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 255 * clamp((1 - r) * res * 0.5); // anti-aliased edge
      }
    }
  }

  function draw() {
    shade(phase);
    octx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }

  function tick(ts) {
    // The shell is rebuilt on a language/state change: stop instead of leaking.
    if (!canvas.isConnected) {
      raf = 0;
      return;
    }
    raf = window.requestAnimationFrame(tick);
    if (document.hidden || ts - last < 1000 / fps) return;
    const dt = last ? Math.min((ts - last) / 1000, 0.1) : 0;
    last = ts;
    phase += dt * ORB_FLOW_SPEED * (STATE_SPEED[state] || 1);
    draw();
  }

  function stop() {
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
  }

  function start() {
    if (raf) return;
    if (reduce.matches) {
      draw();
      return;
    }
    last = 0;
    raf = window.requestAnimationFrame(tick);
  }

  /** Match the backing store to the CSS box; also restarts after a cold load. */
  function resize() {
    const cssWidth = canvas.clientWidth || canvas.getBoundingClientRect().width;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const side = Math.round(cssWidth * dpr) || res;
    if (canvas.width !== side) canvas.width = side;
    if (canvas.height !== side) canvas.height = side;
    // A frame can run before the screen is inserted; without this the loop
    // would stop with a blank canvas and never come back.
    if (canvas.isConnected) start();
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  observer?.observe(canvas);

  const onMotionChange = () => {
    stop();
    resize();
  };
  reduce.addEventListener('change', onMotionChange);

  resize();
  if (!observer) window.requestAnimationFrame(() => resize());

  return {
    setState(next) {
      state = ORB_STATES.includes(next) ? next : 'idle';
    },
    resize,
    start,
    stop,
    destroy() {
      stop();
      observer?.disconnect();
      reduce.removeEventListener('change', onMotionChange);
    }
  };
}

/**
 * @param {{ size?: 140 | 104 | 14 }} options
 * @returns {{ el: HTMLElement, setState: (state: string) => void, getState: () => string, destroy: () => void }}
 */
export function createOrb({ size = 140 } = {}) {
  const preset = SIZE_PRESETS[size] || SIZE_PRESETS[140];
  const mini = size === MINI_SIZE;

  const host = document.createElement(mini ? 'span' : 'div');
  host.className = mini ? 'orb orb--mini' : 'orb';

  const canvas = document.createElement('canvas');
  canvas.className = 'orb__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const sphere = createSphere(canvas, preset);

  /* The 14px logo has no state cues and no ring — it is a static mark. */
  if (mini) {
    return { el: host, setState() {}, getState: () => 'idle', destroy: sphere.destroy };
  }

  const wrap = document.createElement('div');
  wrap.className = size === 104 ? 'orb-wrap orb-wrap--sm' : 'orb-wrap';

  const ring = document.createElement('div');
  ring.className = 'orb-ring';

  wrap.append(host, ring);

  let current = 'idle';
  let errorTimer = null;

  function clearCueClasses() {
    for (const state of ORB_STATES) {
      if (state !== 'idle') wrap.classList.remove(`orb-wrap--${state}`);
    }
  }

  function setState(next) {
    const state = ORB_STATES.includes(next) ? next : 'idle';
    if (state === current) return;

    clearCueClasses();
    if (errorTimer !== null) {
      window.clearTimeout(errorTimer);
      errorTimer = null;
    }

    current = state;
    sphere.setState(state);
    if (state !== 'idle') wrap.classList.add(`orb-wrap--${state}`);

    // The error ring flashes once, then the orb returns to idle (§9).
    if (state === 'error') {
      errorTimer = window.setTimeout(() => {
        errorTimer = null;
        clearCueClasses();
        current = 'idle';
        sphere.setState('idle');
      }, ERROR_FLASH_MS);
    }
  }

  return {
    el: wrap,
    setState,
    getState: () => current,
    destroy() {
      if (errorTimer !== null) window.clearTimeout(errorTimer);
      sphere.destroy();
    }
  };
}
