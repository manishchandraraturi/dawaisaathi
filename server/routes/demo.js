'use strict';

const express = require('express');
const { resetDb } = require('../lib/store');

const router = express.Router();

// F12 — wipe every change made during a demo and reseed from server/data/seed.json.
router.post('/reset', (req, res) => {
  resetDb();
  res.json({ ok: true });
});

module.exports = router;
