'use strict';

/*
 * gemini.js — optional intent fallback (F14). It is only consulted when the
 * rule-based classifier is unsure (confidence < 0.6) and GEMINI_API_KEY is set.
 * Any failure path returns null so the rule-based answer always stands
 * (SECURITY.md §5: the model output is validated against the enum and is never
 * executed).
 */

const { INTENTS } = require('./intent');
const { renderPhrase, normaliseLang } = require('./phrases');

const DEFAULT_MODEL = 'gemini-3.8-flash';
const TIMEOUT_MS = 4000;
const CHAT_TIMEOUT_MS = 6000;
const MAX_INPUT_CHARS = 300;
const MAX_CHAT_REPLY = 200;
const GEMINI_CONFIDENCE = 0.75;
const DOSAGE_RE = /\b\d+\s?(mg|ml)\b/i;
const LANG_LABEL = { 'hi-IN': 'Hindi', 'kn-IN': 'Kannada', 'en-IN': 'English' };

const SYSTEM_PROMPT = [
  'You classify one short utterance from an elderly Indian person answering a medicine reminder.',
  'Reply with exactly one token from this list and nothing else:',
  INTENTS.join(', '),
  'Rules: UNWELL wins over everything (dizziness, chest pain, breathlessness, a fall).',
  'DOSE_TAKEN means they confirm taking the medicine. DOSE_NOT_YET includes negations and "later".',
  'CONFUSED_WHICH means they ask which tablet. STOCK_LOW means the tablets are finishing.',
  'STOP_CALLS means they want the reminder calls to stop. Use UNKNOWN when unsure.',
  'Never give advice, never add words, never explain.'
].join('\n');

function isConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

function modelName() {
  return String(process.env.GEMINI_MODEL || '').trim() || DEFAULT_MODEL;
}

/**
 * @returns {Promise<{intent: string, confidence: number, matched: string}|null>}
 *   null when unconfigured, slow, malformed, or outside the enum.
 */
async function classifyWithGemini(text, lang) {
  const key = process.env.GEMINI_API_KEY;
  const input = String(text === undefined || text === null ? '' : text).trim().slice(0, MAX_INPUT_CHARS);
  if (!key || !input) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelName()
  )}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: `${lang ? `[${lang}] ` : ''}${input}` }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 32 }
      })
    });

    if (!res.ok) {
      console.error('[gemini] request failed', res.status);
      return null;
    }

    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const value = raw.trim().toUpperCase().replace(/[^A-Z_]/g, '');

    if (!INTENTS.includes(value)) {
      console.error('[gemini] output was not an intent enum value');
      return null;
    }

    return { intent: value, confidence: GEMINI_CONFIDENCE, matched: 'gemini' };
  } catch (err) {
    // Abort/network/parse problems are all non-fatal: the caller keeps its
    // rule-based answer (RULES.md §6 "network failure on fetch").
    console.error('[gemini] fallback unavailable', err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function validateChatReply(raw) {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > MAX_CHAT_REPLY || DOSAGE_RE.test(clean)) return null;
  return clean;
}

/**
 * Open chat fallback for inbound UNKNOWN utterances when GEMINI_API_KEY is set.
 * Never throws; always falls back to `notUnderstood` on missing key, timeout,
 * error, or unsafe output (>200 chars or dosage units like mg/ml).
 */
async function chatFallback(text, lang, context = {}) {
  const language = normaliseLang(lang);
  const key = process.env.GEMINI_API_KEY;
  const input = String(text === undefined || text === null ? '' : text).trim().slice(0, MAX_INPUT_CHARS);
  if (!key || !input) return renderPhrase('notUnderstood', language);

  const schedule = JSON.stringify(context.schedule || { medicines: [] });
  const systemPrompt = `You are DawaiSaathi, a warm assistant for elderly people in India. Reply in ${
    LANG_LABEL[language] || 'English'
  }, at most 2 short sentences. Never give medical advice, dosing or diagnosis; for any health question say to ask the doctor and offer to tell the family. Never invent medicines or times: use only this JSON: ${schedule}. Plain text only.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelName()
  )}:generateContent`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: input }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 120 }
      })
    });
    if (!res.ok) {
      console.error('[gemini] chat request failed', res.status);
      return renderPhrase('notUnderstood', language);
    }
    const data = await res.json();
    const clean = validateChatReply(data?.candidates?.[0]?.content?.parts?.[0]?.text);
    if (!clean) {
      console.error('[gemini] chat output rejected by safety guard');
      return renderPhrase('notUnderstood', language);
    }
    return { text: clean, lang: language };
  } catch (err) {
    console.error('[gemini] chat fallback unavailable', err.message);
    return renderPhrase('notUnderstood', language);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { classifyWithGemini, chatFallback, validateChatReply, isConfigured, modelName };
