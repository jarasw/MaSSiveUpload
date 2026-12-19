import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useApp } from './state';
import { applyOutcome, isConnected, projectOf, publishTo, refreshAccounts } from './publisher';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { needsApproval } from './approval';
import { t } from '../i18n';
import type { Post } from './types';

/** Si la app estuvo cerrada mucho tiempo, no publica sola lo atrasado: avisa para revisarlo. */
const MAX_DELAY = 12 * 3600_000;

export function notify(title: string, body: string, onClick?: () => void) {
  try {
    const n = new Notification(t(title), { body: t(body), silent: false });
    n.onclick = () => { api.sys.focus(); onClick?.(); };
  } catch { /* notificaciones no disponibles */ }
}

const label = (p: Post) => (p.title || p.text || 'Publicación').slice(0, 60);

/**
 * Revisa cada minuto las publicaciones programadas: publica sola en las redes conectadas
 * y avisa de las que hay que subir a mano. Devuelve cuántas están pendientes.
 */
export function useAutoPublisher() {
  const { posts, updatePost, openPost, ready, projects, openQueue } = useApp();
  const postsRef = useRef(posts);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const running = useRef(new Set<string>());
  const [due, setDue] = useState(0);
  postsRef.current = posts;

  useEffect(() => {
    if (!ready) return;
    const check = async () => {
      const now = Date.now();
      const list = postsRef.current.filter((p) => p.status === 'scheduled' && p.scheduledAt && p.scheduledAt <= now);
      setDue(list.length);
      if (!list.length) return;
      // Cuentas conectadas de cada proyecto implicado: cada publicación sale por las de su proyecto.
      const byProject = new Map<string, Awaited<ReturnType<typeof refreshAccounts>>>();
      for (const id of new Set(list.map(projectOf))) byProject.set(id, await refreshAccounts(id));

      const reminders: { post: Post; late: boolean; nets: PlatformId[] }[] = [];
      for (const post of list) {
        // Proyecto con aprobación del cliente: lo no aprobado no se publica solo; se avisa una vez.
        if (needsApproval(post, projectsRef.current.find((x) => x.id === projectOf(post)))) {
          if (!post.approvalWarnedAt) {
            updatePost(post.id, { approvalWarnedAt: now });
            notify('Sin aprobar: no se ha publicado', `«${label(post)}» espera la aprobación del cliente. Ábrela para revisarla.`, () => openPost(post.id));
          }
          continue;
        }
        const acc = byProject.get(projectOf(post)) ?? [];
        const late = now - (post.scheduledAt ?? now) > MAX_DELAY;
        const auto = post.platforms.filter((pid) => isConnected(acc, pid) && !post.publishedOn[pid] && !post.results?.[pid]?.error);
        const manual = post.platforms.filter((pid) => !isConnected(acc, pid) && !post.publishedOn[pid]);

        if (post.autoPublish !== false && !late) {
          for (const pid of auto) {
            const key = `${post.id}:${pid}`;
            if (running.current.has(key)) continue;
            running.current.add(key);
            publishTo(pid, post)
              .then((out) => {
                updatePost(post.id, (p) => applyOutcome(p, pid, out));
                if (out.error) notify(`No se pudo publicar en ${PLATFORMS[pid].name}`, out.error, () => openPost(post.id));
                else notify(`Publicado en ${PLATFORMS[pid].name}`, label(post), () => out.url && api.sys.openExternal(out.url));
              })
              .finally(() => running.current.delete(key));
          }
        }

        const pendingManual = late || post.autoPublish === false ? [...manual, ...auto] : manual;
        if (pendingManual.length && !post.remindedAt) {
          updatePost(post.id, { remindedAt: now });
          reminders.push({ post, late: !!late, nets: pendingManual });
        }
      }
      // Una sola: se abre esa. Varias a la vez: un único aviso que abre la cola de subida.
      if (reminders.length === 1) {
        const { post, late, nets } = reminders[0];
        notify(late ? 'Publicación atrasada: revísala' : 'Toca publicar', `${nets.map((p) => PLATFORMS[p].name).join(', ')} · ${label(post)}`, () => openPost(post.id));
      } else if (reminders.length > 1) {
        const n = reminders.reduce((a, r) => a + r.nets.length, 0);
        notify(`Tienes ${reminders.length} publicaciones por subir`, `${n} subidas en total. Haz clic para ir red a red con la cola de subida.`, () => openQueue({ projectId: null, range: 'hoy' }));
      }
    };
    // Dos días después de publicar, recuerda apuntar los resultados (una vez por publicación).
    const askMetrics = () => {
      const now = Date.now();
      const list = postsRef.current.filter((p) => !p.metricsAskedAt && !p.metrics && Object.values(p.publishedOn ?? {}).some((t) => t && now - t > 2 * 864e5 && now - t < 14 * 864e5));
      for (const post of list.slice(0, 3)) {
        updatePost(post.id, { metricsAskedAt: now });
        notify('¿Qué tal ha funcionado?', `Apunta los resultados de «${label(post)}» o pega una captura de sus estadísticas.`, () => openPost(post.id));
      }
    };
    check();
    askMetrics();
    return api.onSchedulerTick(() => { check(); if (new Date().getMinutes() === 0) askMetrics(); });
  }, [ready, updatePost, openPost]);

  return due;
}
