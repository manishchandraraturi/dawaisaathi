/*
 * home.js — Voice Home (#/): idle state (DESIGN.md §7.1) and the running
 * conversation state (§7.2). Voice capture and /api/call/* arrive in the next
 * phase, so the mic and wave buttons explain themselves instead of failing.
 */

import { icon } from '../ui/icons.js';
import { createOrb } from '../ui/orb.js';
import { api } from '../api.js';
import { getState, setState, showToast, subscribe } from '../state.js';

const LANGUAGE_LABELS = { 'hi-IN': 'हिन्दी', 'kn-IN': 'ಕನ್ನಡ', 'en-IN': 'English' };

/* Localised screen copy (§7.1, §7.2). */
const COPY = {
  'hi-IN': {
    title: 'आज मैं कैसे मदद करूँ?',
    prompt: 'कुछ बोलिए',
    listening: 'दवाई साथी सुन रही है',
    thinking: 'दवाई साथी सोच रही है',
    speaking: 'दवाई साथी बोल रही है'
  },
  'kn-IN': {
    title: 'ಇಂದು ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    prompt: 'ಏನಾದರೂ ಹೇಳಿ',
    listening: 'ದವಾಯಿ ಸಾಥಿ ಕೇಳುತ್ತಿದೆ',
    thinking: 'ದವಾಯಿ ಸಾಥಿ ಯೋಚಿಸುತ್ತಿದೆ',
    speaking: 'ದವಾಯಿ ಸಾಥಿ ಮಾತನಾಡುತ್ತಿದೆ'
  },
  'en-IN': {
    title: 'How can I help you today?',
    prompt: 'Say Something',
    listening: 'DawaiSaathi is Listening',
    thinking: 'DawaiSaathi is Thinking',
    speaking: 'DawaiSaathi is Speaking'
  }
};

const TEXT_FALLBACK_REPLY = 'Text fallback is working. Spoken replies arrive with the call engine.';
const VOICE_TOAST = 'Voice capture arrives in the next step. Use the chat button to type a reply.';
const CALL_TOAST = 'Voice reminder calls arrive in the next step.';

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
 * Small glass menu anchored to a positioned element. Items close the menu and
 * run their action; an outside pointerdown closes it too.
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

  for (const item of items) {
    const entry = el('button', 'menu__item', item.label);
    entry.type = 'button';
    entry.setAttribute('role', 'menuitem');
    if (item.checked) entry.setAttribute('aria-checked', 'true');
    entry.addEventListener('click', () => {
      close();
      item.onSelect();
    });
    menu.append(entry);
  }

  anchor.append(menu);

  return {
    toggle() {
      if (menu.hidden) {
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
  let fallbackOpen = getState().textFallbackOpen;
  let fallbackValue = '';
  let renderKey = null;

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

  function endConversation() {
    fallbackOpen = false;
    fallbackValue = '';
    setState({
      callState: 'idle',
      transcript: '',
      replyText: '',
      currentDoseId: null,
      attempt: 0,
      textFallbackOpen: false
    });
  }

  function submitFallback(value) {
    const text = value.trim();
    if (!text) {
      showToast('Type a reply first.', 'error');
      return;
    }
    fallbackOpen = false;
    fallbackValue = '';
    setState({
      transcript: text,
      replyText: TEXT_FALLBACK_REPLY,
      callState: 'thinking',
      textFallbackOpen: false
    });
  }

  function buildTextFallback() {
    const form = el('form', 'text-fallback');
    form.hidden = !fallbackOpen;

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
    });

    return form;
  }

  function buildControls(state, { usePause }) {
    const controls = el('div', 'controls-row');

    const chatButton = roundButton('message-circle', 'Open text fallback', { large: true });
    chatButton.setAttribute('aria-pressed', String(fallbackOpen));
    chatButton.addEventListener('click', () => {
      fallbackOpen = !fallbackOpen;
      setState({ textFallbackOpen: fallbackOpen });
    });

    const micWrap = el('div', 'mic-wrap');
    if (state.callState === 'listening') micWrap.classList.add('mic-wrap--listening');
    if (state.callState === 'speaking') micWrap.classList.add('mic-wrap--speaking');

    const halo = el('span', 'mic-halo');

    const mic = el('button', 'mic');
    mic.type = 'button';
    mic.setAttribute('aria-label', 'Start listening');
    mic.append(icon(usePause ? 'pause' : 'mic', 30));
    mic.addEventListener('click', () => showToast(VOICE_TOAST));
    micWrap.append(halo, mic);

    const cancel = roundButton('x', 'Cancel', { large: true });
    cancel.addEventListener('click', endConversation);

    controls.append(chatButton, micWrap, cancel);
    return controls;
  }

  function buildIdle(state) {
    const copy = COPY[state.lang] || COPY['en-IN'];
    const root = el('div', 'home');
    const top = el('div', 'topbar');

    const historyButton = roundButton('history', 'Open dose history');
    historyButton.addEventListener('click', () => {
      window.location.hash = '#/history';
    });

    // Language dropdown + Demo chip (§7.1)
    const languageHost = el('div', 'topbar__center home__lang');
    const languagePill = el('button', 'pill');
    languagePill.type = 'button';
    languagePill.setAttribute('aria-haspopup', 'menu');
    languagePill.setAttribute('aria-expanded', 'false');

    const caret = el('span', 'pill__caret');
    caret.append(icon('chevron-left', 16));

    languagePill.append(el('span', 'type-pill-label', LANGUAGE_LABELS[state.lang] || 'English'), caret);
    const demoChip = el('span', 'chip-demo', 'Demo');
    languageHost.append(languagePill, demoChip);

    const languageMenu = attachMenu(languageHost, [
      { label: 'हिन्दी', checked: state.lang === 'hi-IN', onSelect: () => selectLanguage('hi-IN') },
      { label: 'ಕನ್ನಡ', checked: state.lang === 'kn-IN', onSelect: () => selectLanguage('kn-IN') },
      { label: 'English', checked: state.lang === 'en-IN', onSelect: () => selectLanguage('en-IN') }
    ]);

    languagePill.addEventListener('click', () => {
      languagePill.setAttribute('aria-expanded', String(languageMenu.toggle()));
    });

    // Split pill: start reminder call + family setup (§7.1)
    const splitPill = el('div', 'pill pill--split');
    const callButton = el('button', 'pill__action');
    callButton.type = 'button';
    callButton.setAttribute('aria-label', 'Start reminder call');
    callButton.append(icon('audio-lines', 18));
    callButton.addEventListener('click', () => showToast(CALL_TOAST));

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
    const orb = createOrb({ size: 140 });
    body.append(orb.el, el('h1', 'type-hero home__title', copy.title), el('p', 'home__prompt', copy.prompt));

    root.append(top, body, buildTextFallback(), buildControls(state, { usePause: false }));
    return root;
  }

  function buildReplyCard(state) {
    const card = el('div', 'glass-card reply-card');
    card.setAttribute('aria-live', 'polite');
    if (state.callState === 'speaking') card.classList.add('reply-card--speaking');

    const head = el('div', 'reply-card__head');
    head.append(el('span', 'orb orb--mini'), el('span', 'reply-card__name', 'DawaiSaathi'));

    const text = el('p', 'reply-card__text');
    const words = String(state.replyText || '').split(/\s+/).filter(Boolean);
    words.forEach((word) => {
      // Spoken words use --text-1, upcoming ones --text-3 (§5). Until TTS lands
      // every word is already on screen, so all start spoken.
      text.append(el('span', 'reply-card__word reply-card__word--spoken', `${word} `));
    });

    card.append(head, text);
    return card;
  }

  function buildCall(state) {
    const copy = COPY[state.lang] || COPY['en-IN'];
    const root = el('div', 'call');
    const top = el('div', 'topbar');

    const statusPill = el('div', 'pill pill--label topbar__center');
    statusPill.append(el('span', 'type-pill-label', copy[state.callState] || copy.thinking));
    top.append(statusPill);

    const menuAnchor = el('div', 'call__menu-anchor');
    const moreButton = roundButton('more-horizontal', 'More options');
    menuAnchor.append(moreButton);
    const menu = attachMenu(menuAnchor, [
      { label: 'History', onSelect: () => { window.location.hash = '#/history'; } },
      { label: 'Setup', onSelect: () => { window.location.hash = '#/setup'; } },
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
    const orb = createOrb({ size: 104 });
    orb.setState(state.callState);
    orbHost.append(orb.el);

    const content = el('div', 'call__content');
    content.append(el('p', 'call__label', 'You'));
    content.append(el('p', 'call__transcript', state.transcript || ''));
    content.append(buildReplyCard(state));

    const usePause = state.callState === 'listening' || state.callState === 'speaking';

    root.append(orbHost, content, buildTextFallback(), buildControls(state, { usePause }));
    return root;
  }

  function render() {
    const state = getState();
    const key = JSON.stringify([state.lang, state.callState, state.transcript, state.replyText, fallbackOpen]);
    if (key === renderKey) return;
    renderKey = key;
    outlet.replaceChildren(state.callState === 'idle' ? buildIdle(state) : buildCall(state));
  }

  const unsubscribe = subscribe(render);
  document.documentElement.lang = getState().lang;
  render();

  return () => {
    unsubscribe();
  };
}
