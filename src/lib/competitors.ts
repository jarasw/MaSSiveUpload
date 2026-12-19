// Seguimiento de la competencia: cifras públicas leídas de sus perfiles (sin APIs de pago) y su evolución.
import type { PlatformId } from '../data/platforms';
import type { AccountSnapshot, FeedItem } from './types';
import { loc } from '../i18n';

/** Redes en las que se puede leer un perfil público. */
export const RIVAL_NETS: PlatformId[] = ['instagram', 'tiktok', 'youtube', 'x'];

export interface RivalPoint { key: string; at: number; followers: number | null }

export const rivalKey = (c: Pick<AccountSnapshot, 'platform' | 'handle' | 'channelId'>) =>
  `${c.platform}:${String(c.platform === 'youtube' && c.channelId ? c.channelId : c.handle || '').toLowerCase().replace(/^@/, '')}`;

/** "12,3 mil", "1.234", "1,2 M", "15K", "2.5M seguidores" → número. */
export function parseCount(v?: string | number | null): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = v.toLowerCase().replace(/ /g, ' ').trim();
  const m = /(\d[\d.,\s]*)\s*(mil\s*millones|millones|millón|mill|mil|m|k|b)?\b/.exec(s);
  if (!m) return null;
  let num = m[1].replace(/\s/g, '');
  const unit = m[2]?.replace(/\s/g, '') ?? '';
  const mult = unit === 'k' || unit === 'mil' ? 1e3 : unit === 'm' || unit.startsWith('mill') ? 1e6 : unit === 'b' || unit === 'milmillones' ? 1e9 : 1;
  if (mult === 1) num = num.replace(/[.,](?=\d{3}(\D|$))/g, ''); // separadores de miles
  else num = num.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); // "12,3 mil" o "1.2K"
  const n = parseFloat(num.replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n * mult) : null;
}

export const followersOf = (c: AccountSnapshot) => parseCount(c.stats?.followers ?? c.subscribers ?? null);

/** Añade el punto de hoy (uno por día y cuenta; como mucho 120 por cuenta). */
export function addPoint(history: RivalPoint[] = [], snap: AccountSnapshot, at = snap.fetchedAt): RivalPoint[] {
  const key = rivalKey(snap);
  const day = new Date(at).toDateString();
  const rest = history.filter((p) => !(p.key === key && new Date(p.at).toDateString() === day));
  const mine = [...rest.filter((p) => p.key === key), { key, at, followers: followersOf(snap) }].sort((a, b) => a.at - b.at).slice(-120);
  return [...rest.filter((p) => p.key !== key), ...mine];
}

/** Crecimiento de seguidores en los últimos `days` días (o desde la primera lectura si es más reciente). */
export function growth(history: RivalPoint[] = [], key: string, days = 30, now = Date.now()) {
  const pts = history.filter((p) => p.key === key && p.followers != null).sort((a, b) => a.at - b.at);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const from = pts.find((p) => p.at >= now - days * 864e5 && p.at < last.at) ?? pts[pts.length - 2];
  if (from === last || last.at - from.at < 36e5) return null;
  const delta = last.followers! - from.followers!;
  return { delta, pct: from.followers ? (delta / from.followers) * 100 : null, since: from.at };
}

/** Media de visualizaciones de sus últimas publicaciones (YouTube y TikTok las muestran). */
export function avgViews(items: FeedItem[]): number | null {
  const v = items.map((i) => parseCount(i.views ?? null)).filter((x): x is number => x != null && x > 0);
  return v.length >= 3 ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

/** Publicaciones por semana en las últimas 4 semanas (si la red da fechas). */
export function perWeek(items: FeedItem[], now = Date.now()): number | null {
  const dated = items.filter((i) => i.date);
  if (dated.length < 2) return null;
  return Math.round((dated.filter((i) => now - i.date! <= 28 * 864e5).length / 4) * 10) / 10;
}

/**
 * Lo que mejor les funciona: publicaciones que superan la media de su propia cuenta (así una cuenta grande no tapa a las demás).
 * Como mucho 3 por cuenta. Solo redes que muestran visualizaciones (YouTube, TikTok).
 */
export function topItems(list: AccountSnapshot[], n = 8, perAccount = 3) {
  const all = list.flatMap((c) => {
    const avg = avgViews(c.items);
    if (!avg) return [];
    return c.items
      .map((item) => ({ item, rival: c, views: parseCount(item.views ?? null), ratio: (parseCount(item.views ?? null) ?? 0) / avg }))
      .filter((x) => x.views && x.ratio >= 1)
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, perAccount);
  });
  return all.sort((a, b) => b.ratio - a.ratio).slice(0, n);
}

export const fmtCount = (n: number | null | undefined) =>
  n == null ? '—' : n >= 1e6 ? `${(n / 1e6).toLocaleString(loc(), { maximumFractionDigits: 1 })} M` : n >= 1e4 ? `${(n / 1e3).toLocaleString(loc(), { maximumFractionDigits: 1 })} mil` : n.toLocaleString(loc());

/** Datos para que Claude analice (compacto: pocos tokens). */
export function rivalsDigest(list: AccountSnapshot[], history: RivalPoint[], mine: AccountSnapshot[]) {
  const line = (c: AccountSnapshot, who: string) => {
    const g = growth(history, rivalKey(c));
    const top = [...c.items].sort((a, b) => (parseCount(b.views ?? null) ?? 0) - (parseCount(a.views ?? null) ?? 0)).slice(0, 6)
      .map((i) => `  · ${i.kind ?? ''} ${i.views ? `[${i.views} vistas] ` : ''}${(i.title || '').replace(/\s+/g, ' ').slice(0, 140) || '(sin texto)'}`).join('\n');
    return `${who} ${c.platform} @${c.handle.replace(/^@/, '')} (${c.name ?? ''}): ${fmtCount(followersOf(c))} seguidores${g ? `, ${g.delta >= 0 ? '+' : ''}${fmtCount(g.delta)} desde ${new Date(g.since).toLocaleDateString(loc())}` : ''}` +
      `${avgViews(c.items) ? `, media ${fmtCount(avgViews(c.items))} vistas` : ''}${perWeek(c.items) != null ? `, ${perWeek(c.items)} publicaciones/semana` : ''}\n${top}`;
  };
  return [...mine.map((c) => line(c, 'TU CUENTA ·')), ...list.map((c) => line(c, 'COMPETIDOR ·'))].join('\n\n');
}
