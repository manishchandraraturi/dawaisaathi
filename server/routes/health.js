'use strict';

const express = require('express');

const router = express.Router();

// Liveness probe. Integration flags are derived from env only, so the app
// boots and reports health with no keys and no .env at all.
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    integrations: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      twilio: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
    }
  });
});

module.exports = router;
