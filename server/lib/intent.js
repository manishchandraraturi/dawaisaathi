'use strict';

/*
 * intent.js — rule-based classifier (API.md "Intent keywords", TESTING.md §2).
 *
 * Matching is token-sequence based, never substring based, so short tokens
 * ("hi", "no") match whole words only and Indic words are compared whole.
 * Priority order is fixed:
 *   UNWELL > STOP_CALLS > MEDICAL_QUESTION > STOCK_LOW > WRONG_PERSON >
 *   MESSAGE_FAMILY > CALL_REQUEST > NEXT_TABLET > TODAY_STATUS >
 *   WHICH_MEDICINES > WHO_ARE_YOU > YOUR_NAME > TIME_NOW > CONFUSED_WHICH >
 *   DOSE_NOT_YET > DOSE_TAKEN > GREETING > THANKS > HELP > UNKNOWN.
 *
 * Confidence: exact phrase 0.9 · keyword token match 0.7 · nothing 0.3.
 */

const INTENTS = [
  'UNWELL',
  'STOP_CALLS',
  'MEDICAL_QUESTION',
  'STOCK_LOW',
  'WRONG_PERSON',
  'MESSAGE_FAMILY',
  'CALL_REQUEST',
  'NEXT_TABLET',
  'TODAY_STATUS',
  'WHICH_MEDICINES',
  'WHO_ARE_YOU',
  'YOUR_NAME',
  'TIME_NOW',
  'CONFUSED_WHICH',
  'DOSE_NOT_YET',
  'DOSE_TAKEN',
  'GREETING',
  'THANKS',
  'HELP',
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
    intent: 'MEDICAL_QUESTION',
    phrases: [
      'double',
      'दुगनी',
      'dugni',
      'skip',
      'छोड़ दूँ',
      'छोड़ दूं',
      'chhod du',
      'ले लूं',
      'ले लूँ',
      'ले लूंगा',
      'ले लूंगी',
      'दो गोली',
      'दो दवा',
      'दो दवाई',
      'दोबारा',
      'ज्यादा',
      'एक और',
      'बंद कर दूं',
      'le lu',
      'le loon',
      'do goli',
      'do dawa',
      'zyada',
      'ek aur',
      'ek aur le lu',
      'band kar du',
      'can i take',
      'can i have',
      'kya main le sakta',
      'empty stomach',
      'khali pet',
      'side effect',
      'before food',
      'two tablets',
      'extra',
      'another one',
      'stop taking',
      'doctor',
      'डॉक्टर',
      'ಎರಡು ಮಾತ್ರೆ',
      'ಹೆಚ್ಚು',
      'ತೆಗೆದುಕೊಳ್ಳಲೇ'
    ]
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
    // Someone else picked up ("he is sleeping"): not the elder's answer, so
    // this must never count as an unanswered dose attempt.
    intent: 'WRONG_PERSON',
    phrases: ['so rahe hain', 'सो रहे हैं', 'ಮಲಗಿದ್ದಾರೆ', 'sleeping', 'not at home']
  },
  {
    intent: 'MESSAGE_FAMILY',
    phrases: [
      'घरवालों को बताओ',
      'बेटे को बोलो',
      'ghar walon ko batao',
      'bete ko bolo',
      'tell my son',
      'tell them i am fine',
      'ಮನೆಯವರಿಗೆ ಹೇಳಿ'
    ]
  },
  {
    intent: 'CALL_REQUEST',
    phrases: [
      'बेटे को फोन',
      'फोन लगा दो',
      'bete ko phone',
      'phone laga do',
      'call my son',
      'call my daughter',
      'ಮಗನಿಗೆ ಕರೆ'
    ]
  },
  {
    intent: 'NEXT_TABLET',
    phrases: [
      'अगली दवाई',
      'अगली गोली',
      'agli dawai',
      'agli goli',
      'next tablet',
      'next medicine',
      'ಮುಂದಿನ ಮಾತ್ರೆ',
      'mundina matre'
    ],
    allWords: [
      ['अगली', 'दवा'],
      ['अगली', 'गोली'],
      ['next', 'tablet'],
      ['next', 'medicine']
    ]
  },
  {
    intent: 'TODAY_STATUS',
    phrases: [
      'आज कितनी',
      'कितनी गोली ली',
      'और कितनी',
      'कितनी बाकी',
      'बाकी है',
      'लेनी बाकी',
      'कितनी और',
      'aaj kitni',
      'kitni goli li',
      'aur kitni',
      'kitni baaki',
      'baaki hai',
      'did i take',
      'have i taken',
      'how many tablets',
      'how many left',
      'how many more',
      'remaining',
      'what is left',
      'ಇಂದು ಎಷ್ಟು',
      'ಇನ್ನೂ ಎಷ್ಟು',
      'ಬಾಕಿ'
    ]
  },
  {
    intent: 'WHICH_MEDICINES',
    phrases: [
      'मेरी दवाइयाँ',
      'meri dawai',
      'meri dawaiyan',
      'what medicines',
      'my medicines',
      'ನನ್ನ ಮಾತ್ರೆ'
    ]
  },
  {
    intent: 'WHO_ARE_YOU',
    phrases: [
      'तुम कौन हो',
      'आप कौन हो',
      'तुम्हारा नाम',
      'आपका नाम',
      'तेरा नाम',
      'tum kaun ho',
      'aap kaun ho',
      'tumhara naam',
      'aapka naam',
      'tera naam',
      'who are you',
      'your name',
      'what is your name',
      'ನಿಮ್ಮ ಹೆಸರೇನು',
      'ನಿನ್ನ ಹೆಸರೇನು',
      'ನೀನು ಯಾರು'
    ],
    allWords: [
      ['नाम', 'तुम्हारा'],
      ['नाम', 'आपका'],
      ['naam', 'tumhara'],
      ['naam', 'aapka'],
      ['your', 'name'],
      ['ನಿಮ್ಮ', 'ಹೆಸರು']
    ]
  },
  {
    intent: 'YOUR_NAME',
    phrases: [
      'मेरा नाम क्या',
      'mera naam kya',
      'what is my name',
      'ನನ್ನ ಹೆಸರೇನು'
    ],
    allWords: [
      ['मेरा', 'नाम'],
      ['naam', 'mera'],
      ['my', 'name'],
      ['ನನ್ನ', 'ಹೆಸರು']
    ]
  },
  {
    intent: 'TIME_NOW',
    phrases: [
      'कितने बजे',
      'समय क्या',
      'kitne baje',
      'time kya',
      'what time',
      'ಎಷ್ಟು ಗಂಟೆ'
    ],
    allWords: [
      ['कितने', 'बजे'],
      ['what', 'time']
    ],
    excludeAllWordsIf: ['tablet', 'medicine', 'goli', 'dawai', 'dawa', 'matre', 'गोली', 'दवा', 'ಮಾತ್ರೆ']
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
      'ले ली',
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
  },
  {
    intent: 'GREETING',
    phrases: ['नमस्ते', 'namaste', 'hello', 'hi', 'ನಮಸ್ಕಾರ']
  },
  {
    intent: 'THANKS',
    phrases: ['धन्यवाद', 'शुक्रिया', 'dhanyavaad', 'shukriya', 'thank', 'ಧನ್ಯವಾದ']
  },
  {
    intent: 'HELP',
    phrases: ['मदद', 'madad', 'help', 'तुम क्या कर सकती', 'tum kya kar', 'ಸಹಾಯ']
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

/**
 * Lowercase, Unicode NFC, strip punctuation/nukta, fold chandrabindu to
 * anusvara, collapse medicine/tablet inflections, and collapse whitespace.
 */
function normalise(text) {
  return String(text === undefined || text === null ? '' : text)
    .normalize('NFD')
    .replace(/\u093C/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[?।,.!;:"“”()[\]{}<>|/\\-]/g, ' ')
    .replace(/\u0901/g, '\u0902')
    .replace(/(?:दवाइयां|दवाइयों|दवाई)/g, 'दवा')
    .replace(/गोलियां/g, 'गोली')
    .replace(/\s+/g, ' ')
    .trim();
}

const NORMALISED_RULES = RULES.map((rule) => ({
  intent: rule.intent,
  phrases: rule.phrases.map((phrase) => ({ raw: phrase, norm: normalise(phrase) })).filter((p) => p.norm),
  allWords: (rule.allWords || [])
    .map((words) => words.flatMap((w) => normalise(w).split(' ').filter(Boolean)))
    .filter((words) => words.length > 0),
  excludeAllWordsIf: (rule.excludeAllWordsIf || []).map((w) => normalise(w)).filter(Boolean)
}));
const NORMALISED_NEGATORS = NEGATORS.map((word) => normalise(word));
const NORMALISED_TAKEN_WORDS = TAKEN_WORDS.map((word) => normalise(word));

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

function containsAllWords(tokens, words) {
  return words.length > 0 && words.every((word) => tokens.includes(word));
}

function isNegatedTaken(tokens) {
  return (
    NORMALISED_NEGATORS.some((word) => tokens.includes(word)) &&
    NORMALISED_TAKEN_WORDS.some((word) => tokens.includes(word))
  );
}

/**
 * @param {string} text raw transcript (any script, Hinglish included)
 * @param {string} [lang] language hint
 * @returns {Array<{ intent: string, confidence: number, matched: string|null, lang?: string }>}
 */
function classifyAll(text, lang) {
  const cleaned = normalise(text);
  if (!cleaned) {
    return [{ intent: 'UNKNOWN', confidence: NONE_CONFIDENCE, matched: null, lang }];
  }

  const tokens = cleaned.split(' ');
  const negated = isNegatedTaken(tokens);
  const results = [];

  for (const rule of NORMALISED_RULES) {
    if (rule.intent === 'DOSE_TAKEN' && negated) continue;
    if (rule.excludeAllWordsIf.some((w) => tokens.includes(w))) continue;

    let match = null;
    for (const phrase of rule.phrases) {
      if (cleaned === phrase.norm) {
        match = { intent: rule.intent, confidence: EXACT_CONFIDENCE, matched: phrase.raw, lang };
        break;
      }
      if (!match && containsSequence(tokens, phrase.norm.split(' '))) {
        match = { intent: rule.intent, confidence: TOKEN_CONFIDENCE, matched: phrase.raw, lang };
      }
    }

    if (!match) {
      for (const words of rule.allWords) {
        if (containsAllWords(tokens, words)) {
          match = { intent: rule.intent, confidence: TOKEN_CONFIDENCE, matched: words.join(' '), lang };
          break;
        }
      }
    }

    if (!match && rule.intent === 'DOSE_NOT_YET' && negated) {
      match = { intent: 'DOSE_NOT_YET', confidence: TOKEN_CONFIDENCE, matched: 'negation', lang };
    }

    if (match) results.push(match);
  }

  if (!results.length) {
    return [{ intent: 'UNKNOWN', confidence: NONE_CONFIDENCE, matched: null, lang }];
  }
  return results;
}

/**
 * @param {string} text raw transcript (any script, Hinglish included)
 * @param {string} [lang] language hint; the rules are script-based so it only
 *   helps callers/logs and is kept for the Gemini fallback signature.
 * @returns {{ intent: string, confidence: number, matched: string|null }}
 */
function classify(text, lang) {
  return classifyAll(text, lang)[0];
}

module.exports = { classify, classifyAll, INTENTS, normalise, tokenize, NEGATORS, TAKEN_WORDS };
