// Genera src/data/brandIcons.ts con los logotipos oficiales que usa la app (solo esos, para no cargar librerías enteras).
// Fuentes: simple-icons (CC0, https://simpleicons.org) y @lobehub/icons-static-svg (MIT, https://lobehub.com/icons).
// Las marcas pertenecen a sus dueños; aquí solo se usan para identificar cada servicio.
// Uso: node scripts/brand-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const lobe = (name) => {
  const svg = fs.readFileSync(path.join(root, 'node_modules/@lobehub/icons-static-svg/icons', name + '.svg'), 'utf8');
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>.*?<\/title>/, '');
};
const simple = (key) => { const i = si[key]; if (!i) throw new Error('Falta ' + key); return { path: i.path, hex: '#' + i.hex }; };

// LinkedIn no permite su logo en colecciones de iconos: es su «in» oficial, dibujado en su color de marca.
const LINKEDIN = 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.71 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';

// Cada icono: `svg` (contenido de un viewBox 0 0 24 24). `tile` = fondo de icono de app con el glifo encima en blanco.
// `back` = relleno blanco detrás para los logos con huecos (el triángulo de YouTube, la «f» de Facebook…).
const icons = {
  // Redes
  instagram: { title: 'Instagram', tile: 'ig', glyph: simple('siInstagram').path },
  tiktok: { title: 'TikTok', tile: '#000000', glyph: simple('siTiktok').path, tiktok: true },
  x: { title: 'X', tile: '#000000', glyph: simple('siX').path },
  youtube: { title: 'YouTube', fill: '#FF0000', path: simple('siYoutube').path, back: 'M8.5 7.5h8v9h-8z' },
  linkedin: { title: 'LinkedIn', fill: '#0A66C2', path: LINKEDIN, back: 'M2 2h20v20H2z' },
  bluesky: { title: 'Bluesky', tile: '#1185FE', glyph: simple('siBluesky').path },
  threads: { title: 'Threads', tile: '#000000', glyph: simple('siThreads').path },
  facebook: { title: 'Facebook', fill: '#0866FF', path: simple('siFacebook').path, back: 'M12 1.5a10.5 10.5 0 1 0 0 21a10.5 10.5 0 1 0 0-21z' },
  pinterest: { title: 'Pinterest', fill: '#E60023', path: simple('siPinterest').path, back: 'M12 1.5a10.5 10.5 0 1 0 0 21a10.5 10.5 0 1 0 0-21z' },
  // Fuentes de menciones y otros servicios
  googlenews: { title: 'Google Noticias', fill: '#4285F4', path: simple('siGooglenews').path },
  hackernews: { title: 'Hacker News', tile: '#FF6600', glyph: 'M6.5 5h2.4L12 10.9 15.1 5h2.4l-4.3 7.8V19h-2.4v-6.2z' },
  mastodon: { title: 'Mastodon', fill: '#6364FF', path: simple('siMastodon').path, back: 'M5 4h14v12H5z' },
  whatsapp: { title: 'WhatsApp', fill: '#25D366', path: simple('siWhatsapp').path, back: 'M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0-19z' },
  google: { title: 'Google', svg: lobe('google-color') },
  github: { title: 'GitHub', fill: 'currentColor', path: simple('siGithub').path },
  // IAs
  claude: { title: 'Claude', svg: lobe('claude-color') },
  openai: { title: 'OpenAI', tile: '#000000', glyph: lobe('openai').match(/ d="([^"]+)"/)[1] },
  gemini: { title: 'Gemini', svg: lobe('gemini-color') },
  ollama: { title: 'Ollama', tile: '#ffffff', tileInk: '#000000', glyph: [...lobe('ollama').matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' ') },
  lmstudio: { title: 'LM Studio', tile: '#4338CA', glyph: [...lobe('lmstudio').matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' ') },
  openrouter: { title: 'OpenRouter', tile: '#6467F2', glyph: lobe('openrouter').match(/ d="([^"]+)"/)[1] },
  groq: { title: 'Groq', tile: '#F55036', glyph: lobe('groq').match(/ d="([^"]+)"/)[1] },
};

const out = `// Generado por scripts/brand-icons.mjs: no editar a mano.
// Logotipos de simple-icons (CC0) y LobeHub Icons (MIT). Las marcas pertenecen a sus dueños y solo identifican cada servicio.
export interface BrandIconDef { title: string; svg?: string; path?: string; fill?: string; back?: string; tile?: string; tileInk?: string; glyph?: string; tiktok?: boolean }
export const BRAND_ICONS = ${JSON.stringify(icons, null, 1)} as const satisfies Record<string, BrandIconDef>;
export type BrandId = keyof typeof BRAND_ICONS;
`;
fs.writeFileSync(path.join(root, 'src/data/brandIcons.ts'), out);
console.log('src/data/brandIcons.ts', Object.keys(icons).length, 'iconos,', Math.round(out.length / 1024), 'kB');
