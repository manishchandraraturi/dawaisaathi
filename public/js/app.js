/*
 * app.js — boot: load the profile + integration flags, start the star-dust
 * canvas, render toasts and hand control to the hash router.
 */

import { api } from './api.js';
import { startRouter } from './router.js';
import { setState, showToast } from './state.js';
import { startDust } from './ui/dust.js';

const TOAST_MS = 2500;
const TOAST_EXIT_MS = 400;

const outlet = document.getElementById('app');
const canvas = document.getElementById('dust');
const toastContainer = document.getElementById('toast-container');

function removeToast(node) {
  if (!node.isConnected) return;
  node.classList.add('toast--out');
  window.setTimeout(() => node.remove(), TOAST_EXIT_MS);
}

function renderToast({ message, type } = {}) {
  if (!message || !toastContainer) return;

  const node = document.createElement('div');
  node.className = type === 'error' ? 'toast toast--error' : 'toast';
  node.textContent = message;
  toastContainer.append(node);

  window.setTimeout(() => removeToast(node), TOAST_MS);
}

async function loadInitialState() {
  try {
    const [profile, health] = await Promise.all([api.getProfile(), api.getHealth()]);
    setState({
      profile: profile.profile,
      medicines: profile.medicines,
      settings: profile.settings,
      lang: profile.profile.elder.language,
      health
    });
    document.documentElement.lang = profile.profile.elder.language;
  } catch (err) {
    console.error('[app] initial load failed', err);
    showToast('Could not reach the server. Showing the last known screen.', 'error');
  }
}

async function boot() {
  window.addEventListener('dawai:toast', (event) => renderToast(event.detail));

  if (canvas) startDust(canvas);

  await loadInitialState();
  startRouter(outlet);
}

boot();
