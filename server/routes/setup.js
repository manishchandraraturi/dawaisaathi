'use strict';

const { parseSetupText } = require('../lib/setupParser');

const router = require('express').Router();

// POST /api/setup/parse
// Body: { text: string }
// Returns: 200 { elder: { name, language }, medicines: [{ name, time, instructions }], confirmText: string }
//           400 { error: { code: 'BAD_REQUEST', message: 'text is required (max 300 chars)' } }
router.post('/parse', (req, res) => {
  const { text } = req.body;

  // Validate text is a non-empty string (≤ 300 chars)
  if (typeof text !== 'string' || text.trim().length === 0 || text.trim().length > 300) {
    return res.status(400).json({
      error: { code: 'BAD_REQUEST', message: 'text is required (max 300 chars)' }
    });
  }

  const result = parseSetupText(text);
  return res.status(200).json({
    elder: result.elder,
    medicines: result.medicines,
    confirmText: result.confirmText
  });
});

module.exports = router;