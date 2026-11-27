'use strict';

const fs = require('fs');
const path = require('path');

// The runtime database lives at <project>/data/db.json (gitignored, Docker volume).
// The seed lives inside the repo at server/data/seed.json so it is always shipped.
const ROOT = path.join(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SEED_PATH = path.join(__dirname, '..', 'data', 'seed.json');

const IST_OFFSET_MINUTES = 330; // seed placeholders are written in IST (Asia/Kolkata)
const PLACEHOLDER_RE = /^<(today|yesterday) (\d{2}):(\d{2}) IST ISO>$/;

let db = null;

/**
 * Turn a `<today 08:00 IST ISO>` placeholder into a real UTC ISO string.
 * Kept as a pure-ish helper so the "today"/"yesterday" words always resolve
 * against the moment we seed, not the moment the file was authored.
 */
function resolvePlaceholder(value, now) {
  const match = PLACEHOLDER_RE.exec(value);
  if (!match) return value;

  const [, dayName, hours, minutes] = match;
  const istNow = new Date(now.getTime() + IST_OFFSET_MINUTES * 60 * 1000);
  const dayShift = dayName === 'yesterday' ? -1 : 0;

  // Date.UTC normalises out-of-range hour/minute values, so subtracting the
  // IST offset here converts the wall-clock IST time back to UTC.
  const utcMs = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate() + dayShift,
    Number(hours) - 5,
    Number(minutes) - 30
  );

  return new Date(utcMs).toISOString();
}

/** Walk the seed and replace every placeholder string with a real timestamp. */
function resolvePlaceholders(node, now) {
  if (typeof node === 'string') return resolvePlaceholder(node, now);
  if (Array.isArray(node)) return node.map((item) => resolvePlaceholders(item, now));
  if (node && typeof node === 'object') {
    const out = {};
    for (const key of Object.keys(node)) out[key] = resolvePlaceholders(node[key], now);
    return out;
  }
  return node;
}

function readSeed() {
  const raw = fs.readFileSync(SEED_PATH, 'utf8');
  return resolvePlaceholders(JSON.parse(raw), new Date());
}

/** Minimal shape check so a truncated/foreign db.json triggers a reseed. */
function isUsableDb(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      value.profile &&
      value.profile.elder &&
      value.profile.family &&
      Array.isArray(value.medicines) &&
      Array.isArray(value.doseEvents) &&
      Array.isArray(value.alerts) &&
      value.settings
  );
}

/**
 * Windows refuses to replace a file another process has open, so an atomic
 * rename can fail with a transient EPERM/EBUSY (also seen from virus scanners
 * and the search indexer). Retry briefly before giving up.
 */
function renameWithRetry(from, to) {
  const attempts = 5;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (err) {
      const transient = err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES';
      if (!transient || attempt === attempts) throw err;

      const until = Date.now() + 20 * attempt;
      while (Date.now() < until) {
        // deliberate short wait: saveDb() is synchronous by contract
      }
    }
  }
}

function writeDb(next) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // Per-process temp name: `node --test` runs each test file in its own
  // process, and two of them saving at once must not fight over one temp file.
  const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
  // renameSync within the same directory is atomic on POSIX, so a crash can
  // never leave a half-written db.json behind.
  renameWithRetry(tmpPath, DB_PATH);
  db = next;
}

function loadFromDisk() {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!isUsableDb(parsed)) throw new Error('db.json is missing required collections');
    return parsed;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('[store] db.json unreadable, reseeding:', err.message);
    }
    const seed = readSeed();
    writeDb(seed);
    return seed;
  }
}

function getDb() {
  if (!db) db = loadFromDisk();
  return db;
}

function saveDb() {
  writeDb(getDb());
  return db;
}

/** Wipe everything back to seed data (used by POST /api/demo/reset). */
function resetDb() {
  const seed = readSeed();
  writeDb(seed);
  return db;
}

module.exports = { getDb, saveDb, resetDb, DB_PATH, SEED_PATH };
