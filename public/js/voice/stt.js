/*
 * stt.js — Web Speech API wrapper (DESIGN/ARCHITECTURE §2).
 *
 * One recognition session at a time (a double tap on the mic must never open
 * two). Interim results stream to the UI, the final result carries the browser
 * confidence, and 6 s without any speech reports `silence` so the server can
 * apply the reprompt guard. Permission errors and unsupported browsers are
 * reported as codes, never thrown, so the caller can fall back to typing.
 */

const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;

export const SILENCE_MS = 6000;

// Browsers that ship recognition sometimes return 0 for confidence; treat that
// as a normal clear result instead of failing the guard.
const DEFAULT_CONFIDENCE = 0.85;

let activeSession = null;

export function isSttSupported() {
  return Boolean(SpeechRecognitionCtor);
}

/**
 * @param {{
 *   lang?: string,
 *   onStart?: () => void,
 *   onInterim?: (text: string) => void,
 *   onFinal?: (result: { text: string, confidence: number }) => void,
 *   onSilence?: () => void,
 *   onError?: (code: string) => void
 * }} options
 * @returns {{ stop: () => void, cancel: () => void } | null}
 */
export function listenOnce(options = {}) {
  const { lang = 'hi-IN', onStart, onInterim, onFinal, onSilence, onError } = options;

  if (!SpeechRecognitionCtor) {
    onError?.('unsupported');
    return null;
  }

  // Double-start guard: hand back the session that is already running.
  if (activeSession) return activeSession;

  const recognition = new SpeechRecognitionCtor();
  recognition.lang = lang;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalText = '';
  let finalConfidence = 0;
  let settled = false;
  let silenceTimer = null;

  function clearSilenceTimer() {
    if (silenceTimer !== null) {
      window.clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  }

  function release() {
    clearSilenceTimer();
    if (activeSession === handle) activeSession = null;
  }

  function settle(kind, payload) {
    if (settled) return;
    settled = true;
    release();

    if (kind === 'final') onFinal?.(payload);
    else if (kind === 'silence') onSilence?.();
    else if (kind === 'error') onError?.(payload);
  }

  function armSilenceTimer() {
    clearSilenceTimer();
    silenceTimer = window.setTimeout(() => {
      silenceTimer = null;
      try {
        recognition.abort();
      } catch (err) {
        console.error('[stt] could not abort after silence', err);
      }
      settle('silence');
    }, SILENCE_MS);
  }

  recognition.onstart = () => {
    armSilenceTimer();
    onStart?.();
  };

  recognition.onresult = (event) => {
    if (settled) return;
    // Any speech restarts the 6 s window.
    armSilenceTimer();

    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const alternative = result[0];
      if (!alternative) continue;

      if (result.isFinal) {
        finalText = `${finalText} ${alternative.transcript}`.trim();
        if (Number.isFinite(alternative.confidence) && alternative.confidence > 0) {
          finalConfidence = alternative.confidence;
        }
      } else {
        interim = `${interim} ${alternative.transcript}`.trim();
      }
    }

    onInterim?.((finalText ? `${finalText} ${interim}` : interim).trim());

    if (finalText) {
      settle('final', { text: finalText, confidence: finalConfidence || DEFAULT_CONFIDENCE });
    }
  };

  recognition.onerror = (event) => {
    if (settled) return;
    const code = event.error || 'unknown';

    if (code === 'no-speech') {
      settle('silence');
      return;
    }
    // Our own abort()/stop() shows up here; the settle() already happened.
    if (code === 'aborted') return;

    settle('error', code);
  };

  recognition.onend = () => {
    if (settled) return;
    if (finalText) {
      settle('final', { text: finalText, confidence: finalConfidence || DEFAULT_CONFIDENCE });
      return;
    }
    settle('silence');
  };

  const handle = {
    /** Finish now with whatever was heard (mic tapped again). */
    stop() {
      if (settled) return;
      if (finalText) {
        settle('final', { text: finalText, confidence: finalConfidence || DEFAULT_CONFIDENCE });
        return;
      }
      try {
        recognition.abort();
      } catch (err) {
        console.error('[stt] abort failed', err);
      }
      settle('silence');
    },

    /** Drop the session without reporting anything (X button, navigation). */
    cancel() {
      if (settled) return;
      settled = true;
      release();
      try {
        recognition.abort();
      } catch (err) {
        console.error('[stt] cancel failed', err);
      }
    }
  };

  activeSession = handle;

  try {
    recognition.start();
  } catch (err) {
    // Chrome throws InvalidStateError if start() is called twice quickly.
    console.error('[stt] start failed', err);
    settle('error', 'start-failed');
  }

  return handle;
}
