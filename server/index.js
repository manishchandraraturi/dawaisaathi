'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');

const ROOT = path.join(__dirname, '..');

// .env is optional by design: the app must boot with no keys and no .env.
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) require('dotenv').config({ path: envPath });

const healthRoutes = require('./routes/health');
const profileRoutes = require('./routes/profile');
const doseRoutes = require('./routes/doses');
const alertRoutes = require('./routes/alerts');
const demoRoutes = require('./routes/demo');
const callRoutes = require('./routes/call');

const app = express();

// Small payloads only — the API never accepts files or audio (SECURITY.md §3).
app.use(express.json({ limit: '10kb' }));

// Security headers from SECURITY.md §6 plus clickjacking protection.
app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

// --- Rate limiting (SECURITY.md §5): per-IP fixed window, /api only ---------
// Static files are intentionally exempt: one page load legitimately fetches
// dozens of CSS/JS modules and must never be throttled.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_DEFAULT_MAX = 300;

// ip -> { count, resetAt }. Expired buckets are pruned, so the map stays small.
const rateBuckets = new Map();
let lastRatePrune = Date.now();

function rateLimitMax() {
  return Number(process.env.RATE_LIMIT_MAX) || RATE_LIMIT_DEFAULT_MAX;
}

function pruneRateBuckets(now) {
  for (const [ip, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(ip);
  }
  lastRatePrune = now;
}

function rateLimiter(req, res, next) {
  const now = Date.now();
  // Prune at most once per window: keeps the sweep off the hot path.
  if (now - lastRatePrune >= RATE_LIMIT_WINDOW_MS) pruneRateBuckets(now);

  const ip = req.ip || 'unknown';
  let bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;

  const max = rateLimitMax();
  res.setHeader('X-RateLimit-Limit', String(max));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - bucket.count)));

  if (bucket.count > max) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' }
    });
  }
  return next();
}

app.use('/api', rateLimiter);

app.use('/api/health', healthRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/doses', doseRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/call', callRoutes);
app.use('/api/setup', require('./routes/setup'));

// Unknown API paths get JSON, never the HTML shell.
app.use('/api', (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
});

app.use(express.static(path.join(ROOT, 'public')));

// Single error surface: bad JSON bodies become 400, everything else 500.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Invalid JSON body' } });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Body too large' } });
  }
  console.error('[server] unhandled error', err);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
});

// Tests exercise the 429 path without waiting 60 s for a window to roll over.
app.locals.resetRateLimit = () => {
  rateBuckets.clear();
  lastRatePrune = Date.now();
};

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.info(`[server] listening on ${port}`);
  });
}

module.exports = app;
