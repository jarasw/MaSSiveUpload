import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type ClaudeEvent } from './api';
import { langOf, uiLanguage } from '../i18n';
import { uid } from './media';

type Listener = (e: ClaudeEvent) => void;

// Contexto del proyecto activo (marca, memoria, últimas publicaciones).
let projectCtx = '';
export function setClaudeContext(ctx: string) {
  projectCtx = ctx;
}
const listeners = new Map<string, Listener>();
let subscribed = false;

function ensureSubscribed() {
  if (subscribed) return;
  subscribed = true;
  api.claude.onEvent((e) => listeners.get(e.id)?.(e));
}

export interface AskOptions {
  model?: string;
  web?: boolean;
  effort?: string;
  /** No enviar la memoria del proyecto (consultas genéricas). */
  noContext?: boolean;
  /** Imágenes (rutas en disco) que Claude debe mirar, p. ej. capturas de estadísticas. */
  files?: string[];
  onDelta?(full: string): void;
  onTool?(name: string, input?: Record<string, unknown>): void;
}

/** Envía una consulta a Claude y devuelve el texto final. */
export function askClaude(prompt: string, opts: AskOptions = {}): { id: string; promise: Promise<string> } {
  ensureSubscribed();
  const id = uid();
  let full = '';
  const promise = new Promise<string>((resolve, reject) => {
    listeners.set(id, (e) => {
      if (e.type === 'delta' && e.text) {
        full += e.text;
        opts.onDelta?.(full);
      } else if (e.type === 'tool') {
        opts.onTool?.(e.name ?? '', e.input);
      } else if (e.type === 'done') {
        listeners.delete(id);
        if (e.error) reject(new Error(e.error));
        else resolve(full || e.text || '');
      }
    });
    api.claude.ask({ id, prompt, model: opts.model, web: opts.web, effort: opts.effort, context: opts.noContext ? undefined : projectCtx, files: opts.files, lang: uiLanguage() === 'es' ? undefined : langOf(uiLanguage()).english }).then((r) => {
      if (!r.started) {
        listeners.delete(id);
        reject(new Error(api.isDesktop ? 'No se pudo iniciar Claude.' : 'Claude solo funciona en la app de escritorio.'));
      }
    });
  });
  return { id, promise };
}

export function toolLabel(name: string, input?: Record<string, unknown>) {
  if (name === 'WebSearch') return `Buscando en la web: “${String(input?.query ?? '')}”`;
  if (name === 'WebFetch') {
    try {
      return `Leyendo ${new URL(String(input?.url)).hostname}`;
    } catch {
      return 'Leyendo una página web';
    }
  }
  return `Usando ${name}`;
}

/** Hook para una consulta puntual (sugerencias, SEO en directo). */
export function useClaudeTask() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [activity, setActivity] = useState<string>('');
  const [error, setError] = useState<string>('');
  const current = useRef<string | null>(null);

  const run = useCallback((prompt: string, opts: Omit<AskOptions, 'onDelta' | 'onTool'> = {}) => {
    if (current.current) api.claude.cancel(current.current);
    setText('');
    setError('');
    setActivity('Pensando…');
    setStatus('running');
    const { id, promise } = askClaude(prompt, {
      ...opts,
      onDelta: (t) => { setText(t); setActivity(''); },
      onTool: (n, i) => setActivity(toolLabel(n, i)),
    });
    current.current = id;
    promise
      .then((t) => { if (current.current === id) { setText(t); setStatus('done'); setActivity(''); } })
      .catch((e: Error) => { if (current.current === id) { setError(e.message); setStatus('error'); setActivity(''); } });
    return promise;
  }, []);

  const cancel = useCallback(() => {
    if (current.current) api.claude.cancel(current.current);
    current.current = null;
    setStatus('idle');
    setActivity('');
  }, []);

  useEffect(() => () => { if (current.current) api.claude.cancel(current.current); }, []);

  return { text, status, activity, error, run, cancel };
}
