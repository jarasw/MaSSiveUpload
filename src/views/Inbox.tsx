import { useEffect, useMemo, useState } from 'react';
import { SourceTag } from '../components/BrandIcon';
import { Check, Copy, ExternalLink, Inbox, Loader2, LogIn, Plus, Radar, Sparkles, Square, Trash2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { api } from '../lib/api';
import { useClaudeTask } from '../lib/claude';
import { extractJson } from '../lib/json';
import { uid } from '../lib/media';
import { timeAgo } from '../lib/feed';
import { INBOX, REPLY_TONES, replyPrompt } from '../lib/inbox';
import { impactOf, SOURCE_NAME } from '../lib/listening';
import { PLATFORM_ORDER, PLATFORMS, type PlatformId } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';

/** Bandeja de entrada (como la de Metricool/Hootsuite, pero sin APIs): abre mensajes y comentarios de cada red con la cuenta del proyecto. */
export function InboxView() {
  const { project, saveProject, setView, settings } = useApp();
  const [sessions, setSessions] = useState<Record<string, boolean> | null>(null);
  const [error, setError] = useState('');
  const desktop = !!api.guided.page;

  const refresh = () => api.guided.sessions(project.id).then((r) => setSessions(r.ok ? r.value : {}));
  useEffect(() => { setSessions(null); refresh(); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nets = useMemo(() => {
    const used = new Set([...settings.defaultPlatforms, ...Object.entries(sessions ?? {}).filter(([, v]) => v).map(([k]) => k)]);
    return PLATFORM_ORDER.filter((p) => used.has(p) || sessions?.[p]).sort((a, b) => Number(!!sessions?.[b]) - Number(!!sessions?.[a]));
  }, [settings.defaultPlatforms, sessions]);
  const others = PLATFORM_ORDER.filter((p) => !nets.includes(p));

  const open = async (pid: PlatformId, url: string, label: string) => {
    setError('');
    const r = await api.guided.page?.(project.id, pid, url, label, project.name);
    if (r && !r.ok) setError(r.error);
  };
  const login = async (pid: PlatformId) => {
    const r = await api.guided.login(project.id, pid, project.name);
    if (!r.ok) setError(r.error);
    refresh();
  };

  // Menciones recientes a las que se puede contestar (de la escucha social).
  const toAnswer = useMemo(() => (project.listening?.mentions ?? [])
    .filter((m) => !m.done && m.at > Date.now() - 14 * 864e5 && ['x', 'bluesky', 'youtube', 'mastodon'].includes(m.source))
    .sort((a, b) => (b.sentiment === 'neg' ? 1 : 0) - (a.sentiment === 'neg' ? 1 : 0) || impactOf(b) - impactOf(a))
    .slice(0, 8), [project.listening]);
  const markDone = (id: string) => saveProject((p) => p.listening ? { ...p, listening: { ...p.listening, mentions: p.listening.mentions.map((m) => (m.id === id ? { ...m, done: true } : m)) } } : p);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="row gap"><Inbox size={20} /> Bandeja de entrada</h1>
          <p className="muted small">Mensajes, comentarios y avisos de cada red, con las cuentas de <b>{project.name}</b>. Se abren en su propia ventana; tú respondes allí.</p>
        </div>
      </header>
      {error && <p className="hint error">{error}</p>}
      {!desktop && <p className="hint">Abrir las bandejas solo funciona en la app de escritorio.</p>}

      <div className="inbox-grid">
        {nets.map((pid) => (
          <section key={pid} className="card inbox-net">
            <div className="row gap">
              <PlatformIcon id={pid} size={20} />
              <b className="grow">{PLATFORMS[pid].name}</b>
              {sessions == null ? <Loader2 size={14} className="spin muted" /> : sessions[pid] ? <span className="ok small"><Check size={13} /> Sesión iniciada</span> : <span className="muted small">Sin sesión</span>}
            </div>
            <div className="row gap wrap">
              {sessions?.[pid]
                ? INBOX[pid].map((l) => <button key={l.label} className="btn sm" disabled={!desktop} onClick={() => open(pid, l.url, l.label)}>{l.label} <ExternalLink size={12} /></button>)
                : <button className="btn sm primary" disabled={!desktop} onClick={() => login(pid)}><LogIn size={14} /> Iniciar sesión</button>}
            </div>
          </section>
        ))}
        {!nets.length && sessions != null && (
          <section className="card">
            <p className="muted small">Este proyecto aún no tiene redes con sesión. Inicia sesión en Proyecto → Redes y cuentas.</p>
            <button className="btn sm" onClick={() => setView('networks')}>Ir a Redes y cuentas</button>
          </section>
        )}
      </div>
      {others.length > 0 && nets.length > 0 && (
        <p className="muted small">Otras redes: {others.map((p, i) => <span key={p}>{i > 0 && ', '}<button className="link-btn" onClick={() => login(p)}>{PLATFORMS[p].name}</button></span>)}</p>
      )}

      <div className="res-grid top">
        <ReplyHelper />
        <section className="card">
          <div className="card-head">
            <h2><Radar size={15} /> Menciones por contestar</h2>
            <button className="btn sm ghost" onClick={() => setView('listening')}>Ver todas</button>
          </div>
          {toAnswer.length ? (
            <ul className="answer-list">
              {toAnswer.map((m) => (
                <li key={m.id}>
                  <div className="row gap small"><SourceTag source={m.source} name={SOURCE_NAME[m.source]} /> <b className="clamp1">{m.author}</b> <span className="muted">· {timeAgo(m.at)}</span>{m.sentiment === 'neg' && <span className="sent neg">Negativa</span>}</div>
                  <p className="clamp2 small" translate="no">{m.text}</p>
                  <div className="row gap">
                    <button className="btn sm" onClick={() => api.sys.openExternal(m.url)}><ExternalLink size={13} /> Responder</button>
                    <button className="btn sm ghost" onClick={() => markDone(m.id)}><Check size={13} /> Hecho</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="muted small">{project.listening?.topics.length ? 'No hay menciones pendientes.' : 'Activa la escucha en Análisis → Menciones para ver aquí lo que dicen de ti y contestar.'}</p>}
        </section>
      </div>
    </div>
  );
}

function ReplyHelper() {
  const { project, saveProject, notify } = useApp();
  const task = useClaudeTask();
  const [msg, setMsg] = useState('');
  const [tone, setTone] = useState<string>(REPLY_TONES[0]);
  const [replies, setReplies] = useState<string[]>([]);
  const saved = project.savedReplies ?? [];
  const copy = (t: string) => { void api.sys.copy(t); notify('Copiada'); };
  const ask = () => task.run(replyPrompt(msg, tone), { model: 'haiku' }).then((txt) => {
    const j = extractJson(txt) as { replies?: unknown } | null;
    setReplies(Array.isArray(j?.replies) ? j!.replies.filter((x): x is string => typeof x === 'string').slice(0, 3) : []);
  }).catch(() => {});
  const save = (text: string) => saveProject((p) => ({ ...p, savedReplies: [...(p.savedReplies ?? []), { id: uid(), title: text.slice(0, 40), text }] }));
  return (
    <section className="card">
      <h2 className="card-title"><Sparkles size={15} /> Responder con Claude</h2>
      <textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Pega aquí el comentario o mensaje que quieres contestar…" />
      <div className="row gap wrap">
        <select aria-label="Tono" value={tone} onChange={(e) => setTone(e.target.value)}>{REPLY_TONES.map((t) => <option key={t}>{t}</option>)}</select>
        {task.status === 'running'
          ? <button className="btn sm" onClick={task.cancel}><Square size={13} /> Detener</button>
          : <button className="btn sm primary" disabled={!msg.trim()} onClick={ask}><Sparkles size={13} /> Proponer respuestas</button>}
      </div>
      {task.error && <p className="hint error">{task.error}</p>}
      {replies.map((r, i) => (
        <div key={i} className="reply-opt">
          <p>{r}</p>
          <div className="row gap"><button className="btn sm" onClick={() => copy(r)}><Copy size={13} /> Copiar</button><button className="btn sm ghost" onClick={() => save(r)}><Plus size={13} /> Guardar</button></div>
        </div>
      ))}
      <details className="saved-replies" open={saved.length > 0 && saved.length < 6}>
        <summary>Respuestas guardadas ({saved.length})</summary>
        {saved.map((r) => (
          <div key={r.id} className="reply-opt">
            <p>{r.text}</p>
            <div className="row gap">
              <button className="btn sm" onClick={() => copy(r.text)}><Copy size={13} /> Copiar</button>
              <button className="icon-btn" title="Borrar" onClick={() => saveProject((p) => ({ ...p, savedReplies: (p.savedReplies ?? []).filter((x) => x.id !== r.id) }))}><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
        {!saved.length && <p className="muted small">Guarda aquí las respuestas que repites (horarios, envíos, enlaces…).</p>}
      </details>
    </section>
  );
}
