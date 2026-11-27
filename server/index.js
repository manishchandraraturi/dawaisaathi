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

app.use('/api/health', healthRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/doses', doseRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/call', callRoutes);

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

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.info(`[server] listening on ${port}`);
  });
}

module.exports = app;
