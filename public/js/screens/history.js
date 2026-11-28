/*
 * history.js — Dose History (#/), wired to the live API (DESIGN.md §7.3):
 * search + status filter, alerts with acknowledge, weekly summary card and
 * Today / Yesterday sections of 72px list cards.
 */

import { icon } from '../ui/icons.js';
import { createAtmosphere } from '../ui/dust.js';
import { api } from '../api.js';
import { getState, setState, showToast } from '../state.js';
import { speak, cancel as cancelSpeech, isSpeaking } from '../voice/tts.js';

const IST = 'Asia/Kolkata';
const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_FILTERS = [null, 'taken', 'pending', 'missed', 'unconfirmed'];
const STATUS_LABEL = { taken: 'Taken', pending: 'Pending', missed: 'Missed', unconfirmed: 'Unconfirmed' };
const LANGUAGE_NAME = { 'hi-IN': 'Hindi', 'kn-IN': 'Kannada', 'en-IN': 'English' };
const SEARCH_DEBOUNCE_MS = 250;

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
});

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function roundButton(iconName, label) {
  const button = el('button', 'round-btn');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.append(icon(iconName, 22));
  return button;
}

function dayKey(iso) {
  return dayFormatter.format(new Date(iso));
}

/** "1 Min Ago" style relative time (DESIGN.md §7.3). */
function relativeTime(iso) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const minutes = Math.floor((Date.now() - then) / 60000);

  if (minutes < 1) return 'Just Now';
  if (minutes < 60) return `${minutes} Min Ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} Hr Ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} Days Ago`;
  return dayFormatter.format(new Date(then));
}

function timeInIst(iso) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  return timeFormatter.format(new Date(at)).toLowerCase().replace(/\s/g, ' ');
}

function previewText(dose) {
  const language = LANGUAGE_NAME[dose.lang] || 'Hindi';
  if (dose.status === 'taken') {
    return `Taken at ${timeInIst(dose.confirmedAt || dose.scheduledFor)} · ${language}`;
  }
  if (dose.status === 'pending') return `Due at ${timeInIst(dose.scheduledFor)} · ${language}`;
  if (dose.status === 'missed') return `Missed · ${language}`;
  return `Not confirmed · ${language}`;
}

export function mount(outlet) {
  let query = '';
  let statusIndex = 0;
  let alerts = [];
  let doses = [];
  let summary = null;
  let searchTimer = null;
  let disposed = false;

  const root = el('div', 'history');

  // --- top bar ---------------------------------------------------------
  const top = el('div', 'topbar');

  const backButton = roundButton('chevron-left', 'Back to Voice Home');
  backButton.addEventListener('click', () => {
    window.location.hash = '#/';
  });

  const title = el('div', 'pill pill--label history__title');
  title.append(el('span', 'type-pill-label', 'Dose History'));

  const summaryButton = roundButton('audio-lines', 'Speak weekly summary');
  summaryButton.classList.add('round-btn--accent');
  summaryButton.addEventListener('click', speakSummary);

  top.append(backButton, title, summaryButton);

  // --- search + filter -------------------------------------------------
  const searchRow = el('div', 'history__search-row');
  const searchField = el('div', 'search-field');
  const searchIcon = el('span', 'search-field__icon');
  searchIcon.append(icon('search', 18));

  const searchInput = el('input', 'search-field__input');
  searchInput.type = 'search';
  searchInput.placeholder = 'Search medicine…';
  searchInput.setAttribute('aria-label', 'Search medicine');
  searchInput.addEventListener('input', () => {
    query = searchInput.value.trim();
    if (searchTimer !== null) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      searchTimer = null;
      loadDoses();
    }, SEARCH_DEBOUNCE_MS);
  });

  searchField.append(searchIcon, searchInput);

  const filterButton = roundButton('sliders-horizontal', 'Filter: all doses');
  filterButton.classList.add('round-btn--search');
  filterButton.addEventListener('click', cycleStatusFilter);

  searchRow.append(searchField, filterButton);

  // --- scrollable body -------------------------------------------------
  const scroll = el('div', 'scroll-area');
  const alertsBox = el('div', 'alerts');
  alertsBox.hidden = true;
  const summarySection = el('div');
  const sections = el('div');

  scroll.append(alertsBox, summarySection, sections);
  // History light sits lower (over the search bar) and its dust keeps to the top
  // quarter, so it takes the 'top' atmosphere.
  const atmosphere = createAtmosphere('top');
  root.append(atmosphere.el, top, searchRow, scroll);

  // --- rendering -------------------------------------------------------
  function statusChip(status) {
    return el('span', `chip chip--${status}`, STATUS_LABEL[status] || status);
  }

  function buildDoseCard(dose) {
    const card = el('div', 'list-card');

    const avatar = el('div', 'list-card__avatar');
    avatar.append(icon('pill', 20));

    const body = el('div', 'list-card__body');
    body.append(el('p', 'list-card__title', dose.medicineName), el('p', 'list-card__preview', previewText(dose)));

    const right = el('div', 'list-card__right');
    right.append(el('span', 'type-time', relativeTime(dose.scheduledFor)));
    if (dose.attempts > 1) {
      right.append(el('span', 'badge', String(dose.attempts)));
    } else {
      right.append(statusChip(dose.status));
    }

    card.append(avatar, body, right);
    return card;
  }

  function renderSections() {
    sections.replaceChildren();

    const todayKey = dayKey(new Date().toISOString());
    const yesterdayKey = dayKey(new Date(Date.now() - DAY_MS).toISOString());

    const groups = [
      ['Today', doses.filter((dose) => dayKey(dose.scheduledFor) === todayKey)],
      [
        'Yesterday',
        doses.filter((dose) => {
          const key = dayKey(dose.scheduledFor);
          return key !== todayKey && key === yesterdayKey;
        })
      ],
      [
        'Earlier',
        doses.filter((dose) => {
          const key = dayKey(dose.scheduledFor);
          return key !== todayKey && key !== yesterdayKey;
        })
      ]
    ];

    let rendered = 0;
    for (const [label, items] of groups) {
      if (!items.length) continue;
      rendered += 1;

      const section = el('section', 'section');
      section.append(el('h2', 'type-section section__title', label));

      const list = el('div', 'section__list');
      for (const dose of items) list.append(buildDoseCard(dose));
      section.append(list);

      sections.append(section);
    }

    if (!rendered) sections.append(el('p', 'section__empty', 'No doses match this view.'));
  }

  function renderAlerts() {
    alertsBox.replaceChildren();

    if (!alerts.length) {
      alertsBox.hidden = true;
      return;
    }
    alertsBox.hidden = false;

    for (const alert of alerts) {
      const card = el('div', 'glass-card alert-card');
      const dot = el('span', `alert-card__dot alert-card__dot--${alert.severity}`);

      const body = el('div', 'alert-card__body');
      body.append(el('p', 'alert-card__msg', alert.message));

      const meta = el('div', 'alert-card__meta');
      meta.append(el('span', 'type-time', relativeTime(alert.createdAt)));

      const ackButton = el('button', 'ack-btn', alert.acknowledged ? 'Acknowledged' : 'Acknowledge');
      ackButton.type = 'button';
      ackButton.disabled = Boolean(alert.acknowledged);
      ackButton.addEventListener('click', () => acknowledge(alert.id, ackButton));
      meta.append(ackButton);

      body.append(meta);
      card.append(dot, body);
      alertsBox.append(card);
    }
  }

  /** Speak (or stop speaking) the weekly summary in the current language. */
  function speakSummary() {
    if (isSpeaking()) {
      cancelSpeech();
      return;
    }

    const language = getState().lang;
    const text = (summary && summary.text && (summary.text[language] || summary.text['en-IN'])) || '';
    if (!text) {
      showToast('There is no summary to read yet.', 'error');
      return;
    }

    speak(text, { lang: language });
  }

  function renderSummary() {
    summarySection.replaceChildren();
    if (!summary) return;

    const card = el('div', 'glass-card summary-card');
    const head = el('div', 'summary-card__head');

    const left = el('div');
    left.append(el('p', 'summary-card__label', 'This Week'));
    left.append(el('p', 'summary-card__count', `${summary.taken} of ${summary.total}`));

    const speakButton = roundButton('audio-lines', 'Speak weekly summary');
    speakButton.addEventListener('click', speakSummary);

    head.append(left, speakButton);

    const language = getState().lang;
    const text = (summary.text && (summary.text[language] || summary.text['en-IN'])) || '';
    card.append(head, el('p', 'summary-card__text', text));

    summarySection.append(card);
  }

  // --- actions ---------------------------------------------------------
  async function acknowledge(id, button) {
    button.disabled = true;
    try {
      const result = await api.ackAlert(id);
      alerts = alerts.map((alert) => (alert.id === result.alert.id ? result.alert : alert));
      setState({ alerts });
      renderAlerts();
      showToast('Alert acknowledged.');
    } catch (err) {
      console.error('[history] acknowledge failed', err);
      button.disabled = false;
      showToast('Could not acknowledge the alert.', 'error');
    }
  }

  function cycleStatusFilter() {
    statusIndex = (statusIndex + 1) % STATUS_FILTERS.length;
    const active = STATUS_FILTERS[statusIndex];
    filterButton.classList.toggle('round-btn--active', Boolean(active));
    filterButton.setAttribute('aria-label', `Filter: ${active ? STATUS_LABEL[active] : 'all doses'}`);
    loadDoses();
  }

  async function loadDoses() {
    try {
      const result = await api.getDoses({ q: query, status: STATUS_FILTERS[statusIndex] });
      if (disposed) return;
      doses = result.doses || [];
      setState({ doses });
      renderSections();
    } catch (err) {
      console.error('[history] doses load failed', err);
      showToast('Could not load doses.', 'error');
    }
  }

  async function loadAll() {
    try {
      const [doseResult, alertResult, summaryResult] = await Promise.all([
        api.getDoses({ q: query, status: STATUS_FILTERS[statusIndex] }),
        api.getAlerts(),
        api.getSummary()
      ]);
      if (disposed) return;

      doses = doseResult.doses || [];
      alerts = alertResult.alerts || [];
      summary = summaryResult;

      setState({ doses, alerts });
      renderAlerts();
      renderSummary();
      renderSections();
    } catch (err) {
      console.error('[history] load failed', err);
      showToast('Could not load dose history.', 'error');
    }
  }

  outlet.replaceChildren(root);
  loadAll();

  return () => {
    disposed = true;
    if (searchTimer !== null) window.clearTimeout(searchTimer);
    atmosphere.stop();
    cancelSpeech();
  };
}
