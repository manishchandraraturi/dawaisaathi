'use strict';

/*
 * dialogue.js — turn state machine + Noise & Confidence Guard.
 *
 * Thresholds come from RULES.md §9 and are exported so tests can assert them:
 *   STT_MIN 0.6 · CONFIRM_BELOW 0.8 · MAX_ATTEMPTS 3 · demo retry 15 s · real 900 s
 *
 * Rules that must never regress:
 *  - UNWELL escalates to EMERGENCY no matter how low sttConfidence is.
 *  - A dose is only written as `taken` at >= CONFIRM_BELOW, or as the answer
 *    to the "sahi?" question at >= STT_MIN. Nothing below STT_MIN ever writes.
 *  - Exactly one MISSED_DOSE alert per dose, and one attempt per call turn.
 */

const { getDb, saveDb } = require('./store');
const { classifyAll } = require('./intent');
const { classifyWithGemini, chatFallback, isConfigured } = require('./gemini');
const { renderPhrase, renderAlert, normaliseLang } = require('./phrases');
const { answer, isCompanionQuery, formatSpokenTime, capitaliseName } = require('./companion');

const STT_MIN = 0.6;
const CONFIRM_BELOW = 0.8;
const MAX_ATTEMPTS = 3;
const DEMO_RETRY_SEC = 15;
const REAL_RETRY_SEC = 900;
// A caregiver answering "he is sleeping" is not a missed dose attempt: wait half
// an hour before trying again, so the elder is awake when the phone rings.
const WRONG_PERSON_RETRY_SEC = 1800;
const SIDE_QUESTION_INTENTS = ['TODAY_STATUS', 'NEXT_TABLET', 'WHICH_MEDICINES'];

const IST_OFFSET_MS = 330 * 60 * 1000;

let idCounter = 0;

function newId(prefix) {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}`;
}

function nowIso() {
  return new Date().toISOString();
}

function notFound(message) {
  const err = new Error(message);
  err.code = 'NOT_FOUND';
  err.status = 404;
  return err;
}

function clampConfidence(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

/** "08:00" → "8:00 am", "21:00" → "9:00 pm" (matches the seed alert wording). */
function formatTime(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ''));
  if (!match) return String(hhmm || '');
  const minute = match[2];
  const hour24 = Number(match[1]);
  const suffix = hour24 < 12 ? 'am' : 'pm';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${minute} ${suffix}`;
}

function istDayKey(iso) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(iso));
}

function retrySeconds(db) {
  const settings = db.settings || {};
  const demoMode = settings.demoMode !== false; // demo timing is the default
  const configured = demoMode ? settings.retrySeconds : settings.realRetrySeconds;
  if (Number.isFinite(configured)) return configured;
  return demoMode ? DEMO_RETRY_SEC : REAL_RETRY_SEC;
}

/** Wrong-person calls ignore the configured dose retry: 15 s in demo, 30 min real. */
function wrongPersonRetrySeconds(db) {
  const settings = db.settings || {};
  return settings.demoMode === false ? WRONG_PERSON_RETRY_SEC : DEMO_RETRY_SEC;
}

/**
 * Alerts are deduped so a repeated turn cannot flood the family feed. Emergencies
 * pass `dedupe: false` because every cry for help should notify.
 */
function pushAlert(db, { type, severity, message, doseId = null, medicineId = null, dedupe = true }) {
  if (dedupe) {
    const existing = db.alerts.find((alert) => {
      if (alert.type !== type) return false;
      if (doseId) return alert.doseId === doseId;
      if (medicineId) return alert.medicineId === medicineId;
      return true;
    });
    if (existing) return existing;
  }

  const alert = { id: newId('alert'), type, severity, message, doseId, createdAt: nowIso(), acknowledged: false };
  if (medicineId) alert.medicineId = medicineId;
  db.alerts.push(alert);
  return alert;
}

function findMedicine(db, medicineId) {
  return db.medicines.find((medicine) => medicine.id === medicineId) || null;
}

function minutesOfDay(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** medicineId null → the next reminder still ahead today, else the first one. */
function pickNextMedicine(db) {
  if (!db.medicines.length) return null;

  const ist = new Date(Date.now() + IST_OFFSET_MS);
  const nowMinutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();

  const upcoming = db.medicines
    .map((medicine) => ({ medicine, at: minutesOfDay(medicine.time) }))
    .filter((entry) => entry.at !== null && entry.at >= nowMinutes)
    .sort((a, b) => a.at - b.at);

  return (upcoming[0] && upcoming[0].medicine) || db.medicines[0];
}

/** Best-effort medicine match for a free-form check-in sentence. */
function pickMedicineForText(db, text) {
  if (!db.medicines.length) return null;
  const lowered = String(text || '').toLowerCase();
  const named = db.medicines.find((medicine) => lowered.includes(medicine.name.toLowerCase()));
  return named || db.medicines[0];
}

/** Calls for the same medicine on the same IST day continue the same dose. */
function findReusableDose(db, medicineId) {
  const today = istDayKey(nowIso());
  return (
    db.doseEvents.find(
      (dose) =>
        dose.medicineId === medicineId && dose.status === 'pending' && istDayKey(dose.scheduledFor) === today
    ) || null
  );
}

function turnResponse({ intent, intentConfidence, sttConfidence, reply, state, dose, retryInSec = null, alert = null, end }) {
  return {
    intent,
    confidence: intentConfidence,
    sttConfidence,
    reply,
    state,
    doseStatus: dose.status,
    attempt: dose.attempts,
    retryInSec,
    alert,
    end
  };
}

/**
 * F1 — start a voice reminder call: open (or resume) today's dose for the
 * medicine and return the greeting to speak.
 */
function handleStart({ medicineId = null, lang } = {}) {
  const db = getDb();
  const medicine = medicineId ? findMedicine(db, medicineId) : pickNextMedicine(db);
  if (!medicine) throw notFound('Medicine not found');

  const language = normaliseLang(lang || db.profile.elder.language);

  let dose = findReusableDose(db, medicine.id);
  if (dose) {
    // A fresh call deserves a fresh "I could not hear you" budget.
    dose.repromptUsed = false;
    dose.awaitingConfirm = false;
  } else {
    dose = {
      id: newId('dose'),
      medicineId: medicine.id,
      scheduledFor: nowIso(),
      status: 'pending',
      attempts: 0,
      repromptUsed: false,
      awaitingConfirm: false,
      lastTranscript: '',
      lastConfidence: null,
      lang: language,
      confirmedAt: null,
      createdAt: nowIso()
    };
    db.doseEvents.push(dose);
  }

  dose.lang = language;
  saveDb();

  return {
    doseId: dose.id,
    medicine: { id: medicine.id, name: medicine.name, colour: medicine.colour, shape: medicine.shape },
    greeting: renderPhrase('greeting', language, {
      name: capitaliseName(db.profile.elder.name),
      medicine: medicine.name,
      time: formatSpokenTime(medicine.time, language)
    }),
    attempt: dose.attempts + 1,
    state: 'ASKED'
  };
}

/**
 * One answered turn of a reminder call. Returns the documented turn shape.
 */
async function handleTurn({ doseId, text = '', sttConfidence, lang, silence = false } = {}) {
  const db = getDb();
  const dose = db.doseEvents.find((item) => item.id === doseId);
  if (!dose) throw notFound('Dose not found');

  const medicine = findMedicine(db, dose.medicineId) || {
    id: null,
    name: 'medicine',
    colour: 'white',
    shape: 'round',
    time: ''
  };
  const language = normaliseLang(lang || dose.lang || db.profile.elder.language);
  const spoken = String(text === undefined || text === null ? '' : text).trim();
  const stt = clampConfidence(sttConfidence);

  const vars = {
    name: db.profile.elder.name,
    medicine: medicine.name,
    time: formatTime(medicine.time),
    colour: medicine.colour || 'white',
    shape: medicine.shape || 'round',
    transcript: spoken
  };

  // Idempotence: a finished call never rewrites a terminal dose.
  if (dose.status === 'taken') {
    return turnResponse({
      intent: 'DOSE_TAKEN',
      intentConfidence: 1,
      sttConfidence: stt,
      reply: renderPhrase('taken', language),
      state: 'TAKEN',
      dose,
      end: true
    });
  }
  if (dose.status === 'missed') {
    return turnResponse({
      intent: 'DOSE_NOT_YET',
      intentConfidence: 1,
      sttConfidence: stt,
      reply: renderPhrase('unconfirmed', language),
      state: 'MISSED',
      dose,
      end: true
    });
  }

  const ruledMatches = classifyAll(spoken, language);
  let intent = ruledMatches[0].intent;
  let intentConfidence = ruledMatches[0].confidence;

  // F14: only when the rules are unsure, and only if a key exists.
  if (intentConfidence < STT_MIN && spoken) {
    const fallback = await classifyWithGemini(spoken, language);
    if (fallback) {
      intent = fallback.intent;
      intentConfidence = fallback.confidence;
    }
  }
  const intentNames = ruledMatches.map((m) => m.intent);
  if (!intentNames.includes(intent)) intentNames.unshift(intent);

  dose.lastTranscript = spoken.slice(0, 300);
  dose.lastConfidence = stt;
  dose.lang = language;

  // F9 — an emergency outranks every other signal, including a low confidence.
  if (intent === 'UNWELL') {
    const alert = pushAlert(db, {
      type: 'EMERGENCY',
      severity: 'high',
      message: renderAlert('EMERGENCY', vars),
      doseId: dose.id,
      dedupe: false
    });
    dose.awaitingConfirm = false;
    if (intentNames.includes('DOSE_NOT_YET') && stt >= STT_MIN && spoken.length > 0) {
      dose.attempts += 1;
    }
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('emergency', language),
      state: 'EMERGENCY',
      dose,
      alert,
      end: true
    });
  }

  // Someone else answered the phone. Say we will call back and leave the dose
  // completely untouched — no attempt is spent, no status change, no alert.
  if (intent === 'WRONG_PERSON') {
    dose.awaitingConfirm = false;
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('wrongPerson', language),
      state: 'RETRY_SCHEDULED',
      dose,
      retryInSec: wrongPersonRetrySeconds(db),
      end: true
    });
  }

  // --- Noise & Confidence Guard (RULES.md §9) --------------------------
  const noSpeech = Boolean(silence) || spoken.length === 0;

  if (stt < STT_MIN || noSpeech) {
    if (!dose.repromptUsed) {
      dose.repromptUsed = true;
      saveDb();
      return turnResponse({
        intent,
        intentConfidence,
        sttConfidence: stt,
        reply: renderPhrase('repeat', language),
        state: 'REPEAT',
        dose,
        end: false
      });
    }

    // Second silence in this call counts as an unanswered attempt; a second
    // noisy answer ends the call honestly instead of guessing.
    if (noSpeech) {
      dose.attempts += 1;
      if (dose.attempts >= MAX_ATTEMPTS) return markMissed(db, dose, language, vars, intent, intentConfidence, stt);

      saveDb();
      return turnResponse({
        intent,
        intentConfidence,
        sttConfidence: stt,
        reply: renderPhrase('retry', language),
        state: 'RETRY_SCHEDULED',
        dose,
        retryInSec: retrySeconds(db),
        end: true
      });
    }

    dose.status = 'unconfirmed';
    const alert = pushAlert(db, {
      type: 'UNCONFIRMED',
      severity: 'medium',
      message: renderAlert('UNCONFIRMED', vars),
      doseId: dose.id
    });
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('unconfirmed', language),
      state: 'UNCONFIRMED',
      dose,
      alert,
      end: true
    });
  }

  // Medium confidence on "taken" asks "sahi?" before writing anything.
  const hasTaken = intent === 'DOSE_TAKEN' || (intentNames.includes('DOSE_TAKEN') && SIDE_QUESTION_INTENTS.includes(intent));
  const sideQuestion = hasTaken ? SIDE_QUESTION_INTENTS.find((name) => intentNames.includes(name)) : null;

  if (hasTaken && stt < CONFIRM_BELOW && !dose.awaitingConfirm) {
    dose.awaitingConfirm = true;
    saveDb();
    return turnResponse({
      intent: 'DOSE_TAKEN',
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('confirm', language),
      state: 'CONFIRMING',
      dose,
      end: false
    });
  }

  if (hasTaken) {
    // Reaching here means either a clear "yes" (>= 0.8) or the yes/no answer to
    // the confirm question (>= STT_MIN). Nothing below STT_MIN got this far.
    dose.status = 'taken';
    dose.attempts += 1;
    dose.confirmedAt = nowIso();
    dose.awaitingConfirm = false;
    dose.repromptUsed = false;
    let reply = renderPhrase('taken', language);
    if (sideQuestion) {
      const sideReply = answer([sideQuestion], { db, lang: language, vars }).text;
      if (sideReply) reply = { text: `${reply.text} ${sideReply}`, lang: language };
    }
    saveDb();
    return turnResponse({
      intent: sideQuestion ? intent : 'DOSE_TAKEN',
      intentConfidence,
      sttConfidence: stt,
      reply,
      state: 'TAKEN',
      dose,
      end: true
    });
  }

  if (intent === 'DOSE_NOT_YET') {
    dose.attempts += 1;
    dose.awaitingConfirm = false;
    if (dose.attempts >= MAX_ATTEMPTS) return markMissed(db, dose, language, vars, intent, intentConfidence, stt);

    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('retry', language),
      state: 'RETRY_SCHEDULED',
      dose,
      retryInSec: retrySeconds(db),
      end: true
    });
  }

  if (intent === 'CONFUSED_WHICH') {
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('describe', language, vars),
      state: 'ASKED',
      dose,
      end: false
    });
  }

  // F10 — stock warning (handles compound STOCK_LOW + DOSE_NOT_YET too).
  if (intent === 'STOCK_LOW') {
    if (medicine.id) medicine.stockLow = true;
    const alert = pushAlert(db, {
      type: 'STOCK_LOW',
      severity: 'medium',
      message: renderAlert('STOCK_LOW', vars),
      doseId: dose.id,
      medicineId: medicine.id
    });

    if (intentNames.includes('DOSE_NOT_YET')) {
      dose.attempts += 1;
      dose.awaitingConfirm = false;
      if (dose.attempts >= MAX_ATTEMPTS) {
        return markMissed(db, dose, language, vars, intent, intentConfidence, stt);
      }
      saveDb();
      const stockLine = renderPhrase('stock', language).text;
      const retryLine = renderPhrase('retry', language).text;
      return turnResponse({
        intent,
        intentConfidence,
        sttConfidence: stt,
        reply: { text: `${stockLine} ${retryLine}`, lang: language },
        state: 'RETRY_SCHEDULED',
        dose,
        retryInSec: retrySeconds(db),
        alert,
        end: true
      });
    }

    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('stock', language),
      state: 'ASKED',
      dose,
      alert,
      end: false
    });
  }

  // "Stop calling me."
  if (intent === 'STOP_CALLS') {
    const alert = pushAlert(db, {
      type: 'STOP_REQUESTED',
      severity: 'low',
      message: renderAlert('STOP_REQUESTED', vars)
    });
    dose.awaitingConfirm = false;
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('stopped', language),
      state: 'STOPPED',
      dose,
      alert,
      end: true
    });
  }

  if (intent === 'MEDICAL_QUESTION') {
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: renderPhrase('medicalRefusal', language),
      state: 'ASKED',
      dose,
      end: false
    });
  }

  if (intent === 'MESSAGE_FAMILY' || intent === 'CALL_REQUEST') {
    const type = intent === 'MESSAGE_FAMILY' ? 'FAMILY_MESSAGE' : 'CALL_REQUEST';
    const alert = pushAlert(db, {
      type,
      severity: type === 'CALL_REQUEST' ? 'medium' : 'low',
      message: renderAlert(type, vars),
      doseId: dose.id,
      dedupe: false
    });
    const ans = answer([intent], { db, lang: language, vars }).text;
    const question = dose.awaitingConfirm
      ? renderPhrase('confirm', language).text
      : renderPhrase('askAgain', language, vars).text;
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: { text: `${ans} ${question}`, lang: language },
      state: 'ASKED',
      dose,
      alert,
      end: false
    });
  }

  if (isCompanionQuery(intent)) {
    const ans = answer([intent], { db, lang: language, vars }).text;
    const question = dose.awaitingConfirm
      ? renderPhrase('confirm', language).text
      : renderPhrase('askAgain', language, vars).text;
    saveDb();
    return turnResponse({
      intent,
      intentConfidence,
      sttConfidence: stt,
      reply: { text: `${ans} ${question}`, lang: language },
      state: 'ASKED',
      dose,
      end: false
    });
  }

  // UNKNOWN (wrong person, TV noise that still scored high, chatter): say we
  // are listening and keep the dose untouched (TESTING.md S15).
  saveDb();
  return turnResponse({
    intent: 'UNKNOWN',
    intentConfidence,
    sttConfidence: stt,
    reply: renderPhrase('unknown', language),
    state: 'ASKED',
    dose,
    end: false
  });
}

function markMissed(db, dose, language, vars, intent, intentConfidence, stt) {
  dose.status = 'missed';
  dose.awaitingConfirm = false;
  const alert = pushAlert(db, {
    type: 'MISSED_DOSE',
    severity: 'high',
    message: renderAlert('MISSED_DOSE', vars),
    doseId: dose.id
  });
  saveDb();
  return turnResponse({
    intent,
    intentConfidence,
    sttConfidence: stt,
    reply: renderPhrase('unconfirmed', language),
    state: 'MISSED',
    dose,
    alert,
    end: true
  });
}

/**
 * F2 — Voice Check-in: the elder speaks any time. This never writes a dose, it
 * only raises the matching family alert.
 */
async function handleInbound({ text = '', sttConfidence, lang } = {}) {
  const db = getDb();
  const language = normaliseLang(lang || db.profile.elder.language);
  const spoken = String(text === undefined || text === null ? '' : text).trim();
  const stt = clampConfidence(sttConfidence);
  const medicine = pickMedicineForText(db, spoken);

  const vars = {
    name: db.profile.elder.name,
    medicine: medicine ? medicine.name : 'medicine',
    time: medicine ? formatTime(medicine.time) : '',
    colour: medicine ? medicine.colour : 'white',
    shape: medicine ? medicine.shape : 'round',
    transcript: spoken
  };

  const ruledMatches = classifyAll(spoken, language);
  let intent = ruledMatches[0].intent;
  let intentConfidence = ruledMatches[0].confidence;

  if (intentConfidence < STT_MIN && spoken) {
    const fallback = await classifyWithGemini(spoken, language);
    if (fallback) {
      intent = fallback.intent;
      intentConfidence = fallback.confidence;
    }
  }

  const intentNames = ruledMatches.map((m) => m.intent);
  if (!intentNames.includes(intent)) intentNames.unshift(intent);

  const alerts = [];
  if (intentNames.includes('UNWELL')) {
    alerts.push(
      pushAlert(db, {
        type: 'EMERGENCY',
        severity: 'high',
        message: renderAlert('EMERGENCY', vars),
        dedupe: false
      })
    );
  }
  if (intentNames.includes('STOP_CALLS')) {
    alerts.push(
      pushAlert(db, {
        type: 'STOP_REQUESTED',
        severity: 'low',
        message: renderAlert('STOP_REQUESTED', vars)
      })
    );
  }
  if (intentNames.includes('STOCK_LOW')) {
    if (medicine) medicine.stockLow = true;
    alerts.push(
      pushAlert(db, {
        type: 'STOCK_LOW',
        severity: 'medium',
        message: renderAlert('STOCK_LOW', vars),
        medicineId: medicine ? medicine.id : null
      })
    );
  }
  if (intentNames.includes('MESSAGE_FAMILY')) {
    alerts.push(
      pushAlert(db, {
        type: 'FAMILY_MESSAGE',
        severity: 'low',
        message: renderAlert('FAMILY_MESSAGE', vars),
        dedupe: false
      })
    );
  }
  if (intentNames.includes('CALL_REQUEST')) {
    alerts.push(
      pushAlert(db, {
        type: 'CALL_REQUEST',
        severity: 'medium',
        message: renderAlert('CALL_REQUEST', vars),
        dedupe: false
      })
    );
  }

  const state = intentNames.includes('UNWELL')
    ? 'EMERGENCY'
    : intentNames.includes('STOP_CALLS')
      ? 'STOPPED'
      : 'ASKED';

  let reply = answer(intentNames, { db, lang: language, vars });
  if (intent === 'UNKNOWN' && spoken && isConfigured()) {
    reply = await chatFallback(spoken, language, {
      schedule: {
        elder: db.profile.elder.name,
        medicines: db.medicines.map((m) => ({ name: m.name, time: m.time }))
      }
    });
  }
  const alert = alerts[0] || null;

  saveDb();

  return {
    intent,
    confidence: intentConfidence,
    sttConfidence: stt,
    reply,
    alert,
    state
  };
}

module.exports = {
  handleStart,
  handleTurn,
  handleInbound,
  formatTime,
  STT_MIN,
  CONFIRM_BELOW,
  MAX_ATTEMPTS,
  DEMO_RETRY_SEC,
  REAL_RETRY_SEC
};
