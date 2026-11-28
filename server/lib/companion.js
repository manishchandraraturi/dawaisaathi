'use strict';

/*
 * companion.js — rule-based Elder Companion answers (Phase 7.9 C3).
 *
 * Builds grounded replies from live store data (elder name, schedule,
 * today's doseEvents, current IST clock) for companion queries and side-effect
 * intents. Never invents medicines, times, or medical advice.
 */

const { renderPhrase, normaliseLang } = require('./phrases');

const IST_OFFSET_MS = 330 * 60 * 1000;

const COMPANION_QUERY_INTENTS = new Set([
  'NEXT_TABLET',
  'TODAY_STATUS',
  'WHICH_MEDICINES',
  'WHO_ARE_YOU',
  'YOUR_NAME',
  'TIME_NOW',
  'GREETING',
  'THANKS',
  'HELP'
]);

const WHEN_WORDS = {
  'hi-IN': { today: 'आज', tomorrow: 'कल' },
  'kn-IN': { today: 'ಇಂದು', tomorrow: 'ನಾಳೆ' },
  'en-IN': { today: 'today', tomorrow: 'tomorrow' }
};

function isCompanionQuery(intent) {
  return COMPANION_QUERY_INTENTS.has(intent);
}

function istNowDate(now = new Date()) {
  return new Date(now.getTime() + IST_OFFSET_MS);
}

function istDayKey(iso) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(iso));
}

function stripLeadingZero(hhmm) {
  return String(hhmm || '').replace(/^0/, '');
}

function capitaliseName(name) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function partOfDay(hour24, lang) {
  if (lang === 'kn-IN') {
    if (hour24 >= 4 && hour24 <= 11) return 'ಬೆಳಿಗ್ಗೆ';
    if (hour24 >= 12 && hour24 <= 15) return 'ಮಧ್ಯಾಹ್ನ';
    if (hour24 >= 16 && hour24 <= 18) return 'ಸಂಜೆ';
    return 'ರಾತ್ರಿ';
  }
  if (hour24 >= 4 && hour24 <= 11) return 'सुबह';
  if (hour24 >= 12 && hour24 <= 15) return 'दोपहर';
  if (hour24 >= 16 && hour24 <= 18) return 'शाम';
  return 'रात';
}

function formatSpokenTime(hhmm, lang = 'hi-IN') {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
  if (!match) return String(hhmm || '');
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  const hour12 = hour24 % 12 || 12;
  const language = normaliseLang(lang);

  if (language === 'en-IN') {
    const suffix = hour24 < 12 ? 'am' : 'pm';
    return minute === 0 ? `${hour12} ${suffix}` : `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
  }

  const part = partOfDay(hour24, language);
  if (language === 'kn-IN') {
    return minute === 0 ? `${part} ${hour12} ಗಂಟೆ` : `${part} ${hour12} ಗಂಟೆ ${minute} ನಿಮಿಷ`;
  }
  return minute === 0 ? `${part} ${hour12} बजे` : `${part} ${hour12} बजकर ${minute} मिनट`;
}

function minutesOfDay(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function currentIstTime(now = new Date()) {
  const ist = istNowDate(now);
  return `${ist.getUTCHours()}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
}

function nextScheduledMedicine(medicines, now = new Date()) {
  const ist = istNowDate(now);
  const nowMinutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const sorted = (medicines || [])
    .map((medicine) => ({ medicine, at: minutesOfDay(medicine.time) }))
    .filter((entry) => entry.at !== null)
    .sort((a, b) => a.at - b.at);

  if (!sorted.length) return null;
  const todayMatch = sorted.find((entry) => entry.at >= nowMinutes);
  if (todayMatch) {
    return {
      medicine: todayMatch.medicine,
      whenKey: 'today',
      time: stripLeadingZero(todayMatch.medicine.time)
    };
  }
  return {
    medicine: sorted[0].medicine,
    whenKey: 'tomorrow',
    time: stripLeadingZero(sorted[0].medicine.time)
  };
}

function todayDoseStats(doseEvents, medicines = [], now = new Date()) {
  const todayKey = istDayKey(now.toISOString());
  const todayDoses = (doseEvents || []).filter((dose) => istDayKey(dose.scheduledFor) === todayKey);
  const taken = todayDoses.filter((dose) => dose.status === 'taken').length;
  const total = Math.max((medicines || []).length, todayDoses.length, taken);
  return { taken, total, remaining: Math.max(0, total - taken) };
}

function formatMedicineList(medicines) {
  return (medicines || [])
    .map((medicine) => `${medicine.name} ${stripLeadingZero(medicine.time)}`.trim())
    .join(', ');
}

function answerForIntent(intent, ctx) {
  const { db, language, now, vars, elderName, medicines, doseEvents } = ctx;

  switch (intent) {
    case 'UNWELL':
      return renderPhrase('emergency', language).text;
    case 'STOP_CALLS':
      return renderPhrase('stopped', language).text;
    case 'MEDICAL_QUESTION':
      return renderPhrase('medicalRefusal', language).text;
    case 'STOCK_LOW':
      return renderPhrase('stock', language).text;
    case 'WRONG_PERSON':
      return renderPhrase('wrongPerson', language).text;
    case 'MESSAGE_FAMILY':
      return renderPhrase('messageFamily', language).text;
    case 'CALL_REQUEST':
      return renderPhrase('callRequest', language).text;
    case 'NEXT_TABLET': {
      const next = nextScheduledMedicine(medicines, now);
      if (!next) return '';
      const when = (WHEN_WORDS[language] || WHEN_WORDS['en-IN'])[next.whenKey];
      return renderPhrase('nextTablet', language, {
        when,
        time: formatSpokenTime(next.medicine.time, language),
        medicine: next.medicine.name
      }).text;
    }
    case 'TODAY_STATUS': {
      const stats = todayDoseStats(doseEvents, medicines, now);
      return renderPhrase('todayStatus', language, {
        taken: stats.taken,
        total: stats.total,
        remaining: stats.remaining
      }).text;
    }
    case 'WHICH_MEDICINES': {
      const list = formatMedicineList(medicines);
      return list ? renderPhrase('medicineList', language, { list }).text : '';
    }
    case 'WHO_ARE_YOU':
      return renderPhrase('whoAmI', language).text;
    case 'YOUR_NAME':
      return renderPhrase('yourName', language, { name: capitaliseName(elderName) }).text;
    case 'TIME_NOW':
      return renderPhrase('timeNow', language, { time: formatSpokenTime(currentIstTime(now), language) }).text;
    case 'CONFUSED_WHICH':
      return renderPhrase('describe', language, vars).text;
    case 'GREETING':
      return renderPhrase('companionGreeting', language, { name: capitaliseName(elderName) }).text;
    case 'THANKS':
      return renderPhrase('thanks', language).text;
    case 'HELP':
      return renderPhrase('help', language).text;
    default:
      return '';
  }
}

/**
 * Build up to two reply lines from matched intents and live store data.
 * @param {Array<string|{ intent: string }>} intents
 * @param {{ db?: object, profile?: object, medicines?: Array, doseEvents?: Array, lang?: string, now?: Date, vars?: object }} ctx
 * @returns {{ text: string, lang: string }}
 */
function answer(intents, ctx = {}) {
  const db = ctx.db || {};
  const profile = ctx.profile || db.profile || {};
  const medicines = ctx.medicines || db.medicines || [];
  const doseEvents = ctx.doseEvents || db.doseEvents || [];
  const elderName = (profile.elder && profile.elder.name) || 'Papa';
  const language = normaliseLang(ctx.lang || (profile.elder && profile.elder.language));
  const now = ctx.now instanceof Date ? ctx.now : new Date();
  const vars = ctx.vars || {};

  const names = (Array.isArray(intents) ? intents : [intents])
    .map((entry) => (typeof entry === 'string' ? entry : entry && entry.intent))
    .filter(Boolean);

  // Keep UNWELL first if present (emergency always leads).
  const ordered = names.includes('UNWELL')
    ? ['UNWELL', ...names.filter((name) => name !== 'UNWELL')]
    : names;

  const lines = [];
  for (const name of ordered) {
    const line = answerForIntent(name, { db, language, now, vars, elderName, medicines, doseEvents });
    if (line && !lines.includes(line)) lines.push(line);
    if (lines.length >= 2) break;
  }

  if (!lines.length) {
    return renderPhrase('notUnderstood', language);
  }
  return { text: lines.join(' '), lang: language };
}

module.exports = {
  answer,
  isCompanionQuery,
  COMPANION_QUERY_INTENTS,
  nextScheduledMedicine,
  todayDoseStats,
  formatMedicineList,
  formatSpokenTime,
  capitaliseName
};
