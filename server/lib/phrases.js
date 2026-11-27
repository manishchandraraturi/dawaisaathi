'use strict';

/*
 * phrases.js — every spoken line and family alert, copied verbatim from the
 * "Spoken lines" table in docs/API.md. Nothing here diagnoses or advises on a
 * dose; the emergency line only promises a family call and names 108
 * (RULES.md §2, SECURITY.md §7).
 */

const LANGUAGES = ['hi-IN', 'kn-IN', 'en-IN'];
const FALLBACK_LANG = 'en-IN';

const SPOKEN = {
  greeting: {
    'hi-IN': 'नमस्ते {name}, मैं आपकी दवाई साथी बोल रही हूँ। {time} बजे हैं। {medicine} का समय है। आपने ले ली?',
    'kn-IN': 'ನಮಸ್ಕಾರ {name}, ನಾನು ನಿಮ್ಮ ದವಾಯಿ ಸಾಥಿ. {time} ಆಗಿದೆ. {medicine} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯ. ತೆಗೆದುಕೊಂಡಿರಾ?',
    'en-IN': 'Namaste {name}, this is your medicine companion. It is {time}. Time for your {medicine}. Did you take it?'
  },
  taken: {
    'hi-IN': 'बहुत अच्छा। धन्यवाद।',
    'kn-IN': 'ತುಂಬಾ ಒಳ್ಳೆಯದು. ಧನ್ಯವಾದ.',
    'en-IN': 'Very good. Thank you.'
  },
  retry: {
    'hi-IN': 'ठीक है, थोड़ी देर बाद फिर फोन करूँगी।',
    'kn-IN': 'ಸರಿ, ಸ್ವಲ್ಪ ಹೊತ್ತಿನ ನಂತರ ಮತ್ತೆ ಕರೆ ಮಾಡುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will call again in a little while.'
  },
  repeat: {
    'hi-IN': 'आवाज़ साफ़ नहीं आ रही। हाँ या ना में बताइए।',
    'kn-IN': 'ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.',
    'en-IN': 'I could not hear clearly. Please say yes or no.'
  },
  confirm: {
    'hi-IN': 'आपने दवाई ले ली, सही?',
    'kn-IN': 'ನೀವು ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿರಿ, ಸರಿಯೇ?',
    'en-IN': 'You took the tablet, correct?'
  },
  describe: {
    'hi-IN': 'यह {colour} {shape} गोली है, {medicine}। ले ली?',
    'kn-IN': 'ಇದು {colour} {shape} ಮಾತ್ರೆ, {medicine}. ತೆಗೆದುಕೊಂಡಿರಾ?',
    'en-IN': 'It is the {colour} {shape} tablet, {medicine}. Did you take it?'
  },
  emergency: {
    'hi-IN': 'मैं अभी आपके घरवालों को फोन कर रही हूँ। ज़्यादा खराब लगे तो 108 डायल कीजिए।',
    'kn-IN': 'ನಾನು ಈಗಲೇ ಮನೆಯವರಿಗೆ ಕರೆ ಮಾಡುತ್ತೇನೆ. ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದ್ದರೆ 108 ಗೆ ಕರೆ ಮಾಡಿ.',
    'en-IN': 'I am calling your family right now. If it feels serious, dial 108.'
  },
  stock: {
    'hi-IN': 'ठीक है, दवाई खत्म होने की बात घरवालों को बता दूँगी।',
    'kn-IN': 'ಸರಿ, ಮಾತ್ರೆ ಖಾಲಿಯಾಗುತ್ತಿರುವುದನ್ನು ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will tell your family the tablets are finishing.'
  },
  stopped: {
    'hi-IN': 'ठीक है, अब फोन नहीं करूँगी। घरवालों को बता दूँगी।',
    'kn-IN': 'ಸರಿ, ಇನ್ನು ಕರೆ ಮಾಡುವುದಿಲ್ಲ. ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will stop calling and let your family know.'
  },
  unknown: {
    'hi-IN': 'मैं सुन रही हूँ। हाँ या ना बोलिए।',
    'kn-IN': 'ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.',
    'en-IN': 'I am listening. Please say yes or no.'
  },
  unconfirmed: {
    'hi-IN': 'ठीक है, मैं घरवालों को बता दूँगी कि पक्का नहीं हुआ।',
    'kn-IN': 'ಸರಿ, ಖಚಿತವಾಗಲಿಲ್ಲ ಎಂದು ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will let your family know it was not confirmed.'
  },
  wrongPerson: {
    'hi-IN': 'ठीक है, मैं थोड़ी देर बाद फिर फोन करूँगी।',
    'kn-IN': 'ಸರಿ, ಸ್ವಲ್ಪ ಹೊತ್ತಿನ ನಂತರ ಮತ್ತೆ ಕರೆ ಮಾಡುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will call back shortly.'
  }
};

// Family alerts are English only, per API.md.
const ALERTS = {
  MISSED_DOSE: '{name} missed the {time} {medicine} after 3 calls.',
  EMERGENCY: '{name} said they feel unwell: "{transcript}". Please call now.',
  STOCK_LOW: '{name} says the {medicine} is finishing.',
  STOP_REQUESTED: '{name} asked to stop reminder calls.',
  UNCONFIRMED: 'Could not confirm if {name} took the {medicine}.'
};

const PLACEHOLDER_RE = /\{(\w+)\}/g;

/** Replace `{key}` placeholders; unknown keys collapse to an empty string. */
function fill(template, vars) {
  return template.replace(PLACEHOLDER_RE, (match, key) => {
    const value = vars[key];
    return value === undefined || value === null ? '' : String(value);
  });
}

function normaliseLang(lang) {
  return LANGUAGES.includes(lang) ? lang : FALLBACK_LANG;
}

/**
 * @returns {{ text: string, lang: string }} the shape API.md uses for `reply`.
 */
function renderPhrase(key, lang, vars = {}) {
  const language = normaliseLang(lang);
  const table = SPOKEN[key];
  if (!table) {
    console.error('[phrases] unknown phrase key', key);
    return { text: '', lang: language };
  }
  return { text: fill(table[language], vars), lang: language };
}

/** @returns {string} one English family alert line. */
function renderAlert(type, vars = {}) {
  const template = ALERTS[type];
  if (!template) {
    console.error('[phrases] unknown alert type', type);
    return '';
  }
  return fill(template, vars);
}

module.exports = { renderPhrase, renderAlert, SPOKEN, ALERTS, LANGUAGES, normaliseLang };
