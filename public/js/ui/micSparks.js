/*
 * micSparks.js — the bright sparkle field that drifts around the mic button.
 *
 * Every particle runs its own random walk (noise on the velocity, a random kick
 * now and then, speed-capped), so the field never settles into a ring or a
 * recognisable path. Two soft radial walls — INNER/OUTER — only nudge a spark
 * back towards the button; they add no circular motion of their own. A single
 * 24px sprite gives each spark its glow, and additive blending lets overlapping
 * sparks bloom instead of clipping.
 *
 * The canvas is decorative: it is 240px and absolutely centred, so it never
 * changes the controls row's layout and never takes a tap meant for the mic.
 */

/* --- G4 knobs: the only tuning values; change these, not the maths ------ */
export const MIC_SPARK_COUNT = 34;
export const MIC_SPARK_SPEED = 1;
export const MIC_SPARK_MAX_ALPHA = 1;

/* Distance from the mic centre, in px, and the CSS size of the canvas. */
const INNER = 52;
const OUTER = 94;
const SIZE = 240;
const SPRITE_PX = 24;
const MAX_DPR = 2;

/* How much faster the field moves per call state — same names the orb gets. */
const STATE_SPEED = { idle: 1, listening: 1.8, thinking: 1.4, speaking: 1.3, error: 1 };

/**
 * @param {HTMLCanvasElement} canvas the `.mic-sparks` element inside `.mic-wrap`
 * @returns {{ setState: (state: string) => void, destroy: () => void }}
 */
export function createMicSparks(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('[micSparks] 2d context unavailable');
    return { setState() {}, destroy() {} };
  }

  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  canvas.width = canvas.height = SIZE * dpr;
  canvas.style.width = canvas.style.height = `${SIZE}px`;

  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = SPRITE_PX;
  const spriteCtx = sprite.getContext('2d');
  if (!spriteCtx) {
    console.error('[micSparks] sprite context unavailable');
    return { setState() {}, destroy() {} };
  }
  const half = SPRITE_PX / 2;
  const glow = spriteCtx.createRadialGradient(half, half, 0, half, half, half);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.25, 'rgba(215, 190, 255, 0.7)');
  glow.addColorStop(0.6, 'rgba(160, 110, 240, 0.25)');
  glow.addColorStop(1, 'rgba(160, 110, 240, 0)');
  spriteCtx.fillStyle = glow;
  spriteCtx.fillRect(0, 0, SPRITE_PX, SPRITE_PX);

  const particles = Array.from({ length: MIC_SPARK_COUNT }, () => {
    const angle = Math.random() * Math.PI * 2;
    const radius = INNER + Math.random() * (OUTER - INNER);
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      size: 0.8 + Math.random() * 1.6,
      phase: Math.random() * 6.28,
      speed: 0.8 + Math.random() * 2,
      base: 0.55 + Math.random() * 0.45
    };
  });

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'idle';
  let raf = 0;
  let last = 0;

  /** One frame at `ts` (ms): move every spark, then paint the field. */
  function drawFrame(ts) {
    const dt = last ? Math.min((ts - last) / 16.67, 3) : 1;
    last = ts;
    const k = MIC_SPARK_SPEED * (STATE_SPEED[state] || 1);
    const time = ts / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, (SIZE * dpr) / 2, (SIZE * dpr) / 2);
    ctx.clearRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
    ctx.globalCompositeOperation = 'lighter';

    for (const p of particles) {
      // Random walk: the noise makes every spark's path unique and unrepeating.
      p.vx = (p.vx + (Math.random() - 0.5) * 0.08 * k * dt) * Math.pow(0.97, dt);
      p.vy = (p.vy + (Math.random() - 0.5) * 0.08 * k * dt) * Math.pow(0.97, dt);
      // An occasional kick, so nothing settles into a slow orbit.
      if (Math.random() < 0.01 * dt) {
        p.vx = (Math.random() - 0.5) * 0.9 * k;
        p.vy = (Math.random() - 0.5) * 0.9 * k;
      }

      const speed = Math.hypot(p.vx, p.vy);
      const max = 0.7 * k;
      if (speed > max) {
        p.vx *= max / speed;
        p.vy *= max / speed;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Soft walls: push back towards the button, tangential motion untouched.
      const radius = Math.hypot(p.x, p.y);
      if (radius && radius < INNER) {
        p.vx += (p.x / radius) * 0.05 * dt;
        p.vy += (p.y / radius) * 0.05 * dt;
      } else if (radius > OUTER) {
        p.vx -= (p.x / radius) * 0.05 * dt;
        p.vy -= (p.y / radius) * 0.05 * dt;
      }

      const alpha = MIC_SPARK_MAX_ALPHA * p.base * (0.55 + 0.45 * Math.sin(time * p.speed + p.phase));
      const size = p.size * 4; // the sprite is a glow, so it is drawn wider than the spark
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }

    ctx.globalAlpha = 1;
  }

  function frame(ts) {
    raf = window.requestAnimationFrame(frame);
    if (document.hidden) return;
    drawFrame(ts);
  }

  if (reduce.matches) {
    drawFrame(0); // reduced motion: one still frame, no loop
  } else {
    raf = window.requestAnimationFrame(frame);
  }

  return {
    setState(next) {
      if (!STATE_SPEED[next]) return;
      state = next;
    },
    destroy() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}
