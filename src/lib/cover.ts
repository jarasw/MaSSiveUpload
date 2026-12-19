// Portadas e imágenes diseñadas por Claude: Claude escribe un SVG (texto, formas, colores de marca)
// y la app lo convierte en PNG. Gratis y con tu plan: no usa generadores de imagen de pago.
import { api, mediaUrlForPath } from './api';
import { uid } from './media';
import type { MediaItem, Project } from './types';

export interface CoverFormat {
  id: string;
  label: string;
  w: number;
  h: number;
  safe?: string;
}

export const COVER_FORMATS: CoverFormat[] = [
  { id: 'feed', label: 'Feed 4:5 · 1080×1350', w: 1080, h: 1350, safe: 'Deja lo importante dentro del recorte 3:4 central (márgenes laterales de 72 px), que es lo que se ve en la cuadrícula del perfil de Instagram.' },
  { id: 'vertical', label: 'Vertical 9:16 · 1080×1920', w: 1080, h: 1920, safe: 'Texto entre y=250 e y=1500 y entre x=120 y x=960. Nada abajo ni a la derecha (botones de Reels, TikTok y Shorts). El texto principal debe caber también en el recorte 1:1 central (y 420–1500).' },
  { id: 'square', label: 'Cuadrado 1:1 · 1080×1080', w: 1080, h: 1080, safe: 'Márgenes de 80 px.' },
  { id: 'wide', label: 'Miniatura 16:9 · 1280×720', w: 1280, h: 720, safe: 'Texto grande y corto (máximo 5 palabras), legible a tamaño pequeño. Evita la esquina inferior derecha (duración del vídeo).' },
  { id: 'banner', label: 'Portada 3:1 · 1500×500', w: 1500, h: 500, safe: 'En móvil se recorta por los lados: centra lo importante en los 1000 px centrales.' },
  { id: 'li-doc', label: 'Documento LinkedIn · 1080×1350', w: 1080, h: 1350, safe: 'Márgenes de 90 px; lectura en móvil.' },
];

/** Fuentes incluidas (OFL) que Claude puede usar, además de las de Windows. */
const FONTS: { family: string; file: string; css: string }[] = [
  { family: 'Lexend', file: 'fonts/Lexend.ttf', css: 'font-weight: 100 900;' },
  { family: 'Archivo', file: 'fonts/Archivo.ttf', css: 'font-weight: 100 900; font-stretch: 62% 125%;' },
  { family: 'Noto Sans Condensed Black', file: 'fonts/NotoSansCondensed-Black.ttf', css: '' },
];

export const FONT_HELP =
  'Fuentes disponibles: "Lexend" (variable, pesos 100–900, ideal para lectura y titulares limpios), ' +
  '"Archivo" (variable, usa font-stretch="75%" para versión condensada y font-weight 800–900 para titulares), ' +
  '"Noto Sans Condensed Black" (muy compacta y potente), y las de Windows: "Bahnschrift", "Segoe UI", "Arial Black", "Impact", "Georgia", "Consolas".';

export interface CoverRequest {
  format: CoverFormat;
  /** Textos que deben aparecer tal cual. */
  texts: { label: string; value: string }[];
  /** Qué debe transmitir / indicaciones de estilo. */
  brief: string;
  project: Project;
  withBackground: boolean;
  variants: number;
}

export function coverPrompt(r: CoverRequest) {
  const { format: f, project: p } = r;
  const palette = p.palette?.length ? p.palette.join(', ') : p.pillars.map((x) => x.color).join(', ');
  return `Diseña ${r.variants} propuesta(s) distinta(s) de imagen para redes sociales en SVG.

Formato: ${f.w}×${f.h} px (${f.label}). Usa exactamente <svg xmlns="http://www.w3.org/2000/svg" width="${f.w}" height="${f.h}" viewBox="0 0 ${f.w} ${f.h}">.
Zona segura: ${f.safe ?? 'márgenes generosos.'}
Proyecto: ${p.name}. Colores de marca: ${palette || 'elige una paleta coherente con el proyecto'}.
${p.visualStyle ? `Estilo visual de la marca: ${p.visualStyle}` : ''}
${FONT_HELP}

Textos (cópialos EXACTAMENTE, sin traducir ni añadir datos, cifras o afirmaciones nuevas; puedes omitir los opcionales):
${r.texts.filter((t) => t.value.trim()).map((t) => `- ${t.label}: «${t.value.trim()}»`).join('\n') || '- (sin texto: composición gráfica)'}

Qué debe transmitir / indicaciones: ${r.brief.trim().replace(/[.\s]+$/, '') || 'atractiva, clara y legible en el móvil'}.

${r.withBackground
    ? `Hay una FOTO DE FONDO del usuario: inclúyela como primer elemento con <image href="{{BG}}" x="0" y="0" width="${f.w}" height="${f.h}" preserveAspectRatio="xMidYMid slice"/>. No sabes qué muestra: pon encima degradados u overlays para que el texto contraste, y no tapes toda la foto.`
    : 'No hay foto: construye la composición con formas, degradados, patrones (semitonos, líneas, cuadrículas) y tipografía. No dibujes personas, logos de terceros ni capturas falsas del juego o de interfaces.'}

Reglas técnicas:
- Sin <script>, sin <foreignObject>, sin imágenes ni fuentes externas (solo {{BG}} si hay foto).
- El texto no puede salirse: calcula el ancho (≈0,55 × tamaño de letra por carácter en fuentes normales, ≈0,45 en condensadas) y parte las líneas a mano con varios <text> o <tspan>.
- Contraste alto (texto claro sobre fondo oscuro o al revés), jerarquía clara: un mensaje principal grande.
- Cada propuesta con un enfoque visual distinto.

Devuelve SOLO los SVG, cada uno en su bloque \`\`\`svg … \`\`\`, sin explicación.`;
}

export function slidesPrompt(slides: { title?: string; text?: string; footer?: string; image?: string }[], brief: string, project: Project) {
  const f = COVER_FORMATS[0];
  const palette = project.palette?.length ? project.palette.join(', ') : project.pillars.map((x) => x.color).join(', ');
  return `Diseña un carrusel de ${slides.length} láminas en SVG, con un estilo coherente entre todas (misma rejilla, tipografía y colores; algún elemento que conecte una lámina con la siguiente al deslizar).

Cada lámina: <svg xmlns="http://www.w3.org/2000/svg" width="${f.w}" height="${f.h}" viewBox="0 0 ${f.w} ${f.h}">. ${f.safe}
Proyecto: ${project.name}. Colores de marca: ${palette}.
${project.visualStyle ? `Estilo visual: ${project.visualStyle}` : ''}
${FONT_HELP}
Indicaciones: ${brief || 'claro, legible en móvil, que invite a deslizar'}.

Láminas (copia los textos EXACTAMENTE; "imagen" describe la foto que irá ahí: deja un hueco con marco y una etiqueta pequeña "IMAGEN: …" en vez de inventarla):
${slides.map((s, i) => `${i + 1}. ${[s.title && `título «${s.title}»`, s.text && `texto «${s.text}»`, s.footer && `pie «${s.footer}»`, s.image && `imagen: ${s.image}`].filter(Boolean).join(' · ')}`).join('\n')}

Reglas: sin <script>, <foreignObject> ni recursos externos; parte las líneas a mano para que nada se salga; contraste alto.
Devuelve SOLO los ${slides.length} SVG en orden, cada uno en su bloque \`\`\`svg … \`\`\`.`;
}

/** Extrae los SVG de la respuesta y quita lo que no debe ejecutarse. */
export function extractSvgs(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/<svg[\s\S]*?<\/svg>/gi)) {
    out.push(
      m[0]
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
        .replace(/\son\w+\s*=\s*(["']).*?\1/gi, '')
        .replace(/(href\s*=\s*["'])(?!\{\{BG\}\}|#|data:)[^"']*(["'])/gi, '$1#$2'),
    );
  }
  return out;
}

const fontCache = new Map<string, string>();
async function fontDataUrl(file: string) {
  if (!fontCache.has(file)) {
    const blob = await (await fetch(file)).blob();
    fontCache.set(file, await blobToDataUrl(blob));
  }
  return fontCache.get(file)!;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/** Foto de fondo como data URL (las imágenes SVG no pueden cargar archivos externos). */
export async function mediaToDataUrl(m: MediaItem): Promise<string> {
  if (m.kind === 'video') return m.poster ?? '';
  const blob = await (await fetch(m.url)).blob();
  // Reducimos fotos enormes para que el render sea rápido.
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}

/** Convierte el SVG en PNG (data URL) incrustando las fuentes que use y la foto de fondo. */
export async function renderSvg(svg: string, w: number, h: number, bg?: string): Promise<string> {
  let s = svg.replace(/\{\{BG\}\}/g, bg ?? '');
  const used = FONTS.filter((f) => s.includes(f.family));
  if (used.length) {
    const faces = await Promise.all(used.map(async (f) => `@font-face{font-family:'${f.family}';src:url(${await fontDataUrl(f.file)});${f.css}}`));
    s = s.replace(/<svg\b[^>]*>/i, (open) => `${open}<defs><style>${faces.join('')}</style></defs>`);
  }
  // Tamaño fijo para que el lienzo coincida con el formato.
  s = s.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
    const a = attrs.replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, '');
    return `<svg${a} width="${w}" height="${h}">`;
  });
  if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    // Espera breve para que las fuentes incrustadas terminen de aplicarse.
    await new Promise((r) => setTimeout(r, 60));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Guarda la imagen en disco y la convierte en un archivo más de la publicación. */
export async function saveRendered(dataUrl: string, w: number, h: number, name: string): Promise<MediaItem> {
  const saved = await api.sys.saveImage(dataUrl, name);
  return {
    id: uid(),
    name: name.endsWith('.png') ? name : name + '.png',
    kind: 'image',
    path: saved?.path ?? null,
    url: saved ? mediaUrlForPath(saved.path) : dataUrl,
    width: w,
    height: h,
    size: saved?.size ?? Math.round(dataUrl.length * 0.75),
  };
}
