// Indicador SEO 0/100 por red. Todo se calcula en el momento con reglas fijas sacadas de src/data/seo.ts
// (sin Claude, sin tokens): cada punto dice cuánto pesa, de dónde sale y cómo arreglarlo.
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { SEO_BASE, SEO_SOURCES as S, type Evidence, type SeoSource } from '../data/seo';
import type { Post } from './types';
import { extractHashtags, forPlatform, issueSummary, platformText, platformTitle, resolvePostType, validate } from './validate';

export interface SeoCheck {
  id: string;
  label: string;
  /** Peso del punto (todos los pesos de una red suman su total). */
  weight: number;
  /** 0 = falla, 1 = perfecto; entre medias, a medias. */
  value: number;
  detail: string;
  evidence: Evidence;
  source?: SeoSource;
}

export interface SeoResult {
  score: number;
  checks: SeoCheck[];
  /** Cosas que la app no puede ver (lo que dices en el vídeo, el tablero…): se revisan a mano. */
  manual: string[];
  keyword: string;
  keywordFrom: 'post' | 'project' | null;
}

export type SeoLevel = 'bueno' | 'mejorable' | 'flojo';
export const seoLevel = (score: number): SeoLevel => (score >= 80 ? 'bueno' : score >= 50 ? 'mejorable' : 'flojo');
export const SEO_LEVEL_LABEL: Record<SeoLevel, string> = { bueno: 'Bueno', mejorable: 'Mejorable', flojo: 'Flojo' };

// ---------- Texto ----------

/** Minúsculas, sin tildes y solo letras/números separados por un espacio. */
export const norm = (s: string) => ` ${s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

const STOP = new Set(('de la el los las un una unos unas y o en con por para del al que como su sus tu tus mi mis es son se lo le les mas muy sin sobre ' +
  'the a an and or of in on for to with your my is are how what').split(' '));
/** Raíz sencilla para que "receta" y "recetas" cuenten igual. */
const stem = (w: string) => (w.length > 5 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const words = (s: string) => norm(s).trim().split(' ').filter(Boolean);
const keyWords = (kw: string) => words(kw).filter((w) => !STOP.has(w) && w.length > 1).map(stem);

/** Cuánto aparece la palabra clave: 1 = la frase exacta; 0,7 = todas sus palabras; 0,35 = al menos la mitad. */
export function kwMatch(text: string, kw: string): number {
  if (!kw.trim() || !text.trim()) return 0;
  if (norm(text).includes(norm(kw))) return 1;
  const need = keyWords(kw);
  if (!need.length) return 0;
  const have = new Set(words(text).map(stem));
  const found = need.filter((w) => have.has(w)).length;
  if (found === need.length) return 0.7;
  if (need.length >= 2 && found / need.length >= 0.5) return 0.35;
  return 0;
}

/** Veces que sale la frase exacta. */
export function kwCount(text: string, kw: string): number {
  const k = norm(kw).trim();
  if (!k) return 0;
  return norm(text).match(new RegExp(`(?<= )${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?= )`, 'g'))?.length ?? 0;
}

const URL_RE = /https?:\/\/\S+|\bwww\.\S+/i;
const CTA_RE = / (guarda|guardalo|guardala|guardatelo|comparte|compartelo|compartela|comenta|comentame|cuentame|cuentanos|dime|dinos|escribeme|escribenos|etiqueta|menciona|envia|enviaselo|sigueme|siguenos|suscribete|reserva|apuntate|descarga|pruebalo|link en (la )?bio|enlace en (la )?bio|save|share|comment|follow|subscribe|tag) /;
const hasCta = (text: string) => /[?¿]/.test(text) || CTA_RE.test(norm(text));
const visible = (text: string, n: number) => [...text].slice(0, n).join('');

// ---------- Utilidades de puntos ----------

type Ctx = {
  pid: PlatformId; post: Post; text: string; title: string; kw: string; tags: string[]; type: string;
  images: Post['media']; hasVideo: boolean; firstComment: string;
};

const NO_KW = 'Escribe la palabra clave principal (arriba, en el texto común) para poder comprobarlo.';

function kwCheck(c: Ctx, id: string, label: string, weight: number, where: string, at: number | null, evidence: Evidence, source: SeoSource): SeoCheck {
  if (!c.kw) return { id, label, weight, value: 0, detail: NO_KW, evidence, source };
  const field = id.startsWith('title') ? c.title : c.text;
  const head = at == null ? field : visible(field, at);
  const top = kwMatch(head, c.kw), any = kwMatch(field, c.kw);
  const value = Math.max(top, any * 0.6);
  const detail = top >= 1 ? `«${c.kw}» aparece ${at == null ? `en ${where}` : `al principio de ${where}`}.`
    : top > 0 ? `Aparecen las palabras de «${c.kw}», pero no la frase tal cual: escríbela como la buscaría la gente.`
    : any > 0 ? `«${c.kw}» está en ${where}, pero no en lo primero que se ve (${at} caracteres): súbela al principio.`
    : `«${c.kw}» no aparece en ${where}. Inclúyela de forma natural${at != null ? ', mejor al principio' : ''}.`;
  return { id, label, weight, value, detail, evidence, source };
}

function tagKwCheck(c: Ctx, weight: number, evidence: Evidence, source: SeoSource): SeoCheck | null {
  if (!c.tags.length || !c.kw) return null;
  const need = keyWords(c.kw);
  const ok = c.tags.some((t) => need.some((w) => norm(t).includes(w.slice(0, Math.max(4, w.length - 1)))));
  return { id: 'tag-kw', label: 'Hashtag relacionado con el tema', weight, value: ok ? 1 : 0, evidence, source,
    detail: ok ? 'Al menos un hashtag es del tema de la palabra clave.' : `Ningún hashtag es del tema de «${c.kw}». Cambia uno genérico por uno del tema.` };
}

function altCheck(c: Ctx, weight: number, evidence: Evidence, source: SeoSource): SeoCheck | null {
  if (!c.images.length || c.hasVideo && c.type !== 'carousel') return null;
  const withAlt = c.images.filter((m) => m.alt?.trim());
  const frac = withAlt.length / c.images.length;
  const kwIn = !!c.kw && withAlt.some((m) => kwMatch(m.alt!, c.kw) >= 0.7);
  const value = frac === 0 ? 0 : kwIn ? frac : frac * 0.7;
  return { id: 'alt', label: 'Texto alternativo en las imágenes', weight, value, evidence, source,
    detail: frac === 0 ? 'Ninguna imagen tiene texto alternativo: pulsa ALT en cada una y describe lo que se ve.'
      : frac < 1 ? `${withAlt.length} de ${c.images.length} imágenes tienen texto alternativo.`
      : kwIn ? 'Todas tienen texto alternativo y alguno menciona el tema.' : 'Todas tienen texto alternativo; si encaja, menciona el tema en alguno.' };
}

function stuffingCheck(c: Ctx): SeoCheck | null {
  if (!c.kw) return null;
  const n = kwCount(`${c.title} ${c.text}`, c.kw);
  const total = words(`${c.title} ${c.text}`).length || 1;
  const density = (n * keyWords(c.kw).length) / total;
  const bad = n >= 4 || (n >= 3 && density > 0.08);
  return { id: 'stuffing', label: 'Sin relleno de palabras clave', weight: 5, value: bad ? 0 : 1, evidence: 'consenso', source: S.ttSeo,
    detail: bad ? `«${c.kw}» sale ${n} veces: parece forzado y resta calidad. Con 1–2 veces basta.` : 'La palabra clave se usa con naturalidad.' };
}

function formatCheck(c: Ctx): SeoCheck {
  const issues = validate(c.pid, c.post);
  const s = issueSummary(issues);
  const ratio = issues.some((i) => i.level === 'warn' && /proporción|resolución/.test(i.msg));
  const value = s.errors ? 0 : ratio ? 0.6 : 1;
  return { id: 'format', label: `Formato y requisitos de ${PLATFORMS[c.pid].name}`, weight: 10, value, evidence: 'oficial',
    detail: s.errors ? `${s.errors} error(es) que impiden publicar: mira la lista de la pestaña ${PLATFORMS[c.pid].name}.`
      : ratio ? 'Proporción o resolución mejorable: la red recortará o se verá peor.' : 'Cumple los requisitos de la red.' };
}

function hashtagCheck(id: string, n: number, weight: number, scale: [number, number, number][], detail: (n: number, v: number) => string, evidence: Evidence, source: SeoSource): SeoCheck {
  const v = scale.find(([min, max]) => n >= min && n <= max)?.[2] ?? 0;
  return { id, label: 'Número de hashtags', weight, value: v, evidence, source, detail: detail(n, v) };
}

const ctaCheck = (c: Ctx, weight: number, what: string, evidence: Evidence, source: SeoSource): SeoCheck => {
  const ok = hasCta(c.text) || hasCta(c.firstComment);
  return { id: 'cta', label: `Invita a ${what}`, weight, value: ok ? 1 : 0, evidence, source,
    detail: ok ? 'Tiene una pregunta o una llamada a la acción.' : `No pide nada: termina con una pregunta o pide ${what}.` };
};

const mediaCheck = (c: Ctx, weight: number, source: SeoSource): SeoCheck => ({
  id: 'media', label: 'Con imagen o vídeo', weight, value: c.post.media.length ? 1 : 0.6, evidence: 'consenso', source,
  detail: c.post.media.length ? 'Lleva archivos: destaca más en el feed.' : 'Solo texto: una imagen o vídeo suele llamar más la atención.',
});

// ---------- Cada red ----------

function rules(c: Ctx): { checks: (SeoCheck | null)[]; manual: string[] } {
  const p = PLATFORMS[c.pid];
  const n = c.tags.length;
  const link = URL_RE.test(c.text), linkInComment = URL_RE.test(c.firstComment);
  const chars = [...c.text].length;
  const wordsN = words(c.text).length;
  switch (c.pid) {
    case 'instagram': {
      const reel = c.type === 'reel' || (c.type === 'story' && c.hasVideo);
      return {
        checks: [
          kwCheck(c, 'kw', 'Palabra clave en el pie de foto', 25, 'el pie de foto', p.truncateAt, 'consenso', S.igSearch),
          hashtagCheck('tags', n, 10, [[0, 0, 0.5], [1, 5, 1]], (n) => n > 5 ? `${n} hashtags: Instagram solo admite 5 desde diciembre de 2025.` : n === 0 ? 'Sin hashtags: añade de 1 a 5 concretos del tema.' : `${n} hashtag${n === 1 ? '' : 's'}: dentro del límite de 5.`, 'oficial', S.igLimit),
          tagKwCheck(c, 5, 'consenso', S.igSeo),
          altCheck(c, 10, 'consenso', S.igSeo),
          { id: 'len', label: 'Pie de foto con contexto', weight: 5, value: wordsN >= 10 ? 1 : wordsN >= 4 ? 0.5 : 0, evidence: 'consenso', source: S.igGoogle,
            detail: wordsN >= 10 ? 'El pie de foto explica de qué va (sirve también para Google).' : 'Pie de foto muy corto: explica de qué va en una o dos frases.' },
          ctaCheck(c, 10, 'guardar, compartir o comentar', 'consenso', S.igSearch),
          { id: 'link', label: 'Sin enlaces en el pie de foto', weight: 5, value: link ? 0 : 1, evidence: 'consenso', source: S.igSeo,
            detail: link ? 'El enlace no se puede pulsar en Instagram: ponlo en la bio y escribe «enlace en la bio».' : 'Sin enlaces que no se puedan pulsar.' },
          reel ? { id: 'cover', label: 'Portada del reel', weight: 5, value: c.post.thumbnail ? 1 : 0.5, evidence: 'consenso', source: S.igSeo,
            detail: c.post.thumbnail ? 'Tiene portada propia.' : 'Sin portada elegida: una con el tema escrito ayuda en tu perfil y en la búsqueda.' } : null,
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: [
          ...(reel ? ['Di la palabra clave y escríbela en pantalla en los primeros segundos del reel.'] : []),
          'Si quieres salir en Google: cuenta profesional, pública y con la opción de buscadores activada.',
        ],
      };
    }
    case 'tiktok': {
      const photo = c.type === 'photo';
      return {
        checks: [
          kwCheck(c, 'kw', 'Palabra clave en la descripción', 25, 'la descripción', 100, 'consenso', S.ttSearch),
          photo ? kwCheck(c, 'title-kw', 'Palabra clave en el título', 10, 'el título', null, 'consenso', S.ttSearch) : null,
          hashtagCheck('tags', n, 10, [[0, 0, 0.3], [1, 2, 0.7], [3, 5, 1], [6, 8, 0.6], [9, 999, 0.2]], (n, v) => v === 1 ? `${n} hashtags: bien.` : n === 0 ? 'Sin hashtags: añade 3–5 del tema.' : n < 3 ? `${n} hashtag${n === 1 ? '' : 's'}: puedes añadir alguno más del tema (3–5).` : `${n} hashtags: demasiados; quédate con 3–5 relevantes.`, 'consenso', S.ttSeo),
          tagKwCheck(c, 5, 'consenso', S.ttSearch),
          { id: 'len', label: 'Descripción clara y breve', weight: 10, value: wordsN > 150 ? 0.7 : wordsN >= 8 ? 1 : wordsN >= 4 ? 0.6 : 0.2, evidence: 'consenso', source: S.ttSeo,
            detail: wordsN > 150 ? 'Descripción muy larga: las cortas y directas suelen funcionar mejor.' : wordsN >= 8 ? 'Describe de qué va el vídeo con naturalidad.' : 'Descripción muy corta: di de qué va con la palabra clave.' },
          ctaCheck(c, 5, 'comentar o guardar', 'consenso', S.ttSeo),
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: [
          'Escribe la palabra clave en pantalla con la herramienta de texto de TikTok (el texto puesto con otras apps no lo lee).',
          'Dila en voz alta en los primeros segundos: TikTok transcribe el audio.',
          'Comprueba la frase en el buscador de TikTok: si sale en el autocompletado, la gente la busca.',
        ],
      };
    }
    case 'youtube': {
      const short = c.type === 'short';
      const tl = [...c.title].length;
      const desc = c.text;
      const dur = c.post.media.find((m) => m.kind === 'video')?.duration ?? 0;
      const stamps = (desc.match(/(^|\n)\s*\(?\d{1,2}:\d{2}(:\d{2})?\)?\s+\S/g) ?? []).length;
      const firstStamp = /(^|\n)\s*\(?0{1,2}:00\)?\s/.test(desc);
      const th = c.post.thumbnail;
      const titleKw = (() => {
        if (!c.kw) return { value: 0, detail: NO_KW };
        const m = kwMatch(c.title, c.kw);
        const pos = norm(c.title).indexOf(norm(c.kw).trim());
        const early = pos >= 0 && pos <= Math.max(40, norm(c.title).length * 0.4);
        return m >= 1 ? { value: early ? 1 : 0.8, detail: early ? `«${c.kw}» está al principio del título.` : `«${c.kw}» está en el título; mejor más al principio.` }
          : m > 0 ? { value: m, detail: `Están las palabras de «${c.kw}», pero no la frase como la buscaría la gente.` }
          : { value: 0, detail: `El título no incluye «${c.kw}»: es lo que más pesa en la búsqueda de YouTube.` };
      })();
      return {
        checks: [
          { id: 'title-kw', label: 'Palabra clave en el título', weight: 25, ...titleKw, evidence: 'oficial', source: S.ytSearch },
          { id: 'title-len', label: 'Título que no se corta', weight: 10, value: !tl ? 0 : tl <= 70 && tl >= 20 ? 1 : tl < 20 ? 0.5 : 0.6, evidence: 'consenso', source: S.ytSearch,
            detail: !tl ? 'Falta el título.' : tl > 70 ? `${tl} caracteres: en la búsqueda se corta hacia los 70.` : tl < 20 ? 'Título muy corto: di claramente de qué va.' : `${tl} caracteres: se ve entero.` },
          kwCheck(c, 'desc-kw', 'Palabra clave en las primeras líneas de la descripción', 15, 'la descripción', p.truncateAt, 'oficial', S.ytSearch),
          { id: 'desc-len', label: 'Descripción completa', weight: 10, value: chars >= (short ? 100 : 250) ? 1 : chars >= (short ? 40 : 100) ? 0.6 : 0.2, evidence: 'oficial', source: S.ytSearch,
            detail: chars >= (short ? 100 : 250) ? 'La descripción da contexto suficiente.' : `Descripción corta (${chars} caracteres): explica de qué trata${short ? '' : ' en 2–3 párrafos'} con la palabra clave.` },
          !short && dur >= 180 ? { id: 'chapters', label: 'Capítulos (marcas de tiempo)', weight: 10, value: firstStamp && stamps >= 3 ? 1 : stamps ? 0.5 : 0, evidence: 'consenso', source: S.ytSearch,
            detail: firstStamp && stamps >= 3 ? `${stamps} capítulos: ayudan a encontrar partes del vídeo.` : 'Añade capítulos en la descripción: «00:00 Intro», «01:15 …» (al menos 3, empezando por 00:00).' } : null,
          !short ? { id: 'thumb', label: 'Miniatura propia 16:9', weight: 15, value: !th ? 0 : Math.abs(th.width / th.height - 16 / 9) < 0.03 ? 1 : 0.5, evidence: 'consenso', source: S.ytSearch,
            detail: !th ? 'Sin miniatura propia: es, con el título, lo que decide el clic.' : Math.abs(th.width / th.height - 16 / 9) < 0.03 ? 'Miniatura propia en 16:9.' : 'La miniatura no es 16:9 (1280×720).' } : null,
          hashtagCheck('tags', n, 5, [[0, 0, 0.5], [1, 3, 1], [4, 15, 0.8], [16, 60, 0.4], [61, 9999, 0]], (n) => n > 60 ? `${n} hashtags: con más de 60 YouTube los ignora todos.` : n === 0 ? 'Sin hashtags: 1–3 del tema pueden salir junto al título.' : n <= 3 ? `${n} hashtag${n === 1 ? '' : 's'}: pueden salir junto al título.` : `${n} hashtags: solo se muestran 3; sobran.`, 'oficial', S.ytHash),
          { id: 'yt-tags', label: 'Etiquetas (cuentan poco)', weight: 3, value: !c.post.tags.length ? 0.4 : c.kw && c.post.tags.some((t) => kwMatch(t, c.kw) >= 0.7) ? 1 : 0.6, evidence: 'oficial', source: S.ytFaq,
            detail: !c.post.tags.length ? 'Sin etiquetas: YouTube dice que importan poco, pero ayudan con errores de escritura.' : 'Etiquetas puestas (YouTube dice que pesan poco: prioriza título y descripción).' },
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: ['Di la palabra clave en los primeros segundos: YouTube también entiende lo que se dice en el vídeo.'],
      };
    }
    case 'linkedin': {
      const doc = c.type === 'document', vid = c.type === 'video';
      const long = doc || vid ? chars >= 150 : chars >= 600;
      const paras = c.text.split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);
      return {
        checks: [
          kwCheck(c, 'kw', 'Tema en lo que se ve antes de "ver más"', 20, 'el texto', p.truncateAt, 'consenso', S.liAlgo),
          { id: 'len', label: 'Texto que se lee con calma', weight: 10, value: long ? 1 : chars >= (doc || vid ? 60 : 300) ? 0.7 : chars >= 100 ? 0.5 : 0.2, evidence: 'oficial', source: S.liDwell,
            detail: long ? 'Da para leer un rato: el tiempo de lectura cuenta en el ranking.' : `Texto corto (${chars} caracteres): con más contenido útil la gente se queda más.` },
          { id: 'kind', label: 'Formato que retiene', weight: 10, value: doc ? 1 : vid ? 0.9 : c.post.media.length ? 0.8 : 0.5, evidence: 'consenso', source: S.liAlgo,
            detail: doc ? 'Documento/carrusel: el formato que más retiene.' : vid ? 'Vídeo nativo.' : c.post.media.length ? 'Con imagen. Un documento (carrusel PDF) suele retener más.' : 'Solo texto: un documento o una imagen suelen retener más.' },
          ctaCheck(c, 10, 'comentar', 'consenso', S.liAlgo),
          { id: 'read', label: 'Fácil de leer', weight: 5, value: paras.length >= 3 && paras.every((x) => x.length <= 300) ? 1 : paras.length >= 2 ? 0.6 : 0.3, evidence: 'consenso', source: S.liAlgo,
            detail: paras.length >= 3 && paras.every((x) => x.length <= 300) ? 'Párrafos cortos y espaciados.' : 'Separa en párrafos cortos (1–3 líneas) para que se lea en el móvil.' },
          { id: 'link', label: 'Enlace en el primer comentario', weight: 5, value: link ? 0.5 : 1, evidence: 'debatido', source: S.liLinks,
            detail: link ? 'Hay un enlace en el texto. Muchas guías dicen que resta alcance (no está demostrado): prueba a ponerlo en el primer comentario.' : linkInComment ? 'El enlace va en el primer comentario.' : 'Sin enlaces en el texto.' },
          hashtagCheck('tags', n, 5, [[0, 3, 1], [4, 5, 0.7], [6, 999, 0.3]], (n, v) => v === 1 ? (n ? `${n} hashtag${n === 1 ? '' : 's'}: bien.` : 'Sin hashtags: en LinkedIn no hacen falta.') : `${n} hashtags: con 0–3 basta; no hay pruebas de que más den alcance.`, 'debatido', S.liAlgo),
          doc ? kwCheck(c, 'title-kw', 'Tema en el título del documento', 5, 'el título del documento', null, 'consenso', S.liAlgo) : null,
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: ['Responde a los comentarios en la primera hora: alarga la conversación y el alcance.'],
      };
    }
    case 'x':
      return {
        checks: [
          kwCheck(c, 'kw', 'Palabra clave en el texto', 20, 'el texto', null, 'consenso', S.xAlgo),
          { id: 'link', label: 'Enlace en una respuesta, no en el post', weight: 15, value: link ? 0.1 : 1, evidence: 'estudio', source: S.xLinks,
            detail: link ? 'Con enlace, los posts de cuentas sin Premium apenas tienen interacción: ponlo en la respuesta.' : linkInComment ? 'El enlace va en la respuesta.' : 'Sin enlaces en el post.' },
          hashtagCheck('tags', n, 10, [[0, 2, 1], [3, 3, 0.5], [4, 999, 0.1]], (n, v) => v === 1 ? (n ? `${n} hashtag${n === 1 ? '' : 's'}: bien.` : 'Sin hashtags: en X no hacen falta.') : `${n} hashtags: más de 2 rinde peor y parece spam.`, 'consenso', S.xAlgo),
          mediaCheck(c, 10, S.xAlgo),
          ctaCheck(c, 10, 'responder', 'consenso', S.xAlgo),
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: [],
      };
    case 'threads':
      return {
        checks: [
          kwCheck(c, 'kw', 'Palabra clave en el texto', 20, 'el texto', null, 'consenso', S.thTags),
          hashtagCheck('tags', n, 15, [[0, 0, 0.3], [1, 1, 1], [2, 999, 0.5]], (n) => n === 0 ? 'Sin etiqueta de tema: añade una (la más relevante) para salir en ese tema.' : n === 1 ? 'Una etiqueta de tema: perfecto.' : `${n} etiquetas: Threads solo admite una; deja la más relevante.`, 'oficial', S.thTags),
          tagKwCheck(c, 5, 'oficial', S.thTags),
          ctaCheck(c, 10, 'responder', 'consenso', S.thTags),
          mediaCheck(c, 5, S.thTags),
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: [],
      };
    case 'facebook':
      return {
        checks: [
          kwCheck(c, 'kw', 'Palabra clave en el texto', 15, 'el texto', p.truncateAt, 'consenso', S.fbAlgo),
          hashtagCheck('tags', n, 10, [[0, 5, 1], [6, 999, 0.3]], (n, v) => v === 1 ? (n ? `${n} hashtag${n === 1 ? '' : 's'}: dentro de lo recomendado por Meta (5 o menos).` : 'Sin hashtags: correcto.') : `${n} hashtags: Meta dice que con 5 o menos funciona mejor.`, 'oficial', S.fbSpam),
          { id: 'kind', label: 'Contenido nativo', weight: 10, value: c.hasVideo ? 1 : c.post.media.length ? 0.8 : 0.5, evidence: 'consenso', source: S.fbAlgo,
            detail: c.hasVideo ? 'Vídeo nativo.' : c.post.media.length ? 'Con imagen.' : 'Solo texto: con imagen o vídeo suele llegar más.' },
          ctaCheck(c, 10, 'comentar o compartir', 'consenso', S.fbAlgo),
          { id: 'link', label: 'Enlaces externos', weight: 5, value: link ? 0.5 : 1, evidence: 'debatido', source: S.fbAlgo,
            detail: link ? 'Lleva enlace: suele llegar menos que el contenido nativo (Meta no da cifras). Puedes ponerlo en el primer comentario.' : 'Sin enlaces externos en el texto.' },
          altCheck(c, 5, 'consenso', S.fbAlgo),
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: ['Que sea contenido propio: Meta reduce el alcance de lo reutilizado sin aportar nada.'],
      };
    case 'pinterest': {
      const linkPin = c.post.overrides.pinterest?.link?.trim();
      return {
        checks: [
          kwCheck(c, 'title-kw', 'Palabra clave al principio del título', 25, 'el título', 40, 'oficial', S.pinSeo),
          kwCheck(c, 'desc-kw', 'Palabra clave en la descripción', 15, 'la descripción', p.truncateAt, 'consenso', S.pinHub),
          { id: 'len', label: 'Descripción con detalle', weight: 10, value: chars >= 100 ? 1 : chars >= 40 ? 0.6 : 0.2, evidence: 'oficial', source: S.pinSeo,
            detail: chars >= 100 ? 'Descripción con detalle.' : `Descripción corta (${chars} caracteres): explica qué encontrará quien lo abra.` },
          { id: 'pin-link', label: 'Enlace de destino', weight: 15, value: linkPin ? 1 : 0, evidence: 'oficial', source: S.pinSeo,
            detail: linkPin ? 'Lleva enlace: que la página hable de lo mismo que el pin.' : 'Sin enlace de destino: ponlo en la pestaña Pinterest (tu web, producto o artículo).' },
          altCheck(c, 10, 'consenso', S.pinHub),
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: ['Guárdalo en un tablero cuyo nombre y descripción lleven la palabra clave.'],
      };
    }
    case 'bluesky':
      return {
        checks: [
          kwCheck(c, 'kw', 'Palabra clave en el texto', 20, 'el texto', null, 'oficial', S.bsky),
          altCheck(c, 15, 'consenso', S.bsky),
          hashtagCheck('tags', n, 5, [[0, 3, 1], [4, 999, 0.4]], (n, v) => v === 1 ? 'Hashtags bien.' : `${n} hashtags: con 1–3 basta para los feeds del tema.`, 'consenso', S.bsky),
          ctaCheck(c, 5, 'responder', 'consenso', S.bsky),
          mediaCheck(c, 5, S.bsky),
          formatCheck(c),
          stuffingCheck(c),
        ],
        manual: [],
      };
  }
}

/** Palabra clave: la de la publicación o, si no hay, la primera del proyecto que ya aparece en el texto. */
export function detectKeyword(post: Post, projectKeywords: string[] = []): { keyword: string; from: SeoResult['keywordFrom'] } {
  if (post.keyword?.trim()) return { keyword: post.keyword.trim(), from: 'post' };
  const all = `${post.title} ${post.text}`;
  const k = projectKeywords.find((x) => x.trim() && kwMatch(all, x) >= 0.7);
  return k ? { keyword: k.trim(), from: 'project' } : { keyword: '', from: null };
}

export function seoScore(pid: PlatformId, full: Post, projectKeywords: string[] = []): SeoResult {
  const post = forPlatform(pid, full);
  const text = platformText(pid, post);
  const { keyword, from } = detectKeyword({ ...post, text }, projectKeywords);
  const media = post.media;
  const c: Ctx = {
    pid, post, text, title: platformTitle(pid, post), kw: keyword, tags: extractHashtags(text), type: resolvePostType(pid, post).id,
    images: media.filter((m) => m.kind === 'image'), hasVideo: media.some((m) => m.kind === 'video'), firstComment: full.overrides[pid]?.firstComment ?? '',
  };
  const { checks: raw, manual } = rules(c);
  const checks = raw.filter((x): x is SeoCheck => !!x);
  const total = checks.reduce((a, x) => a + x.weight, 0) || 1;
  const score = Math.round((checks.reduce((a, x) => a + x.weight * Math.max(0, Math.min(1, x.value)), 0) / total) * 100);
  return { score, checks, manual, keyword, keywordFrom: from };
}

/** Puntos que se ganarían arreglando ese punto. */
export function gain(r: SeoResult, ch: SeoCheck) {
  const total = r.checks.reduce((a, x) => a + x.weight, 0) || 1;
  return Math.round(((1 - ch.value) * ch.weight / total) * 100);
}

export { SEO_BASE };
