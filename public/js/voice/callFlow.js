/*
 * callFlow.js — the full voice loop (ARCHITECTURE.md §4):
 *   start → speak greeting → listen → turn → render + speak → repeat/end
 * plus the Voice Check-in (F2), the text fallback (F11) and the auto-retry the
 * server asks for with RETRY_SCHEDULED.
 *
 * Everything here is cancellable: X / Esc / navigating away stops speech,
 * recognition and any pending timers immediately.
 */

import { api } from '../api.js';
import { getState, setState, showToast } from '../state.js';
import { isSttSupported, listenOnce } from './stt.js';
import { speak, cancel as cancelSpeech, isTtsSupported } from './tts.js';
import { stopDemoScript } from './demoScripts.js';

export const MAX_TURNS = 8;

const AUTO_LISTEN_AFTER_REPLY = true;
const INBOUND_MAX_TURNS = 6;
const INBOUND_COOLDOWN_MS = 350;
const LINGER_MS = 2500;
const ERROR_RESET_MS = 2000;

/* `epoch` bumps on every cancel or replacement: an await that started under an
   older epoch returns instead of writing stale transcript/reply state. */
const session = { doseId: null, busy: false, epoch: 0 };

let recognizer = null;
let retryTimer = null;
let lingerTimer = null;
let cooldownTimer = null;
let turnCount = 0;
let inboundTurns = 0;

const MIC_MESSAGES = {
  unsupported: 'This browser cannot listen. Type your reply instead.',
  'not-allowed': 'Microphone access is blocked. Type your reply instead.',
  'service-not-allowed': 'Microphone access is blocked. Type your reply instead.',
  'no-speech': 'I did not hear anything. Type your reply instead.',
  network: 'Speech recognition needs a connection. Type your reply instead.'
};

function clearRetry() {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function clearLinger() {
  if (lingerTimer !== null) {
    window.clearTimeout(lingerTimer);
    lingerTimer = null;
  }
}

function clearCooldown() {
  if (cooldownTimer !== null) {
    window.clearTimeout(cooldownTimer);
    cooldownTimer = null;
  }
}

function stopRecognizer() {
  const current = recognizer;
  recognizer = null;
  if (current) current.cancel();
}

/**
 * Phase 7.3.1 — the meta line the running screen shows under the transcript:
 * the recogniser's score for this turn plus the intent the server classified.
 * The score is clamped to 0…1 so a missing value can never break the badge.
 */
function turnMeta(sttConfidence, intent) {
  const value = Number(sttConfidence);
  return {
    sttConfidence: Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0,
    intent: intent || 'UNKNOWN'
  };
}

/** Show one reply with word-by-word highlighting, then run `onDone`. */
function say(reply, onDone) {
  const text = (reply && reply.text) || '';
  const lang = (reply && reply.lang) || getState().lang;

  setState({ replyText: text, spokenWordIndex: -1 });

  if (!text) {
    setState({ spokenWordIndex: null });
    onDone();
    return;
  }

  setState({ callState: 'speaking' });

  if (!isTtsSupported()) {
    setState({ spokenWordIndex: null });
    onDone();
    return;
  }

  speak(text, {
    lang,
    onWord: (index) => setState({ spokenWordIndex: index }),
    onEnd: () => {
      setState({ spokenWordIndex: null });
      onDone();
    }
  });
}

function openFallback(reason) {
  const message = MIC_MESSAGES[reason] || MIC_MESSAGES.unsupported;
  showToast(message, 'error');
  session.busy = Boolean(session.doseId);
  setState({
    textFallbackOpen: true,
    callState: session.doseId ? 'thinking' : 'idle'
  });
}

function handleListenError(code) {
  console.error('[callFlow] speech recognition error', code);
  clearLinger();
  openFallback(code);
}

function failCall(message) {
  showToast(message, 'error');
  cancelSpeech();
  stopRecognizer();
  clearLinger();
  session.busy = false;
  session.doseId = null;
  setState({ callState: 'error', textFallbackOpen: true });

  window.setTimeout(() => {
    if (getState().callState === 'error') setState({ callState: 'idle' });
  }, ERROR_RESET_MS);
}

function resetToIdle() {
  clearLinger();
  clearCooldown();
  stopRecognizer();
  session.doseId = null;
  session.busy = false;
  turnCount = 0;
  inboundTurns = 0;
  setState({
    callState: 'idle',
    transcript: '',
    replyText: '',
    spokenWordIndex: null,
    currentDoseId: null,
    attempt: 0,
    lastMeta: null,
    textFallbackOpen: false
  });
}

function scheduleRetry(seconds) {
  clearRetry();
  const value = Number(seconds);
  const wait = Number.isFinite(value) && value > 0 ? value : 15;

  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    startReminderCall();
  }, wait * 1000);

  showToast(`Okay — I will call again in ${wait} seconds.`);
}

function finishCall(result) {
  clearLinger();
  if (result && result.state === 'RETRY_SCHEDULED' && result.retryInSec) {
    scheduleRetry(result.retryInSec);
  }
  lingerTimer = window.setTimeout(() => {
    lingerTimer = null;
    resetToIdle();
  }, LINGER_MS);
}

function applyTurn(result, sttConfidence) {
  setState({ attempt: result.attempt, lastMeta: turnMeta(sttConfidence, result.intent) });
  say(result.reply, () => {
    if (result.end || turnCount >= MAX_TURNS) finishCall(result);
    else beginListening('turn');
  });
}

async function sendTurn(text, sttConfidence, silence) {
  const doseId = session.doseId;
  if (!doseId) return;

  setState({ callState: 'thinking', transcript: text || getState().transcript });
  turnCount += 1;
  const epoch = session.epoch;

  try {
    const result = await api.callTurn({
      doseId,
      text,
      sttConfidence,
      lang: getState().lang,
      silence
    });
    if (epoch !== session.epoch) return; // cancelled or replaced mid-turn
    applyTurn(result, sttConfidence);
  } catch (err) {
    if (epoch !== session.epoch) return;
    console.error('[callFlow] turn failed', err);
    failCall('The reminder service could not be reached.');
  }
}

async function sendInbound(text, sttConfidence) {
  setState({ callState: 'thinking', transcript: text });
  inboundTurns += 1;
  const epoch = session.epoch;

  try {
    const result = await api.callInbound({ text, sttConfidence, lang: getState().lang });
    if (epoch !== session.epoch) return; // cancelled or replaced mid-check-in
    setState({ lastMeta: turnMeta(sttConfidence, result.intent) });
    say(result.reply, () => {
      if (epoch !== session.epoch) return;
      const terminal = result.state === 'EMERGENCY' || result.state === 'STOPPED';
      if (AUTO_LISTEN_AFTER_REPLY && !terminal && inboundTurns < INBOUND_MAX_TURNS && isSttSupported()) {
        clearCooldown();
        cooldownTimer = window.setTimeout(() => {
          cooldownTimer = null;
          if (epoch !== session.epoch) return;
          beginListening('inbound');
        }, INBOUND_COOLDOWN_MS);
        return;
      }
      finishCall(result);
    });
  } catch (err) {
    if (epoch !== session.epoch) return;
    console.error('[callFlow] check-in failed', err);
    failCall('The reminder service could not be reached.');
  }
}

/**
 * @param {'turn'|'inbound'} target
 */
function beginListening(target) {
  if (target === 'turn' && !session.doseId) return;

  if (!isSttSupported()) {
    openFallback('unsupported');
    return;
  }

  stopRecognizer();
  setState({ callState: 'listening', transcript: '' });

  recognizer = listenOnce({
    lang: getState().lang,
    onStart: () => setState({ callState: 'listening' }),
    onInterim: (text) => setState({ transcript: text }),
    onFinal: (result) => {
      recognizer = null;
      if (target === 'inbound') sendInbound(result.text, result.confidence);
      else sendTurn(result.text, result.confidence, false);
    },
    onSilence: () => {
      recognizer = null;
      if (target === 'inbound') {
        showToast('I did not hear anything. Tap the mic or type a reply.');
        stop();
      } else {
        sendTurn('', 1, true);
      }
    },
    onError: (code) => {
      recognizer = null;
      handleListenError(code);
    }
  });
}

/** F1 — wave button: the reminder call. */
export async function startReminderCall() {
  if (session.busy) return;

  stopDemoScript(); // a running demo script must not overwrite the live call
  session.epoch += 1;
  const epoch = session.epoch;
  clearRetry();
  clearLinger();
  stopRecognizer();
  cancelSpeech();
  turnCount = 0;

  if (!isSttSupported()) {
    openFallback('unsupported');
    return;
  }

  session.busy = true;
  setState({
    callState: 'thinking',
    transcript: '',
    replyText: '',
    spokenWordIndex: null,
    currentDoseId: null,
    attempt: 0,
    lastMeta: null
  });

  try {
    const started = await api.callStart({ medicineId: null, lang: getState().lang });
    if (epoch !== session.epoch) return; // demo started or call cancelled meanwhile
    session.doseId = started.doseId;
    setState({ currentDoseId: started.doseId, attempt: started.attempt });
    say(started.greeting, () => beginListening('turn'));
  } catch (err) {
    console.error('[callFlow] start failed', err);
    failCall('Could not start the reminder call.');
  }
}

/** F2 — mic button while idle: Voice Check-in. */
export async function startCheckIn() {
  if (session.busy) return;

  stopDemoScript(); // a running demo script must not overwrite the live check-in
  session.epoch += 1;
  clearRetry();
  clearLinger();
  clearCooldown();
  cancelSpeech();

  if (!isSttSupported()) {
    openFallback('unsupported');
    return;
  }

  session.busy = true;
  session.doseId = null;
  inboundTurns = 0;
  setState({
    callState: 'listening',
    transcript: '',
    replyText: '',
    spokenWordIndex: null,
    lastMeta: null
  });

  beginListening('inbound');
}

/** F11 — typed reply: reminder turn when in a call, else Voice Check-in. */
export async function sendText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    showToast('Type a reply first.', 'error');
    return;
  }

  if (session.doseId) {
    await sendTurn(text, 1, false);
    return;
  }

  stopDemoScript();
  clearRetry();
  clearLinger();
  clearCooldown();
  stopRecognizer();
  cancelSpeech();
  session.epoch += 1;
  session.busy = true;
  session.doseId = null;
  inboundTurns = 0;
  setState({
    callState: 'thinking',
    transcript: text,
    replyText: '',
    spokenWordIndex: null,
    lastMeta: null
  });

  await sendInbound(text, 1);
}

/** Mic tapped again while listening: finish with what was heard. */
export function stopListening() {
  const current = recognizer;
  recognizer = null;
  if (current) current.stop();
}

/** Space / mic while a call is running but not listening. */
export function toggleMic() {
  const state = getState();

  if (recognizer) {
    stopListening();
    return;
  }
  if (session.doseId) {
    cancelSpeech();
    beginListening('turn');
    return;
  }
  if (session.busy && !session.doseId && state.callState === 'speaking') {
    cancelSpeech();
    clearCooldown();
    beginListening('inbound');
    return;
  }
  startCheckIn();
}

/** X / Esc / navigation: everything stops now. */
export function stop() {
  cancelSpeech();
  stopRecognizer();
  clearRetry();
  clearLinger();
  clearCooldown();
  session.epoch += 1;
  session.doseId = null;
  session.busy = false;
  turnCount = 0;
  inboundTurns = 0;

  setState({
    callState: 'idle',
    transcript: '',
    replyText: '',
    spokenWordIndex: null,
    currentDoseId: null,
    attempt: 0,
    lastMeta: null,
    textFallbackOpen: false
  });
}

export function isBusy() {
  return session.busy;
}

export function isListening() {
  return Boolean(recognizer);
}
