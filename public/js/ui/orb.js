/*
 * orb.js — renders the hero orb + ring and swaps the state classes from
 * DESIGN.md §9 (idle | listening | thinking | speaking | error).
 */

export const ORB_STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];

const ERROR_FLASH_MS = 1000;

/**
 * @param {{ size?: 140 | 104 }} options
 * @returns {{ el: HTMLElement, setState: (state: string) => void, getState: () => string }}
 */
export function createOrb({ size = 140 } = {}) {
  const wrap = document.createElement('div');
  wrap.className = size === 104 ? 'orb-wrap orb-wrap--sm' : 'orb-wrap';

  const orb = document.createElement('div');
  orb.className = 'orb';

  const ring = document.createElement('div');
  ring.className = 'orb-ring';

  wrap.append(orb, ring);

  let current = 'idle';
  let errorTimer = null;

  function clearStates() {
    for (const state of ORB_STATES) {
      if (state !== 'idle') wrap.classList.remove(`orb-wrap--${state}`);
    }
  }

  function setState(next) {
    const state = ORB_STATES.includes(next) ? next : 'idle';
    if (state === current) return;

    clearStates();
    if (errorTimer !== null) {
      window.clearTimeout(errorTimer);
      errorTimer = null;
    }

    current = state;
    if (state !== 'idle') wrap.classList.add(`orb-wrap--${state}`);

    // The error ring flashes once, then the orb returns to idle (§9).
    if (state === 'error') {
      errorTimer = window.setTimeout(() => {
        errorTimer = null;
        clearStates();
        current = 'idle';
      }, ERROR_FLASH_MS);
    }
  }

  return {
    el: wrap,
    setState,
    getState: () => current
  };
}
