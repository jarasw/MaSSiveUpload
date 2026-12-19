import { useEffect, useState, useSyncExternalStore } from 'react';
import { api, type AccountStatus, type PublishJob, type PublishProgress, type PublishResult } from './api';
import type { PlatformId } from '../data/platforms';
import type { Post, PublishOutcome, YouTubeOptions } from './types';
import { forPlatform, platformText, platformTitle, resolvePostType, validate } from './validate';

// ---------- Cuentas conectadas por API (cada proyecto tiene las suyas) ----------

const NONE: AccountStatus[] = [];
let accounts: Record<string, AccountStatus[]> = {};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Proyecto de una publicación (las antiguas sin proyecto son del proyecto por defecto). */
export const projectOf = (post: Pick<Post, 'projectId'>) => post.projectId ?? 'default';

export async function refreshAccounts(projectId: string) {
  const r = await api.accounts.list(projectId);
  if (r.ok) {
    accounts = { ...accounts, [projectId]: r.value };
    emit();
  }
  return accounts[projectId] ?? NONE;
}

export function setAccount(projectId: string, a: AccountStatus) {
  const list = accounts[projectId] ?? NONE;
  accounts = { ...accounts, [projectId]: list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a] };
  emit();
}

/** Cuentas conectadas por API del proyecto indicado. */
export function useAccounts(projectId: string) {
  const list = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => accounts[projectId] ?? NONE);
  useEffect(() => { refreshAccounts(projectId); }, [projectId]);
  return list;
}

/** Cuentas de varios proyectos a la vez (cola de subida de la agencia). */
export function useAccountMap(projectIds: string[]) {
  const map = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => accounts);
  const key = projectIds.join('|');
  useEffect(() => { for (const id of key.split('|').filter(Boolean)) refreshAccounts(id); }, [key]);
  return map;
}

export const isConnected = (list: AccountStatus[], pid: PlatformId) => list.some((a) => a.id === pid && a.connected);

/** Redes con publicación automática disponible (el resto, de momento, en modo asistido). */
export const AUTO_PLATFORMS: PlatformId[] = ['youtube', 'linkedin'];

export const DEFAULT_YT: YouTubeOptions = { privacy: 'public', categoryId: '22', madeForKids: false };

export const YT_CATEGORIES: [string, string][] = [
  ['22', 'Gente y blogs'], ['24', 'Entretenimiento'], ['27', 'Educación'], ['28', 'Ciencia y tecnología'], ['26', 'Consejos y estilo'],
  ['10', 'Música'], ['20', 'Videojuegos'], ['17', 'Deportes'], ['19', 'Viajes y eventos'], ['23', 'Comedia'], ['25', 'Noticias y política'],
  ['1', 'Cine y animación'], ['2', 'Motor'], ['15', 'Mascotas y animales'], ['29', 'ONG y activismo'],
];

// ---------- Publicación ----------

export function buildJob(pid: PlatformId, full: Post): PublishJob {
  const post = forPlatform(pid, full);
  const yt = { ...DEFAULT_YT, ...(post.youtube ?? {}) };
  // Si ya no da tiempo a que YouTube lo programe, se publica directamente.
  if (yt.privacy === 'scheduled' && (!post.scheduledAt || post.scheduledAt < Date.now() + 15 * 60_000)) yt.privacy = 'public';
  return {
    title: platformTitle(pid, post),
    text: platformText(pid, post),
    description: platformText(pid, post),
    tags: post.tags,
    media: post.media.map((m) => ({ name: m.name, kind: m.kind, path: m.path, url: m.url, width: m.width, height: m.height })),
    thumbnail: post.thumbnail ? { name: post.thumbnail.name, path: post.thumbnail.path, url: post.thumbnail.url } : null,
    postType: resolvePostType(pid, post).id,
    scheduledAt: post.scheduledAt,
    options: pid === 'youtube' ? yt : undefined,
  };
}

export async function publishTo(pid: PlatformId, post: Post): Promise<PublishOutcome> {
  const blocking = validate(pid, post).filter((i) => i.level === 'error');
  if (blocking.length) return { at: Date.now(), error: blocking.map((i) => i.msg).join(' ') };
  // Se publica con la cuenta conectada en el proyecto de la publicación, nunca con la de otro proyecto.
  const r = await api.publish.run({ jobId: post.id, projectId: projectOf(post), platform: pid, job: buildJob(pid, post) });
  if (!r.ok) return { at: Date.now(), error: r.error };
  const v: PublishResult = r.value;
  return { at: Date.now(), url: v.url, note: v.note, warnings: v.warnings };
}

/** Aplica el resultado a la publicación y calcula su nuevo estado. */
export function applyOutcome(post: Post, pid: PlatformId, out: PublishOutcome): Partial<Post> {
  const results = { ...(post.results ?? {}), [pid]: out };
  const publishedOn = out.error ? post.publishedOn : { ...post.publishedOn, [pid]: out.at };
  const all = post.platforms.every((p) => publishedOn[p]);
  const anyError = post.platforms.some((p) => results[p]?.error && !publishedOn[p]);
  return { results, publishedOn, status: all ? 'published' : anyError && post.status === 'scheduled' ? 'failed' : post.status };
}

/** Progreso en vivo de cada subida (clave: postId:red). */
export function usePublishProgress() {
  const [map, setMap] = useState<Record<string, PublishProgress>>({});
  useEffect(() => api.publish.onProgress((p) => setMap((m) => ({ ...m, [`${p.jobId}:${p.platform}`]: p }))), []);
  return map;
}
