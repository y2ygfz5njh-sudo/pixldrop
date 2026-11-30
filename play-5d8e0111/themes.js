export const THEMES = {
  gameboy:  { name: 'Game Boy Green', bg: '#0B0F0C', panel: '#141A15', panel2: '#1C241D', line: '#2E3A30', text: '#EAF5DC', muted: '#A3B89F', screen: '#C9DDA2', accent: '#B6F35C' },
  dark:     { name: 'Dark',           bg: '#111214', panel: '#1B1D21', panel2: '#24272C', line: '#3A3E46', text: '#F2F2F3', muted: '#A9ADB5', screen: '#E6E8EC', accent: '#7DB4FF' },
  light:    { name: 'Light',          bg: '#F6F5EF', panel: '#FFFFFF', panel2: '#EFEDE4', line: '#CFCBBE', text: '#1A1C18', muted: '#565B52', screen: '#E3EDCF', accent: '#2F7D3A' },
  sunset:   { name: 'Sunset',         bg: '#1E1220', panel: '#2A1830', panel2: '#36203C', line: '#55345C', text: '#FFE9DC', muted: '#E0B8B0', screen: '#FFD9B8', accent: '#FF9A4D' },
  neon:     { name: 'Neon',           bg: '#07060F', panel: '#120F24', panel2: '#1A1633', line: '#3A3370', text: '#F1EEFF', muted: '#B4ACE0', screen: '#D8D2FF', accent: '#FF4FD8' },
  pocket:   { name: 'Pocket Gray',    bg: '#C5C7BD', panel: '#D8DACF', panel2: '#CBCDC2', line: '#7E8177', text: '#1F211C', muted: '#43463F', screen: '#E5E7DC', accent: '#3B4A8A' },
  contrast: { name: 'High Contrast',  bg: '#000000', panel: '#000000', panel2: '#141414', line: '#FFFFFF', text: '#FFFFFF', muted: '#F0F0F0', screen: '#FFFFFF', accent: '#FFE600' }
};

export const ACCENTS = ['#B6F35C', '#4FD1B5', '#7DB4FF', '#A78BFA', '#FF6F9F', '#FF9A4D', '#FFE600', '#2F7D3A'];

export const DEFAULT_SETTINGS = {
  theme: 'gameboy', accent: null, textSize: 'm', galleryLayout: 'grid',
  highContrast: false, reducedMotion: false,
  banner: { pattern: 'checker', color: '#B6F35C' }
};

const SIZES = { s: '15px', m: '17px', l: '19px', xl: '22px' };

function luminance(hex) {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrastRatio(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Apply settings to the page. Returns the accent actually used. */
export function applySettings(s, root = document.documentElement) {
  const t = THEMES[s.theme] || THEMES.gameboy;
  let accent = s.theme === 'contrast' ? t.accent : (s.accent || t.accent);
  // keep accent readable as text on this background
  if (contrastRatio(accent, t.bg) < 3) accent = t.accent;
  const onAccent = contrastRatio('#0B0F0C', accent) >= contrastRatio('#FFFFFF', accent) ? '#0B0F0C' : '#FFFFFF';
  const vars = { bg: t.bg, panel: t.panel, panel2: t.panel2, line: t.line, text: t.text, muted: t.muted, screen: t.screen, accent, 'on-accent': onAccent };
  if (s.highContrast) { vars.muted = t.text; vars.line = t.text; }
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty('--' + k, v));
  root.style.setProperty('--base', SIZES[s.textSize] || SIZES.m);
  root.dataset.motion = s.reducedMotion ? 'reduce' : 'full';
  root.dataset.layout = s.galleryLayout;
  root.style.colorScheme = luminance(t.bg) < 0.4 ? 'dark' : 'light';
  return accent;
}
