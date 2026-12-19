// Escucha social: temas, filtro de precisión, sentimiento, impacto, cuota de voz y alertas.
// Inspirado en Brand24 (menciones, sentimiento, alcance, influencia, cuota de voz, alertas), con fuentes gratuitas.
import type { RawMention } from './api';
import type { ListenTopic, Listening, Mention, MentionSource, Sentiment, TopicKind } from './types';

export interface SourceInfo { id: MentionSource; name: string; what: string; needs?: 'session'; hashtagsOnly?: boolean }
export const SOURCES: SourceInfo[] = [
  { id: 'news', name: 'Noticias', what: 'Medios y blogs de Google Noticias (últimos 30 días)' },
  { id: 'youtube', name: 'YouTube', what: 'Vídeos recientes que te nombran en el título o la descripción' },
  { id: 'bluesky', name: 'Bluesky', what: 'Publicaciones públicas recientes' },
  { id: 'x', name: 'X', what: 'Búsqueda en directo con la sesión de X del proyecto (úsala con moderación)', needs: 'session' },
  { id: 'hn', name: 'Hacker News', what: 'Noticias y comentarios del mundo tech' },
  { id: 'mastodon', name: 'Mastodon', what: 'Solo hashtags (mastodon.social)', hashtagsOnly: true },
];
export const SOURCE_NAME = Object.fromEntries(SOURCES.map((s) => [s.id, s.name])) as Record<MentionSource, string>;

export const KIND_LABEL: Record<TopicKind, string> = { brand: 'Tu marca', competitor: 'Competidor', topic: 'Tema del sector', hashtag: 'Hashtag' };
export const SENTIMENT_LABEL: Record<Sentiment, string> = { pos: 'Positiva', neu: 'Neutral', neg: 'Negativa' };
export const DEFAULT_SOURCES: MentionSource[] = ['news', 'youtube', 'bluesky'];

/** Minúsculas y sin tildes, para comparar. */
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** ¿Aparece la palabra clave como palabra completa? «#darkmoney» también vale sin #. */
export function hasKeyword(text: string, keyword: string) {
  const k = norm(keyword.trim()).replace(/^#/, '');
  if (!k) return false;
  const words = k.split(/\s+/).map(esc).join('[\\s_-]*');
  return new RegExp(`(^|[^\\p{L}\\p{N}])#?${words}(?![\\p{L}\\p{N}])`, 'u').test(norm(text));
}

/** Filtro de precisión (como el de Brand24): alguna palabra clave y ninguna excluida. */
export function matchesTopic(m: Pick<RawMention, 'text' | 'title'>, t: Pick<ListenTopic, 'keywords' | 'exclude'>) {
  const text = `${m.title ?? ''} ${m.text}`;
  return t.keywords.some((k) => hasKeyword(text, k)) && !t.exclude.some((k) => k.trim() && hasKeyword(text, k));
}

/** Qué búsquedas se lanzan en cada fuente para un tema. */
export function queriesFor(t: ListenTopic, source: MentionSource): string[] {
  const kws = t.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 5);
  if (source === 'mastodon') return kws.filter((k) => k.startsWith('#') || t.kind === 'hashtag').map((k) => k.replace(/^#/, '').replace(/\s+/g, ''));
  const quote = (k: string) => (/\s/.test(k) && !k.startsWith('#') ? `"${k}"` : k);
  if (source === 'x') {
    const not = t.exclude.filter(Boolean).slice(0, 5).map((e) => `-${quote(e)}`).join(' ');
    return [[kws.map(quote).join(' OR '), not].filter(Boolean).join(' ')];
  }
  return kws.map(quote);
}

/** Interacciones de una mención (lo que la fuente cuenta). */
export const engagementOf = (m: Pick<Mention, 'likes' | 'comments' | 'shares'>) => (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0);

/**
 * Impacto 0–10 (similar al «influencer score» de Brand24): crece con el logaritmo de las interacciones,
 * las visualizaciones y los seguidores del autor. Sin datos, las noticias cuentan como 4 (un medio llega a mucha gente).
 */
export function impactOf(m: Mention): number {
  const reach = engagementOf(m) * 10 + (m.views ?? 0) + (m.followers ?? 0) / 10;
  if (!reach) return m.source === 'news' ? 4 : 1;
  return Math.max(1, Math.min(10, Math.round(Math.log10(reach + 1) * 1.6 * 10) / 10));
}

// Sentimiento local aproximado (cuando Claude no está disponible). Solo orienta: se marca como «estimado».
const POS = ['genial', 'increible', 'encanta', 'encantado', 'buenisimo', 'recomiendo', 'recomendable', 'excelente', 'brutal', 'maravilla', 'gracias', 'enhorabuena', 'felicidades', 'adictivo', 'mejor', 'top', 'love', 'great', 'amazing', 'awesome', 'excellent', 'recommend', 'fantastic', 'fun', 'beautiful', 'masterpiece', 'congrats', 'gem', 'addictive', 'best', 'wishlisted'];
const NEG = ['malo', 'horrible', 'odio', 'estafa', 'timo', 'decepcion', 'decepcionante', 'aburrido', 'roto', 'bug', 'bugs', 'fallo', 'fallos', 'peor', 'basura', 'caro', 'lento', 'reembolso', 'queja', 'hate', 'terrible', 'awful', 'scam', 'boring', 'broken', 'crash', 'crashes', 'worst', 'refund', 'disappointed', 'disappointing', 'trash', 'garbage', 'overpriced', 'laggy', 'unplayable'];
export function localSentiment(text: string): Sentiment {
  const words = norm(text).split(/[^a-z0-9ñ]+/);
  let s = 0;
  for (const w of words) { if (POS.includes(w)) s++; else if (NEG.includes(w)) s--; }
  return s > 0 ? 'pos' : s < 0 ? 'neg' : 'neu';
}

/** Convierte lo que trae una fuente en una mención guardable. */
export function toMention(r: RawMention, topicId: string, now = Date.now()): Mention {
  const m: Mention = {
    id: r.id, topicIds: [topicId], source: r.source as MentionSource, url: r.url, author: r.author, handle: r.handle, title: r.title,
    text: r.text, at: Math.min(r.at || now, now), fetchedAt: now, likes: r.likes, comments: r.comments, shares: r.shares, views: r.views, followers: r.followers, place: r.place,
  };
  if (r.sentiment) { m.sentiment = r.sentiment; m.sentimentBy = 'source'; }
  return m;
}

export const MAX_MENTIONS = 1500;
export const KEEP_DAYS = 120;

/** Junta menciones nuevas con las guardadas: sin duplicados, conserva tu sentimiento y estrella, y poda lo viejo. */
export function mergeMentions(old: Mention[], incoming: Mention[], now = Date.now()): { list: Mention[]; added: Mention[] } {
  const map = new Map(old.map((m) => [m.id, m]));
  const added: Mention[] = [];
  for (const m of incoming) {
    const prev = map.get(m.id);
    if (prev) {
      map.set(m.id, { ...prev, topicIds: [...new Set([...prev.topicIds, ...m.topicIds])], likes: m.likes ?? prev.likes, comments: m.comments ?? prev.comments, shares: m.shares ?? prev.shares, views: m.views ?? prev.views });
    } else {
      map.set(m.id, m);
      added.push(m);
    }
  }
  const limit = now - KEEP_DAYS * 864e5;
  const list = [...map.values()].filter((m) => m.starred || m.at >= limit).sort((a, b) => b.at - a.at);
  const starred = list.filter((m) => m.starred);
  const rest = list.filter((m) => !m.starred).slice(0, Math.max(0, MAX_MENTIONS - starred.length));
  return { list: [...starred, ...rest].sort((a, b) => b.at - a.at), added };
}

export const emptyListening = (): Listening => ({ topics: [], mentions: [] });

// ---------- Métricas ----------
export interface ListenStats {
  count: number;
  interactions: number;
  views: number;
  sentiment: Record<Sentiment, number>;
  bySource: { source: MentionSource; count: number }[];
  byDay: { day: number; count: number; neg: number }[];
}

export function inRange(list: Mention[], from: number, to: number, topicId?: string | null) {
  return list.filter((m) => m.at >= from && m.at < to && (!topicId || m.topicIds.includes(topicId)));
}

export function listenStats(list: Mention[], from: number, to: number): ListenStats {
  const sentiment: Record<Sentiment, number> = { pos: 0, neu: 0, neg: 0 };
  const src = new Map<MentionSource, number>();
  const days = new Map<number, { count: number; neg: number }>();
  // Día a día con el calendario (no sumando 24 h): los días de cambio de hora duran 23 o 25 h.
  for (const d = new Date(from), end = to; d.setHours(0, 0, 0, 0) < end; d.setDate(d.getDate() + 1)) days.set(d.getTime(), { count: 0, neg: 0 });
  let interactions = 0, views = 0;
  for (const m of list) {
    sentiment[m.sentiment ?? 'neu']++;
    src.set(m.source, (src.get(m.source) ?? 0) + 1);
    interactions += engagementOf(m);
    views += m.views ?? 0;
    const key = new Date(m.at).setHours(0, 0, 0, 0);
    const d = days.get(key);
    if (d) { d.count++; if (m.sentiment === 'neg') d.neg++; }
  }
  return {
    count: list.length, interactions, views, sentiment,
    bySource: [...src.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count),
    byDay: [...days.entries()].map(([day, v]) => ({ day, ...v })),
  };
}

/** Desde cuándo se vigila: la primera búsqueda (o, en datos antiguos, la primera mención descargada). */
export function watchStart(L: { since?: number; mentions: Mention[] }): number | null {
  if (L.since) return L.since;
  let min = Infinity;
  for (const m of L.mentions) if (m.fetchedAt < min) min = m.fetchedAt;
  return Number.isFinite(min) ? min : null;
}

/**
 * Variación frente al periodo anterior, solo si ese periodo se vigiló entero. Si no, la búsqueda inicial
 * (que trae pocas menciones antiguas por fuente) haría parecer un crecimiento enorme que no es real.
 */
export function periodChange(now: number, before: number, prevFrom: number, since: number | null) {
  if (since == null || since > prevFrom + 864e5 || !before) return null;
  return ((now - before) / before) * 100;
}

/** Cuota de voz: menciones (e interacciones) de tu marca frente a la competencia en el periodo. */
export function shareOfVoice(topics: ListenTopic[], list: Mention[]) {
  const rows = topics.filter((t) => t.kind === 'brand' || t.kind === 'competitor').map((t) => {
    const ms = list.filter((m) => m.topicIds.includes(t.id));
    return { topic: t, count: ms.length, interactions: ms.reduce((a, m) => a + engagementOf(m), 0) };
  });
  const total = rows.reduce((a, r) => a + r.count, 0);
  const totalI = rows.reduce((a, r) => a + r.interactions, 0);
  return rows.map((r) => ({ ...r, share: total ? r.count / total : 0, shareI: totalI ? r.interactions / totalI : 0 })).sort((a, b) => b.count - a.count);
}

/** Autores con más impacto (los «influencers» que hablan de ti). */
export function topAuthors(list: Mention[], n = 8) {
  const map = new Map<string, { author: string; source: MentionSource; count: number; impact: number; url: string }>();
  for (const m of list) {
    if (!m.author) continue;
    const key = `${m.source}:${m.handle || m.author}`;
    const cur = map.get(key) ?? { author: m.author, source: m.source, count: 0, impact: 0, url: m.url };
    cur.count++;
    cur.impact = Math.max(cur.impact, impactOf(m));
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.impact - a.impact || b.count - a.count).slice(0, n);
}

/** Avisos tras una búsqueda: pico de menciones y menciones negativas con impacto. */
export function detectAlerts(all: Mention[], added: Mention[], topics: ListenTopic[], now = Date.now()) {
  const out: { kind: 'spike' | 'negative'; text: string; topicId?: string }[] = [];
  for (const t of topics) {
    const mine = all.filter((m) => m.topicIds.includes(t.id));
    const last24 = mine.filter((m) => m.at >= now - 864e5).length;
    const prev7 = mine.filter((m) => m.at >= now - 8 * 864e5 && m.at < now - 864e5).length / 7;
    if (last24 >= 5 && last24 >= prev7 * 2.5) out.push({ kind: 'spike', topicId: t.id, text: `Pico de menciones de «${t.name}»: ${last24} en 24 h (media de ${prev7.toFixed(1)} al día)` });
  }
  const neg = added.filter((m) => m.sentiment === 'neg' && impactOf(m) >= 3);
  if (neg.length) out.push({ kind: 'negative', text: neg.length === 1 ? `Mención negativa con impacto: «${neg[0].text.slice(0, 80)}»` : `${neg.length} menciones negativas con impacto` });
  return out;
}

// ---------- Claude ----------
export const SENTIMENT_BATCH = 40;

export function sentimentPrompt(batch: Mention[], topics: ListenTopic[]) {
  const name = (m: Mention) => topics.filter((t) => m.topicIds.includes(t.id)).map((t) => t.name).join(', ');
  return `Clasifica el sentimiento de cada mención HACIA el tema indicado (no el tono general). pos = elogia o recomienda; neg = critica, se queja o advierte; neu = informa, pregunta o no opina.
Devuelve SOLO JSON: {"1":"pos","2":"neu",...} con todas las claves.

${batch.map((m, i) => `${i + 1}. [tema: ${name(m)}] ${(m.title && !m.text.startsWith(m.title) ? m.title + ' — ' : '') + m.text.replace(/\s+/g, ' ').slice(0, 300)}`).join('\n')}`;
}

export function parseSentiments(json: unknown, batch: Mention[]): Record<string, Sentiment> {
  const out: Record<string, Sentiment> = {};
  if (!json || typeof json !== 'object') return out;
  for (const [k, v] of Object.entries(json as Record<string, unknown>)) {
    const m = batch[Number(k) - 1];
    if (m && (v === 'pos' || v === 'neu' || v === 'neg')) out[m.id] = v;
  }
  return out;
}

/** Datos compactos para que Claude resuma el periodo (pocos tokens). */
export function listenDigest(topics: ListenTopic[], list: Mention[], prevCount: number) {
  const s = listenStats(list, 0, Infinity);
  const sov = shareOfVoice(topics, list).map((r) => `${r.topic.name} (${KIND_LABEL[r.topic.kind]}): ${r.count} menciones, ${(r.share * 100).toFixed(0)} %`).join('; ');
  const top = [...list].sort((a, b) => impactOf(b) - impactOf(a)).slice(0, 25)
    .map((m) => `- [${SOURCE_NAME[m.source]}${m.sentiment ? ' · ' + m.sentiment : ''} · impacto ${impactOf(m)}] ${m.author ?? ''}: ${(m.title && !m.text.startsWith(m.title) ? m.title + ' — ' : '') + m.text.replace(/\s+/g, ' ').slice(0, 220)}`).join('\n');
  return `Temas: ${topics.map((t) => `${t.name} (${KIND_LABEL[t.kind]})`).join(', ')}
Menciones en el periodo: ${s.count} (periodo anterior: ${prevCount}). Positivas ${s.sentiment.pos}, neutrales ${s.sentiment.neu}, negativas ${s.sentiment.neg}.
Fuentes: ${s.bySource.map((x) => `${SOURCE_NAME[x.source]} ${x.count}`).join(', ')}
Cuota de voz: ${sov || 'sin competidores'}
Menciones con más impacto:
${top}`;
}
