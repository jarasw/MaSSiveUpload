import { useMemo } from 'react';
import type { PlatformId } from '../data/platforms';
import { mediaUrlForPath } from './api';
import { useApp } from './state';
import type { AccountSnapshot, FeedItem, MediaItem, Post, Profile } from './types';
import { loc } from '../i18n';
import { forPlatform, platformTitle } from './validate';

/** Una celda de la cuadrícula o tarjeta de la portada: lista para pintar. */
export interface FeedCell {
  key: string;
  img: string | null;
  title: string;
  views: string;
  date: number | null;
  kind?: FeedItem['kind'];
  short?: boolean;
  channel?: { name: string; avatar: string | null };
  /** Publicada desde MaSSive Upload (aún no estaba en la última lectura de la cuenta). */
  fromApp?: boolean;
}

export const pathUrl = (p: string | null | undefined) => (p ? mediaUrlForPath(p) : null);

const pathMedia = (p: string | null): MediaItem | null =>
  p ? { id: p, name: 'avatar', kind: 'image', path: p, url: mediaUrlForPath(p), width: 0, height: 0, size: 0 } : null;

function realBio(acc: AccountSnapshot) {
  const b = (acc.bio ?? '').trim();
  const h = acc.handle.replace(/^@/, '').toLowerCase();
  return b && b.toLowerCase() !== h && b.toLowerCase() !== (acc.name ?? '').toLowerCase() ? b : '';
}

/** Perfil que se ve en la vista previa: el del proyecto, completado con lo leído de la cuenta real. */
export function displayProfile(profile: Profile, acc?: AccountSnapshot): Profile {
  if (!acc) return profile;
  return {
    ...profile,
    // Lo leído de la cuenta real manda: así la vista previa es como la verá tu público.
    name: acc.name || profile.name,
    handle: acc.handle.replace(/^@/, '') || profile.handle,
    // Solo una bio de verdad: a veces la web devuelve el nombre de usuario en su lugar.
    bio: realBio(acc) || profile.bio,
    avatar: pathMedia(acc.avatar) ?? profile.avatar,
  };
}

function coverUrl(p: Post): string | null {
  const m = p.thumbnail ?? p.media.find((x) => x.kind === 'image') ?? p.media[0];
  if (!m) return null;
  return m.kind === 'video' ? m.poster ?? null : m.url;
}

/** Celdas de tu perfil: lo publicado desde la app después de la última lectura y lo que ya había en la cuenta. */
export function useAccountFeed(pid: PlatformId, current: Post) {
  const { project, projectPosts } = useApp();
  const acc = project.accounts?.[pid];
  return useMemo(() => {
    const since = acc?.fetchedAt ?? 0;
    const app: FeedCell[] = projectPosts
      .filter((p) => p.id !== current.id && (p.publishedOn?.[pid] ?? 0) > since)
      .sort((a, b) => (b.publishedOn[pid] ?? 0) - (a.publishedOn[pid] ?? 0))
      .map((p) => forPlatform(pid, p))
      .map((p) => ({
        key: 'app-' + p.id, img: coverUrl(p), title: platformTitle(pid, p) || p.title, views: '', date: p.publishedOn[pid] ?? null, fromApp: true,
        kind: p.media.some((m) => m.kind === 'video') ? (pid === 'instagram' ? 'reel' : 'video') : p.media.length > 1 ? 'carousel' : 'image',
      }));
    const real: FeedCell[] = (acc?.items ?? []).map((i) => ({
      key: i.id, img: pathUrl(i.image), title: i.title ?? '', views: fmtViews(i.views), date: i.date ?? null, kind: i.kind, short: i.short,
    }));
    return { acc, cells: [...app, ...real] };
  }, [acc, projectPosts, current.id, pid]);
}

/** Vídeos para la portada de YouTube: competidores y tu canal mezclados, como en la realidad. */
export function useYoutubeHome(current: Post, shorts = false) {
  const { project, projectPosts } = useApp();
  return useMemo(() => {
    const lists: FeedCell[][] = (project.competitors ?? []).filter((c) => c.platform === 'youtube' || !c.platform).map((c) =>
      c.items.filter((v) => !!v.short === shorts).map((v) => ({
        key: c.channelId + v.id, img: pathUrl(v.image), title: v.title ?? '', views: fmtViews(v.views), date: v.date ?? null, short: v.short,
        channel: { name: c.name || c.handle, avatar: pathUrl(c.avatar) },
      })));
    const own = project.accounts?.youtube;
    if (own) {
      const app = projectPosts
        .filter((p) => p.id !== current.id && (p.publishedOn?.youtube ?? 0) > own.fetchedAt)
        .map((p) => ({ key: 'app-' + p.id, img: coverUrl(p), title: platformTitle('youtube', p) || p.title, views: '', date: p.publishedOn.youtube ?? null, channel: { name: own.name || own.handle, avatar: pathUrl(own.avatar) }, fromApp: true }));
      lists.push([...app, ...own.items.filter((v) => !!v.short === shorts).slice(0, 4).map((v) => ({
        key: 'own' + v.id, img: pathUrl(v.image), title: v.title ?? '', views: fmtViews(v.views), date: v.date ?? null, channel: { name: own.name || own.handle, avatar: pathUrl(own.avatar) },
      }))]);
    }
    // Intercala un vídeo de cada canal por vuelta (lo más reciente primero), como hace la portada.
    const out: FeedCell[] = [];
    const sorted = lists.map((l) => [...l].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)));
    for (let round = 0; out.length < 40 && sorted.some((l) => l.length > round); round++) {
      for (const l of sorted) if (l[round]) out.push(l[round]);
    }
    return out;
  }, [project.competitors, project.accounts?.youtube, projectPosts, current.id, shorts]);
}

export function fmtViews(v: string | number | undefined): string {
  if (v === undefined || v === '') return '';
  if (typeof v === 'string') return v.trim();
  if (v >= 1e9) return (v / 1e9).toFixed(1).replace('.0', '').replace('.', ',') + ' mil M';
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' M';
  if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace('.0', '').replace('.', ',') + ' mil';
  return String(v);
}

export function timeAgo(t: number | null | undefined): string {
  if (!t) return '';
  const s = Math.max(1, (Date.now() - t) / 1000);
  // «hace 3 días», «3 days ago», «il y a 3 jours»… en el idioma de la interfaz.
  const rtf = new Intl.RelativeTimeFormat(loc(), { numeric: 'always' });
  const units: [number, Intl.RelativeTimeFormatUnit][] = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [n, unit] of units) if (s >= n) return rtf.format(-Math.floor(s / n), unit);
  return 'hace unos segundos';
}
