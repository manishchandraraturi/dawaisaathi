/*
 * router.js — hash router for the three screens (ARCHITECTURE.md §6):
 * #/ Voice Home, #/history Dose History, #/setup Family Setup.
 */

import { mount as mountHome } from './screens/home.js';
import { mount as mountHistory } from './screens/history.js';
import { mount as mountSetup } from './screens/setup.js';
import { showToast } from './state.js';

const ROUTES = {
  '/': mountHome,
  '/history': mountHistory,
  '/setup': mountSetup
};

const DEFAULT_PATH = '/';

let outlet = null;
let cleanup = null;
let renderToken = 0;

function currentPath() {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw || raw === '/') return DEFAULT_PATH;
  return ROUTES[raw] ? raw : DEFAULT_PATH;
}

async function render() {
  if (!outlet) return;

  const token = ++renderToken;
  const path = currentPath();

  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch (err) {
      console.error('[router] screen cleanup failed', err);
    }
  }
  cleanup = null;

  outlet.replaceChildren();

  try {
    const result = await ROUTES[path](outlet);
    // A newer navigation won the race — drop this screen's cleanup instead.
    if (token !== renderToken) {
      if (typeof result === 'function') result();
      return;
    }
    cleanup = result;
  } catch (err) {
    console.error('[router] screen failed to mount', path, err);
    showToast('This screen could not be opened.', 'error');
  }
}

export function startRouter(appOutlet) {
  outlet = appOutlet;

  if (!window.location.hash) window.location.replace(`${window.location.pathname}#/`);

  window.addEventListener('hashchange', render);
  render();
}
