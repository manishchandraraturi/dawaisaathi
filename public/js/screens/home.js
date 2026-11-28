/*
 * home.js — Voice Home (#/): idle state (DESIGN.md §7.1) and the running
 * conversation state (§7.2).
 *
 * The screen shell is rebuilt only when its structure changes (language, idle
 * vs. call, fallback open/closed); transcript, reply words, orb and mic are
 * updated in place so the orb animation and the typed text never reset mid-turn.
 */

import { icon } from '../ui/icons.js';
import { createOrb } from '../ui/orb.js';
import { createAtmosphere } from '../ui/dust.js';
import { createMicSparks } from '../ui/micSparks.js';
import { api } from '../api.js';
import { getState, setState, showToast, subscribe } from '../state.js';
import * as callFlow from '../voice/callFlow.js';
import { DEMO_SCRIPTS, runDemoScript, stopDemoScript } from '../voice/demoScripts.js';
import { isSttSupported } from '../voice/stt.js';

const LANGUAGE_LABELS = { 'hi-IN': 'हिन्दी', 'kn-IN': 'ಕನ್ನಡ', 'en-IN': 'English' };

/* Localised screen copy (§7.1, §7.2). */
const COPY = {
  'hi-IN': {
    title: 'आज मैं कैसे मदद करूँ?',
    prompt: 'कुछ बोलिए',
    demoHint: 'माइक नहीं है? डेमो स्क्रिप्ट चलाएँ',
    noMicBanner: 'ब्राउज़र माइक नहीं है · डेमो स्क्रिप्ट चलाएँ',
    listening: 'दवाई साथी सुन रही है',
    thinking: 'दवाई साथी सोच रही है',
    speaking: 'दवाई साथी बोल रही है'
  },
  'kn-IN': {
    title: 'ಇಂದು ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    prompt: 'ಏನಾದರೂ ಹೇಳಿ',
    demoHint: 'ಮೈಕ್ ಇಲ್ಲವೇ? ಡೆಮೋ ಸ್ಕ್ರಿಪ್ಟ್ ಪ್ರಯತ್ನಿಸಿ',
    noMicBanner: 'ಬ್ರೌಸರ್ ಮೈಕ್ ಇಲ್ಲ · ಡೆಮೋ ಸ್ಕ್ರಿಪ್ಟ್ ಪ್ರಯತ್ನಿಸಿ',
    listening: 'ದವಾಯಿ ಸಾಥಿ ಕೇಳುತ್ತಿದೆ',
    thinking: 'ದವಾಯಿ ಸಾಥಿ ಯೋಚಿಸುತ್ತಿದೆ',
    speaking: 'ದವಾಯಿ ಸಾಥಿ ಮಾತನಾಡುತ್ತಿದೆ'
  },
  'en-IN': {
    title: 'How can I help you today?',
    prompt: 'Say Something',
    demoHint: 'No mic? Try Demo scripts',
    noMicBanner: 'No browser mic · Try Demo scripts',
    listening: 'DawaiSaathi is Listening',
    thinking: 'DawaiSaathi is Thinking',
    speaking: 'DawaiSaathi is Speaking'
  }
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function roundButton(iconName, label, { large = false, iconSize = 22 } = {}) {
  const button = el('button', large ? 'round-btn round-btn--lg' : 'round-btn');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.append(icon(iconName, iconSize));
  return button;
}

/**
 * G1: the soft haze behind the sphere lives inside the orb's wrapper. It is
 * added here because orb.js is out of scope for this pass and the wrapper is
 * the only element that can hold it at the right depth.
 */
function withAura(orb) {
  orb.el.prepend(el('div', 'orb-aura'));
  return orb;
}

/**
 * Small glass menu anchored to a positioned element. Items close the menu and
 * run their action; an outside pointerdown closes it too. An item carrying a
 * `picker` list swaps the same menu for that list (the compact Demo-scripts
 * chooser) and offers a way back, so no second surface is needed.
 */
function attachMenu(anchor, items) {
  const menu = el('div', 'menu');
  menu.setAttribute('role', 'menu');
  menu.hidden = true;

  const close = () => {
    menu.hidden = true;
    document.removeEventListener('pointerdown', onOutside);
  };

  function onOutside(event) {
    if (!menu.contains(event.target) && !anchor.contains(event.target)) close();
  }

  function fill(entries, parent) {
    menu.replaceChildren();

    if (parent) {
      const back = el('button', 'menu__item', '‹ Back');
      back.type = 'button';
      back.setAttribute('role', 'menuitem');
      back.addEventListener('click', () => fill(parent));
      menu.append(back);
    }

    for (const item of entries) {
      const entry = el('button', 'menu__item', item.label);
      entry.type = 'button';
      entry.setAttribute('role', 'menuitem');
      if (item.checked) entry.setAttribute('aria-checked', 'true');
      entry.addEventListener('click', () => {
        if (item.picker) {
          fill(item.picker, entries);
          return;
        }
        close();
        item.onSelect();
      });
      menu.append(entry);
    }
  }

  fill(items);
  anchor.append(menu);

  return {
    toggle() {
      if (menu.hidden) {
        fill(items); // reopen on the first level
        menu.hidden = false;
        document.addEventListener('pointerdown', onOutside);
      } else {
        close();
      }
      return !menu.hidden;
    },
    close
  };
}

export function mount(outlet) {
  let shellKey = null;
  let refs = null;
  let wordSpans = [];
  let fallbackValue = '';
  let lastMode = null;
  let relayoutTimer = 0;

  /* G2: the sparkle field is laid out around the orb, and the orb's box goes
     from the idle size to the running one. Re-read it now, then once more after
     the new shell has had a frame to settle. */
  function relayoutDust() {
    refs?.atmosphere?.relayout();
    window.clearTimeout(relayoutTimer);
    relayoutTimer = window.setTimeout(() => refs?.atmosphere?.relayout(), 350);
  }

  async function selectLanguage(code) {
    const previous = getState().lang;
    if (previous === code) return;

    setState({ lang: code });
    document.documentElement.lang = code;
    try {
      await api.updateProfile({ profile: { elder: { language: code } } });
    } catch (err) {
      console.error('[home] language save failed', err);
      setState({ lang: previous });
      document.documentElement.lang = previous;
      showToast('Could not save the language.', 'error');
    }
  }

  async function resetDemo() {
    try {
      await api.resetDemo();
      const data = await api.getProfile();
      setState({
        profile: data.profile,
        medicines: data.medicines,
        settings: data.settings,
        lang: data.profile.elder.language,
        transcript: '',
        replyText: '',
        spokenWordIndex: null,
        callState: 'idle',
        currentDoseId: null,
        attempt: 0
      });
      showToast('Demo data reset.');
    } catch (err) {
      console.error('[home] reset failed', err);
      showToast('Could not reset demo data.', 'error');
    }
  }

  function toggleFallback() {
    const open = !getState().textFallbackOpen;
    setState({ textFallbackOpen: open });
  }

  function submitFallback(value) {
    const text = String(value || '').trim();
    if (!text) {
      showToast('Type a reply first.', 'error');
      return;
    }
    fallbackValue = '';
    setState({ textFallbackOpen: false });
    callFlow.sendText(text).catch((err) => {
      console.error('[home] text reply failed', err);
    });
  }

  function onMicTap() {
    const state = getState();
    if (state.callState === 'idle') {
      callFlow.startCheckIn().catch((err) => console.error('[home] check-in failed', err));
      return;
    }
    if (state.callState === 'listening') callFlow.stopListening();
    else callFlow.toggleMic();
  }

  function buildTextFallback(open) {
    const form = el('form', 'text-fallback');
    form.hidden = !open;

    const input = el('input', 'field__input');
    input.type = 'text';
    input.value = fallbackValue;
    input.placeholder = 'Type what you said…';
    input.setAttribute('aria-label', 'Type your reply');
    input.addEventListener('input', () => {
      fallbackValue = input.value;
    });

    const send = el('button', 'btn-primary', 'Send');
    send.type = 'submit';

    form.append(input, send);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitFallback(input.value);
      input.value = '';
    });

    return { form, input };
  }

  function buildControls(state) {
    const controls = el('div', 'controls-row');

    const chatButton = roundButton('message-circle', 'Open text fallback', { large: true });
    chatButton.setAttribute('aria-pressed', String(state.textFallbackOpen));
    chatButton.addEventListener('click', toggleFallback);

    const micWrap = el('div', 'mic-wrap');
    const halo = el('span', 'mic-halo');
    const sparks = el('canvas', 'mic-sparks');
    sparks.setAttribute('aria-hidden', 'true');
    const mic = el('button', 'mic');
    mic.type = 'button';
    mic.addEventListener('click', onMicTap);
    micWrap.append(halo, sparks, mic);
    // G3: the drifting pinpoints live on their own canvas, never as CSS dots.
    const micSparks = createMicSparks(sparks);

    const cancel = roundButton('x', 'Cancel', { large: true });
    cancel.addEventListener('click', () => callFlow.stop());

    controls.append(chatButton, micWrap, cancel);
    return { controls, chatButton, micWrap, mic, micSparks };
  }

  function buildTopbarLanguage(state) {
    const languageHost = el('div', 'topbar__center home__lang');
    const languagePill = el('button', 'pill');
    languagePill.type = 'button';
    languagePill.setAttribute('aria-haspopup', 'menu');
    languagePill.setAttribute('aria-expanded', 'false');

    const caret = el('span', 'pill__caret');
    caret.append(icon('chevron-left', 16));

    // One pill, like "Aura 1.2 [BETA] ⌄" in the reference (§7.1):
    // label + Demo chip + caret inside a single surface.
    languagePill.append(
      el('span', 'type-pill-label', LANGUAGE_LABELS[state.lang] || 'English'),
      el('span', 'chip-demo', 'Demo'),
      caret
    );
    languageHost.append(languagePill);

    const languageMenu = attachMenu(languageHost, [
      { label: 'हिन्दी', checked: state.lang === 'hi-IN', onSelect: () => selectLanguage('hi-IN') },
      { label: 'ಕನ್ನಡ', checked: state.lang === 'kn-IN', onSelect: () => selectLanguage('kn-IN') },
      { label: 'English', checked: state.lang === 'en-IN', onSelect: () => selectLanguage('en-IN') }
    ]);

    languagePill.addEventListener('click', () => {
      languagePill.setAttribute('aria-expanded', String(languageMenu.toggle()));
    });

    return languageHost;
  }

  function buildIdle(state) {
    const copy = COPY[state.lang] || COPY['en-IN'];
    const root = el('div', 'home');
    // Atmosphere layers (corner ray + star-dust) paint under all content.
    const atmosphere = createAtmosphere('full');
    const top = el('div', 'topbar');

    const historyButton = roundButton('history', 'Open dose history');
    historyButton.addEventListener('click', () => {
      window.location.hash = '#/history';
    });

    const languageHost = buildTopbarLanguage(state);

    // Split pill: start reminder call + family setup (§7.1)
    const splitPill = el('div', 'pill pill--split');
    const callButton = el('button', 'pill__action');
    callButton.type = 'button';
    callButton.setAttribute('aria-label', 'Start reminder call');
    callButton.append(icon('audio-lines', 18));
    callButton.addEventListener('click', () => {
      callFlow.startReminderCall().catch((err) => console.error('[home] call failed', err));
    });

    const editButton = el('button', 'round-btn round-btn--bare');
    editButton.type = 'button';
    editButton.setAttribute('aria-label', 'Open family setup');
    editButton.append(icon('square-pen', 18));
    editButton.addEventListener('click', () => {
      window.location.hash = '#/setup';
    });
    splitPill.append(callButton, editButton);

    top.append(historyButton, languageHost, splitPill);

    const body = el('div', 'home__body');
    const orb = withAura(createOrb({ size: 140 }));
    const sttOk = isSttSupported();
    const hintWrap = el('div', 'home__hint-wrap');
    const hintBtn = el('button', sttOk ? 'home__hint' : 'pill home__banner', sttOk ? copy.demoHint : copy.noMicBanner);
    hintBtn.type = 'button';
    if (!sttOk) hintBtn.setAttribute('role', 'status');
    hintBtn.setAttribute('aria-haspopup', 'menu');
    hintBtn.setAttribute('aria-expanded', 'false');
    hintWrap.append(hintBtn);
    const demoMenu = attachMenu(
      hintWrap,
      DEMO_SCRIPTS.map((script) => ({
        label: script.label,
        onSelect: () => runDemoScript(script.id)
      }))
    );
    hintBtn.addEventListener('click', () => {
      hintBtn.setAttribute('aria-expanded', String(demoMenu.toggle()));
    });
    body.append(orb.el, el('h1', 'type-hero home__title', copy.title), el('p', 'home__prompt', copy.prompt), hintWrap);

    const fallback = buildTextFallback(state.textFallbackOpen);
    const controls = buildControls(state);

    root.append(atmosphere.el, top, body, fallback.form, controls.controls);

    return {
      root,
      atmosphere,
      orb: null,
      statusLabel: null,
      transcript: null,
      meta: null,
      replyText: null,
      fallbackForm: fallback.form,
      fallbackInput: fallback.input,
      ...controls
    };
  }

  function buildCall(state) {
    const copy = COPY[state.lang] || COPY['en-IN'];
    const root = el('div', 'call');
    const atmosphere = createAtmosphere('full');
    const top = el('div', 'topbar');

    const statusPill = el('div', 'pill pill--label topbar__center');
    const statusLabel = el('span', 'type-pill-label', copy[state.callState] || copy.thinking);
    statusPill.append(statusLabel);
    top.append(statusPill);

    const menuAnchor = el('div', 'call__menu-anchor');
    const moreButton = roundButton('more-horizontal', 'More options');
    menuAnchor.append(moreButton);
    const menu = attachMenu(menuAnchor, [
      { label: 'History', onSelect: () => { window.location.hash = '#/history'; } },
      { label: 'Setup', onSelect: () => { window.location.hash = '#/setup'; } },
      // 7.3.2: the four scripted flows, launched without a microphone.
      {
        label: 'Demo scripts',
        picker: DEMO_SCRIPTS.map((script) => ({
          label: script.label,
          onSelect: () => runDemoScript(script.id)
        }))
      },
      { label: 'Reset demo', onSelect: resetDemo }
    ]);
    moreButton.setAttribute('aria-haspopup', 'menu');
    moreButton.setAttribute('aria-expanded', 'false');
    moreButton.addEventListener('click', () => {
      moreButton.setAttribute('aria-expanded', String(menu.toggle()));
    });
    top.append(menuAnchor);

    root.append(top);

    const orbHost = el('div', 'call__orb');
    const orb = withAura(createOrb({ size: 104 }));
    orb.setState(state.callState);
    orbHost.append(orb.el);

    const content = el('div', 'call__content');
    const transcript = el('p', 'call__transcript', state.transcript || '');
    // Phase 7.3.1 — one compact line under the transcript: what was heard,
    // how sure the recogniser was, and the intent the server classified.
    const meta = el('p', 'call__meta');
    meta.hidden = true;
    const card = el('div', 'glass-card reply-card');
    card.setAttribute('aria-live', 'polite');

    const head = el('div', 'reply-card__head');
    // 14px logo: the same sphere at res 32 / 10 fps, not a CSS gradient.
    const miniOrb = createOrb({ size: 14 });
    head.append(miniOrb.el, el('span', 'reply-card__name', 'DawaiSaathi'));

    const replyText = el('p', 'reply-card__text');
    card.append(head, replyText);

    content.append(el('p', 'call__label', 'You'), transcript, meta, card);

    const fallback = buildTextFallback(state.textFallbackOpen);
    const controls = buildControls(state);

    root.append(atmosphere.el, orbHost, content, fallback.form, controls.controls);

    return {
      root,
      atmosphere,
      orb,
      statusLabel,
      transcript,
      meta,
      replyText,
      replyCard: card,
      fallbackForm: fallback.form,
      fallbackInput: fallback.input,
      ...controls
    };
  }

  const MIC_LABELS = {
    idle: 'Start listening',
    listening: 'Stop listening',
    thinking: 'Listening is paused',
    speaking: 'Talk over the reply'
  };

  function syncMic(state) {
    const { micWrap, mic } = refs;
    if (!micWrap || !mic) return;

    micWrap.classList.toggle('mic-wrap--listening', state.callState === 'listening');
    micWrap.classList.toggle('mic-wrap--speaking', state.callState === 'speaking');
    // The sparks take the same state names the orb does.
    refs.micSparks?.setState(state.callState);

    const usePause = state.callState === 'listening' || state.callState === 'speaking';
    const iconName = state.callState === 'listening' ? 'pause' : 'mic';
    if (mic.dataset.icon !== iconName) {
      mic.dataset.icon = iconName;
      mic.replaceChildren(icon(iconName, 30));
    }
    mic.setAttribute('aria-label', MIC_LABELS[state.callState] || MIC_LABELS.idle);
    mic.setAttribute('aria-pressed', String(usePause));
    if (!isSttSupported()) mic.setAttribute('aria-disabled', 'true');
  }

  function syncReply(state) {
    const container = refs.replyText;
    if (!container) return;

    const text = String(state.replyText || '');
    if (container.dataset.text !== text) {
      container.dataset.text = text;
      container.replaceChildren();
      const words = text.split(/\s+/).filter(Boolean);
      wordSpans = words.map((word) => el('span', 'reply-card__word', `${word} `));
      container.append(...wordSpans);
    }

    const spoken = state.spokenWordIndex;
    const allSpoken = spoken === null || spoken === undefined;
    wordSpans.forEach((span, index) => {
      span.classList.toggle('reply-card__word--spoken', allSpoken || index <= spoken);
    });

    refs.replyCard?.classList.toggle('reply-card--speaking', state.callState === 'speaking');
  }

  /* Bands from RULES.md §9: 80%+ is confident, 60–79% asks to repeat softly,
     below 60% is the guard's "did not hear you" zone. */
  const META_BANDS = [
    { min: 0.8, modifier: 'success' },
    { min: 0.6, modifier: 'warning' },
    { min: 0, modifier: 'error' }
  ];

  function syncMeta(state) {
    const node = refs.meta;
    if (!node) return;

    const meta = state.lastMeta;
    if (!meta) {
      node.hidden = true;
      return;
    }

    const score = Number(meta.sttConfidence);
    const percent = Math.round((Number.isFinite(score) ? score : 0) * 100);
    const text = `Heard · Speech ${percent}% · Intent ${meta.intent || 'UNKNOWN'}`;
    if (node.textContent !== text) node.textContent = text;

    const band = META_BANDS.find((entry) => score >= entry.min) || META_BANDS[META_BANDS.length - 1];
    node.className = `call__meta call__meta--${band.modifier}`;
    node.hidden = false;
  }

  function syncCall(state) {
    if (refs.statusLabel) {
      const copy = COPY[state.lang] || COPY['en-IN'];
      const label = copy[state.callState] || copy.thinking;
      if (refs.statusLabel.textContent !== label) refs.statusLabel.textContent = label;
    }
    if (refs.transcript) {
      const text = state.transcript || '';
      if (refs.transcript.textContent !== text) refs.transcript.textContent = text;
    }
    if (refs.orb) refs.orb.setState(state.callState);
  }

  function apply(state) {
    syncMic(state);
    syncCall(state);
    syncMeta(state);
    syncReply(state);

    if (refs.chatButton) refs.chatButton.setAttribute('aria-pressed', String(state.textFallbackOpen));
    if (refs.fallbackForm) refs.fallbackForm.hidden = !state.textFallbackOpen;
  }

  function render() {
    const state = getState();
    const mode = state.callState === 'idle' ? 'idle' : 'call';
    const key = JSON.stringify([state.lang, mode, state.textFallbackOpen]);

    if (key !== shellKey) {
      const previouslyOpen = Boolean(refs && !refs.fallbackForm.hidden);
      shellKey = key;
      // The old canvas is about to be detached; its frame loop must stop with it.
      refs?.micSparks?.destroy();
      refs = mode === 'idle' ? buildIdle(state) : buildCall(state);
      wordSpans = [];
      outlet.replaceChildren(refs.root);
      if (state.textFallbackOpen && !previouslyOpen) {
        // Opening the fallback is an explicit tap: put the caret in the field.
        window.requestAnimationFrame(() => refs.fallbackInput?.focus());
      }
    }

    if (mode !== lastMode) {
      lastMode = mode;
      relayoutDust();
    }

    apply(state);
  }

  function onKeydown(event) {
    if (event.defaultPrevented) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      callFlow.stop();
      return;
    }

    if (event.code !== 'Space') return;

    const target = event.target;
    const typing =
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (typing) return;

    event.preventDefault();
    if (getState().callState === 'idle') {
      callFlow.startCheckIn().catch((err) => console.error('[home] check-in failed', err));
    } else {
      callFlow.toggleMic();
    }
  }

  const unsubscribe = subscribe(render);
  document.documentElement.lang = getState().lang;
  document.addEventListener('keydown', onKeydown);
  render();

  return () => {
    unsubscribe();
    document.removeEventListener('keydown', onKeydown);
    window.clearTimeout(relayoutTimer);
    refs?.micSparks?.destroy();
    refs?.atmosphere?.stop();
    stopDemoScript();
    // Leaving the screen (or the app) must never leave a call running.
    callFlow.stop();
  };
}
