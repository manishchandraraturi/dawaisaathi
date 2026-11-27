'use strict';

const express = require('express');
const { getDb, saveDb } = require('../lib/store');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDb();
  const alerts = [...db.alerts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  res.json({ alerts });
});

router.post('/:id/ack', (req, res) => {
  const db = getDb();
  const alert = db.alerts.find((item) => item.id === req.params.id);

  if (!alert) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Alert not found' } });
  }

  alert.acknowledged = true;
  saveDb();
  return res.json({ alert });
});

module.exports = router;
