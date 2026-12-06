// Cartoon dog avatars, drawn locally as SVG. The same user ID always gets the same dog.
// No images are downloaded, so avatars work offline and leak nothing.
(() => {
  'use strict';
  const FT = (globalThis.FollowTracker ??= {});
  const NS = 'http://www.w3.org/2000/svg';

  // fur, darker shade for ears/patch, muzzle
  const COATS = [
    ['#f4c27a', '#c98a3d', '#fff3df'], // golden
    ['#a9744f', '#6e4428', '#f3dcc4'], // chocolate
    ['#ffffff', '#e2d6c8', '#ffffff'], // white
    ['#3b3b44', '#1f1f25', '#d9d9df'], // black
    ['#d9a066', '#8a5a30', '#fbe8d0'], // tan
    ['#c9c4bf', '#7c7670', '#f1eeea'], // grey
    ['#e8b88f', '#b5764c', '#fff1e4'], // apricot
    ['#8d6e63', '#4e342e', '#e0cfc6'], // brown
  ];
  const BACKGROUNDS = ['#ffe3e3', '#e3f2ff', '#e6f9e8', '#fff4d6', '#efe6ff', '#ffe8f4', '#e0f7f6', '#f3f0ea'];
  const EARS = ['floppy', 'pointy', 'folded', 'long'];

  /** Small deterministic hash (FNV-1a) so a user keeps their dog between checks. */
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function shape(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function ears(style, color) {
    switch (style) {
      case 'pointy':
        return [
          shape('path', { d: 'M15 30 L19 9 L31 22 Z', fill: color, 'stroke-linejoin': 'round', stroke: color, 'stroke-width': 3 }),
          shape('path', { d: 'M49 30 L45 9 L33 22 Z', fill: color, 'stroke-linejoin': 'round', stroke: color, 'stroke-width': 3 }),
        ];
      case 'folded':
        return [
          shape('path', { d: 'M14 26 Q12 12 26 18 Q22 24 18 32 Z', fill: color, stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
          shape('path', { d: 'M50 26 Q52 12 38 18 Q42 24 46 32 Z', fill: color, stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
        ];
      case 'long':
        return [
          shape('ellipse', { cx: 14, cy: 38, rx: 6, ry: 15, fill: color, transform: 'rotate(12 14 38)' }),
          shape('ellipse', { cx: 50, cy: 38, rx: 6, ry: 15, fill: color, transform: 'rotate(-12 50 38)' }),
        ];
      default: // floppy
        return [
          shape('ellipse', { cx: 16, cy: 28, rx: 7, ry: 12, fill: color, transform: 'rotate(28 16 28)' }),
          shape('ellipse', { cx: 48, cy: 28, rx: 7, ry: 12, fill: color, transform: 'rotate(-28 48 28)' }),
        ];
    }
  }

  /**
   * @param {string} seed  stable value, e.g. the Instagram user ID
   * @param {string} [className]
   * @returns {SVGSVGElement}
   */
  function dogAvatar(seed, className = '') {
    const h = hash(String(seed));
    const [fur, dark, muzzle] = COATS[h % COATS.length];
    const bg = BACKGROUNDS[(h >>> 3) % BACKGROUNDS.length];
    const earStyle = EARS[(h >>> 6) % EARS.length];
    const patch = (h >>> 8) % 3; // 0 none, 1 left eye, 2 right eye
    const tongue = ((h >>> 10) & 1) === 1;
    const blush = ((h >>> 11) & 1) === 1;
    const outline = fur === '#ffffff' ? '#d8cfc4' : 'none';

    const svg = shape('svg', { viewBox: '0 0 64 64', class: className, 'aria-hidden': 'true', focusable: 'false' });
    svg.append(
      shape('circle', { cx: 32, cy: 32, r: 32, fill: bg }),
      ...ears(earStyle, dark),
      shape('ellipse', { cx: 32, cy: 35, rx: 18, ry: 17, fill: fur, stroke: outline, 'stroke-width': 1 }),
    );
    if (patch) svg.append(shape('ellipse', { cx: patch === 1 ? 25 : 39, cy: 31, rx: 6, ry: 5.5, fill: dark, opacity: 0.85 }));
    svg.append(
      shape('ellipse', { cx: 32, cy: 43, rx: 10.5, ry: 7.5, fill: muzzle }),
      // eyes with a highlight
      shape('circle', { cx: 25, cy: 32, r: 2.8, fill: '#1d1d22' }),
      shape('circle', { cx: 39, cy: 32, r: 2.8, fill: '#1d1d22' }),
      shape('circle', { cx: 26, cy: 31, r: 0.9, fill: '#fff' }),
      shape('circle', { cx: 40, cy: 31, r: 0.9, fill: '#fff' }),
      // nose and mouth
      shape('ellipse', { cx: 32, cy: 39.5, rx: 3.6, ry: 2.6, fill: '#1d1d22' }),
      shape('path', { d: 'M28 44 Q30 46.5 32 44 Q34 46.5 36 44', fill: 'none', stroke: '#1d1d22', 'stroke-width': 1.3, 'stroke-linecap': 'round' }),
    );
    if (tongue) svg.append(shape('path', { d: 'M30 45.5 Q32 51 34 45.5 Z', fill: '#ff7a8a' }));
    if (blush) {
      svg.append(
        shape('ellipse', { cx: 21, cy: 39, rx: 2.6, ry: 1.6, fill: '#ff9aa8', opacity: 0.6 }),
        shape('ellipse', { cx: 43, cy: 39, rx: 2.6, ry: 1.6, fill: '#ff9aa8', opacity: 0.6 }),
      );
    }
    return svg;
  }

  FT.dogs = { dogAvatar, hash };
})();
