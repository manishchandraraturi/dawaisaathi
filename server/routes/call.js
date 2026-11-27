'use strict';

/*
 * call.js — POST /api/call/start, /turn, /inbound (API.md).
 * Every field is validated here before it reaches the dialogue engine
 * (SECURITY.md §3): unknown languages, oversized text and malformed bodies are
 * rejected with 400, unknown doses with 404.
 */

const express = require('express');
const { handleStart, handleTurn, handleInbound } = require('../lib/dialogue');

const router = express.Router();

const LANGUAGES = ['hi-IN', 'kn-IN', 'en-IN'];
const MAX_TEXT = 300;
const MAX_ID = 100;

function fail(res, message) {
  return res.status(400).json({ error: { code: 'BAD_REQUEST', message } });
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Maps a dialogue error to its HTTP shape; anything else stays a 500. */
function handleError(res, err) {
  if (err && err.code === 'NOT_FOUND') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: err.message } });
  }
  console.error('[call] request failed', err);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
}

function readLang(body) {
  if (body.lang === undefined) return { ok: true, value: undefined };
  if (!LANGUAGES.includes(body.lang)) {
    return { ok: false, message: `lang must be one of ${LANGUAGES.join(', ')}` };
  }
  return { ok: true, value: body.lang };
}

function readText(value, { required }) {
  if (value === undefined || value === null) {
    return required ? { ok: false, message: 'text is required' } : { ok: true, value: '' };
  }
  if (typeof value !== 'string') return { ok: false, message: 'text must be a string' };
  if (value.length > MAX_TEXT) return { ok: false, message: `text must be at most ${MAX_TEXT} characters` };
  return { ok: true, value };
}

function readConfidence(value) {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0 || value > 1) {
    return { ok: false, message: 'sttConfidence must be a number between 0 and 1' };
  }
  return { ok: true, value };
}

router.post('/start', (req, res) => {
  const body = isPlainObject(req.body) ? req.body : {};

  if (body.medicineId !== undefined && body.medicineId !== null) {
    if (typeof body.medicineId !== 'string' || body.medicineId.trim().length === 0) {
      return fail(res, 'medicineId must be a non-empty string or null');
    }
    if (body.medicineId.length > MAX_ID) return fail(res, `medicineId must be at most ${MAX_ID} characters`);
  }

  const lang = readLang(body);
  if (!lang.ok) return fail(res, lang.message);

  try {
    return res.json(handleStart({ medicineId: body.medicineId || null, lang: lang.value }));
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/turn', async (req, res) => {
  const body = isPlainObject(req.body) ? req.body : {};

  if (typeof body.doseId !== 'string' || body.doseId.trim().length === 0) {
    return fail(res, 'doseId must be a non-empty string');
  }
  if (body.doseId.length > MAX_ID) return fail(res, `doseId must be at most ${MAX_ID} characters`);

  const text = readText(body.text, { required: false });
  if (!text.ok) return fail(res, text.message);

  const confidence = readConfidence(body.sttConfidence);
  if (!confidence.ok) return fail(res, confidence.message);

  const lang = readLang(body);
  if (!lang.ok) return fail(res, lang.message);

  if (body.silence !== undefined && typeof body.silence !== 'boolean') {
    return fail(res, 'silence must be a boolean');
  }

  try {
    const result = await handleTurn({
      doseId: body.doseId,
      text: text.value,
      sttConfidence: confidence.value,
      lang: lang.value,
      silence: Boolean(body.silence)
    });
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/inbound', async (req, res) => {
  const body = isPlainObject(req.body) ? req.body : {};

  const text = readText(body.text, { required: true });
  if (!text.ok) return fail(res, text.message);

  const confidence = readConfidence(body.sttConfidence);
  if (!confidence.ok) return fail(res, confidence.message);

  const lang = readLang(body);
  if (!lang.ok) return fail(res, lang.message);

  try {
    const result = await handleInbound({
      text: text.value,
      sttConfidence: confidence.value,
      lang: lang.value
    });
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

module.exports = router;
