import { useState } from 'react';
import { ExternalLink, Loader2, Plus, RefreshCw, Sparkles, Square, Trash2, TrendingDown, TrendingUp, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { useClaudeTask } from '../lib/claude';
import { extractJson } from '../lib/json';
import { pathUrl, timeAgo } from '../lib/feed';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { addPoint, avgViews, fmtCount, followersOf, growth, perWeek, RIVAL_NETS, rivalKey, rivalsDigest, topItems } from '../lib/competitors';
import { PlatformIcon } from './PlatformIcon';
import { Markdown } from './Markdown';
import type { AccountSnapshot } from '../lib/types';
import { loc } from '../i18n';

const PROFILE_URL: Partial<Record<PlatformId, (h: string) => string>> = {
  instagram: (h) => `https://www.instagram.com/${h}/`,
  tiktok: (h) => `https://www.tiktok.com/@${h}`,
  x: (h) => `https://x.com/${h}`,
  youtube: (h) => (h.startsWith('UC') ? `https://www.youtube.com/channel/${h}` : `https://www.youtube.com/${h.startsWith('@') ? h : '@' + h}`),
};
const clean = (h: string) => h.trim().replace(/^https?:\/\/(www\.)?[^/]+\//, '').replace(/[/?#].*$/, '');

/** Competencia: sus cifras públicas, cómo crecen y qué les funciona. Solo lectura y solo cuando lo pides. */
export function CompetitorsTab() {
  const { project, saveProject } = useApp();
  const list = project.competitors ?? [];
  const history = project.competitorHistory ?? [];
  const [net, setNet] = useState<PlatformId>('instagram');
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const suggestAi = useClaudeTask();
  const analysis = useClaudeTask();
  const [ideas, setIdeas] = useState<{ platform: PlatformId; handle: string; name?: string; why?: string }[]>([]);
  const mine = RIVAL_NETS.map((p) => project.accounts?.[p]).filter((a): a is AccountSnapshot => !!a);

  const read = (platform: PlatformId, h: string) => (platform === 'youtube' ? api.feeds.youtube(h) : api.feeds.profile(project.id, platform, h));
  const store = (snap: AccountSnapshot) => saveProject((p) => ({
    ...p,
    competitors: [...(p.competitors ?? []).filter((x) => rivalKey(x) !== rivalKey(snap)), snap],
    competitorHistory: addPoint(p.competitorHistory, snap),
  }));

  const add = async (platform: PlatformId, raw: string) => {
    const h = clean(raw);
    if (!h) return;
    setBusy(`${platform}:${h}`);
    setErr('');
    const r = await read(platform, h);
    setBusy(null);
    if (!r.ok) return setErr(r.error);
    store({ ...r.value, platform });
    setIdeas((l) => l.filter((x) => !(x.platform === platform && clean(x.handle) === h)));
    setHandle('');
  };

  const refresh = async (c: AccountSnapshot) => {
    setBusy(rivalKey(c));
    const r = await read(c.platform, c.platform === 'youtube' ? c.channelId || c.handle : c.handle);
    if (r.ok) store({ ...r.value, platform: c.platform });
    else setErr(`${c.name || c.handle}: ${r.error}`);
    setBusy(null);
  };
  const refreshAll = async () => {
    setErr('');
    for (const c of list) await refresh(c);
  };
  const remove = (c: AccountSnapshot) => saveProject((p) => ({
    ...p, competitors: (p.competitors ?? []).filter((x) => rivalKey(x) !== rivalKey(c)), competitorHistory: (p.competitorHistory ?? []).filter((x) => x.key !== rivalKey(c)),
  }));

  const suggest = async () => {
    setIdeas([]);
    const known = list.map((c) => `${c.platform} ${c.handle}`).join(', ') || 'ninguno';
    const txt = await suggestAi.run(
      `Busca en internet cuentas de competidores DIRECTOS de este proyecto en ${PLATFORMS[net].name}: cuentas cuyo público también seguiría a esta marca (mismo tema, público y tamaño parecido o algo mayor; no marcas gigantes genéricas). Ya tengo: ${known}.
Comprueba que cada cuenta existe y está activa. Devuelve SOLO JSON: [{"handle":"usuario sin @","name":"...","why":"por qué es competidor directo, una frase"}], 6 como máximo.`,
      { model: 'sonnet', web: true },
    ).catch(() => '');
    const j = extractJson<{ handle: string; name?: string; why?: string }[]>(txt);
    if (Array.isArray(j)) setIdeas(j.filter((x) => x?.handle).map((x) => ({ ...x, platform: net, handle: clean(x.handle).replace(/^@/, net === 'youtube' ? '@' : '') })));
  };

  const analyze = () => analysis.run(
    `Analiza a la competencia de este proyecto con estos datos públicos leídos de sus perfiles (no busques en internet):

${rivalsDigest(list, history, mine)}

Responde en español, en Markdown y breve:
1. **Qué les funciona**: temas, formatos y ganchos que se repiten en sus publicaciones con más vistas (cita ejemplos).
2. **Quién crece y por qué** (si hay datos de crecimiento).
3. **Huecos**: lo que no cubren y nosotros podríamos.
4. **5 ideas concretas** para nuestras redes, adaptadas a nuestra marca (no copiar), cada una con red, formato y gancho.
Si hay pocos datos, dilo y céntrate en lo que se puede deducir.`,
    { model: 'sonnet', web: false },
  ).then((text) => { if (text) saveProject((p) => ({ ...p, competitorAnalysis: { at: Date.now(), text } })); }).catch(() => {});

  const top = topItems(list, 8);
  const shownAnalysis = analysis.text || project.competitorAnalysis?.text;

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <h2 className="card-title">Competencia</h2>
          {list.length > 0 && <button className="btn sm" onClick={refreshAll} disabled={!!busy}>{busy ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} Actualizar todos</button>}
        </div>
        <p className="muted small">
          Sigue sus cifras públicas y lo que mejor les funciona. Se lee solo cuando pulsas, como si abrieras su perfil: YouTube sin iniciar sesión; Instagram, TikTok y X con la sesión de este proyecto.
          Cada lectura guarda un punto para ver cómo crecen.
        </p>
        <div className="row gap-xs wrap acc-add">
          <div className="seg small">
            {RIVAL_NETS.map((p) => <button key={p} className={net === p ? 'on' : ''} onClick={() => setNet(p)}><PlatformIcon id={p} size={13} /> {PLATFORMS[p].name}</button>)}
          </div>
          <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder={net === 'youtube' ? '@canal o enlace del canal' : '@usuario o enlace del perfil'}
            onKeyDown={(e) => e.key === 'Enter' && handle.trim() && add(net, handle)} />
          <button className="btn sm" onClick={() => add(net, handle)} disabled={!handle.trim() || !!busy || !api.isDesktop}>{busy === `${net}:${clean(handle)}` ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Añadir</button>
          <button className="btn sm" onClick={suggest} disabled={suggestAi.status === 'running' || !api.isDesktop}>{suggestAi.status === 'running' ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Sugerir con Claude</button>
        </div>
        {!api.isDesktop && <p className="hint">Leer perfiles solo funciona en la app de escritorio.</p>}
        {suggestAi.status === 'running' && <p className="activity small"><Loader2 size={13} className="spin" /> {suggestAi.activity || 'Buscando competidores…'}</p>}
        {suggestAi.error && <p className="hint error">{suggestAi.error}</p>}
        {err && <p className="hint error">{err}</p>}
        {ideas.length > 0 && (
          <div className="comp-ideas">
            {ideas.map((i) => (
              <div key={i.platform + i.handle} className="comp-idea">
                <PlatformIcon id={i.platform} size={15} />
                <div className="grow"><b>{i.name || i.handle}</b> <span className="muted small">{i.handle}</span>{i.why && <div className="muted small">{i.why}</div>}</div>
                <button className="btn sm" onClick={() => add(i.platform, i.handle)} disabled={!!busy}><Plus size={14} /> Añadir</button>
                <button className="btn sm ghost" onClick={() => setIdeas((l) => l.filter((x) => x !== i))} title="Descartar"><X size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </section>

      {(list.length > 0 || mine.length > 0) && (
        <section className="card">
          <h2 className="card-title">Comparativa</h2>
          <div className="rival-table" role="table">
            <div className="rival-row head" role="row">
              <span role="columnheader">Cuenta</span><span role="columnheader">Seguidores</span><span role="columnheader">Últimos 30 días</span>
              <span role="columnheader">Media de vistas</span><span role="columnheader">Por semana</span><span role="columnheader" />
            </div>
            {[...mine.map((c) => ({ c, me: true })), ...list.map((c) => ({ c, me: false }))].map(({ c, me }) => {
              const g = me ? null : growth(history, rivalKey(c));
              const av = avgViews(c.items), pw = perWeek(c.items);
              const h = c.platform === 'youtube' ? c.handle || c.channelId || '' : c.handle;
              return (
                <div key={(me ? 'me-' : '') + rivalKey(c)} className={'rival-row' + (me ? ' me' : '')} role="row">
                  <span className="rival-who" role="cell">
                    {c.avatar ? <img className="acc-av" src={pathUrl(c.avatar)!} alt="" /> : <span className="acc-av" />}
                    <span className="grow">
                      <b className="clamp1">{c.name || h}</b>
                      <span className="muted small"><PlatformIcon id={c.platform} size={11} /> {me ? 'Tú · ' : ''}{h.startsWith('@') || h.startsWith('UC') ? h : '@' + h} · {timeAgo(c.fetchedAt)}</span>
                    </span>
                  </span>
                  <span role="cell" data-label="Seguidores"><b>{fmtCount(followersOf(c))}</b></span>
                  <span role="cell" data-label="Últimos 30 días">
                    {g ? <span className={g.delta >= 0 ? 'ok' : 'error'}>{g.delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {g.delta >= 0 ? '+' : ''}{fmtCount(g.delta)}{g.pct != null && ` (${g.pct >= 0 ? '+' : ''}${g.pct.toLocaleString(loc(), { maximumFractionDigits: 1 })} %)`}</span>
                      : <span className="muted small">{me ? '—' : 'vuelve a leer otro día'}</span>}
                  </span>
                  <span role="cell" data-label="Media de vistas">{av != null ? fmtCount(av) : <span className="muted">—</span>}</span>
                  <span role="cell" data-label="Por semana">{pw != null ? pw.toLocaleString(loc()) : <span className="muted">—</span>}</span>
                  <span role="cell" className="rival-actions">
                    {PROFILE_URL[c.platform] && <button className="icon-btn" title="Abrir su perfil" onClick={() => api.sys.openExternal(PROFILE_URL[c.platform]!(h))}><ExternalLink size={14} /></button>}
                    {!me && <button className="icon-btn" title="Volver a leer" disabled={!!busy} onClick={() => refresh(c)}>{busy === rivalKey(c) ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}</button>}
                    {!me && <button className="icon-btn danger" title="Dejar de seguir" onClick={() => remove(c)}><Trash2 size={14} /></button>}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="muted small">«Tú» sale de Proyecto → Redes y cuentas. Las medias de vistas solo aparecen en las redes que las muestran (YouTube y TikTok); el ritmo semanal, donde hay fechas (YouTube).</p>
        </section>
      )}

      {top.length > 0 && (
        <section className="card">
          <h2 className="card-title">Lo que mejor les funciona</h2>
          <p className="muted small">Sus publicaciones que más superan su propia media de vistas (YouTube y TikTok; Instagram y X no muestran las vistas en el perfil).</p>
          <div className="rival-top">
            {top.map(({ item, rival, views, ratio }) => (
              <button key={rival.platform + item.id} className="rival-post" onClick={() => item.url && api.sys.openExternal(item.url)} title={item.title || ''}>
                {item.image ? <img src={pathUrl(item.image)!} alt="" loading="lazy" /> : <span className="rival-noimg" />}
                <span className="rival-post-meta">
                  <span className="clamp2">{item.title || '(sin texto)'}</span>
                  <span className="muted small"><PlatformIcon id={rival.platform} size={11} /> {rival.name || rival.handle}{views ? ` · ${fmtCount(views)} vistas` : ''}</span>
                  <span className="rival-ratio">×{ratio.toLocaleString(loc(), { maximumFractionDigits: 1 })} su media</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {list.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2 className="card-title">Análisis con Claude</h2>
            {analysis.status === 'running'
              ? <button className="btn sm" onClick={analysis.cancel}><Square size={14} /> Detener</button>
              : <button className="btn sm primary" onClick={analyze} disabled={!api.isDesktop}><Sparkles size={14} /> {project.competitorAnalysis ? 'Analizar de nuevo' : 'Analizar'}</button>}
          </div>
          <p className="muted small">Claude mira sus publicaciones con más vistas y su crecimiento, y te propone ideas para tu marca. Usa solo lo leído aquí (sin buscar en internet).</p>
          {analysis.activity && <p className="activity small"><Loader2 size={13} className="spin" /> {analysis.activity}</p>}
          {analysis.error && <p className="hint error">{analysis.error}</p>}
          {shownAnalysis && (
            <div className="seo-review">
              {!analysis.text && project.competitorAnalysis && <p className="muted small">Análisis del {new Date(project.competitorAnalysis.at).toLocaleDateString(loc(), { day: 'numeric', month: 'long' })}</p>}
              <Markdown text={shownAnalysis} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
