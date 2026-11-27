'use strict';

const express = require('express');
const { getDb } = require('../lib/store');

const router = express.Router();

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const RANGES = ['today', 'yesterday', 'week', 'all'];
const STATUSES = ['pending', 'taken', 'missed', 'unconfirmed'];
const MAX_QUERY_TEXT = 40;

/** Start of the IST calendar day that contains `ms`, expressed in UTC ms. */
function istStartOfDay(ms) {
  const ist = new Date(ms + IST_OFFSET_MS);
  const istMidnightUtc = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  return istMidnightUtc - IST_OFFSET_MS;
}

/** Half-open [from, to) window for a `range` query value. */
function rangeWindow(range) {
  if (range === 'all') return null;
  const todayStart = istStartOfDay(Date.now());

  if (range === 'today') return { from: todayStart, to: todayStart + DAY_MS };
  if (range === 'yesterday') return { from: todayStart - DAY_MS, to: todayStart };
  // week = the last 7 IST days, today included
  return { from: todayStart - 6 * DAY_MS, to: todayStart + DAY_MS };
}

function medicineName(db, medicineId) {
  const med = db.medicines.find((item) => item.id === medicineId);
  return med ? med.name : 'Unknown medicine';
}

router.get('/', (req, res) => {
  const range = req.query.range === undefined ? 'all' : String(req.query.range);
  const status = req.query.status === undefined ? null : String(req.query.status);
  const q = req.query.q === undefined ? null : String(req.query.q).trim().toLowerCase();

  if (!RANGES.includes(range)) {
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: `range must be one of ${RANGES.join(', ')}` }
    });
  }
  if (status !== null && !STATUSES.includes(status)) {
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: `status must be one of ${STATUSES.join(', ')}` }
    });
  }
  if (q !== null && q.length > MAX_QUERY_TEXT) {
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: `q must be at most ${MAX_QUERY_TEXT} characters` }
    });
  }

  const db = getDb();
  const window = rangeWindow(range);

  let doses = db.doseEvents.map((dose) => ({
    ...dose,
    medicineName: medicineName(db, dose.medicineId)
  }));

  if (window) {
    doses = doses.filter((dose) => {
      const at = Date.parse(dose.scheduledFor);
      return Number.isFinite(at) && at >= window.from && at < window.to;
    });
  }
  if (status) doses = doses.filter((dose) => dose.status === status);
  if (q) doses = doses.filter((dose) => dose.medicineName.toLowerCase().includes(q));

  // Newest scheduled first, per API.md.
  doses.sort((a, b) => Date.parse(b.scheduledFor) - Date.parse(a.scheduledFor));

  return res.json({ doses });
});

router.get('/summary', (req, res) => {
  const db = getDb();
  const window = rangeWindow('week');
  const elderName = db.profile.elder.name;

  const weekly = db.doseEvents.filter((dose) => {
    const at = Date.parse(dose.scheduledFor);
    return Number.isFinite(at) && at >= window.from && at < window.to;
  });

  const taken = weekly.filter((dose) => dose.status === 'taken').length;
  const total = weekly.length;

  res.json({
    taken,
    total,
    from: new Date(window.from).toISOString(),
    to: new Date(window.to - 1).toISOString(),
    text: {
      'en-IN': `${elderName} took ${taken} of ${total} doses this week.`,
      'hi-IN': `${elderName} ने इस हफ़्ते ${total} में से ${taken} दवाइयाँ लीं।`,
      'kn-IN': `${elderName} ಈ ವಾರ ${total} ರಲ್ಲಿ ${taken} ಮಾತ್ರೆಗಳನ್ನು ತೆಗೆದುಕೊಂಡರು.`
    }
  });
});

module.exports = router;
