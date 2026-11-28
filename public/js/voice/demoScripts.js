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
import { setState, showToast } from '../state.js';
import { stop as stopLiveCall } from './callFlow.js';

/* The demo always speaks Hindi, so the four scripts give the same result
   regardless of the language the UI happens to be in. */
const DEMO_LANG = 'hi-IN';
const PAUSE_MS = 1200;
const LISTEN_MS = 700;

export const DEMO_SCRIPTS = [
  { id: 'normal_yes', label: 'Normal yes', turns: [{ text: 'haan le li', sttConfidence: 0.92 }] },
  {
    id: 'noisy_room',
    label: 'Noisy room',
    turns: [
      { text: 'haan', sttConfidence: 0.4 },
      { text: 'haan le li', sttConfidence: 0.9 }
    ]
  },
  { id: 'hinglish', label: 'Hinglish', turns: [{ text: 'haan tablet le li', sttConfidence: 0.9 }] },
  { id: 'emergency', label: 'Emergency', turns: [{ text: 'chakkar aa raha hai', sttConfidence: 0.3 }] }
];

/* Bumped by every start/stop: an awaiting run that no longer owns the token
   returns at its next check instead of writing stale state. */
let runToken = 0;

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

/** X / Esc / leaving Voice Home: the script stops at its next pause. */
export function stopDemoScript() {
  runToken += 1;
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

  try {
    const started = await api.callStart({ medicineId: null, lang: DEMO_LANG });
    if (token !== runToken) return;
    setState({
      currentDoseId: started.doseId,
      attempt: started.attempt,
      callState: 'speaking',
      replyText: started.greeting.text
    });

    for (const turn of script.turns) {
      await wait(PAUSE_MS);
      if (token !== runToken) return;

      // Show "listening" with an empty transcript, then the heard words — the
      // same beats a real turn goes through.
      setState({ callState: 'listening', transcript: '' });
      await wait(LISTEN_MS);
      if (token !== runToken) return;

      setState({ callState: 'thinking', transcript: turn.text });
      const result = await api.callTurn({
        doseId: started.doseId,
        text: turn.text,
        sttConfidence: turn.sttConfidence,
        lang: DEMO_LANG
      });
      if (token !== runToken) return;

      setState({
        attempt: result.attempt,
        lastMeta: { sttConfidence: turn.sttConfidence, intent: result.intent },
        callState: 'speaking',
        replyText: result.reply.text,
        spokenWordIndex: null
      });
      if (result.end) break; // the outcome stays on screen to be read
    }
  } catch (err) {
    console.error('[demoScripts] script failed', err);
    if (token !== runToken) return;
    setState({ callState: 'idle' });
    showToast('The demo script could not run.', 'error');
  }
}
