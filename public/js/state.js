/*
 * state.js — the single plain-object store shared by every screen
 * (ARCHITECTURE.md §7). The server stays the source of truth for doses and
 * alerts; the UI only mirrors the last fetch.
 */

const initialState = {
  lang: 'hi-IN',
  profile: null,
  medicines: [],
  settings: null,
  callState: 'idle', // idle | listening | thinking | speaking | error
  currentDoseId: null,
  attempt: 0,
  transcript: '',
  replyText: '',
  // Index of the last word spoken by TTS; null means "all of it is spoken".
  spokenWordIndex: null,
  alerts: [],
  doses: [],
  textFallbackOpen: false,
  health: null
};

let state = { ...initialState };
const listeners = new Set();

export function getState() {
  return state;
}

export function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    try {
      listener(state);
    } catch (err) {
      console.error('[state] subscriber failed', err);
    }
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Toast requests travel as a DOM event so any module can raise one. */
export function showToast(message, type = 'info') {
  window.dispatchEvent(new CustomEvent('dawai:toast', { detail: { message, type } }));
}
