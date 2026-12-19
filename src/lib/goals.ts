// Objetivos medibles del proyecto (seguidores, publicaciones, visualizaciones, interacción o menciones) con fecha límite.
// El progreso sale de los datos reales de la app y la previsión, del ritmo que llevas desde que creaste el objetivo.
import type { Post, Project } from './types';
import { DAY, hasData, publishedRows, summarize } from './metrics';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { loc } from '../i18n';

export type GoalKind = 'followers' | 'posts' | 'views' | 'er' | 'mentions';
export interface Goal {
  id: string;
  kind: GoalKind;
  /** Red concreta o todas. */
  platform: PlatformId | 'all';
  target: number;
  deadline: number;
  createdAt: number;
  /** Valor de partida (seguidores) al crear el objetivo. */
  start?: number | null;
}

export const GOAL_KINDS: { id: GoalKind; label: string; unit: string; hint: string }[] = [
  { id: 'followers', label: 'Seguidores', unit: 'seguidores', hint: 'Total de seguidores a alcanzar (se mide con la lectura de tus cuentas en Resultados).' },
  { id: 'posts', label: 'Publicaciones', unit: 'publicaciones', hint: 'Publicaciones hechas desde hoy hasta la fecha límite.' },
  { id: 'views', label: 'Visualizaciones', unit: 'visualizaciones', hint: 'Suma de visualizaciones de lo que publiques desde hoy.' },
  { id: 'er', label: 'Tasa de interacción', unit: '%', hint: 'Interacción media (ponderada por alcance) de lo que publiques desde hoy.' },
  { id: 'mentions', label: 'Menciones', unit: 'menciones', hint: 'Menciones de tu marca encontradas en Menciones desde hoy.' },
];
export const goalKind = (k: GoalKind) => GOAL_KINDS.find((x) => x.id === k)!;

/** Seguidores actuales (última lectura) de una red o la suma de todas. */
export function followersNow(project: Project, platform: PlatformId | 'all', at = Infinity): number | null {
  const pts = (project.followers ?? []).filter((x) => x.at <= at && (platform === 'all' || x.platform === platform));
  if (!pts.length) return null;
  const last = new Map<PlatformId, number>();
  for (const p of pts.slice().sort((a, b) => a.at - b.at)) last.set(p.platform, p.count);
  return [...last.values()].reduce((a, b) => a + b, 0);
}

export type GoalStatus = 'done' | 'on-track' | 'tight' | 'behind' | 'missed' | 'no-data';
export interface GoalProgress {
  current: number | null;
  start: number;
  /** 0–1 del camino recorrido. */
  pct: number;
  /** Valor previsto en la fecha límite al ritmo actual (null si aún no se puede estimar). */
  forecast: number | null;
  /** Lo que hace falta por semana desde hoy para llegar. */
  perWeek: number | null;
  status: GoalStatus;
  daysLeft: number;
}

/** Progreso y previsión de un objetivo. */
export function goalProgress(goal: Goal, project: Project, posts: Post[], now = Date.now()): GoalProgress {
  const daysLeft = Math.max(0, Math.ceil((goal.deadline - now) / DAY));
  const elapsed = Math.max(0, (Math.min(now, goal.deadline) - goal.createdAt) / DAY);
  const total = Math.max(1, (goal.deadline - goal.createdAt) / DAY);
  const net = (pid: PlatformId) => goal.platform === 'all' || pid === goal.platform;
  const rows = publishedRows(posts, goal.createdAt, goal.deadline + DAY).filter((r) => net(r.pid));

  let current: number | null = null;
  let start = 0;
  if (goal.kind === 'followers') {
    current = followersNow(project, goal.platform);
    start = goal.start ?? followersNow(project, goal.platform, goal.createdAt) ?? current ?? 0;
  } else if (goal.kind === 'posts') current = new Set(rows.map((r) => r.post.id)).size;
  else if (goal.kind === 'views') current = rows.filter((r) => hasData(r.m)).reduce((a, r) => a + r.views, 0);
  else if (goal.kind === 'er') current = summarize(rows).er;
  else {
    const brand = new Set((project.listening?.topics ?? []).filter((t) => t.kind === 'brand').map((t) => t.id));
    current = (project.listening?.mentions ?? []).filter((m) => m.at >= goal.createdAt && m.at <= goal.deadline + DAY && m.topicIds.some((id) => brand.has(id))).length;
  }

  if (current == null) return { current, start, pct: 0, forecast: null, perWeek: null, status: 'no-data', daysLeft };

  // La tasa de interacción es una media: no se acumula, se compara con el objetivo.
  if (goal.kind === 'er') {
    const enough = rows.filter((r) => hasData(r.m)).length >= 3;
    const pct = Math.min(1, current / goal.target);
    const status: GoalStatus = current >= goal.target ? (now > goal.deadline ? 'done' : 'on-track') : now > goal.deadline ? 'missed' : !enough ? 'no-data' : current >= goal.target * 0.85 ? 'tight' : 'behind';
    return { current, start: 0, pct, forecast: null, perWeek: null, status, daysLeft };
  }

  const gained = current - start;
  const needed = goal.target - start;
  const pct = needed <= 0 ? 1 : Math.max(0, Math.min(1, gained / needed));
  // Previsión lineal con el ritmo desde la creación (necesita al menos 3 días para no extrapolar ruido).
  const forecast = elapsed >= 3 ? start + (gained / elapsed) * total : null;
  const perWeek = daysLeft > 0 && current < goal.target ? ((goal.target - current) / daysLeft) * 7 : null;
  let status: GoalStatus;
  if (current >= goal.target) status = 'done';
  else if (now > goal.deadline) status = 'missed';
  else if (forecast == null) status = 'no-data';
  else if (forecast >= goal.target) status = 'on-track';
  else if (forecast >= start + needed * 0.85) status = 'tight';
  else status = 'behind';
  return { current, start, pct, forecast, perWeek, status, daysLeft };
}

export const STATUS_LABEL: Record<GoalStatus, string> = {
  done: 'Conseguido', 'on-track': 'Vas bien', tight: 'Muy justo', behind: 'Hay que acelerar', missed: 'No se llegó', 'no-data': 'Faltan datos',
};

export function goalTitle(g: Goal) {
  const k = goalKind(g.kind);
  const net = g.platform === 'all' ? '' : ` en ${PLATFORMS[g.platform].name}`;
  const n = g.kind === 'er' ? `${g.target.toLocaleString(loc())} %` : `${g.target.toLocaleString(loc())} ${k.unit}`;
  return `${g.kind === 'er' ? 'Interacción de' : 'Llegar a'} ${n}${net}`;
}
