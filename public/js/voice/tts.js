/*
 * tts.js — speechSynthesis wrapper.
 *
 * Picks the best voice for hi-IN / kn-IN / en-IN, falls back to Hindi then
 * English when a language has no installed voice (Kannada commonly does not on
 * desktop Chrome) and says so once, and reports word boundaries so the reply
 * card can highlight words as they are spoken.
 */

import { showToast } from '../state.js';

const synth = window.speechSynthesis;
const Utterance = window.SpeechSynthesisUtterance;

// 0.9 is the pace elders in the field tests understood best (Phase 7.4) —
// deliberately below a browser's 1.0 default.
const DEFAULT_RATE = 0.9;
const FALLBACK_CHAIN = ['hi-IN', 'en-IN'];
// Installed voices often ship both genders for one language; the reminder voice
// is meant to sound like a warm female caregiver, so prefer those names.
const FEMALE_VOICE_RE = /female|heera|kalpana|swara|sapna|neerja|veena|lekha|priya|aditi|samantha|zira|google.*hindi/i;

let voices = [];
let activeToken = 0;
let currentUtterance = null;
let noticeShown = false;

export function isTtsSupported() {
  return Boolean(synth && Utterance);
}

function refreshVoices() {
  voices = synth ? synth.getVoices() : [];
}

if (isTtsSupported()) {
  refreshVoices();
  // Chrome populates the voice list asynchronously after first paint.
  synth.onvoiceschanged = refreshVoices;
}

function normaliseTag(lang) {
  return String(lang || '').replace('_', '-').toLowerCase();
}

function findVoice(lang) {
  const tag = normaliseTag(lang);
  const matches = voices.filter((voice) => normaliseTag(voice.lang) === tag);
  if (!matches.length) return null;
  // A female name wins, otherwise the first installed voice for that language.
  return matches.find((voice) => FEMALE_VOICE_RE.test(voice.name)) || matches[0];
}

/**
 * @returns {{ voice: SpeechSynthesisVoice|null, usedLang: string, fellBack: boolean }}
 */
function pickVoice(lang) {
  if (!voices.length) refreshVoices();

  const exact = findVoice(lang);
  if (exact) return { voice: exact, usedLang: lang, fellBack: false };

  for (const candidate of FALLBACK_CHAIN) {
    const fallback = findVoice(candidate);
    if (fallback) return { voice: fallback, usedLang: candidate, fellBack: true };
  }

  return { voice: null, usedLang: lang, fellBack: false };
}

function wordOffsets(text) {
  const offsets = [];
  const pattern = /\S+/g;
  let match = pattern.exec(text);
  while (match) {
    offsets.push({ start: match.index });
    match = pattern.exec(text);
  }
  return offsets;
}

function wordIndexAt(offsets, charIndex) {
  let index = 0;
  for (let i = 0; i < offsets.length; i += 1) {
    if (offsets[i].start <= charIndex) index = i;
    else break;
  }
  return index;
}

/**
 * Speak `text`, optionally reporting each word as it starts.
 * @param {string} text
 * @param {{ lang?: string, onWord?: (index: number) => void, onEnd?: () => void, rate?: number }} options
 */
export function speak(text, options = {}) {
  const { lang = 'hi-IN', onWord, onEnd, rate = DEFAULT_RATE } = options;
  const clean = String(text || '').trim();

  if (!isTtsSupported() || !clean) {
    onEnd?.();
    return;
  }

  cancel();
  const token = activeToken;

  const { voice, usedLang, fellBack } = pickVoice(lang);
  if (fellBack) noticeOnce();

  const utterance = new Utterance(clean);
  utterance.lang = fellBack ? usedLang : lang;
  utterance.rate = rate;
  utterance.pitch = 1;
  if (voice) utterance.voice = voice;

  const offsets = wordOffsets(clean);

  utterance.onboundary = (event) => {
    if (token !== activeToken) return;
    if (event.name && event.name !== 'word') return;
    onWord?.(wordIndexAt(offsets, event.charIndex));
  };

  utterance.onend = () => {
    if (token !== activeToken) return;
    currentUtterance = null;
    onEnd?.();
  };

  utterance.onerror = (event) => {
    if (token !== activeToken) return;
    currentUtterance = null;
    const code = event && event.error;
    if (code === 'interrupted' || code === 'canceled') return;
    console.error('[tts] speech failed', code);
    onEnd?.();
  };

  currentUtterance = utterance;
  synth.speak(utterance);
}

function noticeOnce() {
  if (noticeShown) return;
  noticeShown = true;
  showToast('That language voice is not installed — using the closest available voice.');
}

/** Stop instantly (X button, navigation, a new reply). */
export function cancel() {
  activeToken += 1;
  currentUtterance = null;
  if (!isTtsSupported()) return;
  try {
    synth.cancel();
  } catch (err) {
    console.error('[tts] cancel failed', err);
  }
}

export function isSpeaking() {
  if (!isTtsSupported()) return false;
  return Boolean(currentUtterance) && synth.speaking;
}
