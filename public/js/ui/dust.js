/*
 * dust.js — star-dust canvas (DESIGN.md §4).
 *
 * The dots sit only in the upper-right diagonal beam that enters at the top-right
 * corner and falls towards the orb, so the beam reads as lit air rather than an
 * overlay. They never reach the middle of the screen: the beam is cut at ~47%
 * of the height and its alpha fades out from 33%, well above the hero title, so
 * the text sits on clean black. 1–2px crisp points (no blur), slow upward drift,
 * gentle per-dot twinkle. One static frame under prefers-reduced-motion.
 */

const DOT_COUNT = 140;
const DRIFT_PER_FRAME = 0.1;
const MAX_DPR = 3;

/* Beam line: from just outside the top-right corner to the orb centre. */
const BEAM = { x1: 1.02, y1: -0.08, x2: 0.34, y2: 0.8 };

/* Upper zone only: 0.68 along the beam ends around 48% of the screen height. */
const BEAM_END = 0.68;
const FADE_START = 0.33;
const FADE_END = 0.47;

export function startDust(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('[dust] 2d context unavailable');
    return { stop() {} };
  }

  const styles = window.getComputedStyle(document.documentElement);
  const dustColor = styles.getPropertyValue('--prism-white').trim() || '#ffffff';
  const tintColor = styles.getPropertyValue('--violet-300').trim() || dustColor;
  const rgb = (hex) => {
    const value = hex.replace('#', '');
    const int = Number.parseInt(value, 16);
    if (Number.isNaN(int)) return '255, 255, 255';
    return `${(int >> 16) & 255}, ${(int >> 8) & 255}, ${int & 255}`;
  };
  const coreRgb = rgb(dustColor);
  const tintRgb = rgb(tintColor);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;

  let dots = [];
  let width = 0;
  let height = 0;
  let frameId = null;

  /* Smooth 1 → 0 ramp between the two height fractions (smoothstep). */
  function zoneFade(y) {
    const start = FADE_START * height;
    const end = FADE_END * height;
    if (y <= start) return 1;
    if (y >= end) return 0;
    const k = (y - start) / (end - start);
    return 1 - k * k * (3 - 2 * k);
  }

  function beamPoint() {
    // Bias towards the top-right end of the beam, where the light is strongest.
    const t = BEAM_END * Math.pow(Math.random(), 1.35);
    const x = (BEAM.x1 + (BEAM.x2 - BEAM.x1) * t) * width;
    const y = (BEAM.y1 + (BEAM.y2 - BEAM.y1) * t) * height;

    // Scatter perpendicular to the beam: tight near the source, wider further in.
    const spread = width * (0.03 + 0.1 * (1 - t));
    const jitter = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

    return {
      x: x + jitter * spread,
      y: y + jitter * spread * 0.75 * zoneFade(y),
      t
    };
  }

  function makeDot() {
    // Resample until the dot is visible, so no faint dots land in the text area.
    let point = beamPoint();
    let fade = zoneFade(point.y);
    for (let attempt = 0; attempt < 6 && fade < 0.05; attempt += 1) {
      point = beamPoint();
      fade = zoneFade(point.y);
    }

    return {
      x: point.x,
      y: point.y,
      radius: 0.5 + Math.random() * 0.5, // 1–2px diameter
      alpha: (0.22 + Math.random() * 0.58) * fade,
      twinkle: 0.6 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      tinted: Math.random() < 0.45
    };
  }

  function spawnDots() {
    dots = Array.from({ length: DOT_COUNT }, makeDot);
  }

  function paint(time) {
    ctx.clearRect(0, 0, width, height);
    for (const dot of dots) {
      const pulse = 0.78 + 0.22 * Math.sin(time * dot.twinkle + dot.phase);
      const alpha = Math.min(0.9, dot.alpha * pulse);
      ctx.beginPath();
      ctx.fillStyle = `rgba(${dot.tinted ? tintRgb : coreRgb}, ${alpha.toFixed(3)})`;
      ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function step(ts) {
    for (const dot of dots) {
      dot.y -= DRIFT_PER_FRAME;
      dot.x += 0.02;
      if (dot.y < -2) {
        // Recycle at the beam source so the field never empties, keeping the new
        // dot's fade-weighted alpha instead of the old one's.
        const fresh = makeDot();
        dot.x = fresh.x;
        dot.y = fresh.y < 0 ? fresh.y - height * 0.05 : fresh.y;
        dot.alpha = fresh.alpha;
        dot.radius = fresh.radius;
        dot.tinted = fresh.tinted;
      }
    }
    paint(ts / 1000);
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
      paint(0.4);
      return;
    }
    frameId = window.requestAnimationFrame(step);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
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
