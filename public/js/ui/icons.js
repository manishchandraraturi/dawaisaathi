/*
 * icons.js — inline SVG icons (DESIGN.md §10: 22px, stroke 1.75px, round
 * caps/joins, Lucide-like, no emoji). Built with createElementNS so no markup
 * strings ever reach the DOM.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const SHAPES = {
  'chevron-left': [['path', { d: 'M15 18 9 12l6-6' }]],
  history: [
    ['path', { d: 'M3 12a9 9 0 1 0 2.6-6.4L3 8' }],
    ['path', { d: 'M3 3v5h5' }],
    ['path', { d: 'M12 7v5l4 2' }]
  ],
  'audio-lines': [
    ['path', { d: 'M2 10v3' }],
    ['path', { d: 'M6 6v11' }],
    ['path', { d: 'M10 3v18' }],
    ['path', { d: 'M14 8v7' }],
    ['path', { d: 'M18 5v13' }],
    ['path', { d: 'M22 10v3' }]
  ],
  'square-pen': [
    ['path', { d: 'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' }],
    ['path', { d: 'M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z' }]
  ],
  'message-circle': [['path', { d: 'M7.9 20A9 9 0 1 0 4 16.1L2 22z' }]],
  mic: [
    ['path', { d: 'M12 19v3' }],
    ['path', { d: 'M19 10v2a7 7 0 0 1-14 0v-2' }],
    ['rect', { x: 9, y: 2, width: 6, height: 12, rx: 3 }]
  ],
  pause: [
    ['rect', { x: 6, y: 4, width: 4, height: 16, rx: 1 }],
    ['rect', { x: 14, y: 4, width: 4, height: 16, rx: 1 }]
  ],
  x: [
    ['path', { d: 'M18 6 6 18' }],
    ['path', { d: 'M6 6l12 12' }]
  ],
  search: [
    ['circle', { cx: 11, cy: 11, r: 8 }],
    ['path', { d: 'm21 21-4.3-4.3' }]
  ],
  'sliders-horizontal': [
    ['path', { d: 'M21 4h-7' }],
    ['path', { d: 'M10 4H3' }],
    ['path', { d: 'M21 12h-9' }],
    ['path', { d: 'M8 12H3' }],
    ['path', { d: 'M21 20h-5' }],
    ['path', { d: 'M12 20H3' }],
    ['path', { d: 'M14 2v4' }],
    ['path', { d: 'M8 10v4' }],
    ['path', { d: 'M16 18v4' }]
  ],
  'more-horizontal': [
    ['circle', { cx: 5, cy: 12, r: 1 }],
    ['circle', { cx: 12, cy: 12, r: 1 }],
    ['circle', { cx: 19, cy: 12, r: 1 }]
  ],
  pill: [
    ['path', { d: 'm10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z' }],
    ['path', { d: 'm8.5 8.5 7 7' }]
  ]
};

export const ICON_NAMES = Object.keys(SHAPES);

/**
 * Build one inline SVG icon element.
 * @param {string} name key of SHAPES
 * @param {number} size rendered width/height in px (DESIGN.md: 22)
 */
export function icon(name, size = 22) {
  const shapes = SHAPES[name];
  if (!shapes) {
    console.error('[icons] unknown icon', name);
    return document.createElement('span');
  }

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
    svg.appendChild(node);
  }

  return svg;
}
