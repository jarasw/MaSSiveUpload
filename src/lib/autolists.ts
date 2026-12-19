// Listas automáticas (como las autolistas de Metricool): publicaciones «de fondo» que se vuelven a programar solas,
// por turnos, en huecos fijos de la semana. Se crean copias programadas con 2 semanas de antelación, para que puedas
// verlas en el calendario, cambiarlas o borrarlas antes de que salgan.
import { uid } from './media';
import type { AutoList, Post } from './types';

export const HORIZON_DAYS = 14;
export const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Fechas de los huecos semanales entre `from` (excluido) y `to` (incluido), en orden. */
export function slotTimes(slots: AutoList['slots'], from: number, to: number): number[] {
  const out: number[] = [];
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  for (; d.getTime() <= to; d.setDate(d.getDate() + 1)) {
    const dow = (d.getDay() + 6) % 7;
    for (const s of slots) {
      if (s.day !== dow) continue;
      const [h, m] = s.time.split(':').map(Number);
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0).getTime();
      if (t > from && t <= to) out.push(t);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

/** Copia de una publicación modelo, programada en `at`. */
export function copyFor(model: Post, list: AutoList, at: number, now = Date.now()): Post {
  return {
    ...model, id: uid(), status: 'scheduled', scheduledAt: at, createdAt: now, updatedAt: now, autolistId: list.id,
    platforms: list.platforms.length ? list.platforms.filter((p) => model.platforms.includes(p) || !model.platforms.length) : model.platforms,
    publishedOn: {}, results: {}, remindedAt: undefined, metrics: undefined, metricsAskedAt: undefined, approvalWarnedAt: undefined, checks: undefined, notes: undefined, sourceId: undefined,
  };
}

/**
 * Rellena los huecos que faltan hasta dentro de HORIZON_DAYS. Devuelve las copias nuevas y la lista actualizada.
 * Las publicaciones modelo que ya no existen se saltan; si no queda ninguna, no hace nada.
 */
export function fillAutolist(list: AutoList, posts: Post[], now = Date.now()): { copies: Post[]; list: AutoList } {
  const models = list.postIds.map((id) => posts.find((p) => p.id === id)).filter((p): p is Post => !!p && p.platforms.length > 0);
  const until = now + HORIZON_DAYS * 864e5;
  if (!list.active || !models.length || !list.slots.length) return { copies: [], list };
  const taken = new Set(posts.filter((p) => p.autolistId === list.id && p.scheduledAt).map((p) => p.scheduledAt));
  const copies: Post[] = [];
  let cursor = list.cursor;
  for (const at of slotTimes(list.slots, Math.max(now, list.filledUntil ?? 0), until)) {
    if (taken.has(at)) continue;
    const model = models[cursor % models.length];
    const copy = copyFor(model, list, at, now);
    if (!copy.platforms.length) { cursor++; continue; }
    copies.push(copy);
    cursor++;
  }
  return { copies, list: { ...list, cursor: cursor % Math.max(1, models.length), filledUntil: until } };
}

/** Copias futuras de una lista (para mostrarlas o quitarlas al pausarla). */
export const upcomingCopies = (list: AutoList, posts: Post[], now = Date.now()) =>
  posts.filter((p) => p.autolistId === list.id && p.status === 'scheduled' && (p.scheduledAt ?? 0) > now).sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));
