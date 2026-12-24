/*
 * Nyxih theme catalogue and runtime resolver.
 *
 * Loaded three ways:
 *   - main process / preload: CommonJS require
 *   - renderer Settings: classic <script> sets window.NyxihThemes
 *   - node tests: require or globalThis
 *
 * One source of truth for the 16 premade themes, the matte role palettes and
 * the resolved CSS variables applied by the preload.
 */
(function themeModule(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NyxihThemes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function buildThemes() {
  'use strict';

  const DEFAULT_THEME = 'weathered';
  const LEGACY_THEME_IDS = {
    custom: 'blue',
    light: 'samaritan',
    ivory: 'samaritan'
  };

  const ROLES = [
    { key: 'title', label: 'Titles & headings', hint: 'Window and card titles' },
    { key: 'text', label: 'Body text', hint: 'Paragraphs and values' },
    { key: 'button', label: 'Buttons', hint: 'Actions and choices' },
    { key: 'highlight', label: 'Highlights', hint: 'Accents, links, focus' }
  ];

  // Matte colours only: desaturated enough to sit calmly on the surfaces, with
  // enough contrast to stay readable. Each theme mode gets its own palette so
  // a role picked on a light theme cannot become invisible when applied.
  const PALETTES = {
    light: [
      { name: 'Ink', hex: '#1b1c1e' },
      { name: 'Charcoal', hex: '#2b2c2e' },
      { name: 'Graphite', hex: '#3a3c3f' },
      { name: 'Slate', hex: '#434c53' },
      { name: 'Umber', hex: '#4a4037' },
      { name: 'Stone', hex: '#5b574f' },
      { name: 'Oxblood', hex: '#7d3a35' },
      { name: 'Signal Red', hex: '#9e3a34' },
      { name: 'Brick', hex: '#9a4a3f' },
      { name: 'Rust', hex: '#8a5438' },
      { name: 'Copper', hex: '#966a4a' },
      { name: 'Olive', hex: '#5f6b43' },
      { name: 'Moss', hex: '#4f6b4e' },
      { name: 'Teal', hex: '#3f6066' },
      { name: 'Navy', hex: '#3d4d63' },
      { name: 'Plum', hex: '#5a4660' }
    ],
    dark: [
      { name: 'Bone', hex: '#d8d2c6' },
      { name: 'Parchment', hex: '#c9bfae' },
      { name: 'Sand', hex: '#b9ad98' },
      { name: 'Brass', hex: '#b79a68' },
      { name: 'Copper', hex: '#b58568' },
      { name: 'Rust', hex: '#b06a4e' },
      { name: 'Dusty Rose', hex: '#b98890' },
      { name: 'Mauve', hex: '#a391c7' },
      { name: 'Steel', hex: '#a8b2bc' },
      { name: 'Silver', hex: '#c2c7ca' },
      { name: 'Sage', hex: '#a3b39b' },
      { name: 'Moss', hex: '#8ba179' },
      { name: 'Mist Teal', hex: '#8aa9a6' },
      { name: 'Dusk Blue', hex: '#8f9fba' },
      { name: 'Rosewood', hex: '#b07c7c' },
      { name: 'Muted Red', hex: '#c07b75' }
    ]
  };

  // Game colour family: the PoE item / mod / tier palette. Dark values keep
  // the familiar in-game hues (slightly muted for the matte chrome); light
  // values are deepened so they stay readable on paper surfaces.
  const POE_TOKENS = {
    light: {
      '--poe-mod-explicit': '#3b47a8',
      '--poe-mod-rune': '#1d6672',
      '--poe-mod-crafted': '#4444a0',
      '--poe-mod-fractured': '#7a5b10',
      '--poe-mod-desecrated': '#3d6b42',
      '--poe-mod-sanctified': '#7a5b10',
      '--poe-mod-searing': '#9a3a16',
      '--poe-mod-eater': '#1f6f66',
      '--poe-mod-shaper': '#2f5f9e',
      '--poe-mod-elder': '#5a3a9e',
      '--poe-mod-crusader': '#7a5e13',
      '--poe-mod-redeemer': '#1f6b7a',
      '--poe-mod-hunter': '#416b2f',
      '--poe-mod-warlord': '#9a2f2f',
      '--poe-mod-synthesised': '#3d5fa8',
      '--poe-mod-foulborn': '#8a1f5f',
      '--poe-mod-prefix': '#a53a3a',
      '--poe-mod-suffix': '#2f5f9e',
      '--poe-mod-corrupt': '#9e2b2b',
      '--poe-rarity-normal': '#4f555b',
      '--poe-rarity-magic': '#345b9f',
      '--poe-rarity-rare': '#7a5b10',
      '--poe-rarity-unique': '#9a4d0f',
      '--poe-rarity-gem': '#0d7e78',
      '--poe-rarity-currency': '#6b5d3f',
      '--poe-rarity-divination': '#0b6b82',
      '--poe-fire': '#a8411a',
      '--poe-cold': '#2f5fa8',
      '--poe-lightning': '#7a6300',
      '--poe-chaos': '#6b4a9e',
      '--poe-tier-1': '#7a5b10',
      '--poe-tier-2': '#8a5a20',
      '--poe-tier-3': '#6e6030',
      '--poe-tier-4': '#4a6a35',
      '--poe-tier-5': '#2f6a66',
      '--poe-tier-6': '#345b8a',
      '--poe-tier-7': '#5f3f88',
      '--poe-tier-8': '#555a60',
      '--poe-tier-9': '#44484d',
      '--poe-tier-prefix': '#9a3f3f',
      '--poe-tier-suffix': '#2f5f8e',
      '--poe-tier-implicit': '#5a5f66',
      '--poe-tier-rune': '#1d6672',
      '--poe-tier-pseudo': '#4c4f8a',
      '--poe-tier-crafted': '#4444a0',
      '--poe-tier-corrupted': '#9a3f3f',
      '--poe-tier-explicit': '#55534d'
    },
    dark: {
      '--poe-mod-explicit': '#8c8ce8',
      '--poe-mod-rune': '#a8cad8',
      '--poe-mod-crafted': '#b0b0e6',
      '--poe-mod-fractured': '#c4a46e',
      '--poe-mod-desecrated': '#8cbf92',
      '--poe-mod-sanctified': '#d6b67e',
      '--poe-mod-searing': '#cf6f48',
      '--poe-mod-eater': '#69c2b7',
      '--poe-mod-shaper': '#86a9e8',
      '--poe-mod-elder': '#ac8fe0',
      '--poe-mod-crusader': '#d2b775',
      '--poe-mod-redeemer': '#83c8d4',
      '--poe-mod-hunter': '#93b878',
      '--poe-mod-warlord': '#cc6b61',
      '--poe-mod-synthesised': '#8eafe0',
      '--poe-mod-foulborn': '#b84e84',
      '--poe-mod-prefix': '#e87070',
      '--poe-mod-suffix': '#78a8e8',
      '--poe-mod-corrupt': '#d20000',
      '--poe-rarity-normal': '#c8c8c8',
      '--poe-rarity-magic': '#7996fc',
      '--poe-rarity-rare': '#fcdf54',
      '--poe-rarity-unique': '#ee6815',
      '--poe-rarity-gem': '#1ba29b',
      '--poe-rarity-currency': '#a99c80',
      '--poe-rarity-divination': '#0e8faf',
      '--poe-fire': '#e06a3a',
      '--poe-cold': '#7aa7ff',
      '--poe-lightning': '#e5c07b',
      '--poe-chaos': '#b18cff',
      '--poe-tier-1': '#e8c46a',
      '--poe-tier-2': '#d9a65c',
      '--poe-tier-3': '#c9b47a',
      '--poe-tier-4': '#9fc98d',
      '--poe-tier-5': '#7fc9c0',
      '--poe-tier-6': '#7fa9d8',
      '--poe-tier-7': '#b38ad6',
      '--poe-tier-8': '#a0a0a0',
      '--poe-tier-9': '#8a8a8a',
      '--poe-tier-prefix': '#d98b8b',
      '--poe-tier-suffix': '#7fa9d8',
      '--poe-tier-implicit': '#a0a0a8',
      '--poe-tier-rune': '#b0d8e8',
      '--poe-tier-pseudo': '#b0b8e8',
      '--poe-tier-crafted': '#b4b4ff',
      '--poe-tier-corrupted': '#d98b8b',
      '--poe-tier-explicit': '#b8b2a6'
    }
  };

  const THEME_SPECS = [
    {
      id: 'samaritan',
      label: 'Samaritan',
      description: 'Paper white, charcoal and muted signal red.',
      mode: 'light',
      bg: '#dfddd8',
      panel: '#f4f3ef',
      input: '#e8e6e0',
      top: '#ebe9e4',
      bottom: '#d4d2cc',
      rail: '#18191b',
      brandWell: '#2a2b2e',
      text: '#1c1d1f',
      muted: '#55575b',
      faint: '#6a6c70',
      title: '#121315',
      button: '#212225',
      highlight: '#9e3a34',
      good: '#4d7a59',
      warn: '#8a6a32',
      danger: '#9e3a34'
    },
    {
      id: 'paper',
      label: 'Paper & Ink',
      description: 'Warm ivory paper, umber ink and clay oxblood.',
      mode: 'light',
      bg: '#e4dfd5',
      panel: '#f6f2e9',
      input: '#ece6da',
      top: '#efe9de',
      bottom: '#d8d0c2',
      rail: '#29241f',
      brandWell: '#3a332c',
      text: '#2b2620',
      muted: '#5f584f',
      faint: '#6d665d',
      title: '#211c17',
      button: '#332d27',
      highlight: '#8a4a3c',
      good: '#5a7254',
      warn: '#8a6a36',
      danger: '#9a4338'
    },
    {
      id: 'porcelain',
      label: 'Porcelain',
      description: 'Cool pale grey, slate ink and dusty navy.',
      mode: 'light',
      bg: '#dde0e3',
      panel: '#f3f5f6',
      input: '#e6e9eb',
      top: '#eceef0',
      bottom: '#cfd3d7',
      rail: '#1d2226',
      brandWell: '#2e363b',
      text: '#1f2428',
      muted: '#566067',
      faint: '#657078',
      title: '#171b1f',
      button: '#263038',
      highlight: '#4b6577',
      good: '#4c7a63',
      warn: '#876a3b',
      danger: '#9c4a45'
    },
    {
      id: 'sage',
      label: 'Sage',
      description: 'Pale stone green, moss ink and olive accent.',
      mode: 'light',
      bg: '#dde1d8',
      panel: '#f3f5ef',
      input: '#e6e9e0',
      top: '#eceee6',
      bottom: '#d0d5c9',
      rail: '#23281f',
      brandWell: '#343b2e',
      text: '#22271e',
      muted: '#596152',
      faint: '#65705d',
      title: '#1a1f16',
      button: '#2c3525',
      highlight: '#5f7448',
      good: '#53764f',
      warn: '#86703c',
      danger: '#984d40'
    },
    {
      id: 'frost',
      label: 'Frost',
      description: 'Icy grey-white, charcoal blue and muted teal.',
      mode: 'light',
      bg: '#dde2e6',
      panel: '#f2f5f7',
      input: '#e5eaee',
      top: '#ebeff2',
      bottom: '#ced5db',
      rail: '#1b252c',
      brandWell: '#2b3a44',
      text: '#1d262d',
      muted: '#526069',
      faint: '#60707a',
      title: '#151d23',
      button: '#23333b',
      highlight: '#426b7a',
      good: '#4b7a6d',
      warn: '#866b3c',
      danger: '#9a4b46'
    },
    {
      id: 'weathered',
      label: 'Weathered Stone',
      description: 'Warm soot-brown surfaces, gold-edged controls and parchment text.',
      mode: 'dark',
      bg: '#0a0a0a',
      panel: '#15120e',
      elevated: '#231c12',
      input: '#0b0a08',
      top: '#2b2114',
      bottom: '#080808',
      rail: '#0a0908',
      brandWell: '#241c11',
      text: '#d5c8a7',
      muted: '#a59a80',
      faint: '#7c745c',
      title: '#ecdbb5',
      button: '#3b2a17',
      buttonText: '#f2e2bd',
      highlight: '#c58a3f',
      good: '#8fa87e',
      warn: '#d4a157',
      danger: '#c37d6a',
      stroke: '#3c2d19',
      strokeStrong: '#ad5e1c',
      buttonLine: '#6e421c',
      buttonLineStrong: '#ad5e1c',
      buttonImage: 'linear-gradient(180deg, rgba(245, 220, 172, 0.16), rgba(120, 72, 28, 0.08) 48%, rgba(0, 0, 0, 0.18))',
      buttonShadow: 'inset 0 1px 0 rgba(248, 225, 176, 0.18), inset 0 -1px 0 rgba(0, 0, 0, 0.42), 0 1px 2px rgba(0, 0, 0, 0.35)',
      glow2: '#5a3a1b'
    },
    {
      id: 'blue',
      label: 'Nyxih Blue',
      description: 'Deep slate blue with matte blue buttons and currency-toned highlights.',
      mode: 'dark',
      bg: '#07080a',
      panel: '#101318',
      input: '#0a0c10',
      top: '#171b22',
      bottom: '#090b0e',
      rail: '#0c0f13',
      brandWell: '#20242b',
      text: '#d6d3cc',
      muted: '#9aa1ab',
      faint: '#6f7681',
      title: '#e5e1d8',
      button: '#476c90',
      highlight: '#a99c80',
      good: '#86b892',
      warn: '#c9855a',
      danger: '#c47c7c'
    },
    {
      id: 'graphite',
      label: 'Graphite',
      description: 'Neutral charcoal layers and muted silver.',
      mode: 'dark',
      bg: '#0d0f10',
      panel: '#181b1e',
      input: '#111417',
      top: '#222629',
      bottom: '#0f1113',
      rail: '#121517',
      brandWell: '#2a2f33',
      text: '#d5d9dc',
      muted: '#9ca4aa',
      faint: '#727a80',
      title: '#eceff1',
      button: '#8d989f',
      highlight: '#aab4bc',
      good: '#86ad8f',
      warn: '#c9af78',
      danger: '#c27d79'
    },
    {
      id: 'noir',
      label: 'Noir',
      description: 'Near-black monochrome, bone text, quiet silver.',
      mode: 'dark',
      bg: '#080808',
      panel: '#121212',
      input: '#0c0c0c',
      top: '#1b1b1b',
      bottom: '#0a0a0a',
      rail: '#0d0d0d',
      brandWell: '#262626',
      text: '#dad7d0',
      muted: '#a3a09a',
      faint: '#77746f',
      title: '#f0ede6',
      button: '#a8a49b',
      highlight: '#b8b4ab',
      good: '#8fae90',
      warn: '#c9b383',
      danger: '#c07b75'
    },
    {
      id: 'brass',
      label: 'Warm Brass',
      description: 'Espresso charcoal, antique brass and cream.',
      mode: 'dark',
      bg: '#090806',
      panel: '#13110d',
      input: '#0c0a08',
      top: '#1c1813',
      bottom: '#0a0907',
      rail: '#0e0c09',
      brandWell: '#2a251d',
      text: '#ddd7cd',
      muted: '#a7a099',
      faint: '#7d766d',
      title: '#ece4d6',
      button: '#a38a5c',
      highlight: '#b49a6a',
      good: '#8aa98d',
      warn: '#c9ad76',
      danger: '#c27f73'
    },
    {
      id: 'wraeclast',
      label: 'Wraeclast',
      description: 'Soot and leather, old gold and blood red.',
      mode: 'dark',
      bg: '#080807',
      panel: '#141412',
      input: '#0c0c0b',
      top: '#1d1c18',
      bottom: '#090908',
      rail: '#0e0e0c',
      brandWell: '#242019',
      text: '#d0c8b9',
      muted: '#9c9382',
      faint: '#6d665a',
      title: '#e4dccb',
      button: '#6f624a',
      buttonText: '#f3eee3',
      highlight: '#9a8a63',
      good: '#7f9066',
      warn: '#b99d64',
      danger: '#9e5142'
    },
    {
      id: 'amethyst',
      label: 'Amethyst',
      description: 'Dusty violet dusk with a muted lilac accent.',
      mode: 'dark',
      bg: '#08070b',
      panel: '#13101a',
      input: '#0b0910',
      top: '#191520',
      bottom: '#09070d',
      rail: '#0e0b12',
      brandWell: '#262033',
      text: '#d9d4e2',
      muted: '#a29bae',
      faint: '#776f85',
      title: '#ece7f4',
      button: '#9583b8',
      highlight: '#a391c7',
      good: '#8ab094',
      warn: '#cdb07a',
      danger: '#c47f86'
    },
    {
      id: 'ember',
      label: 'Ember',
      description: 'Warm charcoal, burnt rust and bone.',
      mode: 'dark',
      bg: '#0b0908',
      panel: '#171311',
      input: '#0f0c0b',
      top: '#211b18',
      bottom: '#0c0a09',
      rail: '#110e0c',
      brandWell: '#2b231e',
      text: '#ded4cb',
      muted: '#a99d93',
      faint: '#7d7269',
      title: '#efe4d9',
      button: '#9c5d44',
      highlight: '#b97357',
      good: '#91aa8b',
      warn: '#c8a877',
      danger: '#bd6b65'
    },
    {
      id: 'forest',
      label: 'Forest',
      description: 'Deep green-black, moss and ivory.',
      mode: 'dark',
      bg: '#070a08',
      panel: '#101611',
      input: '#0a0f0b',
      top: '#182019',
      bottom: '#080c09',
      rail: '#0b100c',
      brandWell: '#202b22',
      text: '#d4dbd0',
      muted: '#99a596',
      faint: '#6f7c6d',
      title: '#e5ebdf',
      button: '#7d936b',
      highlight: '#8ba179',
      good: '#8fb08a',
      warn: '#c3b37c',
      danger: '#bd7b73'
    },
    {
      id: 'copper',
      label: 'Copper',
      description: 'Dark umber, matte copper and cream.',
      mode: 'dark',
      bg: '#0a0807',
      panel: '#16120f',
      input: '#0e0b0a',
      top: '#1f1a16',
      bottom: '#0b0908',
      rail: '#100d0b',
      brandWell: '#2a221c',
      text: '#dfd5ca',
      muted: '#aa9e92',
      faint: '#7f7469',
      title: '#f0e6da',
      button: '#8b5e46',
      highlight: '#b58568',
      good: '#93aa8c',
      warn: '#c9ae7d',
      danger: '#bf7770'
    },
    {
      id: 'wine',
      label: 'Wine',
      description: 'Oxblood dusk, dusty rose and bone.',
      mode: 'dark',
      bg: '#0a0708',
      panel: '#171013',
      input: '#0e090b',
      top: '#21171b',
      bottom: '#0b0809',
      rail: '#110c0e',
      brandWell: '#2b1e23',
      text: '#ded2d4',
      muted: '#aa999d',
      faint: '#7f6f73',
      title: '#f0e3e5',
      button: '#8f5f68',
      highlight: '#ad7d85',
      good: '#94aa90',
      warn: '#c9ae7f',
      danger: '#c0747a'
    }
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function normalizeHex(value, fallback = '#000000') {
    const text = String(value || '').trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(text)) return text;
    if (/^#[0-9a-f]{3}$/.test(text)) {
      return `#${text.slice(1).split('').map((char) => char + char).join('')}`;
    }
    return fallback;
  }

  function hexToRgb(hex) {
    const value = normalizeHex(hex);
    const number = Number.parseInt(value.slice(1), 16);
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
  }

  function rgbToHex(red, green, blue) {
    return `#${[red, green, blue]
      .map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, '0'))
      .join('')}`;
  }

  function mixHex(from, to, amount) {
    const t = clamp(Number(amount) || 0, 0, 1);
    const a = hexToRgb(from);
    const b = hexToRgb(to);
    return rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  }

  function rgba(hex, alpha) {
    const [red, green, blue] = hexToRgb(hex);
    const a = Math.round(clamp(Number(alpha), 0, 1) * 1000) / 1000;
    return `rgba(${red}, ${green}, ${blue}, ${a})`;
  }

  function channels(hex) {
    return hexToRgb(hex).join(' ');
  }

  function luminance(hex) {
    const [red, green, blue] = hexToRgb(hex).map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }

  function contrastRatio(a, b) {
    const la = luminance(a);
    const lb = luminance(b);
    const light = Math.max(la, lb);
    const dark = Math.min(la, lb);
    return (light + 0.05) / (dark + 0.05);
  }

  function contrastInk(background) {
    const dark = '#171614';
    const light = '#f4f1ea';
    return contrastRatio(background, light) >= contrastRatio(background, dark) ? light : dark;
  }

  function buildTokens(spec) {
    const light = spec.mode === 'light';
    const ink = light ? '#141414' : '#ffffff';
    const panel = spec.panel;
    const top = spec.top;
    const bottom = spec.bottom;
    const button = spec.button;
    const buttonFg = spec.buttonText || contrastInk(button);
    const buttonHover = light ? mixHex(button, '#000000', 0.1) : mixHex(button, '#ffffff', 0.1);
    const buttonActive = light ? mixHex(button, '#000000', 0.2) : mixHex(button, '#000000', 0.16);
    const buttonLine = spec.buttonLine || rgba(button, light ? 0.42 : 0.38);
    const buttonLineStrong = spec.buttonLineStrong || rgba(button, light ? 0.72 : 0.58);
    const highlight = spec.highlight;
    const highlightBright = light ? mixHex(highlight, '#000000', 0.12) : mixHex(highlight, '#ffffff', 0.18);
    const railText = spec.railText || '#dedbd4';
    const railMuted = spec.railMuted || '#a19d95';
    const railFaint = spec.railFaint || '#7e7a73';
    const railActive = light ? mixHex(highlight, '#ffffff', 0.42) : highlightBright;
    const selection = rgba(highlight, light ? 0.22 : 0.28);
    const stroke = spec.stroke || rgba(ink, light ? 0.14 : 0.08);
    const strokeStrong = spec.strokeStrong || rgba(ink, light ? 0.26 : 0.16);
    const glow1 = rgba(highlight, light ? 0.1 : 0.08);
    const glow2 = rgba(
      spec.glow2 || (light ? mixHex(highlight, '#ffffff', 0.35) : '#5c7092'),
      light ? 0.07 : 0.12
    );
    return {
      '--bg': spec.bg,
      '--glass': rgba(panel, light ? 0.94 : 0.88),
      '--glass-2': rgba(mixHex(panel, top, 0.32), light ? 0.88 : 0.72),
      '--glass-3': rgba(mixHex(panel, top, 0.42), light ? 0.78 : 0.56),
      '--surface-input': spec.input,
      '--surface-panel': panel,
      '--surface-solid': mixHex(panel, spec.bg, light ? 0.18 : 0.5),
      '--surface-top': top,
      '--surface-bottom': bottom,
      '--surface-well': mixHex(spec.input, spec.bg, light ? 0.2 : 0.35),
      '--surface-panel-2': spec.elevated || mixHex(panel, top, 0.35),
      '--surface-panel-3': spec.elevated || mixHex(panel, top, 0.58),
      '--surface-deep': mixHex(panel, bottom, 0.55),
      '--surface-brand-well': spec.brandWell,
      '--surface-glow': glow1,
      '--surface-glow-2': glow2,
      '--surface-head-rgb': channels(top),
      '--surface-tail-rgb': channels(bottom),
      '--surface-side-rgb': channels(light ? mixHex(panel, top, 0.35) : spec.rail),
      '--surface-side-tail-rgb': channels(spec.bg),
      '--surface-toast-rgb': channels(light ? mixHex(panel, top, 0.2) : panel),
      '--stroke': stroke,
      '--stroke-strong': strokeStrong,
      '--hover-1': rgba(light ? '#000000' : '#ffffff', light ? 0.035 : 0.04),
      '--hover-2': rgba(light ? '#000000' : '#ffffff', light ? 0.07 : 0.075),
      '--hover-3': rgba(light ? '#000000' : '#ffffff', light ? 0.11 : 0.11),
      '--well-bg': rgba('#000000', light ? 0.045 : 0.28),
      '--track-bg': rgba('#000000', light ? 0.07 : 0.32),
      '--inset-hi': light
        ? 'inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 1px 2px rgba(20, 20, 20, 0.05)'
        : 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      '--shadow': light
        ? '0 18px 44px rgba(20, 20, 20, 0.16), 0 2px 8px rgba(20, 20, 20, 0.08)'
        : '0 24px 60px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35)',
      '--title': spec.title,
      '--heading': spec.title,
      '--text': spec.text,
      '--muted': spec.muted,
      '--faint': spec.faint,
      '--good': spec.good,
      '--warn': spec.warn,
      '--danger': spec.danger,
      '--good-soft': rgba(spec.good, light ? 0.11 : 0.12),
      '--warn-soft': rgba(spec.warn, light ? 0.12 : 0.12),
      '--danger-soft': rgba(spec.danger, light ? 0.11 : 0.12),
      '--good-line': rgba(spec.good, light ? 0.42 : 0.4),
      '--warn-line': rgba(spec.warn, light ? 0.42 : 0.4),
      '--danger-line': rgba(spec.danger, light ? 0.42 : 0.4),
      '--guide-passive': light ? '#7a5900' : '#e6c37a',
      '--guide-spirit': light ? '#1c5f9e' : '#7cb8e8',
      '--info': light ? '#2f5f9e' : '#8db4ff',
      '--info-soft': rgba(light ? '#2f5f9e' : '#8db4ff', light ? 0.11 : 0.13),
      '--overlay-backdrop': light ? 'rgba(20, 20, 20, 0.32)' : 'rgba(0, 0, 0, 0.58)',
      '--overlay-panel': mixHex(panel, top, light ? 0.18 : 0.28),
      '--shadow-menu': light
        ? '0 14px 34px rgba(20, 20, 20, 0.18), 0 2px 6px rgba(20, 20, 20, 0.08)'
        : '0 14px 34px rgba(0, 0, 0, 0.55), 0 2px 6px rgba(0, 0, 0, 0.35)',
      '--slider-track': light ? 'rgba(20, 20, 20, 0.14)' : 'rgba(255, 255, 255, 0.12)',
      '--slider-thumb': light ? '#ffffff' : '#cfcbc4',
      '--slider-tick': light ? 'rgba(20, 20, 20, 0.32)' : 'rgba(255, 255, 255, 0.28)',
      ...POE_TOKENS[spec.mode],
      '--currency-text': POE_TOKENS[spec.mode]['--poe-rarity-currency'],
      '--highlight': highlight,
      '--highlight-bright': highlightBright,
      '--highlight-soft': rgba(highlight, light ? 0.11 : 0.14),
      '--highlight-line': rgba(highlight, light ? 0.38 : 0.34),
      '--brass': highlight,
      '--brass-bright': highlightBright,
      '--brass-soft': rgba(highlight, light ? 0.11 : 0.14),
      '--brass-line': rgba(highlight, light ? 0.38 : 0.34),
      '--selection-bg': selection,
      '--focus-ring': rgba(highlight, light ? 0.55 : 0.5),
      '--button-bg': button,
      '--button-bg-hover': buttonHover,
      '--button-bg-active': buttonActive,
      '--button-fg': buttonFg,
      '--button-soft': rgba(button, light ? 0.13 : 0.16),
      '--button-soft-hover': rgba(button, light ? 0.2 : 0.24),
      '--button-line': buttonLine,
      '--button-line-strong': buttonLineStrong,
      '--button-image': spec.buttonImage || 'none',
      '--button-shadow': spec.buttonShadow || 'none',
      '--rail-bg': spec.rail,
      '--rail-text': railText,
      '--rail-muted': railMuted,
      '--rail-faint': railFaint,
      '--rail-active': railActive,
      '--rail-active-soft': rgba(highlight, 0.18),
      '--rail-hover': 'rgba(255, 255, 255, 0.06)',
      '--rail-border': 'rgba(255, 255, 255, 0.08)',
      '--rail-brand-bg': spec.brandWell,
      '--rail-brand-border': 'rgba(255, 255, 255, 0.14)',
      '--shell-bg':
        'radial-gradient(120% 70% at 100% -10%, var(--glow-1), transparent 58%), ' +
        'radial-gradient(90% 60% at -10% 110%, var(--glow-2), transparent 62%), ' +
        'linear-gradient(178deg, var(--surface-panel-3), var(--surface-input))',
      '--shell-lip': light ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.16)',
      '--glow-1': glow1,
      '--glow-2': glow2,
      '--scroll-thumb': rgba(highlight, light ? 0.36 : 0.34),
      '--scroll-thumb-hover': rgba(highlightBright, light ? 0.55 : 0.58)
    };
  }

  const THEME_MAP = new Map(THEME_SPECS.map((spec) => [spec.id, spec]));
  const THEME_LIST = THEME_SPECS.map((spec) => {
    const light = spec.mode === 'light';
    return {
      id: spec.id,
      label: spec.label,
      description: spec.description,
      mode: spec.mode,
      swatch: [spec.bg, spec.panel, light ? spec.button : spec.highlight, spec.highlight],
      roles: {
        title: spec.title,
        text: spec.text,
        button: spec.button,
        highlight: spec.highlight
      }
    };
  });
  const THEME_IDS = THEME_LIST.map((theme) => theme.id);
  const THEME_BY_ID = new Map(THEME_LIST.map((theme) => [theme.id, theme]));

  function paletteFor(modeOrTheme) {
    const mode = modeOrTheme === 'light' || modeOrTheme === 'dark'
      ? modeOrTheme
      : (THEME_BY_ID.get(modeOrTheme)?.mode || 'dark');
    return PALETTES[mode];
  }

  function migrateThemeId(value) {
    const text = String(value || '').trim().toLowerCase();
    if (THEME_IDS.includes(text)) return text;
    if (LEGACY_THEME_IDS[text]) return LEGACY_THEME_IDS[text];
    return DEFAULT_THEME;
  }

  function normalizeThemeId(value) {
    return migrateThemeId(value);
  }

  function normalizeThemeRoles(value, themeId) {
    const theme = THEME_BY_ID.get(normalizeThemeId(themeId)) || THEME_BY_ID.get(DEFAULT_THEME);
    const palette = paletteFor(theme.mode);
    const allowed = new Map(palette.map((entry) => [entry.hex.toLowerCase(), entry]));
    const out = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    for (const role of ROLES) {
      const entry = value[role.key];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const color = normalizeHex(entry.color, '');
      if (!color || !allowed.has(color)) continue;
      const intensity = Number.isFinite(Number(entry.intensity))
        ? Math.round(clamp(Number(entry.intensity), 0, 100))
        : 100;
      out[role.key] = { color, intensity };
    }
    return out;
  }

  function nearestPaletteColor(themeId, roleKey) {
    const theme = THEME_BY_ID.get(normalizeThemeId(themeId)) || THEME_BY_ID.get(DEFAULT_THEME);
    const target = theme.roles[roleKey] || theme.roles.text;
    const palette = paletteFor(theme.mode);
    const [tr, tg, tb] = hexToRgb(target);
    let best = palette[0];
    let bestDistance = Infinity;
    for (const entry of palette) {
      const [r, g, b] = hexToRgb(entry.hex);
      const distance = (r - tr) ** 2 * 0.3 + (g - tg) ** 2 * 0.59 + (b - tb) ** 2 * 0.11;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = entry;
      }
    }
    return best;
  }

  function resolveTheme(themeIdValue, roleValues) {
    const id = normalizeThemeId(themeIdValue);
    const spec = THEME_MAP.get(id) || THEME_MAP.get(DEFAULT_THEME);
    const catalog = THEME_BY_ID.get(spec.id);
    const vars = buildTokens(spec);
    const overrides = normalizeThemeRoles(roleValues, spec.id);
    const light = spec.mode === 'light';
    const roles = {
      title: spec.title,
      text: spec.text,
      button: spec.button,
      highlight: spec.highlight
    };

    if (overrides.title) {
      const value = mixHex(spec.title, overrides.title.color, overrides.title.intensity / 100);
      vars['--title'] = value;
      vars['--heading'] = value;
      roles.title = value;
    }
    if (overrides.text) {
      const t = overrides.text.intensity / 100;
      const value = mixHex(spec.text, overrides.text.color, t);
      vars['--text'] = value;
      vars['--muted'] = mixHex(spec.muted, mixHex(value, spec.panel, light ? 0.36 : 0.4), t);
      vars['--faint'] = mixHex(spec.faint, mixHex(value, spec.panel, light ? 0.56 : 0.6), t);
      roles.text = value;
    }
    if (overrides.button) {
      const t = overrides.button.intensity / 100;
      const value = mixHex(spec.button, overrides.button.color, t);
      const fg = spec.buttonText && t === 0 ? spec.buttonText : contrastInk(value);
      vars['--button-bg'] = value;
      vars['--button-bg-hover'] = light ? mixHex(value, '#000000', 0.1) : mixHex(value, '#ffffff', 0.1);
      vars['--button-bg-active'] = light ? mixHex(value, '#000000', 0.2) : mixHex(value, '#000000', 0.16);
      vars['--button-fg'] = fg;
      vars['--button-soft'] = rgba(value, light ? 0.13 : 0.16);
      vars['--button-soft-hover'] = rgba(value, light ? 0.2 : 0.24);
      vars['--button-line'] = rgba(value, light ? 0.42 : 0.38);
      vars['--button-line-strong'] = rgba(value, light ? 0.72 : 0.58);
      roles.button = value;
    }
    if (overrides.highlight) {
      const t = overrides.highlight.intensity / 100;
      const value = mixHex(spec.highlight, overrides.highlight.color, t);
      const bright = light ? mixHex(value, '#000000', 0.12) : mixHex(value, '#ffffff', 0.18);
      const soft = rgba(value, light ? 0.11 : 0.14);
      const line = rgba(value, light ? 0.38 : 0.34);
      const glow1 = rgba(value, light ? 0.1 : 0.08);
      const glow2 = rgba(light ? mixHex(value, '#ffffff', 0.35) : '#5c7092', light ? 0.07 : 0.12);
      Object.assign(vars, {
        '--highlight': value,
        '--highlight-bright': bright,
        '--highlight-soft': soft,
        '--highlight-line': line,
        '--brass': value,
        '--brass-bright': bright,
        '--brass-soft': soft,
        '--brass-line': line,
        '--selection-bg': rgba(value, light ? 0.22 : 0.28),
        '--focus-ring': rgba(value, light ? 0.55 : 0.5),
        '--rail-active': light ? mixHex(value, '#ffffff', 0.42) : bright,
        '--rail-active-soft': rgba(value, 0.18),
        '--glow-1': glow1,
        '--glow-2': glow2,
        '--surface-glow': glow1,
        '--surface-glow-2': glow2,
        '--scroll-thumb': rgba(value, light ? 0.36 : 0.34),
        '--scroll-thumb-hover': rgba(bright, light ? 0.55 : 0.58)
      });
      roles.highlight = value;
    }
    return {
      id: spec.id,
      label: catalog.label,
      description: catalog.description,
      mode: spec.mode,
      swatch: catalog.swatch,
      vars,
      roles,
      overrides
    };
  }

  return {
    DEFAULT_THEME,
    ROLES,
    PALETTES,
    THEMES: THEME_LIST,
    THEME_IDS,
    LEGACY_THEME_IDS,
    migrateThemeId,
    normalizeThemeId,
    normalizeThemeRoles,
    nearestPaletteColor,
    paletteFor,
    resolveTheme,
    buildTokens,
    mixHex,
    rgba,
    contrastRatio,
    luminance
  };
});
