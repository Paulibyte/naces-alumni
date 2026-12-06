// Turns the two brand colours chosen in Settings into the shades the app uses.

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
export const isHex = (h) => /^#[0-9a-f]{6}$/i.test(h || '');

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('');
/** t > 0 mixes towards white, t < 0 towards black */
function mix(hex, t) {
  const c = rgb(hex);
  return toHex(c.map((v) => (t >= 0 ? v + (255 - v) * t : v * (1 + t))));
}

function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contrast of white text on this colour (WCAG ratio, 1–21) */
export const contrastWithWhite = (hex) => 1.05 / (luminance(hex) + 0.05);

export function themeVars(s) {
  const p = isHex(s.primary_color) ? s.primary_color : '#0f5132';
  const a = isHex(s.accent_color) ? s.accent_color : '#b8860b';
  return {
    '--green': p,
    '--green-2': mix(p, 0.14),
    '--green-dark': mix(p, -0.35),
    '--green-soft': mix(p, 0.9),
    '--gold': a,
    '--gold-soft': mix(a, 0.88),
  };
}
