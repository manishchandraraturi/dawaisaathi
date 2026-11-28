'use strict';

/*
 * intent.js — rule-based classifier (API.md "Intent keywords", TESTING.md §2).
 *
 * Matching is token-sequence based, never substring based, so "no" cannot fire
 * inside "now" and Devanagari/Kannada words are compared whole. Check order is
 * fixed: UNWELL → STOP_CALLS → WRONG_PERSON → STOCK_LOW → CONFUSED_WHICH →
 * DOSE_NOT_YET → DOSE_TAKEN → UNKNOWN. Emergency therefore always wins, even when
 * the elder also said "haan" (TESTING.md case 21); "stop calling" wins over the
 * caregiver's "so rahe hain", because the elder's own instruction is binding.
 *
 * Confidence: exact phrase 0.9 · keyword token match 0.7 · nothing 0.3.
 */

const INTENTS = [
  'DOSE_TAKEN',
  'DOSE_NOT_YET',
  'CONFUSED_WHICH',
  'STOCK_LOW',
  'UNWELL',
  'STOP_CALLS',
  'WRONG_PERSON',
  'UNKNOWN'
];

const EXACT_CONFIDENCE = 0.9;
const TOKEN_CONFIDENCE = 0.7;
const NONE_CONFIDENCE = 0.3;

const RULES = [
  {
    intent: 'UNWELL',
    phrases: [
      'चक्कर',
      'चक्कर आ रहा है',
      'सीने में दर्द',
      'सांस',
      'साँस',
      'गिर गया',
      'chakkar',
      'chakkar aa raha hai',
      'chakkar aa rahi hai',
      'seene mein dard',
      'sine mein dard',
      'saans',
      'sans',
      'gir gaya',
      'dizzy',
      'feel dizzy',
      'chest pain',
      'cant breathe',
      'cannot breathe',
      'short of breath',
      'fell',
      'unwell',
      'not feeling well',
      'ತಲೆ ಸುತ್ತು',
      'ತಲೆ ಸುತ್ತು ಬರ್ತಿದೆ',
      'ಎದೆ ನೋವು',
      'ಉಸಿರು',
      'tale suttu',
      'ede novu',
      'usiru'
    ]
  },
  {
    intent: 'STOP_CALLS',
    phrases: [
      'मत करो',
      'मत करो फोन',
      'बंद करो',
      'फोन मत करो',
      'mat karo',
      'mat karo phone',
      'band karo',
      'phone mat karo',
      'stop calling',
      'stop calls',
      'dont call',
      'do not call',
      'no more calls',
      'ಕರೆ ಮಾಡಬೇಡ',
      'kare maadabeda'
    ]
  },
  {
    // Someone else picked up ("he is sleeping"): not the elder's answer, so
    // this must never count as an unanswered dose attempt.
    intent: 'WRONG_PERSON',
    phrases: ['so rahe hain', 'सो रहे हैं', 'ಮಲಗಿದ್ದಾರೆ', 'sleeping', 'not at home']
  },
  {
    intent: 'STOCK_LOW',
    phrases: [
      'खत्म',
      'ख़त्म',
      'दवाई खत्म',
      'दवाई ख़त्म',
      'गोली खत्म',
      'khatam',
      'khatam ho rahi hai',
      'goli khatam',
      'dawa khatam',
      'finishing',
      'running out',
      'out of tablets',
      'tablets are finishing',
      'no tablets left',
      'ಮುಗಿಯುತ್ತಿದೆ',
      'ಖಾಲಿ',
      'ಮಾತ್ರೆ ಮುಗಿಯುತ್ತಿದೆ',
      'mugiyuttide',
      'khaali'
    ]
  },
  {
    intent: 'CONFUSED_WHICH',
    phrases: [
      'कौन सी गोली',
      'कौन सी दवाई',
      'कौनसी गोली',
      'kaunsi goli',
      'kaun si goli',
      'kaunsi dawa',
      'kaun si dawai',
      'which tablet',
      'which one',
      'which medicine',
      'which goli',
      'ಯಾವ ಮಾತ್ರೆ',
      'yava matre'
    ]
  },
  {
    intent: 'DOSE_NOT_YET',
    phrases: [
      'nahi',
      'नहीं',
      'नही',
      'nahi li',
      'nahi liya',
      'nahi liye',
      'abhi nahi',
      'abhi nahi baad mein',
      'baad mein',
      'not yet',
      'no',
      'not',
      'later',
      'illa',
      'ಇಲ್ಲ',
      'ಇನ್ನೂ ಇಲ್ಲ',
      'innu illa',
      'aamele',
      'ಆಮೇಲೆ',
      'didnt',
      'did not',
      'i didnt take it',
      'illai',
      'இல்லை',
      'ledu',
      'లేదు'
    ]
  },
  {
    intent: 'DOSE_TAKEN',
    phrases: [
      'haan',
      'haan le li',
      'हाँ',
      'हाँ ले ली',
      'हां',
      'han',
      'le li',
      'le liya',
      'le li dawa',
      'ho gaya',
      'kha li',
      'yes',
      'yes i took it',
      'taken',
      'done',
      'i took it',
      'took it',
      'haudu',
      'ಹೌದು',
      'ಹೌದು ತಗೊಂಡೆ',
      'ಆಯ್ತು',
      'ತಗೊಂಡೆ',
      'ತೆಗೆದುಕೊಂಡೆ',
      'aytu',
      'tagonde',
      'aamam',
      'ஆமாம்',
      'avunu',
      'అవును'
    ]
  }
];

// A negator plus any "taken" word means the dose was NOT taken (API.md
// negation rule), even when the taken word alone would look positive.
const NEGATORS = ['nahi', 'नहीं', 'नही', 'illa', 'ಇಲ್ಲ', 'no', 'not', 'didnt', 'na', 'ना'];
const TAKEN_WORDS = [
  'li',
  'liya',
  'liye',
  'le',
  'taken',
  'took',
  'kha',
  'haan',
  'हाँ',
  'हां',
  'haudu',
  'ಹೌದು',
  'tagonde',
  'ತಗೊಂಡೆ',
  'ತೆಗೆದುಕೊಂಡೆ',
  'gaya'
];

/** Lowercase, drop punctuation/apostrophes, collapse whitespace. */
function normalise(text) {
  return String(text === undefined || text === null ? '' : text)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[.,!?;:"“”()[\]{}<>|/\\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  const cleaned = normalise(text);
  return cleaned ? cleaned.split(' ') : [];
}

function containsSequence(tokens, phraseTokens) {
  if (!phraseTokens.length || phraseTokens.length > tokens.length) return false;
  for (let i = 0; i + phraseTokens.length <= tokens.length; i += 1) {
    let matches = true;
    for (let j = 0; j < phraseTokens.length; j += 1) {
      if (tokens[i + j] !== phraseTokens[j]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

function isNegatedTaken(tokens) {
  return NEGATORS.some((word) => tokens.includes(word)) && TAKEN_WORDS.some((word) => tokens.includes(word));
}

/**
 * @param {string} text raw transcript (any script, Hinglish included)
 * @param {string} [lang] language hint; the rules are script-based so it only
 *   helps callers/logs and is kept for the Gemini fallback signature.
 * @returns {{ intent: string, confidence: number, matched: string|null }}
 */
function classify(text, lang) {
  const cleaned = normalise(text);
  if (!cleaned) {
    return { intent: 'UNKNOWN', confidence: NONE_CONFIDENCE, matched: null, lang };
  }

  const tokens = cleaned.split(' ');
  const negated = isNegatedTaken(tokens);

  // Pass 1: the whole utterance is exactly one known phrase.
  for (const rule of RULES) {
    if (rule.intent === 'DOSE_TAKEN' && negated) continue;
    for (const phrase of rule.phrases) {
      if (cleaned === phrase) {
        return { intent: rule.intent, confidence: EXACT_CONFIDENCE, matched: phrase, lang };
      }
    }
  }

  // Pass 2: a known phrase appears inside a longer sentence.
  for (const rule of RULES) {
    if (rule.intent === 'DOSE_TAKEN' && negated) continue;
    for (const phrase of rule.phrases) {
      if (containsSequence(tokens, phrase.split(' '))) {
        return { intent: rule.intent, confidence: TOKEN_CONFIDENCE, matched: phrase, lang };
      }
    }
  }

  if (negated) {
    return { intent: 'DOSE_NOT_YET', confidence: TOKEN_CONFIDENCE, matched: 'negation', lang };
  }

  return { intent: 'UNKNOWN', confidence: NONE_CONFIDENCE, matched: null, lang };
}

module.exports = { classify, INTENTS, normalise, tokenize, NEGATORS, TAKEN_WORDS };
