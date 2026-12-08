import type { CSSProperties } from 'react';

export const defaultAccents = { light: '#08785b', dark: '#b94353' };
export type AccentColors = typeof defaultAccents;

export function readAccents(): AccentColors {
  try {
    const saved = JSON.parse(localStorage.getItem('ms_erp_accents') || '{}');
    const valid = (color: unknown) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
    return {
      light: valid(saved.light) ? saved.light : defaultAccents.light,
      dark: valid(saved.dark) ? saved.dark : defaultAccents.dark,
    };
  } catch {
    return { ...defaultAccents };
  }
}

// Bright custom colors are darkened for filled controls with white labels.
function buttonColor(color: string) {
  const channels = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const luminance = () => channels.reduce((sum, channel, i) => {
    const v = channel / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
  while (luminance() > 0.18) channels.forEach((value, i) => { channels[i] = Math.floor(value * 0.94); });
  return '#' + channels.map(v => v.toString(16).padStart(2, '0')).join('');
}

export function workspacePalette(color: string, dark: boolean): CSSProperties {
  const base = buttonColor(color);
  const mix = (weight: number, other: string) => `color-mix(in srgb, ${base} ${weight}%, ${other})`;
  const surface = dark ? '#20262c' : '#ffffff';
  const colors: Record<number, string> = {
    50: mix(dark ? 17 : 6, surface), 100: mix(dark ? 26 : 12, surface),
    200: mix(dark ? 47 : 24, surface), 300: mix(45, '#fff'), 400: mix(70, '#fff'),
    500: base, 600: base, 700: dark ? mix(42, '#fff') : mix(86, '#000'),
    800: dark ? mix(30, '#fff') : mix(70, '#000'), 900: dark ? mix(20, '#fff') : mix(52, '#000'),
    950: dark ? mix(10, '#fff') : mix(36, '#000'),
  };
  const vars: Record<string, string> = { '--erp-accent': base, '--erp-accent-hover': mix(84, '#000'),
    '--erp-ink': dark ? '#f2f4f4' : '#15241f', '--erp-canvas': dark ? '#171c21' : '#f4f7f6',
    '--atlas-paper': dark ? '#20262c' : '#ffffff', '--atlas-raised': dark ? '#2a3239' : '#edf3f0',
    '--atlas-line': dark ? '#3e4851' : '#d7e2dc', '--atlas-muted': dark ? '#b9c7cd' : '#50645b',
    '--atlas-link': dark ? mix(36, '#ffffff') : mix(87, '#081c15') };
  for (const family of ['teal', 'emerald', 'green', 'indigo', 'purple', 'violet']) {
    for (const [step, value] of Object.entries(colors)) vars[`--color-${family}-${step}`] = value;
  }
  return vars as CSSProperties;
}
