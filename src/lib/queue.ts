// Cola de subida: todas las publicaciones pendientes (de uno o de todos los proyectos), red a red, una detrás de otra.
import { PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import type { Post, Project } from './types';
import { needsApproval } from './approval';
import { validate, issueSummary } from './validate';

export type QueueRange = 'atrasadas' | 'hoy' | 'manana' | 'semana';

export const RANGE_LABEL: Record<QueueRange, string> = {
  atrasadas: 'Atrasadas',
  hoy: 'Hasta hoy',
  manana: 'Hasta mañana',
  semana: 'Próximos 7 días',
};

export interface QueueTask {
  key: string;
  post: Post;
  pid: PlatformId;
  project: Project;
  /** Se publica sola por API (cuenta conectada) en vez de con la subida guiada. */
  auto: boolean;
  /** Motivo por el que no conviene publicarla todavía. */
  blocked?: string;
  /** Errores que impedirían publicarla en esa red. */
  errors: number;
}

/** Fin del periodo elegido (las atrasadas entran siempre). */
export function rangeEnd(range: QueueRange, now = Date.now()): number {
  if (range === 'atrasadas') return now;
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  if (range === 'manana') d.setDate(d.getDate() + 1);
  if (range === 'semana') d.setDate(d.getDate() + 6);
  return d.getTime();
}

export function buildQueue(
  posts: Post[],
  projects: Project[],
  opts: { range: QueueRange; projectId?: string | null; byNetwork?: boolean; connected?: (projectId: string, pid: PlatformId) => boolean; now?: number },
): QueueTask[] {
  const now = opts.now ?? Date.now();
  const end = rangeEnd(opts.range, now);
  const tasks: QueueTask[] = [];
  for (const post of posts) {
    if (post.status !== 'scheduled' || !post.scheduledAt || post.scheduledAt > end) continue;
    const project = projects.find((p) => p.id === (post.projectId ?? 'default'));
    if (!project || (opts.projectId && project.id !== opts.projectId)) continue;
    const blocked = needsApproval(post, project) ? 'Sin aprobar por el cliente' : undefined;
    for (const pid of post.platforms) {
      if (post.publishedOn?.[pid]) continue;
      tasks.push({
        key: `${post.id}:${pid}`, post, pid, project,
        auto: !!opts.connected?.(project.id, pid),
        blocked,
        errors: issueSummary(validate(pid, post)).errors,
      });
    }
  }
  const order = (pid: PlatformId) => PLATFORM_ORDER.indexOf(pid);
  // Por red: todas las de Instagram seguidas, luego TikTok… (menos cambios de ventana). Si no, por hora.
  return tasks.sort((a, b) =>
    (opts.byNetwork ? order(a.pid) - order(b.pid) || a.project.name.localeCompare(b.project.name, 'es') : 0) ||
    a.post.scheduledAt! - b.post.scheduledAt! ||
    order(a.pid) - order(b.pid));
}

/** Marca una red como publicada; si ya están todas, la publicación pasa a "Publicada". */
export function markDone(post: Post, pid: PlatformId, at = Date.now()): Partial<Post> {
  const publishedOn = { ...post.publishedOn, [pid]: at };
  return { publishedOn, status: post.platforms.every((p) => publishedOn[p]) ? 'published' : post.status };
}
