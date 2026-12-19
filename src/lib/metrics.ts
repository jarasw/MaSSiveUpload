// Estadísticas: cálculo de resultados a partir de las cifras de cada publicación y de las cuentas.
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import type { AccountSnapshot, FollowerPoint, MetricKey, Post, PostMetrics, Project } from './types';
import { resolvePostType } from './validate';
import { loc, uiLanguage } from '../i18n';

export const DAY = 864e5;

// ---------- Campos por red ----------

export const METRIC_LABEL: Record<MetricKey, string> = {
  views: 'Visualizaciones',
  reach: 'Alcance',
  likes: 'Me gusta',
  comments: 'Comentarios',
  shares: 'Compartidos',
  saves: 'Guardados',
  clicks: 'Clics',
  follows: 'Seguidores ganados',
};

/** Qué cifras ofrece cada red en sus estadísticas, en el orden en que las muestra. */
export const METRIC_FIELDS: Record<PlatformId, MetricKey[]> = {
  instagram: ['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'follows', 'clicks'],
  tiktok: ['views', 'likes', 'comments', 'shares', 'saves', 'follows'],
  x: ['views', 'likes', 'comments', 'shares', 'saves', 'clicks', 'follows'],
  youtube: ['views', 'likes', 'comments', 'shares', 'follows'],
  linkedin: ['views', 'reach', 'likes', 'comments', 'shares', 'clicks', 'follows'],
  bluesky: ['likes', 'comments', 'shares'],
  threads: ['views', 'likes', 'comments', 'shares'],
  facebook: ['views', 'reach', 'likes', 'comments', 'shares', 'clicks'],
  pinterest: ['views', 'saves', 'clicks', 'follows'],
};

/** Nombre de cada cifra tal y como lo llama la red (para encontrarla en sus estadísticas). */
export function metricLabel(pid: PlatformId, key: MetricKey): string {
  const own: Partial<Record<PlatformId, Partial<Record<MetricKey, string>>>> = {
    instagram: { views: 'Visualizaciones', reach: 'Cuentas alcanzadas', clicks: 'Visitas al perfil' },
    x: { views: 'Impresiones', comments: 'Respuestas', shares: 'Reposts', clicks: 'Clics en enlace' },
    youtube: { follows: 'Suscriptores' },
    linkedin: { views: 'Impresiones', reach: 'Miembros alcanzados', likes: 'Reacciones', shares: 'Veces compartido' },
    bluesky: { comments: 'Respuestas', shares: 'Reposts' },
    threads: { comments: 'Respuestas', shares: 'Reposts' },
    facebook: { likes: 'Reacciones', clicks: 'Clics en enlace' },
    pinterest: { views: 'Impresiones', saves: 'Guardados', clicks: 'Clics en el enlace' },
  };
  return own[pid]?.[key] ?? METRIC_LABEL[key];
}

// ---------- Números ----------

/** Lee cifras como "12,3 mil", "1.2K", "3,4 M" o "1.234" (formatos de las redes). */
export function parseCount(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined;
  if (typeof v !== 'string') return undefined;
  const m = /(\d[\d.,\s]*)\s*(millones|millón|mill|mil|mln|k|m|b)?\b/i.exec(v.replace(/ /g, ' '));
  if (!m) return undefined;
  const raw = m[1].replace(/\s/g, '');
  const suf = (m[2] || '').toLowerCase();
  const mult = suf === 'mil' || suf === 'k' ? 1e3 : suf === 'b' ? 1e9 : suf ? 1e6 : 1;
  let n: number;
  if (mult > 1) n = parseFloat(raw.replace(',', '.').replace(/[.,](?=.*[.,])/g, ''));
  else n = parseInt(raw.replace(/[.,]/g, ''), 10);
  return Number.isFinite(n) ? Math.round(n * mult) : undefined;
}

export const fmtNum = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  // En otros idiomas, la abreviatura de cada uno (12K, 1,2 Mio.…).
  if (uiLanguage() !== 'es' && a >= 1e4) return new Intl.NumberFormat(loc(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  if (a >= 1e6) return (n / 1e6).toLocaleString(loc(), { maximumFractionDigits: 1 }) + ' M';
  if (a >= 1e4) return (n / 1e3).toLocaleString(loc(), { maximumFractionDigits: 1 }) + ' mil';
  return Math.round(n).toLocaleString(loc());
};
export const fmtPct = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? '—' : n.toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }) + ' %');

// ---------- Cálculos por publicación ----------

export const interactionsOf = (m?: PostMetrics) => (m ? (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0) + (m.saves ?? 0) : 0);

/** Tasa de interacción: interacciones / alcance (o visualizaciones si no hay alcance). */
export function erOf(m?: PostMetrics): number | null {
  if (!m) return null;
  const base = m.reach || m.views;
  return base ? (interactionsOf(m) / base) * 100 : null;
}

export const hasData = (m?: PostMetrics) => !!m && (['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'clicks', 'follows'] as MetricKey[]).some((k) => m[k] != null);

/** Una publicación en una red, ya publicada. */
export interface MetricRow {
  post: Post;
  pid: PlatformId;
  at: number;
  m?: PostMetrics;
  views: number;
  interactions: number;
  er: number | null;
}

/** Todas las publicaciones ya publicadas (una fila por red), opcionalmente dentro de un periodo. */
export function publishedRows(posts: Post[], from = 0, to = Infinity): MetricRow[] {
  const rows: MetricRow[] = [];
  for (const post of posts) {
    for (const pid of post.platforms) {
      const at = post.publishedOn?.[pid];
      if (!at || at < from || at >= to) continue;
      const m = post.metrics?.[pid];
      rows.push({ post, pid, at, m, views: m?.views ?? 0, interactions: interactionsOf(m), er: erOf(m) });
    }
  }
  return rows.sort((a, b) => b.at - a.at);
}

export interface Summary {
  posts: number;
  rows: number;
  withData: number;
  views: number;
  reach: number;
  interactions: number;
  follows: number;
  clicks: number;
  /** Tasa de interacción global (ponderada por alcance). */
  er: number | null;
}

export function summarize(rows: MetricRow[]): Summary {
  const data = rows.filter((r) => hasData(r.m));
  let inter = 0, base = 0;
  for (const r of data) {
    const b = r.m!.reach || r.m!.views;
    if (b) { inter += r.interactions; base += b; }
  }
  return {
    posts: new Set(rows.map((r) => r.post.id)).size,
    rows: rows.length,
    withData: data.length,
    views: data.reduce((s, r) => s + r.views, 0),
    reach: data.reduce((s, r) => s + (r.m!.reach ?? 0), 0),
    interactions: data.reduce((s, r) => s + r.interactions, 0),
    follows: data.reduce((s, r) => s + (r.m!.follows ?? 0), 0),
    clicks: data.reduce((s, r) => s + (r.m!.clicks ?? 0), 0),
    er: base ? (inter / base) * 100 : null,
  };
}

/** Variación porcentual entre dos valores (null si no se puede comparar). */
export const change = (now: number | null, before: number | null) => (now == null || before == null || before === 0 ? null : ((now - before) / Math.abs(before)) * 100);

// ---------- Periodos ----------

export type PeriodId = '7d' | '30d' | '90d' | 'month' | 'prevMonth';
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: '7d', label: '7 días' },
  { id: '30d', label: '30 días' },
  { id: '90d', label: '90 días' },
  { id: 'month', label: 'Este mes' },
  { id: 'prevMonth', label: 'Mes pasado' },
];

export interface Period { id: PeriodId; from: number; to: number; prevFrom: number; prevTo: number; label: string; bucket: 'day' | 'week' }

export function periodRange(id: PeriodId, now = new Date()): Period {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const end = +today + DAY;
  const monthName = (d: Date) => d.toLocaleDateString(loc(), { month: 'long', year: 'numeric' });
  if (id === 'month' || id === 'prevMonth') {
    const start = new Date(today.getFullYear(), today.getMonth() - (id === 'prevMonth' ? 1 : 0), 1);
    const stop = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const prev = new Date(start.getFullYear(), start.getMonth() - 1, 1);
    if (id === 'prevMonth') return { id, from: +start, to: +stop, prevFrom: +prev, prevTo: +start, label: monthName(start), bucket: 'day' };
    // Mes en curso: se compara con los mismos días del mes anterior (del 1 al mismo día), no con el mes entero.
    const elapsed = Math.round((end - +start) / DAY);
    const prevEnd = new Date(prev.getFullYear(), prev.getMonth(), Math.min(elapsed, new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate()) + 1);
    return { id, from: +start, to: end, prevFrom: +prev, prevTo: +prevEnd, label: monthName(start), bucket: 'day' };
  }
  const days = id === '7d' ? 7 : id === '30d' ? 30 : 90;
  return { id, from: end - days * DAY, to: end, prevFrom: end - 2 * days * DAY, prevTo: end - days * DAY, label: `últimos ${days} días`, bucket: days > 31 ? 'week' : 'day' };
}

/** Serie temporal por día o semana (lunes) dentro del periodo. */
export function trend(rows: MetricRow[], p: Period, value: (r: MetricRow[]) => number) {
  const out: { from: number; to: number; label: string; value: number; n: number }[] = [];
  const d = new Date(p.from);
  if (p.bucket === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  while (+d < p.to) {
    const from = +d;
    if (p.bucket === 'week') d.setDate(d.getDate() + 7); else d.setDate(d.getDate() + 1);
    const to = +d;
    const inside = rows.filter((r) => r.at >= from && r.at < to);
    const f = new Date(from);
    out.push({
      from, to, n: inside.length, value: value(inside),
      label: p.bucket === 'week' ? `Sem. ${f.toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}` : f.toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' }),
    });
  }
  return out;
}

// ---------- Agrupaciones ----------

export interface Group {
  key: string; label: string; color?: string; pid?: PlatformId; rows: MetricRow[]; s: Summary;
  /** Media de visualizaciones de las publicaciones que tienen esa cifra. */
  avgViews: number;
  /** Mediana: no la dispara una publicación viral. */
  medianViews: number;
  /** Tasa de interacción ajustada por el número de publicaciones (para ordenar sin que gane un caso suelto). */
  erAdj: number | null;
}

/** Media «encogida» hacia la media general: con pocas publicaciones pesa más la general (evita conclusiones con 1 caso). */
export const shrink = (sum: number, n: number, prior: number, k = 3) => (sum + k * prior) / (n + k);
export function median(values: number[]) {
  if (!values.length) return 0;
  const v = values.slice().sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

function group(rows: MetricRow[], keyOf: (r: MetricRow) => { key: string; label: string; color?: string; pid?: PlatformId } | null): Group[] {
  const map = new Map<string, Group>();
  for (const r of rows) {
    const k = keyOf(r);
    if (!k) continue;
    const g = map.get(k.key) ?? { ...k, rows: [], s: summarize([]), avgViews: 0, medianViews: 0, erAdj: null };
    g.rows.push(r);
    map.set(k.key, g);
  }
  const overall = summarize(rows).er;
  return [...map.values()].map((g) => {
    const s = summarize(g.rows);
    const views = g.rows.filter((r) => r.m?.views != null).map((r) => r.views);
    const ers = g.rows.filter((r) => hasData(r.m) && r.er != null).map((r) => r.er!);
    return {
      ...g, s,
      avgViews: views.length ? views.reduce((a, b) => a + b, 0) / views.length : 0,
      medianViews: median(views),
      erAdj: s.er == null ? null : overall == null ? s.er : shrink(s.er * ers.length, ers.length, overall),
    };
  });
}

export const byPlatform = (rows: MetricRow[]) =>
  group(rows, (r) => ({ key: r.pid, label: PLATFORMS[r.pid].name, pid: r.pid })).sort((a, b) => PLATFORM_ORDER.indexOf(a.pid!) - PLATFORM_ORDER.indexOf(b.pid!));

export const byPillar = (rows: MetricRow[], project: Project) =>
  group(rows, (r) => {
    const pl = project.pillars.find((x) => x.id === r.post.pillarId);
    return pl ? { key: pl.id, label: pl.name, color: pl.color } : { key: '-', label: 'Sin pilar' };
  });

export const byFormat = (rows: MetricRow[]) =>
  group(rows, (r) => {
    const t = resolvePostType(r.pid, r.post);
    return { key: `${r.pid}:${t.id}`, label: `${t.name} · ${PLATFORMS[r.pid].short}`, pid: r.pid };
  });

// ---------- Mejores horas (con tus propios datos) ----------

export const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const BANDS: { label: string; from: number; to: number; hour: number }[] = [
  { label: '6–10 h', from: 6, to: 10, hour: 8 },
  { label: '10–13 h', from: 10, to: 13, hour: 12 },
  { label: '13–16 h', from: 13, to: 16, hour: 14 },
  { label: '16–19 h', from: 16, to: 19, hour: 17 },
  { label: '19–22 h', from: 19, to: 22, hour: 20 },
  { label: '22–6 h', from: 22, to: 30, hour: 22 },
];
export const bandOf = (h: number) => BANDS.findIndex((b) => (h >= b.from && h < b.to) || (h + 24 >= b.from && h + 24 < b.to));
export const dayOf = (t: number) => (new Date(t).getDay() + 6) % 7;

/** Hora a la que salió: la programada si la hay (la publicación real puede marcarse más tarde). */
export const slotTime = (r: MetricRow) => r.post.scheduledAt ?? r.at;

/** Cuadrícula día × franja con la tasa de interacción media (o visualizaciones si no hay tasa). */
export function heatmap(rows: MetricRow[]) {
  const data = rows.filter((r) => hasData(r.m));
  const useEr = data.filter((r) => r.er != null).length >= data.length / 2;
  const cells = DAYS.map(() => BANDS.map(() => ({ sum: 0, n: 0 })));
  let total = 0, count = 0;
  for (const r of data) {
    const v = useEr ? r.er : r.views;
    if (v == null) continue;
    const t = slotTime(r);
    const c = cells[dayOf(t)][bandOf(new Date(t).getHours())];
    c.sum += v;
    c.n++;
    total += v; count++;
  }
  const prior = count ? total / count : 0;
  // score: media ajustada (una sola publicación buena no pinta la franja como la mejor). avg: la media real.
  return { useEr, n: data.length, cells: cells.map((row) => row.map((c) => ({ n: c.n, avg: c.n ? c.sum / c.n : null, score: c.n ? shrink(c.sum, c.n, prior) : null }))) };
}

/** Días y horas que mejor te funcionan en una red, si ya hay datos suficientes (8 publicaciones). */
export function learnedSlots(pid: PlatformId, posts: Post[]): { days: number[]; hours: number[] } | null {
  const rows = publishedRows(posts).filter((r) => r.pid === pid && hasData(r.m));
  if (rows.length < 8) return null;
  const useEr = rows.filter((r) => r.er != null).length >= rows.length / 2;
  const scored = rows.filter((r) => (useEr ? r.er != null : true));
  const score = (r: MetricRow) => (useEr ? r.er! : r.views);
  const sum = (list: MetricRow[]) => list.reduce((s, r) => s + score(r), 0);
  const overall = sum(scored) / scored.length;
  const rank = <T,>(keys: T[], of: (r: MetricRow) => T) =>
    keys.map((k) => ({ k, list: scored.filter((r) => of(r) === k) })).filter((x) => x.list.length >= 2)
      .map((x) => ({ k: x.k, v: shrink(sum(x.list), x.list.length, overall) })).sort((a, b) => b.v - a.v);
  const days = rank([0, 1, 2, 3, 4, 5, 6], (r) => dayOf(slotTime(r))).filter((x) => x.v >= overall * 0.9).slice(0, 4).map((x) => x.k + 1);
  const bands = rank(BANDS.map((_, i) => i), (r) => bandOf(new Date(slotTime(r)).getHours())).slice(0, 2).map((x) => BANDS[x.k].hour);
  if (!days.length || !bands.length) return null;
  return { days, hours: bands };
}

// ---------- Seguidores ----------

/** Añade un punto al historial de seguidores a partir de una lectura de la cuenta (uno por día y red). */
export function withFollowerPoint(list: FollowerPoint[] | undefined, snap: AccountSnapshot): FollowerPoint[] {
  const count = parseCount(snap.subscribers ?? snap.stats?.followers);
  const prev = list ?? [];
  if (count == null) return prev;
  const day = new Date(snap.fetchedAt).toDateString();
  const rest = prev.filter((x) => !(x.platform === snap.platform && new Date(x.at).toDateString() === day));
  return [...rest, { at: snap.fetchedAt, platform: snap.platform, count }].sort((a, b) => a.at - b.at).slice(-2000);
}

/** Seguidores al principio y al final de un periodo, por red. */
export function followerChange(project: Project, from: number, to: number) {
  /** since: si no había lectura antes del periodo, la variación se mide desde esa fecha (no desde el inicio). */
  const out: { pid: PlatformId; start: number | null; end: number; delta: number | null; since: number | null; points: FollowerPoint[] }[] = [];
  for (const pid of PLATFORM_ORDER) {
    const all = (project.followers ?? []).filter((x) => x.platform === pid);
    if (!all.length) continue;
    const upto = all.filter((x) => x.at < to);
    const last = upto[upto.length - 1] ?? all[all.length - 1];
    const before = all.filter((x) => x.at <= from).pop() ?? all.find((x) => x.at >= from && x.at < to && x !== last) ?? null;
    out.push({ pid, start: before?.count ?? null, end: last.count, delta: before ? last.count - before.count : null, since: before && before.at > from ? before.at : null, points: all });
  }
  return out;
}

// ---------- Emparejar con lo leído de las cuentas ----------

/** Identificador estable de una publicación a partir de su enlace (sirve aunque el enlace cambie de forma). */
export function postKey(url?: string | null): string | null {
  if (!url) return null;
  const s = String(url);
  const m =
    /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(s) ||
    /tiktok\.com\/.*\/(?:video|photo)\/(\d+)/.exec(s) ||
    /instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/.exec(s) ||
    /(?:x|twitter)\.com\/[^/]+\/status\/(\d+)/.exec(s) ||
    /linkedin\.com\/.*(?:activity[:-]|ugcPost[:-]|share[:-])(\d+)/.exec(s);
  return m ? m[1] : s.replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
}

/**
 * Busca en lo leído de tus cuentas las publicaciones que tienen enlace y actualiza sus visualizaciones.
 * Devuelve los cambios a aplicar.
 */
export function matchAccountViews(project: Project, posts: Post[]): { postId: string; pid: PlatformId; views: number }[] {
  const out: { postId: string; pid: PlatformId; views: number }[] = [];
  for (const post of posts) {
    for (const pid of post.platforms) {
      const key = postKey(post.metrics?.[pid]?.url ?? post.results?.[pid]?.url);
      const acc = project.accounts?.[pid];
      if (!key || !acc) continue;
      const item = acc.items.find((i) => postKey(i.url) === key);
      const views = parseCount(item?.views);
      if (views && views !== post.metrics?.[pid]?.views) out.push({ postId: post.id, pid, views });
    }
  }
  return out;
}

/** Publicaciones ya publicadas hace más de 2 días sin ninguna cifra (para pedirte sus resultados). */
export function missingMetrics(posts: Post[], now = Date.now()) {
  return publishedRows(posts).filter((r) => !hasData(r.m) && now - r.at > 2 * DAY);
}

/**
 * Cifras apuntadas demasiado pronto (menos de 48 h después de publicar) en publicaciones que ya tienen más de una semana:
 * siguen creciendo después, así que se comparan mal con las demás. Conviene actualizarlas.
 */
export function staleMetrics(posts: Post[], now = Date.now()) {
  return publishedRows(posts).filter((r) => hasData(r.m) && r.m!.source !== 'cuenta' && r.m!.updatedAt - r.at < 2 * DAY && now - r.at > 7 * DAY);
}

// ---------- Resumen para Claude ----------

/** Lo que ha funcionado y lo que no, para que Claude lo tenga en cuenta en todas sus propuestas. */
export function performanceContext(project: Project, posts: Post[]): string {
  const rows = publishedRows(posts, Date.now() - 120 * DAY).filter((r) => hasData(r.m));
  if (rows.length < 3) return '';
  const name = (r: MetricRow) => (r.post.title || r.post.text || 'Sin texto').replace(/\s+/g, ' ').slice(0, 70);
  const pillar = (r: MetricRow) => project.pillars.find((p) => p.id === r.post.pillarId)?.name;
  const line = (r: MetricRow) => `- [${PLATFORMS[r.pid].short}] ${name(r)}${pillar(r) ? ` (${pillar(r)})` : ''}: ${fmtNum(r.views)} vis., ${fmtNum(r.interactions)} interacciones${r.er != null ? `, ${fmtPct(r.er)}` : ''}`;
  const ranked = rows.slice().sort((a, b) => (b.er ?? -1) - (a.er ?? -1) || b.views - a.views);
  const nets = byPlatform(rows).map((g) => `${g.label}: media ${fmtNum(g.avgViews)} vis., interacción ${fmtPct(g.s.er)} (${g.s.withData} publ.)`);
  const pillars = byPillar(rows, project).filter((g) => g.key !== '-').map((g) => `${g.label} ${fmtPct(g.s.er)}`);
  return [
    'RESULTADOS REALES (últimos 4 meses; básate en esto para recomendar):',
    `Por red: ${nets.join(' · ')}`,
    pillars.length ? `Interacción por pilar: ${pillars.join(' · ')}` : '',
    'Lo que mejor funcionó:',
    ...ranked.slice(0, 5).map(line),
    rows.length >= 8 ? 'Lo que peor funcionó:' : '',
    ...(rows.length >= 8 ? ranked.slice(-3).map(line) : []),
  ].filter(Boolean).join('\n');
}
