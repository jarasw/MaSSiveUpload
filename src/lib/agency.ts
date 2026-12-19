// Vista de agencia: estado de cada proyecto, búsqueda en todos y mover cosas entre proyectos.
import type { Idea, Post, Project } from './types';
import { weeklyProgress } from './planning';
import { missingMetrics, publishedRows, summarize } from './metrics';
import { approvalState, needsApproval } from './approval';

const DAY = 864e5;
/** Las publicaciones antiguas sin proyecto pertenecen al proyecto inicial ('default'). */
export const projectIdOf = (p: Post) => p.projectId ?? 'default';

export interface ProjectStatus {
  project: Project;
  /** Programadas cuya hora ya pasó y siguen sin publicar. */
  overdue: Post[];
  /** Próximas programadas (de hoy en adelante). */
  upcoming: Post[];
  /** Objetivo semanal: publicaciones previstas (sin pasarse por red) / objetivo. */
  week: { planned: number; goal: number };
  drafts: number;
  /** Ideas aprobadas o en curso esperando publicación. */
  ideasReady: number;
  pendingMetrics: number;
  /** Últimos 30 días frente a los 30 anteriores. */
  published30: number;
  views30: number;
  viewsPrev30: number;
  er30: number | null;
  lastPublishedAt: number | null;
  /** Aprobación del cliente: esperando respuesta, con cambios pedidos y programadas pronto sin aprobar. */
  approval: { waiting: number; changes: number; unapprovedSoon: Post[] };
  /** Avisos ordenados de más a menos urgente. */
  alerts: { level: 'danger' | 'warn' | 'info'; text: string }[];
}

export function projectStatus(project: Project, allPosts: Post[], allIdeas: Idea[], now = Date.now()): ProjectStatus {
  const posts = allPosts.filter((p) => projectIdOf(p) === project.id);
  const ideas = allIdeas.filter((i) => i.projectId === project.id);
  const notDone = (p: Post) => p.platforms.some((pid) => !p.publishedOn[pid]);
  const overdue = posts.filter((p) => p.status === 'scheduled' && p.scheduledAt && p.scheduledAt <= now && notDone(p)).sort((a, b) => a.scheduledAt! - b.scheduledAt!);
  const upcoming = posts.filter((p) => p.status === 'scheduled' && p.scheduledAt && p.scheduledAt > now).sort((a, b) => a.scheduledAt! - b.scheduledAt!);
  const wp = weeklyProgress(project, posts, new Date(now));
  const week = { planned: wp.reduce((s, x) => s + Math.min(x.planned, x.goal), 0), goal: wp.reduce((s, x) => s + x.goal, 0) };
  const rows30 = publishedRows(posts, now - 30 * DAY, now + 1);
  const s30 = summarize(rows30);
  const sPrev = summarize(publishedRows(posts, now - 60 * DAY, now - 30 * DAY));
  const allRows = publishedRows(posts);
  const pendingMetrics = new Set(missingMetrics(posts, now).map((r) => r.post.id)).size;
  const drafts = posts.filter((p) => p.status === 'draft').length;
  const ideasReady = ideas.filter((i) => (i.status === 'aprobada' || i.status === 'en-curso') && !i.postId).length;
  const lastPublishedAt = allRows[0]?.at ?? null;

  const open = posts.filter((p) => p.status !== 'published');
  const approval = {
    waiting: open.filter((p) => approvalState(p) === 'enviada').length,
    changes: open.filter((p) => approvalState(p) === 'cambios').length,
    unapprovedSoon: [...overdue, ...upcoming].filter((p) => p.scheduledAt! < now + 3 * DAY && needsApproval(p, project)),
  };

  const alerts: ProjectStatus['alerts'] = [];
  const nSoon = approval.unapprovedSoon.length;
  if (nSoon) alerts.push({ level: 'danger', text: nSoon === 1 ? '1 sale en 3 días sin aprobar' : `${nSoon} salen en 3 días sin aprobar` });
  if (approval.changes) alerts.push({ level: 'warn', text: approval.changes === 1 ? 'El cliente pidió cambios en 1' : `El cliente pidió cambios en ${approval.changes}` });
  if (approval.waiting) alerts.push({ level: 'info', text: approval.waiting === 1 ? '1 esperando al cliente' : `${approval.waiting} esperando al cliente` });
  if (overdue.length) alerts.push({ level: 'danger', text: overdue.length === 1 ? '1 publicación atrasada' : `${overdue.length} publicaciones atrasadas` });
  const nextIn = upcoming[0]?.scheduledAt;
  if (week.goal && week.planned < week.goal) alerts.push({ level: 'warn', text: `Faltan ${week.goal - week.planned} para el objetivo semanal` });
  if (!nextIn && (posts.length || week.goal)) alerts.push({ level: 'warn', text: 'Nada programado' });
  if (lastPublishedAt && now - lastPublishedAt > 14 * DAY) alerts.push({ level: 'warn', text: `Sin publicar desde hace ${Math.floor((now - lastPublishedAt) / DAY)} días` });
  if (pendingMetrics) alerts.push({ level: 'info', text: pendingMetrics === 1 ? '1 publicación sin resultados' : `${pendingMetrics} publicaciones sin resultados` });
  if (ideasReady) alerts.push({ level: 'info', text: ideasReady === 1 ? '1 idea aprobada por preparar' : `${ideasReady} ideas aprobadas por preparar` });

  return {
    project, overdue, upcoming, week, drafts, ideasReady, pendingMetrics,
    published30: s30.posts, views30: s30.views, viewsPrev30: sPrev.views, er30: s30.er,
    lastPublishedAt, approval, alerts,
  };
}

/** Orden para la vista de agencia: primero los que necesitan atención. */
export function byUrgency(list: ProjectStatus[]) {
  const score = (s: ProjectStatus) => s.alerts.reduce((n, a) => n + (a.level === 'danger' ? 100 : a.level === 'warn' ? 10 : 1), 0);
  return [...list].sort((a, b) => score(b) - score(a) || a.project.name.localeCompare(b.project.name, 'es'));
}

// ---------- Búsqueda rápida (Ctrl+K) ----------

/** Minúsculas y sin tildes, para buscar "cafe" y encontrar "Café". */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Puntuación de un texto para una búsqueda de varias palabras (0 = no coincide). */
export function matchScore(text: string, query: string): number {
  const t = fold(text);
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  let score = 0;
  for (const w of words) {
    const i = t.indexOf(w);
    if (i < 0) return 0;
    score += i === 0 ? 3 : /\W/.test(t[i - 1]) ? 2 : 1;
  }
  return score;
}

// ---------- Mover entre proyectos ----------

/** El pilar se conserva si el otro proyecto tiene uno con el mismo nombre. */
export function mapPillar(pillarId: string | undefined, from: Project | undefined, to: Project): string | undefined {
  if (!pillarId) return undefined;
  const name = from?.pillars.find((p) => p.id === pillarId)?.name;
  return name ? to.pillars.find((p) => fold(p.name) === fold(name))?.id : undefined;
}

export function movePostTo(post: Post, from: Project | undefined, to: Project): Post {
  return { ...post, projectId: to.id, pillarId: mapPillar(post.pillarId, from, to), updatedAt: Date.now() };
}

export function moveIdeaTo(idea: Idea, from: Project | undefined, to: Project): Idea {
  return { ...idea, projectId: to.id, pillarId: mapPillar(idea.pillarId, from, to) };
}
