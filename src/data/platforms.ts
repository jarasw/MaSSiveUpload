// Base de datos de formatos, medidas y límites de cada red social.
// Revisado a diciembre de 2026. Las redes cambian a menudo: el asistente Claude
// puede verificar cualquier dato en directo desde la pestaña "Asistente".

export type PlatformId = 'instagram' | 'tiktok' | 'x' | 'youtube' | 'linkedin' | 'bluesky' | 'threads' | 'facebook' | 'pinterest';

export type FormatKind = 'image' | 'video' | 'carousel' | 'document' | 'profile' | 'banner' | 'thumbnail' | 'logo' | 'story';

export interface SafeZone {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface FormatSpec {
  id: string;
  name: string;
  kind: FormatKind;
  width: number;
  height: number;
  ratio: string;
  recommended?: boolean;
  maxItems?: number;
  durationSec?: { min?: number; max?: number };
  maxSizeMB?: number;
  fileTypes?: string[];
  safeZone?: SafeZone;
  notes?: string;
}

/** Tipo de publicación que el editor puede generar para cada red. */
export interface PostType {
  id: string;
  name: string;
  accepts: 'image' | 'video' | 'image+video' | 'none';
  minItems: number;
  maxItems: number;
  /** Rango de proporción (ancho/alto) que la red muestra sin recortar. */
  ratioRange: [number, number];
  /** Proporción con la que la red recorta/encuadra la vista en el feed. */
  displayRatio: number;
  durationSec?: { min?: number; max?: number };
  needsTitle?: boolean;
}

export interface Platform {
  id: PlatformId;
  name: string;
  short: string;
  color: string;
  textLimit: number;
  /** Caracteres visibles antes del "ver más" en el feed. */
  truncateAt: number;
  titleLimit?: number;
  descriptionLimit?: number;
  tagsLimit?: number;
  hashtagLimit?: number;
  hashtagRecommended: [number, number];
  bioLimit: number;
  nameLimit: number;
  uploadUrl: string;
  postTypes: PostType[];
  formats: FormatSpec[];
  tips: string[];
  bestTimes: string;
}

const IMG = ['JPG', 'PNG', 'WEBP'];
const VID = ['MP4', 'MOV'];

export const PLATFORMS: Record<PlatformId, Platform> = {
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    short: 'IG',
    color: '#E1306C',
    textLimit: 2200,
    truncateAt: 125,
    hashtagLimit: 5,
    hashtagRecommended: [3, 5],
    bioLimit: 150,
    nameLimit: 30,
    uploadUrl: 'https://www.instagram.com/',
    postTypes: [
      { id: 'feed', name: 'Publicación', accepts: 'image', minItems: 1, maxItems: 1, ratioRange: [0.75, 1.91], displayRatio: 0.8 },
      { id: 'carousel', name: 'Carrusel', accepts: 'image+video', minItems: 2, maxItems: 20, ratioRange: [0.75, 1.91], displayRatio: 0.8 },
      { id: 'reel', name: 'Reel', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 0.6], displayRatio: 9 / 16, durationSec: { min: 3, max: 180 } },
      { id: 'story', name: 'Historia', accepts: 'image+video', minItems: 1, maxItems: 1, ratioRange: [0.5, 0.6], displayRatio: 9 / 16, durationSec: { max: 60 } },
    ],
    formats: [
      { id: 'ig-portrait', name: 'Post vertical 4:5', kind: 'image', width: 1080, height: 1350, ratio: '4:5', recommended: true, fileTypes: IMG, maxSizeMB: 30, notes: 'El que más espacio ocupa en el feed. Ideal para alcance.' },
      { id: 'ig-34', name: 'Post vertical 3:4', kind: 'image', width: 1080, height: 1440, ratio: '3:4', fileTypes: IMG, notes: 'Coincide con la cuadrícula del perfil (3:4) desde 2025: no se recorta en el grid.' },
      { id: 'ig-square', name: 'Post cuadrado', kind: 'image', width: 1080, height: 1080, ratio: '1:1', fileTypes: IMG },
      { id: 'ig-landscape', name: 'Post horizontal', kind: 'image', width: 1080, height: 566, ratio: '1.91:1', fileTypes: IMG, notes: 'Ocupa poco en móvil; evítalo salvo fotos panorámicas.' },
      { id: 'ig-carousel', name: 'Carrusel', kind: 'carousel', width: 1080, height: 1350, ratio: '4:5', recommended: true, maxItems: 20, fileTypes: [...IMG, ...VID], notes: 'Hasta 20 elementos. Todos se recortan a la proporción del primero.' },
      { id: 'ig-reel', name: 'Reel', kind: 'video', width: 1080, height: 1920, ratio: '9:16', recommended: true, durationSec: { min: 3, max: 180 }, maxSizeMB: 4096, fileTypes: VID, safeZone: { top: 220, bottom: 420, left: 60, right: 140 }, notes: 'Hasta 3 min. 30 fps o más. Deja libre la zona inferior (texto y audio) y la derecha (botones).' },
      { id: 'ig-reel-cover', name: 'Portada de Reel', kind: 'thumbnail', width: 1080, height: 1920, ratio: '9:16', fileTypes: IMG, notes: 'En la cuadrícula del perfil se ve recortada a 3:4 (1080×1440 centrada).' },
      { id: 'ig-story', name: 'Historia', kind: 'story', width: 1080, height: 1920, ratio: '9:16', durationSec: { max: 60 }, fileTypes: [...IMG, ...VID], safeZone: { top: 250, bottom: 250, left: 60, right: 60 }, notes: 'Deja 250 px libres arriba y abajo para la barra de perfil y la respuesta.' },
      { id: 'ig-profile', name: 'Foto de perfil', kind: 'profile', width: 320, height: 320, ratio: '1:1', fileTypes: IMG, notes: 'Se muestra circular a 110 px. Centra el logo.' },
    ],
    tips: [
      'Las 125 primeras letras deciden si alguien pulsa "más": empieza con un gancho.',
      'Desde finales de 2025 Instagram limita a 5 hashtags por publicación: elige los más específicos.',
      'Escribe palabras clave en el texto: el buscador de Instagram indexa el pie de foto.',
      'El formato 4:5 o 3:4 ocupa más pantalla que el cuadrado.',
      'Los carruseles generan más tiempo de visualización: la 1ª diapositiva es la portada.',
    ],
    bestTimes: 'Lun–Vie 11:00–13:00 y 19:00–21:00',
  },

  tiktok: {
    id: 'tiktok',
    name: 'TikTok',
    short: 'TT',
    color: '#25F4EE',
    textLimit: 4000,
    truncateAt: 90,
    titleLimit: 90,
    hashtagRecommended: [3, 5],
    bioLimit: 80,
    nameLimit: 30,
    uploadUrl: 'https://www.tiktok.com/tiktokstudio/upload',
    postTypes: [
      { id: 'video', name: 'Vídeo', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 0.6], displayRatio: 9 / 16, durationSec: { min: 3, max: 600 } },
      { id: 'photo', name: 'Carrusel de fotos', accepts: 'image', minItems: 1, maxItems: 35, ratioRange: [0.5, 1], displayRatio: 9 / 16 },
    ],
    formats: [
      { id: 'tt-video', name: 'Vídeo', kind: 'video', width: 1080, height: 1920, ratio: '9:16', recommended: true, durationSec: { min: 3, max: 600 }, maxSizeMB: 4096, fileTypes: [...VID, 'WEBM'], safeZone: { top: 150, bottom: 480, left: 60, right: 150 }, notes: 'Hasta 10 min desde el móvil y 60 min desde la web. Deja libre abajo (texto) y derecha (botones).' },
      { id: 'tt-photo', name: 'Carrusel de fotos', kind: 'carousel', width: 1080, height: 1920, ratio: '9:16', recommended: true, maxItems: 35, fileTypes: IMG, notes: 'Hasta 35 fotos. También acepta 4:5 (1080×1350) con bandas.' },
      { id: 'tt-cover', name: 'Portada', kind: 'thumbnail', width: 1080, height: 1920, ratio: '9:16', fileTypes: IMG, notes: 'En el perfil se ve recortada a 3:4. Pon el texto de portada en el centro.' },
      { id: 'tt-profile', name: 'Foto de perfil', kind: 'profile', width: 720, height: 720, ratio: '1:1', fileTypes: IMG, notes: 'Mínimo 200×200. Se muestra circular.' },
    ],
    tips: [
      'Los 2 primeros segundos son clave: el gancho visual y en texto en pantalla.',
      'TikTok funciona como buscador: pon la palabra clave en el texto, en pantalla y dicha en voz.',
      '3–5 hashtags: uno amplio, dos de nicho y uno de tendencia.',
      'Usa subtítulos: mucha gente ve sin sonido.',
      'Los sonidos en tendencia dan alcance extra; añádelos desde la app.',
    ],
    bestTimes: 'Mar–Jue 18:00–22:00, fines de semana 11:00–14:00',
  },

  x: {
    id: 'x',
    name: 'X',
    short: 'X',
    color: '#e7e9ea',
    textLimit: 280,
    truncateAt: 280,
    hashtagRecommended: [0, 2],
    bioLimit: 160,
    nameLimit: 50,
    uploadUrl: 'https://x.com/compose/post',
    postTypes: [
      { id: 'text', name: 'Solo texto', accepts: 'none', minItems: 0, maxItems: 0, ratioRange: [0, 99], displayRatio: 1 },
      { id: 'images', name: 'Imágenes', accepts: 'image', minItems: 1, maxItems: 4, ratioRange: [0.75, 2], displayRatio: 16 / 9 },
      { id: 'video', name: 'Vídeo', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 2.4], displayRatio: 16 / 9, durationSec: { min: 0.5, max: 140 } },
    ],
    formats: [
      { id: 'x-1', name: '1 imagen', kind: 'image', width: 1600, height: 900, ratio: '16:9', recommended: true, fileTypes: [...IMG, 'GIF'], maxSizeMB: 5, notes: 'En móvil las verticales hasta 3:4 se muestran completas (1080×1350).' },
      { id: 'x-2', name: '2 imágenes', kind: 'image', width: 700, height: 800, ratio: '7:8', fileTypes: IMG, notes: 'Lado a lado, cada una 7:8.' },
      { id: 'x-3', name: '3 imágenes', kind: 'image', width: 700, height: 800, ratio: '7:8 + 7:4', fileTypes: IMG, notes: 'Izquierda 7:8 (700×800); derecha dos de 7:4 (700×400).' },
      { id: 'x-4', name: '4 imágenes', kind: 'image', width: 1200, height: 686, ratio: '7:4', fileTypes: IMG, notes: 'Cuadrícula 2×2, cada una 7:4.' },
      { id: 'x-video', name: 'Vídeo', kind: 'video', width: 1920, height: 1080, ratio: '16:9', recommended: true, durationSec: { min: 0.5, max: 140 }, maxSizeMB: 512, fileTypes: VID, notes: 'Hasta 2:20 en cuentas gratuitas. También 1:1 y 9:16.' },
      { id: 'x-header', name: 'Cabecera', kind: 'banner', width: 1500, height: 500, ratio: '3:1', fileTypes: IMG, maxSizeMB: 5, notes: 'La foto de perfil tapa la esquina inferior izquierda.' },
      { id: 'x-profile', name: 'Foto de perfil', kind: 'profile', width: 400, height: 400, ratio: '1:1', fileTypes: IMG, maxSizeMB: 2, notes: 'Circular (cuadrada para cuentas de organización verificadas).' },
    ],
    tips: [
      '280 caracteres en cuentas gratuitas; los enlaces cuentan siempre como 23.',
      '1–2 hashtags como máximo: más reduce la interacción.',
      'Los posts con imagen o vídeo obtienen más impresiones.',
      'Para contenido largo, usa un hilo: el primer post es el gancho.',
      'Los enlaces externos reducen alcance: ponlos en la primera respuesta.',
    ],
    bestTimes: 'Lun–Vie 8:00–10:00 y 12:00–14:00',
  },

  youtube: {
    id: 'youtube',
    name: 'YouTube',
    short: 'YT',
    color: '#FF0033',
    textLimit: 5000,
    truncateAt: 157,
    titleLimit: 100,
    descriptionLimit: 5000,
    tagsLimit: 500,
    hashtagLimit: 60,
    hashtagRecommended: [1, 3],
    bioLimit: 1000,
    nameLimit: 50,
    uploadUrl: 'https://studio.youtube.com/',
    postTypes: [
      { id: 'video', name: 'Vídeo', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [1.3, 2.4], displayRatio: 16 / 9, needsTitle: true },
      { id: 'short', name: 'Short', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 1.01], displayRatio: 9 / 16, durationSec: { max: 180 }, needsTitle: true },
    ],
    formats: [
      { id: 'yt-video', name: 'Vídeo', kind: 'video', width: 1920, height: 1080, ratio: '16:9', recommended: true, fileTypes: [...VID, 'WEBM', 'AVI'], maxSizeMB: 262144, notes: 'También 3840×2160 (4K). Hasta 12 h con cuenta verificada (15 min sin verificar).' },
      { id: 'yt-short', name: 'Short', kind: 'video', width: 1080, height: 1920, ratio: '9:16', recommended: true, durationSec: { max: 180 }, fileTypes: VID, safeZone: { top: 180, bottom: 420, left: 60, right: 150 }, notes: 'Hasta 3 min. Vertical o cuadrado.' },
      { id: 'yt-thumb', name: 'Miniatura', kind: 'thumbnail', width: 1280, height: 720, ratio: '16:9', recommended: true, fileTypes: ['JPG', 'PNG', 'GIF'], maxSizeMB: 2, notes: 'Mínimo 640 px de ancho. La duración tapa la esquina inferior derecha.' },
      { id: 'yt-banner', name: 'Banner del canal', kind: 'banner', width: 2560, height: 1440, ratio: '16:9', fileTypes: IMG, maxSizeMB: 6, safeZone: { top: 508, bottom: 509, left: 507, right: 507 }, notes: 'Zona segura central 1546×423: lo único visible en todos los dispositivos.' },
      { id: 'yt-profile', name: 'Foto de perfil', kind: 'profile', width: 800, height: 800, ratio: '1:1', fileTypes: IMG, maxSizeMB: 4, notes: 'Se muestra circular a 98 px.' },
      { id: 'yt-watermark', name: 'Marca de agua', kind: 'logo', width: 150, height: 150, ratio: '1:1', fileTypes: ['PNG'], maxSizeMB: 1, notes: 'PNG con transparencia, un solo color funciona mejor.' },
    ],
    tips: [
      'Título: palabra clave al principio y menos de 60–70 caracteres para que no se corte.',
      'Las 2 primeras líneas de la descripción salen en búsqueda: resume ahí el valor del vídeo.',
      'Los 3 primeros hashtags aparecen sobre el título; más de 15 se ignoran todos.',
      'La miniatura importa tanto como el título: caras, contraste y máximo 3–4 palabras.',
      'Añade capítulos (00:00 Intro…) en la descripción: mejoran el SEO y la retención.',
    ],
    bestTimes: 'Jue–Dom 15:00–18:00 (publica 2–3 h antes del pico)',
  },

  linkedin: {
    id: 'linkedin',
    name: 'LinkedIn',
    short: 'in',
    color: '#0A66C2',
    textLimit: 3000,
    truncateAt: 210,
    hashtagRecommended: [0, 3],
    bioLimit: 2600,
    nameLimit: 220,
    uploadUrl: 'https://www.linkedin.com/feed/?shareActive=true',
    postTypes: [
      { id: 'text', name: 'Solo texto', accepts: 'none', minItems: 0, maxItems: 0, ratioRange: [0, 99], displayRatio: 1 },
      { id: 'images', name: 'Imagen(es)', accepts: 'image', minItems: 1, maxItems: 20, ratioRange: [0.75, 1.91], displayRatio: 0.8 },
      { id: 'video', name: 'Vídeo', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 2.4], displayRatio: 16 / 9, durationSec: { min: 3, max: 900 } },
      { id: 'document', name: 'Documento (carrusel PDF)', accepts: 'image', minItems: 2, maxItems: 300, ratioRange: [0.75, 1.01], displayRatio: 0.8 },
    ],
    formats: [
      { id: 'li-1', name: '1 imagen vertical', kind: 'image', width: 1080, height: 1350, ratio: '4:5', recommended: true, fileTypes: IMG, notes: 'Lo que más ocupa en móvil (donde está la mayoría del público).' },
      { id: 'li-1-sq', name: '1 imagen cuadrada', kind: 'image', width: 1080, height: 1080, ratio: '1:1', fileTypes: IMG },
      { id: 'li-1-land', name: '1 imagen horizontal', kind: 'image', width: 1200, height: 627, ratio: '1.91:1', fileTypes: IMG, notes: 'Mismo tamaño que la vista previa de enlaces.' },
      { id: 'li-2', name: '2 imágenes', kind: 'image', width: 1080, height: 1350, ratio: '4:5', fileTypes: IMG, notes: 'Se muestran lado a lado, recortadas a unos 4:5 cada una.' },
      { id: 'li-3', name: '3 imágenes', kind: 'image', width: 1200, height: 627, ratio: '1 grande + 2', fileTypes: IMG, notes: 'Una grande arriba (horizontal) y dos cuadradas debajo.' },
      { id: 'li-4', name: '4 imágenes', kind: 'image', width: 1200, height: 627, ratio: '1 grande + 3', fileTypes: IMG, notes: 'Una grande arriba y tres cuadradas debajo.' },
      { id: 'li-5', name: '5 o más imágenes', kind: 'image', width: 1080, height: 1080, ratio: '2 + 3', maxItems: 20, fileTypes: IMG, notes: 'Dos arriba y tres abajo; la última muestra "+N". Hasta 20 imágenes.' },
      { id: 'li-doc', name: 'Documento / carrusel PDF', kind: 'document', width: 1080, height: 1350, ratio: '4:5', recommended: true, maxItems: 300, fileTypes: ['PDF', 'PPTX', 'DOCX'], maxSizeMB: 100, notes: 'El formato con más interacción. La app convierte tus imágenes en diapositivas.' },
      { id: 'li-video', name: 'Vídeo', kind: 'video', width: 1920, height: 1080, ratio: '16:9', durationSec: { min: 3, max: 900 }, maxSizeMB: 5120, fileTypes: VID, notes: 'También 1:1 y 9:16 (el feed de vídeo vertical prioriza 9:16). Hasta 15 min.' },
      { id: 'li-banner', name: 'Banner personal', kind: 'banner', width: 1584, height: 396, ratio: '4:1', fileTypes: IMG, maxSizeMB: 8, notes: 'La foto de perfil tapa la parte inferior izquierda.' },
      { id: 'li-company', name: 'Portada de página de empresa', kind: 'banner', width: 1128, height: 191, ratio: '5.9:1', fileTypes: IMG, maxSizeMB: 3 },
      { id: 'li-profile', name: 'Foto de perfil', kind: 'profile', width: 400, height: 400, ratio: '1:1', fileTypes: IMG, maxSizeMB: 8 },
      { id: 'li-logo', name: 'Logo de empresa', kind: 'logo', width: 300, height: 300, ratio: '1:1', fileTypes: IMG },
      { id: 'li-article', name: 'Portada de artículo / newsletter', kind: 'thumbnail', width: 1920, height: 1080, ratio: '16:9', fileTypes: IMG },
    ],
    tips: [
      'Solo se ven ~210 caracteres (≈140 en móvil) antes de "…más": las 2 primeras líneas son el gancho.',
      'Deja líneas en blanco entre frases: el texto aireado se lee mucho mejor en el feed.',
      'Los carruseles en PDF son el formato con más interacción.',
      '3–5 hashtags al final, específicos de tu sector.',
      'Los enlaces externos reducen el alcance: ponlos en el primer comentario.',
    ],
    bestTimes: 'Mar–Jue 8:00–10:00 y 12:00–13:00',
  },

  bluesky: {
    id: 'bluesky',
    name: 'Bluesky',
    short: 'BS',
    color: '#1185FE',
    textLimit: 300,
    truncateAt: 300,
    hashtagRecommended: [0, 2],
    bioLimit: 256,
    nameLimit: 64,
    uploadUrl: 'https://bsky.app/',
    postTypes: [
      { id: 'text', name: 'Solo texto', accepts: 'none', minItems: 0, maxItems: 0, ratioRange: [0, 99], displayRatio: 1 },
      { id: 'images', name: 'Imágenes', accepts: 'image', minItems: 1, maxItems: 4, ratioRange: [0.5, 2], displayRatio: 1 },
      { id: 'video', name: 'Vídeo', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 2.4], displayRatio: 16 / 9, durationSec: { max: 180 } },
    ],
    formats: [
      { id: 'bs-1', name: '1 imagen', kind: 'image', width: 1080, height: 1350, ratio: '4:5', recommended: true, fileTypes: [...IMG, 'GIF'], notes: 'Se muestra con su proporción. La app oficial comprime cada imagen a ~1 MB: mejor PNG/JPG nítidos.' },
      { id: 'bs-2', name: '2–4 imágenes', kind: 'image', width: 1080, height: 1080, ratio: '1:1', maxItems: 4, fileTypes: IMG, notes: 'En cuadrícula: con 2 lado a lado, con 4 en 2×2.' },
      { id: 'bs-video', name: 'Vídeo', kind: 'video', width: 1920, height: 1080, ratio: '16:9', recommended: true, durationSec: { max: 180 }, maxSizeMB: 100, fileTypes: [...VID, 'WEBM'], notes: 'Hasta 3 min. También vertical 9:16.' },
      { id: 'bs-banner', name: 'Cabecera', kind: 'banner', width: 3000, height: 1000, ratio: '3:1', fileTypes: IMG, maxSizeMB: 1, notes: 'La foto de perfil tapa la esquina inferior izquierda.' },
      { id: 'bs-profile', name: 'Foto de perfil', kind: 'profile', width: 1000, height: 1000, ratio: '1:1', fileTypes: IMG, maxSizeMB: 1, notes: 'Circular.' },
    ],
    tips: [
      '300 caracteres por post: para más, haz un hilo respondiéndote a ti mismo.',
      'Añade texto alternativo a cada imagen: en Bluesky se valora mucho la accesibilidad.',
      'Los feeds temáticos (custom feeds) se alimentan de palabras clave y hashtags: usa 1–2 bien elegidos.',
      'Los enlaces no penalizan el alcance: puedes ponerlos en el propio post.',
    ],
    bestTimes: 'Lun–Vie 9:00–11:00 y 18:00–21:00',
  },

  threads: {
    id: 'threads',
    name: 'Threads',
    short: 'TH',
    color: '#e7e7e7',
    textLimit: 500,
    truncateAt: 500,
    hashtagLimit: 1,
    hashtagRecommended: [0, 1],
    bioLimit: 150,
    nameLimit: 30,
    uploadUrl: 'https://www.threads.com/',
    postTypes: [
      { id: 'text', name: 'Solo texto', accepts: 'none', minItems: 0, maxItems: 0, ratioRange: [0, 99], displayRatio: 1 },
      { id: 'media', name: 'Fotos / vídeos', accepts: 'image+video', minItems: 1, maxItems: 20, ratioRange: [0.5, 1.91], displayRatio: 0.8, durationSec: { max: 300 } },
    ],
    formats: [
      { id: 'th-1', name: 'Imagen', kind: 'image', width: 1080, height: 1350, ratio: '4:5', recommended: true, fileTypes: IMG, notes: 'Con varias, se ven en fila deslizable a la misma altura.' },
      { id: 'th-carousel', name: 'Carrusel', kind: 'carousel', width: 1080, height: 1350, ratio: '4:5', maxItems: 20, fileTypes: IMG, notes: 'Hasta 20 fotos o vídeos mezclados.' },
      { id: 'th-video', name: 'Vídeo', kind: 'video', width: 1080, height: 1920, ratio: '9:16', durationSec: { max: 300 }, fileTypes: VID, notes: 'Hasta 5 min.' },
      { id: 'th-profile', name: 'Foto de perfil', kind: 'profile', width: 320, height: 320, ratio: '1:1', fileTypes: IMG, notes: 'Se comparte con Instagram.' },
    ],
    tips: [
      'Threads solo admite 1 etiqueta de tema por post: elige la más buscada de tu nicho.',
      'Funciona la conversación: termina con una pregunta y responde a los primeros comentarios.',
      'Puedes reutilizar el texto de Instagram, pero acórtalo: aquí se lee como un tuit largo.',
      'Hasta 5 enlaces por post; el primero genera la vista previa.',
    ],
    bestTimes: 'Lun–Vie 7:00–9:00 y 12:00–14:00',
  },

  facebook: {
    id: 'facebook',
    name: 'Facebook',
    short: 'FB',
    color: '#0866FF',
    textLimit: 63206,
    truncateAt: 140,
    hashtagRecommended: [0, 5],
    bioLimit: 255,
    nameLimit: 75,
    uploadUrl: 'https://www.facebook.com/',
    postTypes: [
      { id: 'text', name: 'Solo texto', accepts: 'none', minItems: 0, maxItems: 0, ratioRange: [0, 99], displayRatio: 1 },
      { id: 'images', name: 'Foto(s)', accepts: 'image', minItems: 1, maxItems: 30, ratioRange: [0.5, 1.91], displayRatio: 0.8 },
      { id: 'video', name: 'Vídeo / Reel', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 2.4], displayRatio: 9 / 16 },
    ],
    formats: [
      { id: 'fb-1', name: '1 foto', kind: 'image', width: 1080, height: 1350, ratio: '4:5', recommended: true, fileTypes: IMG, notes: 'La vertical 4:5 es la que más ocupa en el móvil.' },
      { id: 'fb-multi', name: '2–5+ fotos', kind: 'image', width: 1080, height: 1080, ratio: '1:1', fileTypes: IMG, notes: 'Se muestran en mosaico; a partir de la quinta aparece «+N».' },
      { id: 'fb-reel', name: 'Reel / vídeo vertical', kind: 'video', width: 1080, height: 1920, ratio: '9:16', recommended: true, fileTypes: VID, safeZone: { top: 270, bottom: 670, left: 65, right: 120 }, notes: 'Los vídeos se muestran como Reels.' },
      { id: 'fb-story', name: 'Historia', kind: 'story', width: 1080, height: 1920, ratio: '9:16', fileTypes: [...IMG, ...VID], safeZone: { top: 250, bottom: 250, left: 60, right: 60 } },
      { id: 'fb-cover', name: 'Portada de página', kind: 'banner', width: 1640, height: 624, ratio: '2.63:1', fileTypes: IMG, notes: 'Se ve a 820×312 en ordenador y recortada a los lados en el móvil: deja lo importante en el centro.' },
      { id: 'fb-profile', name: 'Foto de perfil', kind: 'profile', width: 320, height: 320, ratio: '1:1', fileTypes: IMG, notes: 'Circular.' },
      { id: 'fb-event', name: 'Portada de evento', kind: 'banner', width: 1920, height: 1005, ratio: '1.91:1', fileTypes: IMG },
    ],
    tips: [
      'Se ve poco texto antes de «Ver más»: la primera frase tiene que enganchar sola.',
      'Los Reels son el formato con más alcance orgánico en páginas.',
      'Pregunta algo concreto: los comentarios pesan más que los «Me gusta».',
      'Pocos hashtags (0–3): en Facebook apenas aportan alcance.',
    ],
    bestTimes: 'Lun–Vie 9:00–13:00',
  },

  pinterest: {
    id: 'pinterest',
    name: 'Pinterest',
    short: 'PI',
    color: '#E60023',
    textLimit: 500,
    truncateAt: 50,
    titleLimit: 100,
    hashtagRecommended: [0, 0],
    bioLimit: 500,
    nameLimit: 65,
    uploadUrl: 'https://www.pinterest.com/pin-creation-tool/',
    postTypes: [
      { id: 'pin', name: 'Pin', accepts: 'image', minItems: 1, maxItems: 1, ratioRange: [0.5, 1.01], displayRatio: 2 / 3, needsTitle: true },
      { id: 'video', name: 'Pin de vídeo', accepts: 'video', minItems: 1, maxItems: 1, ratioRange: [0.5, 1.01], displayRatio: 2 / 3, durationSec: { min: 4, max: 900 }, needsTitle: true },
      { id: 'carousel', name: 'Carrusel', accepts: 'image', minItems: 2, maxItems: 5, ratioRange: [0.5, 1.01], displayRatio: 2 / 3, needsTitle: true },
    ],
    formats: [
      { id: 'pi-pin', name: 'Pin', kind: 'image', width: 1000, height: 1500, ratio: '2:3', recommended: true, fileTypes: IMG, maxSizeMB: 20, notes: 'Más alargado de 2:3 se recorta en el feed.' },
      { id: 'pi-video', name: 'Pin de vídeo', kind: 'video', width: 1080, height: 1920, ratio: '9:16', durationSec: { min: 4, max: 900 }, fileTypes: VID, notes: 'También 2:3. Entre 4 s y 15 min.' },
      { id: 'pi-carousel', name: 'Carrusel', kind: 'carousel', width: 1000, height: 1500, ratio: '2:3', maxItems: 5, fileTypes: IMG, notes: 'De 2 a 5 imágenes con la misma proporción.' },
      { id: 'pi-cover', name: 'Portada del perfil', kind: 'banner', width: 1600, height: 900, ratio: '16:9', fileTypes: IMG },
      { id: 'pi-profile', name: 'Foto de perfil', kind: 'profile', width: 280, height: 280, ratio: '1:1', fileTypes: IMG, notes: 'Circular.' },
    ],
    tips: [
      'Pinterest es un buscador: pon la palabra clave al principio del título y en la descripción.',
      'Los hashtags apenas cuentan; las palabras clave naturales, sí.',
      'Añade siempre el enlace de destino (por ejemplo, tu página de Steam).',
      'Los pines verticales 2:3 con texto grande sobre la imagen son los que más se guardan.',
      'Los pines duran meses: publica de forma constante, no solo cuando haya novedades.',
    ],
    bestTimes: 'Sáb–Dom 20:00–23:00',
  },
};

/** Redes principales (las que más se usan) y el resto, disponibles cuando las necesites. */
export const MAIN_PLATFORMS: PlatformId[] = ['instagram', 'tiktok', 'x', 'youtube', 'linkedin'];
export const EXTRA_PLATFORMS: PlatformId[] = ['bluesky', 'threads', 'facebook', 'pinterest'];
export const PLATFORM_ORDER: PlatformId[] = [...MAIN_PLATFORMS, ...EXTRA_PLATFORMS];
