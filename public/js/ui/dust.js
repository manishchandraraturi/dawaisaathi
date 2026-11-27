/*
 * dust.js — star-dust canvas (DESIGN.md §4): ~140 dots, 1–2px, colour
 * rgba(196,181,253,0.6) with 0.2–0.7 opacity, concentrated top-right, drifting
 * upward 0.1 px/frame. Static frame under prefers-reduced-motion (§9).
 */

const DOT_COUNT = 140;
const DOT_RGB = '196, 181, 253';
const BASE_ALPHA = 0.6;
const DRIFT_PER_FRAME = 0.1;

export function startDust(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('[dust] 2d context unavailable');
    return { stop() {} };
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;

  let dots = [];
  let width = 0;
  let height = 0;
  let frameId = null;

  function makeDot() {
    // 70% of the dots cluster in the top-right quadrant, the rest scatter.
    const topRight = Math.random() < 0.7;
    const x = topRight ? width * (0.5 + Math.random() * 0.5) : width * Math.random();
    const y = topRight ? height * Math.random() * 0.5 : height * Math.random();

    return {
      x,
      y,
      radius: 0.5 + Math.random() * 0.5, // 1–2px diameter
      alpha: BASE_ALPHA * (0.2 + Math.random() * 0.5)
    };
  }

  function spawnDots() {
    dots = Array.from({ length: DOT_COUNT }, makeDot);
  }

  function paint() {
    ctx.clearRect(0, 0, width, height);
    for (const dot of dots) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(${DOT_RGB}, ${dot.alpha.toFixed(3)})`;
      ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function step() {
    for (const dot of dots) {
      dot.y -= DRIFT_PER_FRAME;
      if (dot.y < -2) {
        // Recycle below the screen so the field never empties.
        dot.y = height + 2;
        dot.x = Math.random() < 0.7 ? width * (0.5 + Math.random() * 0.5) : width * Math.random();
      }
    }
    paint();
    frameId = window.requestAnimationFrame(step);
  }

  function stopAnimation() {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId);
      frameId = null;
    }
  }

  function startAnimation() {
    stopAnimation();
    if (reducedMotion.matches) {
      paint();
      return;
    }
    frameId = window.requestAnimationFrame(step);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    if (!width || !height) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    spawnDots();
    startAnimation();
  }

  function onMotionPreferenceChange() {
    startAnimation();
  }

  resizeObserver?.observe(canvas);
  window.addEventListener('resize', resize);
  reducedMotion.addEventListener('change', onMotionPreferenceChange);
  resize();

  return {
    stop() {
      stopAnimation();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      reducedMotion.removeEventListener('change', onMotionPreferenceChange);
    }
  };
}
