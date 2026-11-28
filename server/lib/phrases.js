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
    'hi-IN': 'नमस्ते {name}, मैं आपकी दवाई साथी बोल रही हूँ। अभी {time} है। {medicine} का समय है। आपने ले ली?',
    'kn-IN': 'ನಮಸ್ಕಾರ {name}, ನಾನು ನಿಮ್ಮ ದವಾಯಿ ಸಾಥಿ. ಈಗ {time}. {medicine} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯ. ತೆಗೆದುಕೊಂಡಿರಾ?',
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
  },
  nextTablet: {
    'hi-IN': 'अगली दवाई {when} {time}, {medicine}।',
    'kn-IN': 'ಮುಂದಿನ ಮಾತ್ರೆ {when} {time}, {medicine}.',
    'en-IN': 'Your next tablet is {when} at {time}: {medicine}.'
  },
  todayStatus: {
    'hi-IN': 'आज {total} में से {taken} दवाइयाँ ली हैं, {remaining} बाकी हैं।',
    'kn-IN': 'ಇಂದು {total} ರಲ್ಲಿ {taken} ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿದ್ದೀರಿ, {remaining} ಬಾಕಿ ಇದೆ.',
    'en-IN': 'Today you have taken {taken} of {total} tablets, {remaining} left.'
  },
  medicineList: {
    'hi-IN': 'आपकी दवाइयाँ: {list}।',
    'kn-IN': 'ನಿಮ್ಮ ಮಾತ್ರೆಗಳು: {list}.',
    'en-IN': 'Your medicines: {list}.'
  },
  whoAmI: {
    'hi-IN': 'मैं दवाई साथी हूँ। मैं आपको दवाई याद दिलाती हूँ।',
    'kn-IN': 'ನಾನು ದವಾಯಿ ಸಾಥಿ. ನಾನು ನಿಮಗೆ ಮಾತ್ರೆ ನೆನಪಿಸುತ್ತೇನೆ.',
    'en-IN': 'I am DawaiSaathi. I remind you about your medicines.'
  },
  yourName: {
    'hi-IN': 'आप {name} हैं।',
    'kn-IN': 'ನೀವು {name}.',
    'en-IN': 'You are {name}.'
  },
  timeNow: {
    'hi-IN': 'अभी {time} है।',
    'kn-IN': 'ಈಗ {time}.',
    'en-IN': 'It is {time} now.'
  },
  companionGreeting: {
    'hi-IN': 'नमस्ते {name}। मैं सुन रही हूँ।',
    'kn-IN': 'ನಮಸ್ಕಾರ {name}. ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ.',
    'en-IN': 'Namaste {name}. I am listening.'
  },
  thanks: {
    'hi-IN': 'कोई बात नहीं।',
    'kn-IN': 'ಪರವಾಗಿಲ್ಲ.',
    'en-IN': 'You are welcome.'
  },
  help: {
    'hi-IN': 'आप पूछ सकते हैं: अगली दवाई कब है, या कहिए तबीयत ठीक नहीं है।',
    'kn-IN': 'ನೀವು ಕೇಳಬಹುದು: ಮುಂದಿನ ಮಾತ್ರೆ ಯಾವಾಗ, ಅಥವಾ ಆರೋಗ್ಯ ಸರಿಯಿಲ್ಲ ಎಂದು ಹೇಳಿ.',
    'en-IN': 'You can ask: when is my next tablet, or say you are not feeling well.'
  },
  notUnderstood: {
    'hi-IN': 'माफ़ कीजिए, समझ नहीं आया। आप पूछ सकते हैं: अगली दवाई कब है।',
    'kn-IN': 'ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ನೀವು ಕೇಳಬಹುದು: ಮುಂದಿನ ಮಾತ್ರೆ ಯಾವಾಗ.',
    'en-IN': 'Sorry, I did not understand. You can ask: when is my next tablet.'
  },
  medicalRefusal: {
    'hi-IN': 'यह डॉक्टर से पूछना ठीक रहेगा। मैं घरवालों को बता दूँ?',
    'kn-IN': 'ಇದನ್ನು ವೈದ್ಯರನ್ನು ಕೇಳುವುದು ಒಳ್ಳೆಯದು. ಮನೆಯವರಿಗೆ ತಿಳಿಸಲೇ?',
    'en-IN': 'Please ask your doctor about this. Shall I tell your family?'
  },
  messageFamily: {
    'hi-IN': 'ठीक है, घरवालों को बता दूँगी।',
    'kn-IN': 'ಸರಿ, ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will tell your family.'
  },
  callRequest: {
    'hi-IN': 'ठीक है, घरवालों से कह दूँगी कि आपको फोन करें।',
    'kn-IN': 'ಸರಿ, ನಿಮಗೆ ಕರೆ ಮಾಡಲು ಮನೆಯವರಿಗೆ ಹೇಳುತ್ತೇನೆ.',
    'en-IN': 'Okay, I will ask your family to call you.'
  },
  askAgain: {
    'hi-IN': 'आपने {medicine} ले ली?',
    'kn-IN': 'ನೀವು {medicine} ತೆಗೆದುಕೊಂಡಿರಾ?',
    'en-IN': 'Did you take your {medicine}?'
  }
};

// Family alerts are English only, per API.md.
const ALERTS = {
  MISSED_DOSE: '{name} missed the {time} {medicine} after 3 calls.',
  EMERGENCY: '{name} said they feel unwell: "{transcript}". Please call now.',
  STOCK_LOW: '{name} says the {medicine} is finishing.',
  STOP_REQUESTED: '{name} asked to stop reminder calls.',
  UNCONFIRMED: 'Could not confirm if {name} took the {medicine}.',
  FAMILY_MESSAGE: '{name} sent a message: "{transcript}".',
  CALL_REQUEST: '{name} asked you to call them.'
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
