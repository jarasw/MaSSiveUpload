// Ejecuta la escucha: busca en cada fuente, filtra, clasifica el sentimiento y guarda. También la versión automática.
import { useEffect, useRef } from 'react';
import { api } from './api';
import { askClaude } from './claude';
import { extractJson } from './json';
import { useApp } from './state';
import { notify } from './scheduler';
import {
  detectAlerts, emptyListening, localSentiment, matchesTopic, mergeMentions, parseSentiments, queriesFor, SENTIMENT_BATCH, sentimentPrompt, toMention, watchStart,
} from './listening';
import type { Listening, Mention, MentionSource, Project, Sentiment } from './types';

const running = new Set<string>();
export const isListening = (projectId: string) => running.has(projectId);

export interface RunResult { incoming: Mention[]; errors: Partial<Record<MentionSource, string>>; searched: number }

/** Busca menciones de todos los temas activos del proyecto. No guarda: devuelve lo encontrado. */
export async function fetchMentions(project: Project, opts: { lang?: string; onProgress?(text: string): void } = {}): Promise<RunResult> {
  const listen = api.listen;
  if (!listen) throw new Error('La escucha solo funciona en la app de escritorio (reiníciala si acabas de actualizar).');
  const topics = (project.listening?.topics ?? []).filter((t) => !t.paused && t.keywords.some((k) => k.trim()));
  const errors: RunResult['errors'] = {};
  const byId = new Map<string, Mention>();
  let searched = 0;
  for (const t of topics) {
    for (const source of t.sources) {
      for (const q of queriesFor(t, source)) {
        opts.onProgress?.(`${t.name} · ${source} · «${q}»`);
        const r = await listen.search(source, q, { projectId: project.id, lang: opts.lang });
        searched++;
        if (!r.ok) { errors[source] = r.error; continue; }
        for (const raw of r.value) {
          if (!matchesTopic(raw, t)) continue;
          const prev = byId.get(raw.id);
          if (prev) { if (!prev.topicIds.includes(t.id)) prev.topicIds.push(t.id); } else byId.set(raw.id, toMention(raw, t.id));
        }
      }
    }
  }
  return { incoming: [...byId.values()], errors, searched };
}

/** Sentimiento de las menciones nuevas: Claude (Haiku) por lotes; si no responde, estimación local. */
export async function classify(list: Mention[], project: Project, useClaude: boolean, onProgress?: (t: string) => void): Promise<Mention[]> {
  const todo = list.filter((m) => !m.sentiment);
  const result = new Map<string, { s: Sentiment; by: Mention['sentimentBy'] }>();
  if (useClaude && todo.length) {
    for (let i = 0; i < todo.length; i += SENTIMENT_BATCH) {
      const batch = todo.slice(i, i + SENTIMENT_BATCH);
      onProgress?.(`Sentimiento con Claude: ${Math.min(i + SENTIMENT_BATCH, todo.length)} de ${todo.length}`);
      try {
        const txt = await askClaude(sentimentPrompt(batch, project.listening?.topics ?? []), { model: 'haiku', noContext: true }).promise;
        for (const [id, s] of Object.entries(parseSentiments(extractJson(txt), batch))) result.set(id, { s, by: 'claude' });
      } catch { break; /* sin Claude: el resto se estima */ }
    }
  }
  return list.map((m) => {
    if (m.sentiment) return m;
    const r = result.get(m.id);
    return r ? { ...m, sentiment: r.s, sentimentBy: r.by } : { ...m, sentiment: localSentiment(`${m.title ?? ''} ${m.text}`), sentimentBy: 'local' };
  });
}

/** Junta lo encontrado con lo guardado (para usar dentro de updateProject/saveProject). */
export function applyRun(p: Project, run: RunResult, now = Date.now()): { project: Project; added: Mention[] } {
  const cur: Listening = p.listening ?? emptyListening();
  const { list, added } = mergeMentions(cur.mentions, run.incoming, now);
  return { project: { ...p, listening: { ...cur, mentions: list, lastRun: now, since: cur.since ?? watchStart(cur) ?? now, errors: run.errors } }, added };
}

/** Búsqueda completa de un proyecto: menciones + sentimiento de las nuevas. */
export async function runListening(project: Project, opts: { lang?: string; sentiment?: boolean; onProgress?(t: string): void } = {}) {
  if (running.has(project.id)) throw new Error('Ya se está buscando en este proyecto.');
  running.add(project.id);
  try {
    const run = await fetchMentions(project, opts);
    const known = new Set((project.listening?.mentions ?? []).map((m) => m.id));
    const fresh = run.incoming.filter((m) => !known.has(m.id));
    const classified = await classify(fresh, project, opts.sentiment !== false, opts.onProgress);
    const byId = new Map(classified.map((m) => [m.id, m]));
    return { ...run, incoming: run.incoming.map((m) => byId.get(m.id) ?? m) };
  } finally {
    running.delete(project.id);
  }
}

/** Escucha automática cada N horas (Ajustes) con avisos de picos y menciones negativas. */
export function useListeningScheduler() {
  const { projects, settings, updateProject, ready, setActiveProject, setView } = useApp();
  const ref = useRef({ projects, settings });
  ref.current = { projects, settings };
  useEffect(() => {
    if (!ready || !api.listen) return;
    let busy = false;
    const tick = async () => {
      const { projects: list, settings: s } = ref.current;
      const every = s.listenEvery ?? 0;
      if (busy || every <= 0) return;
      busy = true;
      try {
        for (const p of list) {
          if (!p.listening?.topics.some((t) => !t.paused) || isListening(p.id)) continue;
          if (Date.now() - (p.listening.lastRun ?? 0) < every * 36e5) continue;
          try {
            const run = await runListening(p, { lang: s.language === 'en' ? 'en' : 'es', sentiment: s.listenSentiment !== false });
            let added: Mention[] = [];
            let all: Mention[] = [];
            updateProject(p.id, (cur) => { const r = applyRun(cur, run); added = r.added; all = r.project.listening!.mentions; return r.project; });
            await new Promise((r) => setTimeout(r, 50));
            if (s.listenAlerts !== false) {
              for (const a of detectAlerts(all, added, p.listening.topics)) {
                notify(`${p.name} · Escucha`, a.text, () => { setActiveProject(p.id); setView('listening'); });
              }
            }
          } catch { /* se reintenta en la próxima vuelta */ }
        }
      } finally { busy = false; }
    };
    const first = window.setTimeout(tick, 60_000);
    const id = window.setInterval(tick, 10 * 60_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [ready, updateProject, setActiveProject, setView]);
}
