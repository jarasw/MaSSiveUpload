import { useMemo, useState, type ReactNode } from 'react';
import { BrandIcon, SOURCE_BRAND, SourceTag } from '../components/BrandIcon';
import {
  AtSign, ExternalLink, Frown, Lightbulb, Loader2, Meh, Pause, Pencil, Play, Plus, Radar, RefreshCw, Search, Smile, Sparkles, Square, Star, Trash2, X,
} from 'lucide-react';
import { useApp } from '../lib/state';
import { api } from '../lib/api';
import { useClaudeTask } from '../lib/claude';
import { uid } from '../lib/media';
import { PROJECT_COLORS } from '../lib/state';
import { timeAgo } from '../lib/feed';
import { fmtNum } from '../lib/metrics';
import {
  DEFAULT_SOURCES, emptyListening, engagementOf, impactOf, inRange, KIND_LABEL, listenDigest, listenStats, SENTIMENT_LABEL, shareOfVoice,
  SOURCE_NAME, SOURCES, periodChange, topAuthors, watchStart,
} from '../lib/listening';
import { applyRun, isListening, runListening } from '../lib/listenRunner';
import { AnalysisTabs } from './Rivals';
import { ColumnChart, BarTable } from '../components/charts';
import { TagInput } from '../components/TagInput';
import { Markdown } from '../components/Markdown';
import type { Listening, ListenTopic, Mention, MentionSource, Sentiment, TopicKind } from '../lib/types';
import { loc } from '../i18n';

const PERIODS = [{ id: 7, label: '7 días' }, { id: 30, label: '30 días' }, { id: 90, label: '90 días' }];
const SENT_ICON: Record<Sentiment, typeof Smile> = { pos: Smile, neu: Meh, neg: Frown };
const NEXT: Record<Sentiment, Sentiment> = { pos: 'neu', neu: 'neg', neg: 'pos' };

function Kpi({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return <div className="kpi"><span className="kpi-label">{label}</span><span className="kpi-value">{value}</span>{children}</div>;
}

/** Menciones (escucha social, como Brand24): qué se dice de tu marca, tu competencia y tu sector. */
export function ListeningView() {
  const { project, saveProject, settings, saveIdea, notify } = useApp();
  const L: Listening = project.listening ?? emptyListening();
  const [days, setDays] = useState(30);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [sent, setSent] = useState<Sentiment | 'all'>('all');
  const [source, setSource] = useState<MentionSource | 'all'>('all');
  const [sort, setSort] = useState<'recent' | 'impact'>('recent');
  const [q, setQ] = useState('');
  const [onlyStar, setOnlyStar] = useState(false);
  const [limit, setLimit] = useState(30);
  const [editing, setEditing] = useState<ListenTopic | 'new' | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const summary = useClaudeTask();
  const desktop = !!api.listen;
  const busy = !!progress || isListening(project.id);

  const set = (fn: (l: Listening) => Listening) => saveProject((p) => ({ ...p, listening: fn(p.listening ?? emptyListening()) }));
  const now = Date.now();
  const from = now - days * 864e5;
  const period = useMemo(() => inRange(L.mentions, from, now + 1, topicId), [L.mentions, from, now, topicId]);
  const prev = useMemo(() => inRange(L.mentions, from - days * 864e5, from, topicId), [L.mentions, from, days, topicId]);
  const stats = useMemo(() => listenStats(period, from, now), [period, from, now]);
  const sov = useMemo(() => shareOfVoice(L.topics, inRange(L.mentions, from, now + 1)), [L.topics, L.mentions, from, now]);
  const authors = useMemo(() => topAuthors(period), [period]);
  const topicCreated = !topicId ? 0 : L.topics.find((t) => t.id === topicId)?.createdAt ?? 0;
  const since = Math.max(watchStart(L) ?? now, topicCreated) || null;
  const delta = periodChange(period.length, prev.length, from - days * 864e5, since);
  const partial = since != null && since > from + 864e5;
  const unseen = L.mentions.filter((m) => m.fetchedAt > (L.seenAt ?? 0)).length;
  const topicKeywords = (m: Mention) => L.topics.filter((t) => m.topicIds.includes(t.id)).flatMap((t) => t.keywords);

  const shown = useMemo(() => {
    const nq = q.trim().toLowerCase();
    return period
      .filter((m) => (sent === 'all' || (m.sentiment ?? 'neu') === sent) && (source === 'all' || m.source === source) && (!onlyStar || m.starred)
        && (!nq || `${m.author} ${m.title} ${m.text}`.toLowerCase().includes(nq)))
      .sort((a, b) => (sort === 'impact' ? impactOf(b) - impactOf(a) : 0) || b.at - a.at);
  }, [period, sent, source, onlyStar, q, sort]);

  const run = async () => {
    setError('');
    setProgress('Empezando…');
    try {
      const r = await runListening(project, { lang: settings.language === 'en' ? 'en' : 'es', sentiment: settings.listenSentiment !== false, onProgress: setProgress });
      let added = 0;
      saveProject((p) => { const x = applyRun(p, r); added = x.added.length; return x.project; });
      await new Promise((res) => setTimeout(res, 30));
      const errs = Object.entries(r.errors);
      notify(added ? `${added} menciones nuevas` : 'No hay menciones nuevas');
      if (errs.length) setError(errs.map(([s, e]) => `${SOURCE_NAME[s as MentionSource]}: ${e}`).join(' · '));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress('');
    }
  };

  const patchMention = (id: string, patch: Partial<Mention>) => set((l) => ({ ...l, mentions: l.mentions.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
  const toIdea = (m: Mention) => {
    saveIdea({
      id: uid(), projectId: project.id, createdAt: Date.now(), status: 'idea',
      title: `A raíz de una mención en ${SOURCE_NAME[m.source]}`, notes: `${m.author ?? ''}: ${m.text}\n${m.url}`, platforms: [],
    });
    notify('Guardada en Ideas y plan');
  };
  const summarize = () => summary.run(
    `Analiza las menciones de este proyecto en los últimos ${days} días (escucha social). No busques en internet.

${listenDigest(L.topics, period, prev.length)}

Responde en español, en Markdown y breve:
1. **Qué se dice**: temas y tono predominantes (cita 2-3 menciones concretas).
2. **Riesgos**: críticas o problemas que conviene atender ya (y cómo responder).
3. **Oportunidades**: personas o medios con impacto a los que contactar o responder, y huecos frente a la competencia.
4. **3 acciones** concretas para esta semana.`,
    { model: 'sonnet', web: false },
  ).then((text) => { if (text) set((l) => ({ ...l, summary: { at: Date.now(), text } })); }).catch(() => {});

  if (!L.topics.length) {
    return (
      <div className="page">
        <Head unseen={0} />
        <AnalysisTabs />
        <Onboarding onCreate={(t) => set((l) => ({ ...l, topics: [...l.topics, t] }))} />
        {editing && <TopicDialog topic={editing} onClose={() => setEditing(null)} onSave={(t) => set((l) => ({ ...l, topics: [...l.topics.filter((x) => x.id !== t.id), t] }))} />}
      </div>
    );
  }

  return (
    <div className="page">
      <Head unseen={unseen} actions={
        <>
          <div className="seg">{PERIODS.map((p) => <button key={p.id} className={days === p.id ? 'on' : ''} onClick={() => setDays(p.id)}>{p.label}</button>)}</div>
          <button className="btn primary" onClick={run} disabled={busy || !desktop} title={desktop ? 'Busca menciones nuevas en todas las fuentes de tus temas' : 'Solo en la app de escritorio'}>
            {busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} Buscar ahora
          </button>
        </>
      } />
      <AnalysisTabs />

      <div className="topic-bar">
        <button className={'topic-chip' + (!topicId ? ' on' : '')} onClick={() => setTopicId(null)}>Todos los temas</button>
        {L.topics.map((t) => (
          <span key={t.id} className={'topic-chip' + (topicId === t.id ? ' on' : '') + (t.paused ? ' paused' : '')} style={{ ['--tc' as string]: t.color }}>
            <button onClick={() => setTopicId(topicId === t.id ? null : t.id)} title={`${KIND_LABEL[t.kind]}: ${t.keywords.join(', ')}`}><i /> {t.name}</button>
            <button className="topic-edit" title="Editar tema" onClick={() => setEditing(t)}><Pencil size={12} /></button>
          </span>
        ))}
        <button className="btn sm ghost" onClick={() => setEditing('new')}><Plus size={14} /> Tema</button>
        <span className="muted small push">{L.lastRun ? `Última búsqueda ${timeAgo(L.lastRun)}` : 'Aún no has buscado'}{(settings.listenEvery ?? 0) > 0 ? ` · automática cada ${settings.listenEvery} h` : ''}</span>
      </div>
      {progress && <p className="activity small"><Loader2 size={13} className="spin" /> {progress}</p>}
      {error && <p className="hint error">{error}</p>}
      {!desktop && <p className="hint">La búsqueda de menciones solo funciona en la app de escritorio.</p>}

      <div className="res-kpis listen-kpis">
        <Kpi label="Menciones" value={fmtNum(stats.count)}>
          {delta != null ? <span className={'kpi-delta ' + (delta >= 0 ? 'good' : 'bad')}>{delta >= 0 ? '+' : ''}{delta.toFixed(0)} % <span className="muted">vs. periodo anterior</span></span>
            : since != null && <span className="kpi-delta muted">{partial ? `vigilando desde el ${new Date(since).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}` : 'sin comparación aún'}</span>}
        </Kpi>
        <Kpi label="Interacciones" value={fmtNum(stats.interactions)}><span className="muted small">{stats.views ? `${fmtNum(stats.views)} visualizaciones` : 'me gusta, comentarios y compartidos'}</span></Kpi>
        <div className="kpi">
          <span className="kpi-label">Sentimiento</span>
          <SentimentBar s={stats.sentiment} />
        </div>
        <Kpi label="Cuota de voz" value={sov.find((r) => r.topic.kind === 'brand') ? `${Math.round((sov.find((r) => r.topic.kind === 'brand')!.share) * 100)} %` : '—'}>
          <span className="muted small">{sov.some((r) => r.topic.kind === 'competitor') ? 'de las menciones frente a tu competencia' : 'añade competidores como temas'}</span>
        </Kpi>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Menciones por día</h2>
          {stats.count > 0 && <span className="muted small">Media: {(stats.count / Math.max(1, stats.byDay.length)).toLocaleString(loc(), { maximumFractionDigits: 1 })} al día</span>}
        </div>
        <ColumnChart data={stats.byDay.map((d) => ({ label: new Date(d.day).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }), value: d.count, detail: d.neg ? (d.neg === 1 ? '1 negativa' : `${d.neg} negativas`) : undefined }))} format={(v) => (v === 1 ? '1 mención' : `${fmtNum(v)} menciones`)} axis={(v) => fmtNum(v)} integer showAvg={false} empty="Sin menciones en este periodo" height={170} />
      </section>

      <div className="res-grid three">
        <section className="card">
          <h2 className="card-title">Fuentes</h2>
          {stats.bySource.length ? <BarTable columns={['Fuente', 'Menciones']} rows={stats.bySource.map((s) => ({ key: s.source, label: SOURCE_NAME[s.source], value: s.count, display: fmtNum(s.count), onClick: () => setSource(source === s.source ? 'all' : s.source) }))} />
            : <p className="muted small">Sin menciones en este periodo.</p>}
        </section>
        <section className="card">
          <h2 className="card-title">Cuota de voz</h2>
          {sov.length > 1 ? <BarTable columns={['Tema', 'Cuota', 'Menciones']} rows={sov.map((r) => ({ key: r.topic.id, label: <><i className="tdot" style={{ background: r.topic.color }} /> {r.topic.name}</>, value: r.share, display: `${Math.round(r.share * 100)} %`, extra: [fmtNum(r.count)] }))} />
            : <p className="muted small">Crea un tema de tipo «Competidor» para compararte (por ejemplo, desde Análisis → Competencia).</p>}
        </section>
        <section className="card">
          <h2 className="card-title">Quién habla con más impacto</h2>
          {authors.length ? (
            <ul className="authors">
              {authors.map((a) => (
                <li key={a.source + a.author}>
                  <button className="link-btn" onClick={() => api.sys.openExternal(a.url)}>{a.author}</button>
                  <span className="muted small">{SOURCE_NAME[a.source]} · {a.count} {a.count === 1 ? 'mención' : 'menciones'}</span>
                  <span className="impact" title="Impacto de 0 a 10 según interacciones, visualizaciones y seguidores">{a.impact.toLocaleString(loc())}</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted small">Sin autores todavía.</p>}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2><Sparkles size={15} /> Resumen con Claude</h2>
          {summary.status === 'running'
            ? <button className="btn sm" onClick={summary.cancel}><Square size={14} /> Detener</button>
            : <button className="btn sm" onClick={summarize} disabled={!period.length || !desktop}><Sparkles size={14} /> {L.summary ? 'Resumir de nuevo' : 'Resumir el periodo'}</button>}
        </div>
        {summary.activity && <p className="activity small"><Loader2 size={13} className="spin" /> {summary.activity}</p>}
        {summary.error && <p className="hint error">{summary.error}</p>}
        {(summary.text || L.summary) ? <div className="seo-review"><Markdown text={summary.text || L.summary!.text} /></div>
          : <p className="muted small">Qué se dice de ti, riesgos, oportunidades y acciones para esta semana, a partir de las menciones con más impacto.</p>}
      </section>

      <section className="card">
        <div className="card-head wrap gap">
          <h2>Menciones <span className="muted small">({shown.length})</span></h2>
          {unseen > 0 && <button className="btn sm ghost" onClick={() => set((l) => ({ ...l, seenAt: Date.now() }))}>Marcar {unseen} como vistas</button>}
        </div>
        <div className="mention-filters">
          <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en las menciones…" /></div>
          <div className="seg small">
            <button className={sent === 'all' ? 'on' : ''} onClick={() => setSent('all')}>Todas</button>
            {(['pos', 'neu', 'neg'] as Sentiment[]).map((s) => { const I = SENT_ICON[s]; return <button key={s} className={sent === s ? 'on' : ''} onClick={() => setSent(s)}><I size={13} /> {SENTIMENT_LABEL[s]}s ({stats.sentiment[s]})</button>; })}
          </div>
          <select aria-label="Fuente" value={source} onChange={(e) => setSource(e.target.value as MentionSource | 'all')}>
            <option value="all">Todas las fuentes</option>
            {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as 'recent' | 'impact')}>
            <option value="recent">Más recientes</option>
            <option value="impact">Más impacto</option>
          </select>
          <label className="check small"><input type="checkbox" checked={onlyStar} onChange={(e) => setOnlyStar(e.target.checked)} /> Guardadas</label>
        </div>
        <div className="mentions">
          {shown.slice(0, limit).map((m) => {
            const s = m.sentiment ?? 'neu';
            const I = SENT_ICON[s];
            return (
              <article key={m.id} className={'mention' + (m.fetchedAt > (L.seenAt ?? 0) ? ' new' : '')}>
                <div className="mention-head">
                  <SourceTag source={m.source} name={SOURCE_NAME[m.source]} />
                  <b className="clamp1">{m.author || 'Anónimo'}</b>
                  {m.place && <span className="muted small">{m.place}</span>}
                  <span className="muted small">· {timeAgo(m.at)}</span>
                  <span className="push" />
                  <button className={'sent ' + s} title={`${SENTIMENT_LABEL[s]}${m.sentimentBy === 'local' ? ' (estimado)' : m.sentimentBy === 'claude' ? ' (Claude)' : m.sentimentBy === 'source' ? ' (de la fuente)' : ' (tú)'} · pulsa para cambiarlo`}
                    onClick={() => patchMention(m.id, { sentiment: NEXT[s], sentimentBy: 'user' })}>
                    <I size={13} /> {SENTIMENT_LABEL[s]}{m.sentimentBy === 'local' && '?'}
                  </button>
                </div>
                {m.title && !m.text.startsWith(m.title) && <div className="mention-title">{m.title}</div>}
                <p className="mention-text" translate="no"><Highlight text={m.text} words={topicKeywords(m)} /></p>
                <div className="mention-foot">
                  <span className="muted small">
                    {[m.views ? `${fmtNum(m.views)} vis.` : '', engagementOf(m) ? `${fmtNum(engagementOf(m))} interacciones` : '', `impacto ${impactOf(m).toLocaleString(loc())}`].filter(Boolean).join(' · ')}
                  </span>
                  <span className="push" />
                  <button className={'icon-btn' + (m.starred ? ' starred' : '')} title={m.starred ? 'Quitar de guardadas' : 'Guardar (no se borra al limpiar)'} onClick={() => patchMention(m.id, { starred: !m.starred })}><Star size={14} /></button>
                  <button className="icon-btn" title="Convertir en idea" onClick={() => toIdea(m)}><Lightbulb size={14} /></button>
                  <button className="icon-btn" title="Abrir y responder" onClick={() => api.sys.openExternal(m.url)}><ExternalLink size={14} /></button>
                </div>
              </article>
            );
          })}
          {!shown.length && <p className="muted small center">{L.mentions.length ? 'No hay menciones con estos filtros.' : 'Pulsa «Buscar ahora» para traer las primeras menciones.'}</p>}
          {shown.length > limit && <button className="btn sm center-btn" onClick={() => setLimit((n) => n + 30)}>Ver más ({shown.length - limit})</button>}
        </div>
      </section>

      {editing && (
        <TopicDialog topic={editing} onClose={() => setEditing(null)}
          onSave={(t) => set((l) => ({ ...l, topics: l.topics.some((x) => x.id === t.id) ? l.topics.map((x) => (x.id === t.id ? t : x)) : [...l.topics, t] }))}
          onDelete={editing !== 'new' ? () => { set((l) => ({ ...l, topics: l.topics.filter((x) => x.id !== (editing as ListenTopic).id), mentions: l.mentions.map((m) => ({ ...m, topicIds: m.topicIds.filter((id) => id !== (editing as ListenTopic).id) })).filter((m) => m.topicIds.length || m.starred) })); if (topicId === (editing as ListenTopic).id) setTopicId(null); } : undefined} />
      )}
    </div>
  );
}

function Head({ unseen, actions }: { unseen: number; actions?: ReactNode }) {
  const { project } = useApp();
  return (
    <header className="page-head">
      <div>
        <h1 className="row gap"><Radar size={20} /> Menciones {unseen > 0 && <span className="badge static">{unseen} nuevas</span>}</h1>
        <p className="muted small">Qué se dice de <b>{project.name}</b>, tu competencia y tu sector en noticias, YouTube, Bluesky, X y más. Sin APIs de pago.</p>
      </div>
      {actions && <div className="row gap wrap">{actions}</div>}
    </header>
  );
}

function SentimentBar({ s }: { s: Record<Sentiment, number> }) {
  const total = s.pos + s.neu + s.neg;
  if (!total) return <span className="kpi-value">—</span>;
  const pct = (n: number) => Math.round((n / total) * 100);
  return (
    <div className="sent-bar-wrap">
      <div className="sent-bar" role="img" aria-label={`Positivas ${pct(s.pos)} %, neutrales ${pct(s.neu)} %, negativas ${pct(s.neg)} %`}>
        {s.pos > 0 && <i className="pos" style={{ flex: s.pos }} />}
        {s.neu > 0 && <i className="neu" style={{ flex: s.neu }} />}
        {s.neg > 0 && <i className="neg" style={{ flex: s.neg }} />}
      </div>
      <div className="sent-legend small">
        <span><Smile size={12} className="ok" /> {pct(s.pos)} %</span>
        <span><Meh size={12} /> {pct(s.neu)} %</span>
        <span><Frown size={12} className="error" /> {pct(s.neg)} %</span>
      </div>
    </div>
  );
}

/** Resalta las palabras clave (también las de varias palabras, como «Dark Money»). */
function Highlight({ text, words }: { text: string; words: string[] }) {
  const pats = words.map((w) => w.trim().replace(/^#/, '')).filter(Boolean)
    .map((w) => '#?' + w.split(/\s+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s_-]*'));
  if (!pats.length) return <>{text}</>;
  const re = new RegExp(`(${pats.join('|')})`, 'giu');
  return <>{text.split(re).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

/** Primer tema: tu marca, con sugerencias del proyecto (nombre, hashtags y competidores). */
function Onboarding({ onCreate }: { onCreate(t: ListenTopic): void }) {
  const { project } = useApp();
  const mk = (name: string, kind: TopicKind, keywords: string[], i: number): ListenTopic => ({
    id: uid(), name, kind, keywords, exclude: [], sources: kind === 'hashtag' ? ['bluesky', 'mastodon', 'youtube'] : DEFAULT_SOURCES, color: PROJECT_COLORS[i % PROJECT_COLORS.length], createdAt: Date.now(),
  });
  const ideas: ListenTopic[] = [
    mk(project.name, 'brand', [project.name, project.profile.handle ? '@' + project.profile.handle : ''].filter(Boolean), 0),
    ...(project.competitors ?? []).slice(0, 3).map((c, i) => mk(c.name || c.handle, 'competitor', [c.name || c.handle], i + 1)),
    ...project.hashtags.slice(0, 2).map((h, i) => mk('#' + h, 'hashtag', ['#' + h], i + 4)),
  ];
  const [picked, setPicked] = useState(() => new Set([ideas[0].id]));
  return (
    <section className="card listen-onboard">
      <Radar size={34} className="accent-ic" />
      <h2>Escucha lo que se dice de ti</h2>
      <p className="muted">Elige qué seguir. Buscaremos menciones públicas en noticias, YouTube, Bluesky y más, detectaremos si son positivas o negativas y te avisaremos de picos.</p>
      <div className="onboard-list">
        {ideas.map((t) => (
          <label key={t.id} className={'onboard-item' + (picked.has(t.id) ? ' on' : '')}>
            <input type="checkbox" checked={picked.has(t.id)} onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(t.id); else n.delete(t.id); return n; })} />
            <span className="grow"><b>{t.name}</b> <span className="muted small">· {KIND_LABEL[t.kind]} · busca «{t.keywords.join('», «')}»</span></span>
          </label>
        ))}
      </div>
      <div className="row gap wrap">
        <button className="btn primary" disabled={!picked.size} onClick={() => ideas.filter((t) => picked.has(t.id)).forEach(onCreate)}><Plus size={15} /> Seguir {picked.size} {picked.size === 1 ? 'tema' : 'temas'}</button>
      </div>
      <p className="muted small">Consejo: si tu marca es una palabra común, añade palabras excluidas al editar el tema para quitar ruido.</p>
    </section>
  );
}

function TopicDialog({ topic, onClose, onSave, onDelete }: { topic: ListenTopic | 'new'; onClose(): void; onSave(t: ListenTopic): void; onDelete?(): void }) {
  const { project } = useApp();
  const [t, setT] = useState<ListenTopic>(() => (topic === 'new'
    ? { id: uid(), name: '', kind: 'topic', keywords: [], exclude: [], sources: DEFAULT_SOURCES, color: PROJECT_COLORS[(project.listening?.topics.length ?? 0) % PROJECT_COLORS.length], createdAt: Date.now() }
    : topic));
  const patch = (p: Partial<ListenTopic>) => setT((x) => ({ ...x, ...p }));
  const toggle = (s: MentionSource) => patch({ sources: t.sources.includes(s) ? t.sources.filter((x) => x !== s) : [...t.sources, s] });
  const valid = t.name.trim() && t.keywords.length && t.sources.length;
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><h2>{topic === 'new' ? 'Nuevo tema' : 'Editar tema'}</h2><button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button></div>
        <div className="row gap wrap">
          <div className="field grow"><label>Nombre</label><input value={t.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Ej.: Mi marca, Competidor X, #mihashtag" autoFocus /></div>
          <div className="field">
            <label>Tipo</label>
            <div className="seg small">{(Object.keys(KIND_LABEL) as TopicKind[]).map((k) => <button key={k} className={t.kind === k ? 'on' : ''} onClick={() => patch({ kind: k })}>{KIND_LABEL[k]}</button>)}</div>
          </div>
        </div>
        <div className="field"><label>Palabras clave <span className="muted small">· basta con que aparezca una (nombre, @usuario, #hashtag, producto…)</span></label><TagInput tags={t.keywords} onChange={(keywords) => patch({ keywords })} placeholder="Enter o coma para añadir" /></div>
        <div className="field"><label>Excluir si aparece <span className="muted small">· quita ruido (p. ej. «película» si tu marca se llama igual que una)</span></label><TagInput tags={t.exclude} onChange={(exclude) => patch({ exclude })} placeholder="Opcional" /></div>
        <div className="field">
          <label>Dónde buscar</label>
          <div className="source-grid">
            {SOURCES.map((s) => (
              <label key={s.id} className={'source-opt' + (t.sources.includes(s.id) ? ' on' : '')}>
                <input type="checkbox" checked={t.sources.includes(s.id)} onChange={() => toggle(s.id)} />
                <BrandIcon id={SOURCE_BRAND[s.id]} size={22} /><span><b>{s.name}</b><span className="muted small">{s.what}</span></span>
              </label>
            ))}
          </div>
        </div>
        {t.sources.includes('x') && <p className="hint">X usa la sesión de X de este proyecto (Proyecto → Redes y cuentas).</p>}
        <div className="modal-foot">
          <div className="row gap">
            {onDelete && <button className="btn sm ghost" onClick={() => { if (confirm(`¿Dejar de seguir «${t.name}»? Sus menciones se borran (salvo las guardadas).`)) { onDelete(); onClose(); } }}><Trash2 size={14} /> Eliminar</button>}
            {topic !== 'new' && <button className="btn sm ghost" onClick={() => { onSave({ ...t, paused: !t.paused }); onClose(); }}>{t.paused ? <><Play size={14} /> Reanudar</> : <><Pause size={14} /> Pausar</>}</button>}
          </div>
          <div className="row gap">
            <button className="btn" onClick={onClose}>Cancelar</button>
            <button className="btn primary" disabled={!valid} onClick={() => { onSave({ ...t, name: t.name.trim() }); onClose(); }}><AtSign size={15} /> Guardar tema</button>
          </div>
        </div>
      </div>
    </div>
  );
}

