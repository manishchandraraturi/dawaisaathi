/* 
 * setup.js — Family Setup (#/) wired to GET/PUT /api/profile, POST /api/demo/reset and GET /api/health (DESIGN.md §7.4). 
 */

import { icon } from '../ui/icons.js';
import { createAtmosphere } from '../ui/dust.js';
import { api } from '../api.js';
import { setState, showToast } from '../state.js';
import { DEMO_SCRIPTS, runDemoScript } from '../voice/demoScripts.js';
import { listenOnce } from '../voice/stt.js';
import { speak, cancel as cancelTTS } from '../voice/tts.js';

const LANGUAGES = [
  { value: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { value: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { value: 'en-IN', label: 'English' }
];

const MAX_MEDICINES = 8;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function field(labelText, input) {
  const wrap = el('label', 'field');
  wrap.append(el('span', 'field__label', labelText), input);
  return wrap;
}

function textInput(value, placeholder, ariaLabel) {
  const input = el('input', 'field__input');
  input.type = 'text';
  input.value = value ?? '';
  if (placeholder) input.placeholder = placeholder;
  if (ariaLabel) input.setAttribute('aria-label', ariaLabel);
  return input;
}

function card(titleText, helpText) {
  const wrap = el('section', 'glass-card setup-card');
  wrap.append(el('h2', 'setup-card__title', titleText));
  if (helpText) wrap.append(el('p', 'setup-card__help', helpText));
  return wrap;
}

export function mount(outlet) {
  let medicines = [];
  let health = null;
  let disposed = false;

  const root = el('div', 'setup');

  // --- top bar ---------------------------------------------------------
  const top = el('div', 'topbar');
  const backButton = el('button', 'round-btn');
  backButton.type = 'button';
  backButton.setAttribute('aria-label', 'Back to Voice Home');
  backButton.append(icon('chevron-left', 22));
  backButton.addEventListener('click', () => {
    window.location.hash = '#/';
  });

  const title = el('div', 'pill pill--label setup__title');
  title.append(el('span', 'type-pill-label', 'Family Setup'));

  top.append(backButton, title, el('div', 'topbar__spacer'));

  // --- speak setup button, fallback & confirmation ---------------------
  let activeRecognizer = null;
  const speakButton = el('button', 'btn-ghost setup__speak', 'Speak setup');
  speakButton.id = 'speak-setup-btn';
  speakButton.type = 'button';
  speakButton.addEventListener('click', handleSpeakSetup);

  const speakFallback = el('form', 'text-fallback setup__speak-fallback');
  speakFallback.id = 'voice-setup-fallback';
  speakFallback.hidden = true;
  const speakFallbackInput = textInput('', 'e.g. Papa takes BP tablet at 8 am. Hindi.', 'Type setup sentence');
  const parseButton = el('button', 'btn-primary', 'Parse');
  parseButton.type = 'submit';
  speakFallback.append(speakFallbackInput, parseButton);
  speakFallback.addEventListener('submit', async (event) => {
    event.preventDefault();
    const typed = speakFallbackInput.value.trim();
    if (!typed) {
      showToast('Type a setup sentence first.', 'error');
      return;
    }
    parseButton.disabled = true;
    try {
      await parseAndConfirmSetup(typed);
    } finally {
      parseButton.disabled = false;
    }
  });

  const voiceConfirm = el('div', 'glass-card setup-card setup__confirm');
  voiceConfirm.id = 'voice-setup-confirm';
  voiceConfirm.hidden = true;

  // --- elder card --------------------------------------------------------
  const elderCard = card('Elder');
  const elderName = textInput('', 'Name spoken in reminders', 'Elder name');
  const languageSelect = el('select', 'field__select');
  languageSelect.setAttribute('aria-label', 'Elder language');
  for (const language of LANGUAGES) {
    const option = el('option', null, language.label);
    option.value = language.value;
    languageSelect.append(option);
  }
  elderCard.append(field('Name', elderName), field('Language', languageSelect));

  // --- family card -------------------------------------------------------
  const familyCard = card('Family contact');
  const familyName = textInput('', 'Family member name', 'Family member name');
  const familyRelation = textInput('', 'e.g. son', 'Relation');
  familyCard.append(field('Name', familyName), field('Relation', familyRelation));

  // --- medicines card --------------------------------------------------
  const medicineCard = card('Medicines', `Up to ${MAX_MEDICINES} reminders a day.`);
  const medicineList = el('div');
  medicineCard.append(medicineList);

  const addMedicineButton = el('button', 'btn-ghost', 'Add medicine');
  addMedicineButton.type = 'button';
  addMedicineButton.classList.add('setup__actions');
  addMedicineButton.addEventListener('click', () => {
    if (medicines.length >= MAX_MEDICINES) {
      showToast(`At most ${MAX_MEDICINES} medicines.`, 'error');
      return;
    }
    medicines = [...medicines, { name: '', time: '08:00', instructions: '', colour: 'white', shape: 'round' }];
    renderMedicineRows();
  });
  medicineCard.append(addMedicineButton);

  // --- demo controls ---------------------------------------------------
  const demoCard = card('Demo controls');
  const demoRow = el('div', 'setting-row');

  const demoText = el('div', 'setting-row__text');
  demoText.append(el('p', 'setting-row__title', 'Demo mode'));
  demoText.append(el('p', 'setting-row__hint', 'Short retry timer while showing the app.'));

  const demoSwitch = el('label', 'switch');
  const demoInput = el('input');
  demoInput.type = 'checkbox';
  demoInput.setAttribute('aria-label', 'Demo mode');
  const demoTrack = el('span', 'switch__track');
  demoSwitch.append(demoInput, demoTrack);

  demoRow.append(demoText, demoSwitch);

  const retryHint = el('p', 'setting-row__hint', '');

  const resetButton = el('button', 'btn-ghost', 'Reset demo data');
  resetButton.type = 'button';
  resetButton.classList.add('setup__actions');
  resetButton.addEventListener('click', resetDemo);

  demoCard.append(demoRow, retryHint, resetButton);

  // 7.3.2 — one tap per flow, for judges testing without a microphone.
  const scriptBlock = el('div', 'setup__actions');
  scriptBlock.append(el('p', 'setting-row__title', 'Demo scripts'));
  for (const script of DEMO_SCRIPTS) {
    const button = el('button', 'btn-ghost', script.label);
    button.type = 'button';
    button.dataset.demo = script.id;
    button.addEventListener('click', () => runDemoScript(script.id));
    scriptBlock.append(button);
  }
  demoCard.append(scriptBlock);

  // --- integrations card -----------------------------------------------
  const integrationCard = card('Integrations');
  const integrationRow = el('div', 'integration-row');
  integrationCard.append(integrationRow);

  // --- actions ---------------------------------------------------------
  const actions = el('div', 'setup__actions');
  const saveButton = el('button', 'btn-primary', 'Save changes');
  saveButton.type = 'button';
  saveButton.addEventListener('click', save);
  actions.append(saveButton);

  const scroll = el('div', 'scroll-area setup__body');
  scroll.append(speakButton, speakFallback, voiceConfirm, elderCard, familyCard, medicineCard, demoCard, integrationCard, actions);

  const atmosphere = createAtmosphere('top');
  root.append(atmosphere.el, top, scroll);

  // --- medicine rows ---------------------------------------------------
  function renderMedicineRows() {
    medicineList.replaceChildren();

    if (!medicines.length) {
      medicineList.append(el('p', 'setup-card__help', 'No medicines yet. Add the first reminder below.'));
    }

    medicines.forEach((medicine, index) => {
      const row = el('div', 'med-row');

      const nameInput = textInput(medicine.name, 'BP tablet', 'Medicine name');
      nameInput.addEventListener('input', () => {
        medicines[index] = { ...medicines[index], name: nameInput.value };
      });

      const timeInput = el('input', 'field__input');
      timeInput.type = 'time';
      timeInput.value = medicine.time || '08:00';
      timeInput.setAttribute('aria-label', 'Reminder time');
      timeInput.addEventListener('input', () => {
        medicines[index] = { ...medicines[index], time: timeInput.value };
      });

      const colourInput = textInput(medicine.colour, 'white', 'Tablet colour');
      colourInput.addEventListener('input', () => {
        medicines[index] = { ...medicines[index], colour: colourInput.value };
      });

      const shapeInput = textInput(medicine.shape, 'round', 'Tablet shape');
      shapeInput.addEventListener('input', () => {
        medicines[index] = { ...medicines[index], shape: shapeInput.value };
      });

      const deleteButton = el('button', 'round-btn med-row__delete');
      deleteButton.type = 'button';
      deleteButton.setAttribute('aria-label', `Delete ${medicine.name || 'medicine'}`);
      deleteButton.append(icon('x', 18));
      deleteButton.addEventListener('click', () => {
        medicines = medicines.filter((_, itemIndex) => itemIndex !== index);
        renderMedicineRows();
      });

      const topRow = el('div', 'med-row__top');
      topRow.append(field('Medicine', nameInput), field('Time', timeInput));

      const bottomRow = el('div', 'med-row__bottom');
      bottomRow.append(field('Colour', colourInput), field('Shape', shapeInput), deleteButton);

      row.append(topRow, bottomRow);
      medicineList.append(row);
    });

    const full = medicines.length >= MAX_MEDICINES;
    addMedicineButton.disabled = full;
    addMedicineButton.textContent = full ? `Maximum ${MAX_MEDICINES} medicines` : 'Add medicine';
  }

  // --- integrations ----------------------------------------------------
  function renderIntegrations() {
    integrationRow.replaceChildren();
    if (!health) return;

    const flags = health.integrations || {};
    const gemini = el('span', flags.gemini ? 'chip chip--connected' : 'chip chip--neutral', '');
    gemini.textContent = `Gemini: ${flags.gemini ? 'connected' : 'key not set'}`;

    const twilio = el('span', flags.twilio ? 'chip chip--connected' : 'chip chip--neutral', '');
    twilio.textContent = `Real calls (Twilio): ${flags.twilio ? 'connected' : 'key not set'}`;

    integrationRow.append(gemini, twilio);
  }

  // --- data ------------------------------------------------------------
  function fillForm(data) {
    elderName.value = data.profile.elder.name || '';
    languageSelect.value = data.profile.elder.language || 'hi-IN';
    familyName.value = data.profile.family.name || '';
    familyRelation.value = data.profile.family.relation || '';

    medicines = (data.medicines || []).map((medicine) => ({ ...medicine }));
    demoInput.checked = Boolean(data.settings && data.settings.demoMode);

    const retrySeconds = data.settings ? data.settings.retrySeconds : 15;
    const realRetrySeconds = data.settings ? data.settings.realRetrySeconds : 900;
    retryHint.textContent = `Demo retry ${retrySeconds} s · Real retry ${realRetrySeconds} s`;

    renderMedicineRows();
  }

  async function load() {
    try {
      const [data, healthData] = await Promise.all([api.getProfile(), api.getHealth()]);
      if (disposed) return;
      health = healthData;
      fillForm(data);
      renderIntegrations();
    } catch (err) {
      console.error('[setup] load failed', err);
      showToast('Could not load setup data.', 'error');
    }
  }

  // --- save ------------------------------------------------------------
  async function save() {
    saveButton.disabled = true;
    const payload = {
      profile: {
        elder: { name: elderName.value.trim(), language: languageSelect.value },
        family: { name: familyName.value.trim(), relation: familyRelation.value.trim() }
      },
      medicines: medicines.map((medicine) => ({
        id: medicine.id,
        name: String(medicine.name || '').trim(),
        time: medicine.time,
        instructions: medicine.instructions || '',
        colour: String(medicine.colour || 'white').trim() || 'white',
        shape: String(medicine.shape || 'round').trim() || 'round'
      })),
      settings: { demoMode: demoInput.checked }
    };

    try {
      const data = await api.updateProfile(payload);
      setState({
        profile: data.profile,
        medicines: data.medicines,
        settings: data.settings,
        lang: data.profile.elder.language
      });
      document.documentElement.lang = data.profile.elder.language;
      fillForm(data);
      showToast('Saved.');
    } catch (err) {
      console.error('[setup] save failed', err);
      showToast(err.message || 'Could not save changes.', 'error');
    } finally {
      saveButton.disabled = false;
    }
  }

  // --- speak setup -----------------------------------------------------
  async function parseAndConfirmSetup(sentence) {
    let parseResult;
    try {
      const resp = await fetch('/api/setup/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: sentence })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      parseResult = await resp.json();
    } catch (err) {
      console.error('[setup] parse request failed', err);
      showToast('Could not parse setup text.', 'error');
      return;
    }
    if (disposed) return;

    const confirmText = parseResult.confirmText || '';
    const confirmLine = el('p', 'setup__confirm-text', confirmText);
    const confirmActions = el('div', 'setup__confirm-actions');

    const yesButton = el('button', 'btn-primary', 'Yes, save');
    yesButton.type = 'button';
    yesButton.addEventListener('click', async () => {
      yesButton.disabled = true;
      const parsedMeds = (parseResult.medicines || []).map((med) => {
        const item = { name: String(med.name || '').trim() || 'Medicine', time: med.time || '08:00', colour: 'white', shape: 'round' };
        if (String(med.instructions || '').trim()) item.instructions = String(med.instructions).trim();
        return item;
      });
      const familyObj = {};
      if (familyName.value.trim()) familyObj.name = familyName.value.trim();
      if (familyRelation.value.trim()) familyObj.relation = familyRelation.value.trim();
      const payload = {
        profile: {
          elder: {
            name: parseResult.elder?.name || elderName.value.trim() || 'Papa',
            language: parseResult.elder?.language || languageSelect.value || 'hi-IN'
          },
          ...(Object.keys(familyObj).length ? { family: familyObj } : {})
        },
        medicines: parsedMeds.length ? parsedMeds : medicines,
        settings: { demoMode: demoInput.checked }
      };
      try {
        const data = await api.updateProfile(payload);
        setState({ profile: data.profile, medicines: data.medicines, settings: data.settings, lang: data.profile.elder.language });
        document.documentElement.lang = data.profile.elder.language;
        fillForm(data);
        voiceConfirm.hidden = true;
        voiceConfirm.replaceChildren();
        speakFallback.hidden = true;
        cancelTTS();
        showToast('Saved.');
      } catch (err) {
        console.error('[setup] profile save failed', err);
        showToast(err.message || 'Could not save profile.', 'error');
        yesButton.disabled = false;
      }
    });

    const noButton = el('button', 'btn-ghost', 'No, discard');
    noButton.type = 'button';
    noButton.addEventListener('click', () => {
      voiceConfirm.hidden = true;
      voiceConfirm.replaceChildren();
      cancelTTS();
    });

    confirmActions.append(yesButton, noButton);
    voiceConfirm.replaceChildren(confirmLine, confirmActions);
    voiceConfirm.hidden = false;
    speak(confirmText, { lang: 'en-IN' });
  }

  async function handleSpeakSetup() {
    speakButton.disabled = true;
    speakButton.textContent = 'Listening…';
    let sttOutcome;
    try {
      sttOutcome = await new Promise((resolve) => {
        activeRecognizer = listenOnce({
          lang: 'en-IN',
          onFinal: (result) => resolve({ text: result.text || '' }),
          onSilence: () => resolve({ error: 'no-speech' }),
          onError: (code) => resolve({ error: code || 'unsupported' })
        });
      });
    } finally {
      activeRecognizer = null;
      speakButton.disabled = false;
      speakButton.textContent = 'Speak setup';
    }
    if (disposed) return;

    const spoken = String(sttOutcome?.text || '').trim();
    if (!spoken) {
      const code = sttOutcome?.error;
      const micUnavailable = code === 'unsupported' || code === 'not-allowed' || code === 'service-not-allowed';
      const msg = code === 'unsupported'
        ? 'Speech recognition is not supported. Type your setup sentence below.'
        : (code === 'not-allowed' || code === 'service-not-allowed')
          ? 'Microphone permission denied. Type your setup sentence below.'
          : 'No speech heard. Please try again.';
      showToast(msg, 'error');
      if (micUnavailable) {
        speakFallback.hidden = false;
        speakFallbackInput.focus();
      }
      return;
    }

    await parseAndConfirmSetup(spoken);
  }

  // --- reset demo ------------------------------------------------------
  async function resetDemo() {
    resetButton.disabled = true;
    try {
      await api.resetDemo();
      await load();
      showToast('Demo data reset.');
    } catch (err) {
      console.error('[setup] reset failed', err);
      showToast('Could not reset demo data.', 'error');
    } finally {
      resetButton.disabled = false;
    }
  }

  // --- initialise ------------------------------------------------------
  outlet.replaceChildren(root);
  load();

  return () => {
    disposed = true;
    if (activeRecognizer) activeRecognizer.cancel();
    cancelTTS();
    atmosphere.stop();
  };
}