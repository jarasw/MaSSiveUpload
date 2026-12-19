import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import type { Post, Project } from './types';
import { learnedSlots } from './metrics';

/** Horas recomendadas por red (día 1=lunes … 7=domingo). Orientativas, horario de España. */
export const BEST_SLOTS: Record<PlatformId, { days: number[]; hours: number[] }> = {
  instagram: { days: [1, 2, 3, 4, 5], hours: [12, 19, 20] },
  tiktok: { days: [2, 3, 4, 6, 7], hours: [13, 19, 21] },
  x: { days: [1, 2, 3, 4, 5], hours: [9, 13] },
  youtube: { days: [4, 5, 6, 7], hours: [16, 18] },
  linkedin: { days: [2, 3, 4], hours: [8, 12] },
  bluesky: { days: [1, 2, 3, 4, 5], hours: [10, 19] },
  threads: { days: [1, 2, 3, 4, 5], hours: [8, 13] },
  facebook: { days: [1, 2, 3, 4, 5], hours: [10, 12] },
  pinterest: { days: [6, 7], hours: [20, 21] },
};

/**
 * Próximos huecos recomendados que no chocan con otras publicaciones del proyecto.
 * Si ya hay resultados suficientes, usa los días y horas que mejor te han funcionado a ti.
 */
export function suggestSlots(platforms: PlatformId[], posts: Post[], count = 4, from = Date.now()): number[] {
  const pid = platforms[0] ?? 'instagram';
  const slot = learnedSlots(pid, posts) ?? BEST_SLOTS[pid];
  const taken = posts.filter((p) => p.scheduledAt).map((p) => p.scheduledAt!);
  const out: number[] = [];
  const d = new Date(from);
  d.setMinutes(0, 0, 0);
  for (let i = 0; i < 24 * 21 && out.length < count; i++) {
    d.setHours(d.getHours() + 1);
    const dow = ((d.getDay() + 6) % 7) + 1;
    if (!slot.days.includes(dow) || !slot.hours.includes(d.getHours())) continue;
    if (taken.some((t) => Math.abs(t - +d) < 3 * 3600_000)) continue;
    if (out.some((t) => new Date(t).toDateString() === d.toDateString())) continue;
    out.push(+d);
  }
  return out;
}

export function weekRange(ref = new Date()) {
  const start = new Date(ref);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start: +start, end: +end };
}

/** Progreso del objetivo semanal por red. */
export function weeklyProgress(project: Project, posts: Post[], ref = new Date()) {
  const { start, end } = weekRange(ref);
  const inWeek = posts.filter((p) => p.scheduledAt && p.scheduledAt >= start && p.scheduledAt < end);
  return PLATFORM_ORDER.filter((pid) => (project.frequency[pid] ?? 0) > 0).map((pid) => ({
    pid,
    name: PLATFORMS[pid].name,
    goal: project.frequency[pid] ?? 0,
    planned: inWeek.filter((p) => p.platforms.includes(pid)).length,
    published: inWeek.filter((p) => p.publishedOn[pid]).length,
  }));
}

/** Reparto por pilar de las publicaciones en un rango de fechas. */
export function pillarBalance(project: Project, posts: Post[], start: number, end: number) {
  const list = posts.filter((p) => p.scheduledAt && p.scheduledAt >= start && p.scheduledAt < end);
  const total = list.length || 1;
  return project.pillars.map((pl) => {
    const n = list.filter((p) => p.pillarId === pl.id).length;
    return { ...pl, count: n, pct: Math.round((n / total) * 100) };
  });
}

export interface PlanItem {
  date: string;
  time: string;
  platforms: string[];
  format: string;
  pillar?: string;
  title: string;
  hook?: string;
  caption?: string;
  notes?: string;
}

export function planPrompt(opts: { start: string; days: number; platforms: PlatformId[]; focus: string; project: Project; web: boolean }) {
  const freq = opts.platforms.map((p) => `${PLATFORMS[p].name}: ${opts.project.frequency[p] ?? 2}/semana`).join(', ');
  return `Crea un plan editorial de ${opts.days} días empezando el ${opts.start} para estas redes y frecuencias: ${freq}.
${opts.focus ? `Enfoque o temas de este periodo: ${opts.focus}.` : ''}
${opts.web ? 'Busca antes en la web tendencias y fechas relevantes actuales para mi nicho y aprovéchalas.' : ''}
Reparte los pilares de contenido (${opts.project.pillars.map((p) => p.name).join(', ') || 'educar, inspirar, entretener, vender'}), usa las mejores horas de cada red y no repitas temas de mis últimas publicaciones.
Una misma pieza puede ir a varias redes si encaja (adaptando formato).

Devuelve SOLO un JSON (lista) con este formato, sin texto adicional:
[{"date":"YYYY-MM-DD","time":"HH:MM","platforms":["instagram","tiktok","x","youtube","linkedin"],"format":"reel|carrusel|post|historia|short|video|hilo|documento|texto","pillar":"nombre del pilar","title":"título interno corto","hook":"gancho de la primera línea","caption":"texto completo listo para publicar con hashtags adecuados a cada red","notes":"idea visual / guion breve"}]`;
}

export function ideasPrompt(n: number, focus: string) {
  return `Dame ${n} ideas de contenido nuevas para mi proyecto${focus ? ` sobre: ${focus}` : ''}. Variadas en pilares y formatos (visuales y de texto), con ganchos potentes, que no repitan mis últimas publicaciones ni las ideas que ya tengo. No inventes escenas, datos, fuentes ni hitos: si algo hay que comprobar o grabar, dilo en "check".
Devuelve SOLO un JSON (lista):
[{"title":"título interno corto","kind":"video|imagen|carrusel|texto|stories","hook":"gancho o primera línea, en el idioma del público","caption":"texto listo para publicar","notes":"cómo se hace: planos, láminas o desarrollo","check":"qué falta o hay que comprobar","kpi":"métrica útil","pillar":"nombre del pilar","platforms":["instagram","tiktok","x","youtube","linkedin"]}]`;
}

export const KIND_LABEL: Record<string, string> = { video: 'Vídeo', imagen: 'Imagen', carrusel: 'Carrusel', texto: 'Texto', stories: 'Stories', evento: 'Evento' };
export const STATUS_LABEL: Record<string, string> = {
  idea: 'Idea', propuesta: 'Propuesta', borrador: 'Borrador', material: 'Falta material', aprobada: 'Aprobada', 'en-curso': 'En curso', publicada: 'Publicada',
};
export const kindFromFormat = (f?: string): 'video' | 'imagen' | 'carrusel' | 'texto' | 'stories' => {
  const x = (f ?? '').toLowerCase();
  if (/reel|short|video|vídeo|tiktok/.test(x)) return 'video';
  if (/carrus|document/.test(x)) return 'carrusel';
  if (/stor/.test(x)) return 'stories';
  if (/hilo|texto|thread/.test(x)) return 'texto';
  return 'imagen';
};

export const validPlatforms = (list: unknown): PlatformId[] =>
  Array.isArray(list) ? (list.map((x) => String(x).toLowerCase().trim()).map((x) => (({ twitter: 'x', bsky: 'bluesky', fb: 'facebook', 'instagram threads': 'threads' } as Record<string, string>)[x] ?? x)).filter((x) => (PLATFORM_ORDER as string[]).includes(x)) as PlatformId[]) : [];
