// Apariencia y accesibilidad: color de acento, tamaño, densidad, movimiento, contraste y tipografía.
// El color elegido se ajusta solo para que el texto cumpla el contraste de WCAG (4,5:1, o 7:1 con «más contraste»).
import type { Settings } from './types';

export interface Appearance {
  /** Color de acento (hex) o 'project' para usar el color del proyecto activo. */
  accent?: string;
  /** Tamaño de toda la interfaz (1 = 100 %). */
  scale?: number;
  density?: 'comfortable' | 'compact';
  /** 'system' respeta «Efectos de animación» de Windows; 'reduce' los quita siempre. */
  motion?: 'system' | 'reduce';
  /** 'more': textos y bordes más marcados, enlaces subrayados, contraste AAA. */
  contrast?: 'normal' | 'more';
  /** 'legible': tipografía con letras más diferenciadas y algo más de espacio. */
  font?: 'system' | 'legible';
}

export const ACCENTS: { id: string; name: string; hex: string }[] = [
  { id: 'violeta', name: 'Violeta', hex: '#7c5cff' },
  { id: 'azul', name: 'Azul', hex: '#3b82f6' },
  { id: 'turquesa', name: 'Turquesa', hex: '#14b8a6' },
  { id: 'verde', name: 'Verde', hex: '#22c55e' },
  { id: 'ambar', name: 'Ámbar', hex: '#f59e0b' },
  { id: 'coral', name: 'Coral', hex: '#f97316' },
  { id: 'rosa', name: 'Rosa', hex: '#ec4899' },
  { id: 'rojo', name: 'Rojo', hex: '#ef4444' },
];
export const SCALES = [0.9, 1, 1.1, 1.25, 1.5];
export const DEFAULT_APPEARANCE: Required<Appearance> = { accent: '#7c5cff', scale: 1, density: 'comfortable', motion: 'system', contrast: 'normal', font: 'system' };

// ---------- Color ----------
type RGB = [number, number, number];
export function hexToRgb(hex: string): RGB | null {
  const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}
const toHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Luminancia relativa (WCAG). */
export function luminance(c: RGB) {
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const x = hexToRgb(a), y = hexToRgb(b);
  if (!x || !y) return 1;
  const [l1, l2] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (l1 + 0.05) / (l2 + 0.05);
}
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** Acerca un color a blanco o negro hasta que tenga el contraste pedido con el fondo. */
export function ensureContrast(hex: string, bg: string, min: number) {
  const c = hexToRgb(hex), b = hexToRgb(bg);
  if (!c || !b) return hex;
  const target: RGB = luminance(b) < 0.4 ? [255, 255, 255] : [0, 0, 0];
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const out = toHex(mix(c, target, t));
    if (contrast(out, bg) >= min) return out;
  }
  return toHex(target);
}

/** Variables de color a partir del acento y del fondo del tema. */
export function accentTokens(hex: string, theme: 'dark' | 'light', more = false) {
  const rgb = hexToRgb(hex) ?? hexToRgb(DEFAULT_APPEARANCE.accent)!;
  const base = toHex(rgb);
  // Fondos sobre los que va texto de acento: panel, fondo secundario y el tinte suave del propio acento.
  const panel = theme === 'dark' ? (more ? '#000000' : '#191b22') : '#ffffff';
  const bg2 = theme === 'dark' ? (more ? '#0a0a0d' : '#14161c') : (more ? '#f2f3f6' : '#eceef3');
  const tint = toHex(mix(hexToRgb(theme === 'dark' ? panel : bg2)!, rgb, 0.2));
  const readable = (c: string) => [panel, bg2, tint].reduce((x, bg) => ensureContrast(x, bg, more ? 7 : 4.5), c);
  const [h, s, l] = rgbToHsl(rgb);
  void l;
  // Rellenos (botones): con texto blanco si llega a 4,5:1; si no, se oscurece un poco o se usa texto oscuro.
  // Se conserva el color: texto blanco si se lee (4,5:1), si no texto oscuro; solo se oscurece si ninguno de los dos llega.
  let fill = base;
  let on = '#ffffff';
  if (contrast('#ffffff', base) < 4.5) {
    if (contrast('#111318', base) >= 4.5) on = '#111318';
    else fill = ensureContrast(base, '#ffffff', 4.5);
  }
  const second = toHex(hslToRgb((h + 32) % 360, Math.min(1, s * 1.05), l));
  return {
    '--accent': fill,
    '--accent2': second,
    '--on-accent': on,
    '--accent-text': readable(base),
    '--accent2-text': readable(second),
    '--accent-soft': `color-mix(in srgb, ${base} ${theme === 'dark' ? 16 : 11}%, transparent)`,
    '--accent-line': `color-mix(in srgb, ${base} 38%, transparent)`,
    '--accent-glow': `color-mix(in srgb, ${base} 40%, transparent)`,
  };
}

export const resolveTheme = (t: Settings['theme']): 'dark' | 'light' =>
  t === 'system' ? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;

/** Aplica tema y apariencia a toda la app. */
export function applyAppearance(settings: Settings, projectColor?: string) {
  if (typeof document === 'undefined') return;
  const a = { ...DEFAULT_APPEARANCE, ...(settings.appearance ?? {}) };
  const theme = resolveTheme(settings.theme);
  const prefersMore = typeof matchMedia !== 'undefined' && matchMedia('(prefers-contrast: more)').matches;
  const more = a.contrast === 'more' || prefersMore;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.density = a.density;
  root.dataset.motion = a.motion;
  root.dataset.contrast = more ? 'more' : 'normal';
  root.dataset.font = a.font;
  const accent = a.accent === 'project' ? projectColor ?? DEFAULT_APPEARANCE.accent : a.accent;
  for (const [k, v] of Object.entries(accentTokens(accent, theme, more))) root.style.setProperty(k, v);
  const scale = Math.min(2, Math.max(0.8, a.scale || 1));
  (root.style as CSSStyleDeclaration & { zoom: string }).zoom = scale === 1 ? '' : String(scale);
}
