import type { Idea, Post } from './types';
import type { PlatformId } from '../data/platforms';
import { PLATFORMS } from '../data/platforms';
import { KIND_LABEL } from './planning';

/** Resumen de la idea (planos, láminas, qué comprobar) para las notas del plan. */
export function ideaNotes(i: Idea): string {
  const parts: string[] = [];
  if (i.notes) parts.push(i.notes);
  if (i.shots?.length) {
    parts.push('Planos:\n' + i.shots.map((s) => `• ${s.from ?? ''}${s.to != null ? `–${s.to}` : ''} s${s.text ? ` «${s.text}»` : ''}${s.note ? ` — ${s.note}` : ''}`).join('\n'));
  }
  if (i.slides?.length) {
    parts.push('Láminas:\n' + i.slides.map((s, n) => `${n + 1}. ${[s.title, s.text, s.footer && `(${s.footer})`, s.image && `[imagen: ${s.image}]`].filter(Boolean).join(' · ')}`).join('\n'));
  }
  if (i.check) parts.push('Comprobar antes de publicar: ' + i.check);
  if (i.kpi) parts.push('Métrica: ' + i.kpi);
  return parts.join('\n\n');
}

/** Datos de una publicación nueva a partir de una idea. */
export function postSeedFromIdea(i: Idea, defaults: PlatformId[]): { seed: Partial<Post>; scheduledAt: number | null } {
  const isVideo = i.kind === 'video' || i.kind === 'stories';
  const scheduledAt = i.date ? new Date(i.date + 'T19:00:00').getTime() : null;
  return {
    scheduledAt: scheduledAt && scheduledAt > Date.now() ? scheduledAt : null,
    seed: {
      title: i.title,
      text: i.caption || i.hook || '',
      platforms: i.platforms.length ? i.platforms : defaults,
      pillarId: i.pillarId,
      ideaId: i.id,
      media: i.cover && !isVideo ? [i.cover] : [],
      thumbnail: i.cover && isVideo ? i.cover : null,
      plan: { format: i.format || (i.kind ? KIND_LABEL[i.kind] : undefined), hook: i.hook, notes: ideaNotes(i) },
    },
  };
}

/** Pide a Claude los textos de cada red a partir de la idea. */
export function postTextsPrompt(i: Idea | undefined, post: Post) {
  const nets = post.platforms.map((p) => PLATFORMS[p].name).join(', ');
  const src = i
    ? `IDEA: ${i.title}\nGancho: ${i.hook ?? ''}\nTexto propuesto: ${i.caption ?? ''}\n${ideaNotes(i)}`
    : `PUBLICACIÓN: ${post.title}\nTexto actual: ${post.text}\n${post.plan?.notes ?? ''}`;
  return `Escribe los textos finales de esta publicación para: ${nets}.
${src}

Reglas: idioma del público del proyecto; respeta los límites de cada red (X 280 caracteres en total, Instagram máximo 5 hashtags, título de YouTube ≤ 100 caracteres, TikTok gancho en la primera línea, LinkedIn con un primer párrafo que se entienda antes del "ver más"); no inventes datos, fechas, cifras ni fuentes; incluye la llamada a la acción del proyecto cuando encaje.
Devuelve SOLO un JSON:
{"title":"título (para YouTube/TikTok)","text":"texto común","instagram":"…","tiktok":"…","x":"…","youtube":"descripción","linkedin":"…"}
(incluye solo las redes de la lista)`;
}
