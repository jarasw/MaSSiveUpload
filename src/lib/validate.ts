import { PLATFORMS, type PlatformId, type PostType } from '../data/platforms';
import type { MediaItem, Post } from './types';
import { withUtm } from './productivity';
import { formatDuration } from './media';

export type IssueLevel = 'error' | 'warn' | 'tip';
export interface Issue {
  level: IssueLevel;
  msg: string;
}

const URL_RE = /https?:\/\/[^\s]+/g;
const HASHTAG_RE = /(^|\s)#([\p{L}\p{N}_]+)/gu;

export function extractHashtags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(HASHTAG_RE)) out.push(m[2]);
  return out;
}

/** Longitud tal como la cuenta X (los enlaces cuentan 23, emojis 2). */
export function xLength(text: string) {
  let t = text.replace(URL_RE, 'x'.repeat(23));
  let n = 0;
  for (const ch of t) {
    const cp = ch.codePointAt(0)!;
    n += cp > 0x10ff ? 2 : 1;
  }
  return n;
}

export function textLength(pid: PlatformId, text: string) {
  return pid === 'x' ? xLength(text) : [...text].length;
}

/** Archivos que se publican en esa red: los propios de la red o, si no tiene, los comunes. */
export function platformMedia(pid: PlatformId, post: Post): MediaItem[] {
  return post.overrides[pid]?.media ?? post.media;
}

/** Portada/miniatura de esa red. */
export function platformThumb(pid: PlatformId, post: Post): MediaItem | null {
  const o = post.overrides[pid];
  return o && o.thumbnail !== undefined ? o.thumbnail : post.thumbnail;
}

/** La publicación tal como sale en una red (archivos, portada; el texto y el título se piden con platformText/Title). */
export function forPlatform(pid: PlatformId, post: Post): Post {
  const media = platformMedia(pid, post), thumbnail = platformThumb(pid, post);
  return media === post.media && thumbnail === post.thumbnail ? post : { ...post, media, thumbnail };
}

/** ¿Esa red, con ese tipo, usa portada/miniatura aparte? (en un carrusel la portada es la primera imagen). */
export function usesCover(pid: PlatformId, post: Post): boolean {
  const t = resolvePostType(pid, post).id;
  if (!platformMedia(pid, post).some((m) => m.kind === 'video')) return false;
  return (pid === 'youtube' && t === 'video') || (pid === 'instagram' && t === 'reel') || (pid === 'tiktok' && t === 'video')
    || ((pid === 'facebook' || pid === 'linkedin' || pid === 'pinterest') && t === 'video');
}

export const COVER_LABEL: Partial<Record<PlatformId, string>> = {
  youtube: 'Miniatura de YouTube (1280×720)', instagram: 'Portada del reel', tiktok: 'Portada del vídeo', facebook: 'Miniatura del vídeo', linkedin: 'Miniatura del vídeo', pinterest: 'Portada del pin de vídeo',
};

/** Tipo de publicación elegido o deducido a partir de los archivos. */
export function resolvePostType(pid: PlatformId, post: Post): PostType {
  const p = PLATFORMS[pid];
  const chosen = post.overrides[pid]?.postType;
  if (chosen) {
    const t = p.postTypes.find((x) => x.id === chosen);
    if (t) return t;
  }
  return p.postTypes.find((x) => x.id === autoPostType(pid, platformMedia(pid, post)))!;
}

export function autoPostType(pid: PlatformId, media: MediaItem[]): string {
  const videos = media.filter((m) => m.kind === 'video');
  const images = media.filter((m) => m.kind === 'image');
  const v = videos[0];
  switch (pid) {
    case 'instagram':
      if (media.length > 1) return 'carousel';
      if (v) return 'reel';
      return 'feed';
    case 'tiktok':
      return v ? 'video' : 'photo';
    case 'x':
      if (v) return 'video';
      return images.length ? 'images' : 'text';
    case 'youtube':
      if (v && v.width / v.height <= 1.01 && (v.duration ?? 0) <= 180) return 'short';
      return 'video';
    case 'linkedin':
    case 'bluesky':
    case 'facebook':
      if (v) return 'video';
      return images.length ? 'images' : 'text';
    case 'threads':
      return media.length ? 'media' : 'text';
    case 'pinterest':
      if (v) return 'video';
      return images.length > 1 ? 'carousel' : 'pin';
  }
}

export function platformText(pid: PlatformId, post: Post) {
  const o = post.overrides[pid];
  const text = o?.text != null && o.text !== '' ? o.text : pid === 'youtube' && post.description ? post.description : post.text;
  // Con seguimiento activado, cada red lleva sus enlaces con utm_source=<red>.
  return post.utm ? withUtm(text, pid, post.utm) : text;
}

export function platformTitle(pid: PlatformId, post: Post) {
  const o = post.overrides[pid];
  return o?.title || post.title;
}

export function validate(pid: PlatformId, full: Post): Issue[] {
  const post = forPlatform(pid, full);
  const p = PLATFORMS[pid];
  const type = resolvePostType(pid, post);
  const text = platformText(pid, post);
  const title = platformTitle(pid, post);
  const issues: Issue[] = [];
  const len = textLength(pid, text);

  // --- Texto ---
  if (len > p.textLimit) issues.push({ level: 'error', msg: `Texto demasiado largo: ${len}/${p.textLimit} caracteres.` });
  else if (len > p.truncateAt && pid !== 'x') issues.push({ level: 'tip', msg: `Solo se verán ${p.truncateAt} caracteres antes de "más". Pon el gancho al principio.` });
  if (!text.trim() && type.accepts === 'none') issues.push({ level: 'error', msg: 'La publicación no tiene texto.' });

  const tags = extractHashtags(text);
  if (p.hashtagLimit && tags.length > p.hashtagLimit) {
    issues.push({ level: 'error', msg: `${tags.length} hashtags: ${p.name} permite como máximo ${p.hashtagLimit}.` });
  } else if (tags.length && p.hashtagRecommended[1] === 0) {
    issues.push({ level: 'tip', msg: `En ${p.name} los hashtags apenas cuentan: mejor palabras clave naturales en el texto.` });
  } else if (tags.length > p.hashtagRecommended[1]) {
    issues.push({ level: 'warn', msg: `${tags.length} hashtags. Se recomiendan ${p.hashtagRecommended[0]}–${p.hashtagRecommended[1]}.` });
  } else if (tags.length < p.hashtagRecommended[0]) {
    issues.push({ level: 'tip', msg: `Añade ${p.hashtagRecommended[0]}–${p.hashtagRecommended[1]} hashtags relevantes.` });
  }

  // --- Título ---
  if (type.needsTitle && !title.trim()) issues.push({ level: 'error', msg: 'Falta el título.' });
  if (p.titleLimit && title.length > p.titleLimit) issues.push({ level: 'error', msg: `Título demasiado largo: ${title.length}/${p.titleLimit}.` });
  else if (pid === 'youtube' && title.length > 70) issues.push({ level: 'tip', msg: 'El título se cortará a partir de ~70 caracteres en búsqueda.' });
  if (pid === 'youtube') {
    const tagChars = post.tags.join(',').length;
    if (tagChars > (p.tagsLimit ?? 500)) issues.push({ level: 'error', msg: `Etiquetas: ${tagChars}/${p.tagsLimit} caracteres.` });
  }

  // --- Archivos ---
  const media = post.media;
  const hasVideo = media.some((m) => m.kind === 'video');
  const hasImage = media.some((m) => m.kind === 'image');
  if (type.accepts === 'video' && !hasVideo) issues.push({ level: 'error', msg: `${type.name} necesita un vídeo.` });
  if (type.accepts === 'image' && hasVideo) issues.push({ level: 'error', msg: `${type.name} solo admite imágenes.` });
  if (type.accepts === 'none' && media.length) issues.push({ level: 'warn', msg: 'Este tipo no incluye archivos; se ignorarán.' });
  if (type.accepts === 'video' && hasVideo && hasImage) issues.push({ level: 'warn', msg: 'Solo se usará el vídeo; las imágenes se ignoran.' });
  if (media.length < type.minItems && type.accepts !== 'none') issues.push({ level: 'error', msg: `Mínimo ${type.minItems} archivo(s).` });
  if (media.length > type.maxItems && type.accepts !== 'none' && type.accepts !== 'video') issues.push({ level: 'error', msg: `Máximo ${type.maxItems} archivos (tienes ${media.length}).` });

  const relevant = type.accepts === 'video' ? media.filter((m) => m.kind === 'video').slice(0, 1) : media;
  relevant.forEach((m, i) => {
    const r = m.width / m.height;
    const label = relevant.length > 1 ? `Archivo ${i + 1}: ` : '';
    if (type.accepts !== 'none' && (r < type.ratioRange[0] - 0.01 || r > type.ratioRange[1] + 0.01)) {
      issues.push({ level: 'warn', msg: `${label}proporción ${r.toFixed(2)} fuera del rango ideal; ${p.name} recortará o añadirá bandas.` });
    }
    if (m.kind === 'video' && type.durationSec && m.duration) {
      const { min, max } = type.durationSec;
      if (max && m.duration > max + 0.5) issues.push({ level: 'error', msg: `${label}dura ${formatDuration(m.duration)}; máximo ${formatDuration(max)}.` });
      if (min && m.duration < min) issues.push({ level: 'error', msg: `${label}dura menos de ${min} s.` });
    }
    const minSide = Math.min(m.width, m.height);
    if (minSide && minSide < 720 && type.accepts !== 'none') issues.push({ level: 'warn', msg: `${label}resolución baja (${m.width}×${m.height}). Usa al menos 1080 px.` });
  });

  // --- Miniatura ---
  if (pid === 'youtube' && type.id === 'video' && hasVideo) {
    if (!post.thumbnail) issues.push({ level: 'tip', msg: 'Añade una miniatura personalizada (1280×720): sube mucho el CTR.' });
    else {
      const r = post.thumbnail.width / post.thumbnail.height;
      if (Math.abs(r - 16 / 9) > 0.03) issues.push({ level: 'warn', msg: 'La miniatura debería ser 16:9 (1280×720).' });
      if (post.thumbnail.size > 2 * 1024 * 1024) issues.push({ level: 'warn', msg: 'La miniatura pesa más de 2 MB.' });
    }
  }
  if (pid === 'linkedin' && /https?:\/\//.test(text)) issues.push({ level: 'tip', msg: 'Los enlaces en el texto reducen el alcance: ponlos en el primer comentario.' });
  if (pid === 'x' && /https?:\/\//.test(text)) issues.push({ level: 'tip', msg: 'Los enlaces reducen alcance en X: considera ponerlos en una respuesta.' });

  return issues;
}

export function issueSummary(issues: Issue[]) {
  const errors = issues.filter((i) => i.level === 'error').length;
  const warns = issues.filter((i) => i.level === 'warn').length;
  return { errors, warns, ok: errors === 0 };
}
