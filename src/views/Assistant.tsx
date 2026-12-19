import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Brain, Check, Globe, Loader2, Square, Trash2, Sparkles } from 'lucide-react';
import { memorySuggestions, stripMemory } from '../lib/json';
import { useApp } from '../lib/state';
import { api } from '../lib/api';
import { askClaude, toolLabel } from '../lib/claude';
import { providerInfo, TIERS, tierLabel, useAiConfig } from '../lib/ai';
import { uid } from '../lib/media';
import { seoPrompt } from '../lib/prompts';
import { Markdown } from '../components/Markdown';
import { ViewTabs } from '../components/ViewTabs';
import { MemoryPanel } from '../components/MemoryPanel';
import type { ChatMessage, Settings } from '../lib/types';

const QUICK = [
  { label: 'Tendencias de hoy en mi nicho', prompt: 'Busca en la web las tendencias y temas que más se están moviendo hoy en redes sociales para mi nicho: ' },
  { label: 'Ideas para esta semana', prompt: 'Dame 7 ideas de publicaciones (una por día) para esta semana, indicando para cada una la red ideal, el formato (reel, carrusel, short…) y el gancho. Mi temática es: ' },
  { label: 'Calendario editorial 30 días', prompt: 'Crea un calendario editorial de 30 días para Instagram, TikTok, X, YouTube y LinkedIn, en tabla, con fecha, red, formato y tema. Mi temática es: ' },
  { label: 'Hashtags para un tema', prompt: 'Busca y dame los mejores hashtags actuales por red (Instagram máx. 5, TikTok 3–5, X 1–2, LinkedIn 3–5, YouTube 3) para el tema: ' },
  { label: 'Mejores horas para publicar', prompt: 'Según estudios recientes (busca en la web), ¿cuáles son las mejores horas y días para publicar en cada red en España? Mi público es: ' },
];

export function AssistantView() {
  const { view } = useApp();
  return view === 'memory' ? <MemoryView /> : <ChatView />;
}

function AssistantTabs() {
  const { project } = useApp();
  return <ViewTabs tabs={[{ id: 'assistant', label: 'Chat', icon: Sparkles }, { id: 'memory', label: 'Memoria', icon: Brain, count: project.memory.length }]} />;
}

function MemoryView() {
  const { project } = useApp();
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Memoria de Claude</h1>
          <p className="muted small">Lo que Claude tiene en cuenta siempre que trabaja en <b>{project.name}</b>.</p>
        </div>
      </header>
      <AssistantTabs />
      <MemoryPanel />
    </div>
  );
}

function ChatView() {
  const { settings, setSettings, consumeAssistantSeed, assistantSeed, current, project, saveProject } = useApp();
  const remembered = new Set(project.memory.map((m) => m.text));
  const remember = (text: string, source: 'user' | 'claude' = 'claude') =>
    saveProject((p) => (p.memory.some((m) => m.text === text) ? p : { ...p, memory: [...p.memory, { id: uid(), text, at: Date.now(), source }] }));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [runningId, setRunningId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [loaded, setLoaded] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const ai = useAiConfig();
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.store.get<ChatMessage[]>('chat').then((c) => { setMessages((c ?? []).map((m) => ({ ...m, pending: false }))); setLoaded(true); });
  }, []);
  useEffect(() => {
    setStatus('');
    api.claude.status().then((s) => setStatus(s.ok ? (s.version ?? 'Listo') : s.error ?? 'No disponible'));
  }, [ai?.provider]);

  useEffect(() => {
    if (loaded && !runningId) api.store.set('chat', messages.slice(-60));
  }, [messages, loaded, runningId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages]);

  // Mensaje enviado desde otra pantalla (p. ej. "Análisis completo").
  useEffect(() => {
    if (!loaded || !assistantSeed) return;
    const seed = consumeAssistantSeed();
    if (seed) send(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, assistantSeed]);

  function send(text: string) {
    const t = text.trim();
    if (!t || runningId) return;
    const user: ChatMessage = { id: uid(), role: 'user', text: t, at: Date.now() };
    const asst: ChatMessage = { id: uid(), role: 'assistant', text: '', pending: true, tools: [], at: Date.now() };
    const history = [...messages, user];
    setMessages([...history, asst]);
    setInput('');

    // Contexto de la conversación (últimos mensajes) para que Claude recuerde el hilo.
    const ctx = history.slice(-8, -1).map((m) => `${m.role === 'user' ? 'USUARIO' : 'ASISTENTE'}: ${m.text.slice(0, 2500)}`).join('\n\n');
    const prompt = ctx ? `Conversación previa:\n${ctx}\n\nNUEVO MENSAJE DEL USUARIO:\n${t}` : t;

    const upd = (fn: (m: ChatMessage) => ChatMessage) => setMessages((list) => list.map((m) => (m.id === asst.id ? fn(m) : m)));
    const { id, promise } = askClaude(prompt, {
      model: settings.claudeModel,
      web: settings.claudeWeb,
      onDelta: (full) => upd((m) => ({ ...m, text: full })),
      onTool: (n, i) => upd((m) => ({ ...m, tools: [...(m.tools ?? []), toolLabel(n, i)] })),
    });
    setRunningId(id);
    promise
      .then((final) => upd((m) => ({ ...m, text: final || m.text, pending: false })))
      .catch((e: Error) => upd((m) => ({ ...m, pending: false, error: e.message })))
      .finally(() => setRunningId(null));
  }

  const stop = () => {
    if (runningId) api.claude.cancel(runningId);
    setRunningId(null);
    setMessages((l) => l.map((m) => (m.pending ? { ...m, pending: false, error: m.text ? undefined : 'Detenido' } : m)));
  };

  const setModel = (claudeModel: Settings['claudeModel']) => setSettings({ ...settings, claudeModel });

  return (
    <div className="page assistant">
      <header className="page-head">
        <div>
          <h1>Asistente</h1>
          <p className="muted small">{ai?.provider === 'claude' || !ai ? 'Claude con tu plan (sin coste extra)' : `Claude · ${providerInfo(ai.provider).cost}`} · recuerda el proyecto <b>{project.name}</b> ({project.memory.length} notas) · {status || 'comprobando…'}</p>
        </div>
        <div className="row gap wrap">
          <div className="seg small" title={TIERS.map((t) => `${tierLabel(t.id, ai?.provider)}: ${t.hint}`).join(' · ')}>
            {TIERS.map((t) => (
              <button key={t.id} className={settings.claudeModel === t.id ? 'on' : ''} onClick={() => setModel(t.id)}>{tierLabel(t.id, ai?.provider)}</button>
            ))}
          </div>
          <label className="switch small" title="Permite a Claude buscar y leer páginas web">
            <input type="checkbox" checked={settings.claudeWeb} onChange={(e) => setSettings({ ...settings, claudeWeb: e.target.checked })} /><span /><Globe size={14} /> Web
          </label>
          <button className="btn ghost sm" onClick={() => setMessages([])} disabled={!!runningId}><Trash2 size={14} /> Limpiar</button>
        </div>
      </header>
      <AssistantTabs />

      <div className="chat" ref={scroller}>
        {messages.length === 0 && (
          <div className="chat-empty">
            <Sparkles size={30} />
            <h2>¿En qué te ayudo hoy?</h2>
            <p className="muted">Ideas, textos, SEO, hashtags, tendencias en directo, horarios… Elige un atajo o escribe.</p>
            <div className="quick">
              {(current.text || current.title) && (
                <button className="quick-btn primary" onClick={() => send(seoPrompt(current, false))}>Analizar mi publicación actual</button>
              )}
              {QUICK.map((q) => (
                <button key={q.label} className="quick-btn" onClick={() => {
                  if (project.niche.trim()) send(q.prompt + project.niche.trim());
                  else { setInput(q.prompt); inputRef.current?.focus(); }
                }}>{q.label}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={'msg ' + m.role}>
            {m.role === 'user' ? (
              <div className="bubble">{m.text.length > 1200 ? m.text.slice(0, 1200) + '…' : m.text}</div>
            ) : (
              <div className="answer">
                {m.tools && m.tools.length > 0 && (
                  <div className="tools">{m.tools.map((t, i) => <span key={i}><Globe size={12} /> {t}</span>)}</div>
                )}
                {m.text ? <Markdown text={stripMemory(m.text)} /> : m.pending ? <p className="activity"><Loader2 size={14} className="spin" /> Pensando…</p> : null}
                {!m.pending && memorySuggestions(m.text).map((t) => (
                  <button key={t} className={'mem-chip' + (remembered.has(t) ? ' saved' : '')} onClick={() => remember(t)} disabled={remembered.has(t)} title="Guardar en la memoria del proyecto">
                    {remembered.has(t) ? <Check size={13} /> : <Brain size={13} />} {remembered.has(t) ? 'Guardado:' : 'Guardar en memoria:'} {t}
                  </button>
                ))}
                {m.error && <p className="hint error">{m.error}</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      <form className="composer-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <textarea
          ref={inputRef}
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
          placeholder="Escribe tu pregunta… (Enter para enviar, Mayús+Enter salto de línea)"
        />
        {runningId ? (
          <button type="button" className="send stop" onClick={stop} title="Detener"><Square size={16} /></button>
        ) : (
          <button type="submit" className="send" disabled={!input.trim()} title="Enviar"><ArrowUp size={18} /></button>
        )}
      </form>
    </div>
  );
}
