'use strict';

/*
 * Dialogue + Noise/Confidence Guard tests — one test per scenario S1–S17 of
 * TESTING.md §3, plus the threshold invariants from RULES.md §9.
 */

const test = require('node:test');
const assert = require('node:assert');

const app = require('../server/index');
const { resetDb, getDb, saveDb } = require('../server/lib/store');
const { classifyWithGemini, chatFallback, validateChatReply, modelName } = require('../server/lib/gemini');
const { formatSpokenTime } = require('../server/lib/companion');
const {
  handleStart,
  handleTurn,
  handleInbound,
  STT_MIN,
  CONFIRM_BELOW,
  MAX_ATTEMPTS,
  DEMO_RETRY_SEC,
  REAL_RETRY_SEC
} = require('../server/lib/dialogue');

let server;
let baseUrl;

async function http(pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
  resetDb();
});

/** Start a reminder call for the BP tablet (seed's 08:00 medicine). */
function startCall(lang = 'hi-IN') {
  return handleStart({ medicineId: 'med_bp', lang });
}

test('thresholds match RULES.md §9', () => {
  assert.strictEqual(STT_MIN, 0.6);
  assert.strictEqual(CONFIRM_BELOW, 0.8);
  assert.strictEqual(MAX_ATTEMPTS, 3);
  assert.strictEqual(DEMO_RETRY_SEC, 15);
  assert.strictEqual(REAL_RETRY_SEC, 900);
});

test('S1 happy path — clear yes logs the dose as taken', async () => {
  const started = startCall();
  assert.strictEqual(started.state, 'ASKED');
  assert.strictEqual(started.attempt, 1);
  assert.ok(started.greeting.text.includes('Papa'));

  const turn = await handleTurn({ doseId: started.doseId, text: 'haan le li', sttConfidence: 0.92, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'DOSE_TAKEN');
  assert.strictEqual(turn.state, 'TAKEN');
  assert.strictEqual(turn.doseStatus, 'taken');
  assert.strictEqual(turn.reply.text, 'बहुत अच्छा। धन्यवाद।');
  assert.strictEqual(turn.end, true);
  assert.strictEqual(turn.retryInSec, null);

  const stored = getDb().doseEvents.find((dose) => dose.id === started.doseId);
  assert.strictEqual(stored.status, 'taken');
  assert.ok(Date.parse(stored.confirmedAt) > 0);
});

test('S2 not yet once — retry scheduled in 15 s for demo mode', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'nahi', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'DOSE_NOT_YET');
  assert.strictEqual(turn.state, 'RETRY_SCHEDULED');
  assert.strictEqual(turn.attempt, 1);
  assert.strictEqual(turn.retryInSec, 15);
  assert.strictEqual(turn.doseStatus, 'pending');
  assert.strictEqual(turn.end, true);
});

test('S2b not yet once — retry is 900 s when demoMode is off', async () => {
  getDb().settings.demoMode = false;
  saveDb();

  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'nahi', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.state, 'RETRY_SCHEDULED');
  assert.strictEqual(turn.retryInSec, 900);
});

test('S3 not yet three times — missed plus exactly one high alert', async () => {
  const started = startCall();
  let turn = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    turn = await handleTurn({ doseId: started.doseId, text: 'nahi', sttConfidence: 0.9, lang: 'hi-IN' });
  }

  assert.strictEqual(turn.state, 'MISSED');
  assert.strictEqual(turn.doseStatus, 'missed');
  assert.strictEqual(turn.attempt, 3);
  assert.strictEqual(turn.end, true);

  const alerts = getDb().alerts.filter((alert) => alert.type === 'MISSED_DOSE' && alert.doseId === started.doseId);
  assert.strictEqual(alerts.length, 1, 'exactly one MISSED_DOSE alert');
  assert.strictEqual(alerts[0].severity, 'high');
  assert.ok(alerts[0].message.includes('3 calls'));

  // A late extra turn must not duplicate the alert.
  const again = await handleTurn({ doseId: started.doseId, text: 'nahi', sttConfidence: 0.9, lang: 'hi-IN' });
  assert.strictEqual(again.state, 'MISSED');
  assert.strictEqual(
    getDb().alerts.filter((alert) => alert.type === 'MISSED_DOSE' && alert.doseId === started.doseId).length,
    1
  );
});

test('S4 noise once — asks to repeat and keeps the dose pending', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'haan', sttConfidence: 0.4, lang: 'hi-IN' });

  assert.strictEqual(turn.state, 'REPEAT');
  assert.strictEqual(turn.reply.text, 'आवाज़ साफ़ नहीं आ रही। हाँ या ना में बताइए।');
  assert.strictEqual(turn.end, false);

  const stored = getDb().doseEvents.find((dose) => dose.id === started.doseId);
  assert.strictEqual(stored.status, 'pending');
  assert.strictEqual(stored.confirmedAt, null);
});

test('S5 noise twice — unconfirmed with a medium alert', async () => {
  const started = startCall();
  await handleTurn({ doseId: started.doseId, text: 'haan', sttConfidence: 0.4, lang: 'hi-IN' });
  const turn = await handleTurn({ doseId: started.doseId, text: 'haan', sttConfidence: 0.45, lang: 'hi-IN' });

  assert.strictEqual(turn.state, 'UNCONFIRMED');
  assert.strictEqual(turn.doseStatus, 'unconfirmed');
  assert.strictEqual(turn.alert.type, 'UNCONFIRMED');
  assert.strictEqual(turn.alert.severity, 'medium');
  assert.strictEqual(turn.end, true);
});

test('S6 medium confidence — confirming, nothing logged yet', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'haan le li', sttConfidence: 0.7, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'DOSE_TAKEN');
  assert.strictEqual(turn.state, 'CONFIRMING');
  assert.strictEqual(turn.reply.text, 'आपने दवाई ले ली, सही?');
  assert.strictEqual(turn.end, false);

  const stored = getDb().doseEvents.find((dose) => dose.id === started.doseId);
  assert.strictEqual(stored.status, 'pending');
  assert.strictEqual(stored.confirmedAt, null);
  assert.strictEqual(stored.awaitingConfirm, true);
});

test('S7 confirm yes — taken', async () => {
  const started = startCall();
  await handleTurn({ doseId: started.doseId, text: 'haan le li', sttConfidence: 0.7, lang: 'hi-IN' });
  const turn = await handleTurn({ doseId: started.doseId, text: 'haan', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.state, 'TAKEN');
  assert.strictEqual(turn.doseStatus, 'taken');
});

test('S8 confirm no — retry scheduled, dose stays pending', async () => {
  const started = startCall();
  await handleTurn({ doseId: started.doseId, text: 'haan le li', sttConfidence: 0.7, lang: 'hi-IN' });
  const turn = await handleTurn({ doseId: started.doseId, text: 'nahi', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.state, 'RETRY_SCHEDULED');
  assert.strictEqual(turn.doseStatus, 'pending');
  assert.strictEqual(turn.attempt, 1);
});

test('S9 silence — reprompt once, then the attempt counts as not answered', async () => {
  const started = startCall();
  const first = await handleTurn({ doseId: started.doseId, text: '', sttConfidence: 0.9, lang: 'hi-IN', silence: true });
  assert.strictEqual(first.state, 'REPEAT');
  assert.strictEqual(first.end, false);

  const second = await handleTurn({ doseId: started.doseId, text: '', sttConfidence: 0.9, lang: 'hi-IN', silence: true });
  assert.strictEqual(second.state, 'RETRY_SCHEDULED');
  assert.strictEqual(second.attempt, 1);
  assert.strictEqual(second.retryInSec, 15);
});

test('S10 confused — describes the tablet and keeps listening', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'kaunsi goli', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'CONFUSED_WHICH');
  assert.strictEqual(turn.state, 'ASKED');
  assert.strictEqual(turn.end, false);
  assert.ok(turn.reply.text.includes('white'));
  assert.ok(turn.reply.text.includes('round'));
  assert.ok(turn.reply.text.includes('BP tablet'));
});

test('S11 emergency — escalates even at 0.3 confidence', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'chakkar aa raha hai', sttConfidence: 0.3, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'UNWELL');
  assert.strictEqual(turn.state, 'EMERGENCY');
  assert.strictEqual(turn.end, true);
  assert.strictEqual(turn.alert.type, 'EMERGENCY');
  assert.strictEqual(turn.alert.severity, 'high');
  assert.ok(turn.reply.text.includes('108'), 'the emergency line always names 108');
  assert.ok(turn.alert.message.includes('chakkar aa raha hai'));
});

test('S12 stop calling — stopped plus a low alert', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'mat karo phone', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'STOP_CALLS');
  assert.strictEqual(turn.state, 'STOPPED');
  assert.strictEqual(turn.end, true);
  assert.strictEqual(turn.alert.type, 'STOP_REQUESTED');
  assert.strictEqual(turn.alert.severity, 'low');
});

test('S13 stock via inbound — medicine flagged and family alerted', async () => {
  const result = await handleInbound({ text: 'goli khatam ho rahi hai', sttConfidence: 0.85, lang: 'hi-IN' });

  assert.strictEqual(result.intent, 'STOCK_LOW');
  assert.strictEqual(result.alert.type, 'STOCK_LOW');
  assert.strictEqual(result.alert.severity, 'medium');

  const medicine = getDb().medicines.find((item) => item.id === result.alert.medicineId);
  assert.ok(medicine, 'alert points at a medicine');
  assert.strictEqual(medicine.stockLow, true);
  assert.ok(result.reply.text.length > 0);
});

test('S14 Hinglish mix — still a clear DOSE_TAKEN', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'haan tablet le li', sttConfidence: 0.95, lang: 'hi-IN' });

  // The keyword sits inside a longer sentence, so intent confidence is 0.7, but
  // the guard keys on the STT confidence (RULES.md §9) which is a clean 0.95.
  assert.strictEqual(turn.intent, 'DOSE_TAKEN');
  assert.strictEqual(turn.confidence, 0.7);
  assert.strictEqual(turn.state, 'TAKEN');
  assert.strictEqual(getDb().doseEvents.find((dose) => dose.id === started.doseId).status, 'taken');

  // The same phrase heard at 0.7 STT confidence only asks for confirmation.
  const noisy = startCall();
  const asked = await handleTurn({ doseId: noisy.doseId, text: 'haan tablet le li', sttConfidence: 0.7, lang: 'hi-IN' });
  assert.strictEqual(asked.state, 'CONFIRMING');
});

test('S15 wrong person — retry scheduled, no attempt consumed', async () => {
  const started = startCall();
  const turn = await handleTurn({ doseId: started.doseId, text: 'dada so rahe hain', sttConfidence: 0.9, lang: 'hi-IN' });

  assert.strictEqual(turn.intent, 'WRONG_PERSON');
  assert.strictEqual(turn.state, 'RETRY_SCHEDULED');
  assert.strictEqual(turn.end, true);
  assert.strictEqual(turn.retryInSec, 15, 'demo mode retries in 15 s');

  // A caregiver answering is not the elder failing to answer: no attempt spent.
  const stored = getDb().doseEvents.find((dose) => dose.id === started.doseId);
  assert.strictEqual(stored.status, 'pending');
  assert.strictEqual(stored.attempts, 0);
  assert.strictEqual(stored.confirmedAt, null);
});

test('S16 no Gemini key — safely UNKNOWN, health shows gemini:false', async () => {
  const saved = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    assert.strictEqual(await classifyWithGemini('mumble mumble', 'hi-IN'), null);

    const started = startCall();
    const turn = await handleTurn({ doseId: started.doseId, text: 'qwertyuiop', sttConfidence: 0.95, lang: 'hi-IN' });
    assert.strictEqual(turn.intent, 'UNKNOWN');
    assert.strictEqual(turn.doseStatus, 'pending');

    const health = await http('/api/health');
    assert.strictEqual(health.body.integrations.gemini, false);

    const chat = await chatFallback('tell me a story', 'en-IN');
    assert.strictEqual(chat.text, 'Sorry, I did not understand. You can ask: when is my next tablet.');
    assert.strictEqual(validateChatReply('Take 500 mg now'), null);
    assert.strictEqual(validateChatReply('x'.repeat(201)), null);
    assert.strictEqual(validateChatReply('Good morning!'), 'Good morning!');
  } finally {
    if (saved !== undefined) process.env.GEMINI_API_KEY = saved;
  }
});

test('S17 bad input — 400 for missing doseId / oversized text, 404 for unknown dose', async () => {
  const started = startCall();

  const missingDose = await http('/api/call/turn', { method: 'POST', body: JSON.stringify({ text: 'haan' }) });
  assert.strictEqual(missingDose.status, 400);
  assert.strictEqual(missingDose.body.error.code, 'BAD_REQUEST');

  const longText = await http('/api/call/turn', {
    method: 'POST',
    body: JSON.stringify({ doseId: started.doseId, text: 'a'.repeat(301) })
  });
  assert.strictEqual(longText.status, 400);

  const badLang = await http('/api/call/start', { method: 'POST', body: JSON.stringify({ lang: 'fr-FR' }) });
  assert.strictEqual(badLang.status, 400);

  const unknownDose = await http('/api/call/turn', {
    method: 'POST',
    body: JSON.stringify({ doseId: 'dose_missing', text: 'haan', sttConfidence: 0.9 })
  });
  assert.strictEqual(unknownDose.status, 404);
  assert.strictEqual(unknownDose.body.error.code, 'NOT_FOUND');

  const unknownMedicine = await http('/api/call/start', {
    method: 'POST',
    body: JSON.stringify({ medicineId: 'med_missing' })
  });
  assert.strictEqual(unknownMedicine.status, 404);
});

test('HTTP /api/call/start and /turn return the documented shapes', async () => {
  const start = await http('/api/call/start', {
    method: 'POST',
    body: JSON.stringify({ medicineId: 'med_bp', lang: 'en-IN' })
  });
  assert.strictEqual(start.status, 200);
  assert.strictEqual(start.body.state, 'ASKED');
  assert.strictEqual(start.body.attempt, 1);
  assert.strictEqual(start.body.greeting.lang, 'en-IN');
  assert.ok(start.body.medicine.name);
  assert.ok(start.body.doseId.startsWith('dose_'));

  const turn = await http('/api/call/turn', {
    method: 'POST',
    body: JSON.stringify({ doseId: start.body.doseId, text: 'yes I took it', sttConfidence: 0.93, lang: 'en-IN' })
  });
  assert.strictEqual(turn.status, 200);
  assert.deepStrictEqual(Object.keys(turn.body).sort(), [
    'alert',
    'attempt',
    'confidence',
    'doseStatus',
    'end',
    'intent',
    'reply',
    'retryInSec',
    'state',
    'sttConfidence'
  ]);
  assert.strictEqual(turn.body.state, 'TAKEN');
  assert.strictEqual(turn.body.reply.text, 'Very good. Thank you.');
});

test('inbound check-in never writes a dose', async () => {
  const before = getDb().doseEvents.length;
  const result = await handleInbound({ text: 'tablet khatam ho rahi hai', sttConfidence: 0.85, lang: 'hi-IN' });

  assert.strictEqual(result.intent, 'STOCK_LOW');
  assert.strictEqual(getDb().doseEvents.length, before);
});

test('Phase 7.9 inbound companion queries, medical refusal, and alerts', async () => {
  const medNames = getDb().medicines.map((m) => m.name);
  const nextRes = await http('/api/call/inbound', {
    method: 'POST',
    body: JSON.stringify({ text: 'when is my next medicine', sttConfidence: 0.9, lang: 'en-IN' })
  });
  assert.strictEqual(nextRes.status, 200);
  assert.strictEqual(nextRes.body.intent, 'NEXT_TABLET');
  assert.ok(medNames.some((name) => nextRes.body.reply.text.includes(name)), 'reply includes medicine name');

  const todayRes = await http('/api/call/inbound', {
    method: 'POST',
    body: JSON.stringify({ text: 'how many tablets did i take', sttConfidence: 0.9, lang: 'en-IN' })
  });
  assert.strictEqual(todayRes.status, 200);
  assert.strictEqual(todayRes.body.intent, 'TODAY_STATUS');
  assert.ok(todayRes.body.reply.text.includes('1 of 2'), 'reply includes 1 of 2 from 2 seeded medicines');
  assert.ok(todayRes.body.reply.text.includes('1 left'), 'reply includes 1 remaining');

  const medRes = await http('/api/call/inbound', {
    method: 'POST',
    body: JSON.stringify({ text: 'can i take double', sttConfidence: 0.9, lang: 'en-IN' })
  });
  assert.strictEqual(medRes.status, 200);
  assert.strictEqual(medRes.body.intent, 'MEDICAL_QUESTION');
  assert.strictEqual(medRes.body.reply.text, 'Please ask your doctor about this. Shall I tell your family?');

  const msgRes = await http('/api/call/inbound', {
    method: 'POST',
    body: JSON.stringify({ text: 'tell them i am fine', sttConfidence: 0.9, lang: 'en-IN' })
  });
  assert.strictEqual(msgRes.status, 200);
  assert.strictEqual(msgRes.body.intent, 'MESSAGE_FAMILY');
  assert.strictEqual(msgRes.body.alert.type, 'FAMILY_MESSAGE');
  assert.ok(getDb().alerts.some((a) => a.type === 'FAMILY_MESSAGE'));
});

test('Phase 7.9 call/turn companion query repeats question without consuming attempt', async () => {
  const start = await http('/api/call/start', {
    method: 'POST',
    body: JSON.stringify({ medicineId: 'med_bp', lang: 'hi-IN' })
  });
  const turn = await http('/api/call/turn', {
    method: 'POST',
    body: JSON.stringify({ doseId: start.body.doseId, text: 'mera naam kya hai', sttConfidence: 0.9, lang: 'hi-IN' })
  });

  assert.strictEqual(turn.status, 200);
  assert.strictEqual(turn.body.state, 'ASKED');
  assert.strictEqual(turn.body.attempt, 0);
  assert.ok(turn.body.reply.text.includes('आप Papa हैं।'));
  assert.ok(turn.body.reply.text.endsWith('आपने BP tablet ले ली?'));
  assert.ok(!turn.body.reply.text.includes('मैं आपकी दवाई साथी बोल रही हूँ'));

  const compound = await http('/api/call/turn', {
    method: 'POST',
    body: JSON.stringify({
      doseId: start.body.doseId,
      text: 'goli khatam ho rahi hai aur maine goli nahi li',
      sttConfidence: 0.9,
      lang: 'hi-IN'
    })
  });
  assert.strictEqual(compound.status, 200);
  assert.strictEqual(compound.body.alert.type, 'STOCK_LOW');
  assert.strictEqual(compound.body.state, 'RETRY_SCHEDULED');
  assert.strictEqual(compound.body.attempt, 1);
});

test('Phase 7.9b F1 formatSpokenTime formats hi/kn/en times', () => {
  assert.strictEqual(formatSpokenTime('21:00', 'hi-IN'), 'रात 9 बजे');
  assert.strictEqual(formatSpokenTime('08:30', 'hi-IN'), 'सुबह 8 बजकर 30 मिनट');
  assert.strictEqual(formatSpokenTime('21:00', 'en-IN'), '9 pm');
  assert.strictEqual(formatSpokenTime('08:30', 'en-IN'), '8:30 am');
  assert.strictEqual(formatSpokenTime('21:00', 'kn-IN'), 'ರಾತ್ರಿ 9 ಗಂಟೆ');
});

test('Phase 7.9b F3 taken + side question marks taken and reports remaining', async () => {
  const start = await http('/api/call/start', {
    method: 'POST',
    body: JSON.stringify({ medicineId: 'med_sugar', lang: 'hi-IN' })
  });
  const turn = await http('/api/call/turn', {
    method: 'POST',
    body: JSON.stringify({
      doseId: start.body.doseId,
      text: 'हां ले ली बट अभी और कितनी दवाई लेनी बाकी है',
      sttConfidence: 0.92,
      lang: 'hi-IN'
    })
  });

  assert.strictEqual(turn.status, 200);
  assert.strictEqual(turn.body.state, 'TAKEN');
  assert.strictEqual(turn.body.doseStatus, 'taken');
  assert.strictEqual(turn.body.end, true);
  assert.ok(turn.body.reply.text.includes('बहुत अच्छा। धन्यवाद।'));
  assert.ok(turn.body.reply.text.includes('0 बाकी हैं।'));
});

test('GEMINI_MODEL defaults to gemini-3.8-flash and missing/invalid models fall back safely', async () => {
  const savedKey = process.env.GEMINI_API_KEY;
  const savedModel = process.env.GEMINI_MODEL;
  const realFetch = global.fetch;

  try {
    delete process.env.GEMINI_MODEL;
    assert.strictEqual(modelName(), 'gemini-3.8-flash');

    process.env.GEMINI_MODEL = '   ';
    assert.strictEqual(modelName(), 'gemini-3.8-flash');

    process.env.GEMINI_API_KEY = 'test-key';
    process.env.GEMINI_MODEL = 'invalid-model-xyz';
    assert.strictEqual(modelName(), 'invalid-model-xyz');

    const seenUrls = [];
    global.fetch = async (url) => {
      seenUrls.push(String(url));
      return { ok: false, status: 404, json: async () => ({ error: { message: 'Model not found' } }) };
    };

    assert.strictEqual(await classifyWithGemini('mumble mumble', 'en-IN'), null);
    const chat404 = await chatFallback('tell me a joke', 'en-IN');
    assert.strictEqual(chat404.text, 'Sorry, I did not understand. You can ask: when is my next tablet.');
    assert.strictEqual(seenUrls.every((u) => u.includes('/models/invalid-model-xyz:generateContent')), true);

    global.fetch = async () => {
      throw new Error('network unreachable');
    };

    const started = startCall();
    const turn = await handleTurn({ doseId: started.doseId, text: 'qwertyuiop', sttConfidence: 0.95, lang: 'en-IN' });
    assert.strictEqual(turn.intent, 'UNKNOWN');
    assert.strictEqual(turn.doseStatus, 'pending');

    const inbound = await handleInbound({ text: 'qwertyuiop', sttConfidence: 0.95, lang: 'en-IN' });
    assert.strictEqual(inbound.intent, 'UNKNOWN');
    assert.strictEqual(inbound.reply.text, 'Sorry, I did not understand. You can ask: when is my next tablet.');
  } finally {
    global.fetch = realFetch;
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
    if (savedModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = savedModel;
  }
});
