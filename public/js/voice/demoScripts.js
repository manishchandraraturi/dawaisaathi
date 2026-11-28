/*
 * demoScripts.js — the four one-tap demos for judges (TASKS 7.3.2).
 *
 * Every script drives the real API: POST /api/call/start, then one
 * POST /api/call/turn per scripted line, with a pause between the lines. It
 * writes the same state keys callFlow writes, so the transcript, the
 * confidence line and the reply card render exactly as they do on a live call.
 * Nothing is simulated and no endpoint is bypassed.
 */

import { api } from '../api.js';
import { getState, setState, showToast } from '../state.js';
import { stop as stopLiveCall } from './callFlow.js';
import { speak, cancel as cancelSpeech, isTtsSupported } from './tts.js';

const PAUSE_MS = 1200;
const LISTEN_MS = 700;

export const DEMO_SCRIPTS = [
  {
    id: 'normal_yes',
    label: 'Normal yes',
    turns: [
      {
        text: { 'hi-IN': 'haan le li', 'kn-IN': 'ಹೌದು ತಗೊಂಡೆ', 'en-IN': 'yes i took it' },
        sttConfidence: 0.92
      }
    ]
  },
  {
    id: 'noisy_room',
    label: 'Noisy room',
    turns: [
      { text: { 'hi-IN': 'haan', 'kn-IN': 'ಹೌದು', 'en-IN': 'yes' }, sttConfidence: 0.4 },
      {
        text: { 'hi-IN': 'haan le li', 'kn-IN': 'ಹೌದು ತಗೊಂಡೆ', 'en-IN': 'yes i took it' },
        sttConfidence: 0.9
      }
    ]
  },
  {
    id: 'hinglish',
    label: 'Hinglish',
    turns: [
      {
        text: { 'hi-IN': 'haan tablet le li', 'kn-IN': 'ಹೌದು tablet ತಗೊಂಡೆ', 'en-IN': 'yes took the tablet' },
        sttConfidence: 0.9
      }
    ]
  },
  {
    id: 'emergency',
    label: 'Emergency',
    turns: [
      {
        text: { 'hi-IN': 'chakkar aa raha hai', 'kn-IN': 'ತಲೆ ಸುತ್ತು ಬರ್ತಿದೆ', 'en-IN': 'I feel dizzy' },
        sttConfidence: 0.3
      }
    ]
  }
];

/* Bumped by every start/stop: an awaiting run that no longer owns the token
   returns at its next check instead of writing stale state. */
let runToken = 0;
let settleSpeech = null;

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function speakLine(text, lang, token) {
  if (!text || !isTtsSupported()) {
    setState({ spokenWordIndex: null });
    return Promise.resolve();
  }
  setState({ spokenWordIndex: -1 });
  return new Promise((resolve) => {
    settleSpeech = resolve;
    speak(text, {
      lang,
      onWord: (index) => {
        if (token === runToken) setState({ spokenWordIndex: index });
      },
      onEnd: () => {
        if (settleSpeech === resolve) settleSpeech = null;
        if (token === runToken) setState({ spokenWordIndex: null });
        resolve();
      }
    });
  });
}

/** X / Esc / leaving Voice Home: the script stops at its next pause. */
export function stopDemoScript() {
  runToken += 1;
  cancelSpeech();
  if (settleSpeech) {
    const done = settleSpeech;
    settleSpeech = null;
    done();
  }
}

export async function runDemoScript(id) {
  const script = DEMO_SCRIPTS.find((entry) => entry.id === id);
  if (!script) {
    console.error('[demoScripts] unknown script', id);
    return;
  }

  // A judge may tap a script while a live call is still speaking or listening,
  // or while its 15 s retry is pending. Cancel all of that first: `stop()` also
  // bumps callFlow's session epoch, so a turn already in flight cannot land on
  // the script's transcript or reply afterwards.
  stopLiveCall();
  stopDemoScript();
  const token = runToken;

  if (window.location.hash && window.location.hash !== '#/') {
    window.location.hash = '#/';
    await wait(180); // let the router mount Voice Home before the first write
  }
  if (token !== runToken) return;

  showToast(`Scripted demo · ${script.label}`);
  setState({
    callState: 'thinking',
    transcript: '',
    replyText: '',
    spokenWordIndex: null,
    lastMeta: null,
    textFallbackOpen: false
  });

  const lang = getState().lang || 'hi-IN';

  try {
    const started = await api.callStart({ medicineId: null, lang });
    if (token !== runToken) return;
    setState({
      currentDoseId: started.doseId,
      attempt: started.attempt,
      callState: 'speaking',
      replyText: started.greeting.text
    });
    await speakLine(started.greeting.text, started.greeting.lang || lang, token);
    if (token !== runToken) return;

    for (const turn of script.turns) {
      await wait(PAUSE_MS);
      if (token !== runToken) return;

      // Show "listening" with an empty transcript, then the heard words — the
      // same beats a real turn goes through.
      setState({ callState: 'listening', transcript: '' });
      await wait(LISTEN_MS);
      if (token !== runToken) return;

      const utterance = typeof turn.text === 'string' ? turn.text : (turn.text[lang] || turn.text['hi-IN']);
      setState({ callState: 'thinking', transcript: utterance });
      const result = await api.callTurn({
        doseId: started.doseId,
        text: utterance,
        sttConfidence: turn.sttConfidence,
        lang
      });
      if (token !== runToken) return;

      setState({
        attempt: result.attempt,
        lastMeta: { sttConfidence: turn.sttConfidence, intent: result.intent },
        callState: 'speaking',
        replyText: result.reply.text,
        spokenWordIndex: null
      });
      await speakLine(result.reply.text, result.reply.lang || lang, token);
      if (token !== runToken) return;
      if (result.end) break; // the outcome stays on screen to be read
    }
  } catch (err) {
    console.error('[demoScripts] script failed', err);
    if (token !== runToken) return;
    setState({ callState: 'idle' });
    showToast('The demo script could not run.', 'error');
  }
}
