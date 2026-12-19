import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnalysisTabs } from './Rivals';
import { ArrowDownRight, ArrowUpRight, BarChart3, ClipboardPen, ExternalLink, Eye, Heart, Loader2, Minus, MousePointerClick, RefreshCw, Send, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { pathUrl, timeAgo } from '../lib/feed';
import {
  BANDS, DAYS, PERIODS, byFormat, byPillar, byPlatform, change, fmtNum, fmtPct, followerChange, hasData, heatmap,
  matchAccountViews, missingMetrics, parseCount, staleMetrics, periodRange, publishedRows, summarize, trend, withFollowerPoint,
  type Group, type MetricRow, type PeriodId,
} from '../lib/metrics';
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { MetricsEditor } from '../components/MetricsEditor';
import { ReportsPanel } from '../components/ReportsPanel';
import { BarTable, ColumnChart, Heatmap, Sparkline } from '../components/charts';
import { coverOf } from '../previews/common';
import type { AccountSnapshot, Post, Project } from '../lib/types';
import { loc } from '../i18n';

const READABLE: PlatformId[] = ['instagram', 'tiktok', 'x', 'youtube'];
const title = (p: Post) => (p.title || p.text || 'Sin texto').replace(/\s+/g, ' ');

function Delta({ now, before, invert }: { now: number | null; before: number | null; invert?: boolean }) {
  const c = change(now, before);
  if (c == null) return <span className="kpi-delta muted">sin comparación</span>;
  const up = c >= 0.5, down = c <= -0.5;
  const good = invert ? down : up;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <span className={'kpi-delta ' + (up || down ? (good ? 'good' : 'bad') : 'muted')}>
      <Icon size={13} /> {Math.abs(Math.round(c))} % <span className="muted">vs. periodo anterior</span>
    </span>
  );
}

function Kpi({ icon, label, value, children }: { icon: ReactNode; label: string; value: string; children?: ReactNode }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{icon} {label}</span>
      <span className="kpi-value">{value}</span>
      {children}
    </div>
  );
}

/** Estadísticas del proyecto: tus cifras por publicación, por red, pilar, formato y hora, y la evolución de seguidores. */
export function ResultsView() {
  const { project, projectPosts, saveProject, updatePost, openPost } = useApp();
  const [periodId, setPeriodId] = useState<PeriodId>('30d');
  const [net, setNet] = useState<PlatformId | 'all'>('all');
  const [metric, setMetric] = useState<'views' | 'interactions' | 'posts'>('views');
  const [sort, setSort] = useState<'views' | 'er' | 'interactions'>('views');
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  // Las que abres para apuntar se quedan en la lista aunque ya tengan alguna cifra (para seguir escribiendo).
  const [touched, setTouched] = useState<string[]>([]);
  const [reading, setReading] = useState<PlatformId | null>(null);
  const [readErr, setReadErr] = useState<string[]>([]);

  const period = useMemo(() => periodRange(periodId), [periodId]);
  const allRows = useMemo(() => publishedRows(projectPosts), [projectPosts]);
  const nets = useMemo(() => PLATFORM_ORDER.filter((p) => allRows.some((r) => r.pid === p)), [allRows]);
  const inNet = (r: MetricRow) => net === 'all' || r.pid === net;
  const rows = allRows.filter((r) => inNet(r) && r.at >= period.from && r.at < period.to);
  const prev = allRows.filter((r) => inNet(r) && r.at >= period.prevFrom && r.at < period.prevTo);
  const s = summarize(rows), p = summarize(prev);
  const missing = missingMetrics(projectPosts).filter(inNet);
  const missingPosts = [...new Map([...projectPosts.filter((x) => touched.includes(x.id)), ...missing.map((r) => r.post)].map((x) => [x.id, x])).values()];
  const stillMissing = new Set(missing.map((r) => r.post.id));
  const stale = staleMetrics(projectPosts).filter(inNet);

  const followers = followerChange(project, period.from, period.to).filter((f) => net === 'all' || f.pid === net);
  const followersPrev = followerChange(project, period.prevFrom, period.prevTo).filter((f) => net === 'all' || f.pid === net);
  const folDelta = followers.some((f) => f.delta != null) ? followers.reduce((n, f) => n + (f.delta ?? 0), 0) : null;
  const folPrev = followersPrev.some((f) => f.delta != null) ? followersPrev.reduce((n, f) => n + (f.delta ?? 0), 0) : null;

  // Visualizaciones leídas de tus cuentas: se aplican solas a las publicaciones con enlace.
  const applyViews = (list: { postId: string; pid: PlatformId; views: number }[]) => {
    for (const c of list) {
      updatePost(c.postId, (x) => {
        const m = x.metrics?.[c.pid];
        return { metrics: { ...(x.metrics ?? {}), [c.pid]: { ...(m ?? {}), views: c.views, updatedAt: Date.now(), source: m?.source ?? 'cuenta' } } };
      });
    }
  };
  useEffect(() => { applyViews(matchAccountViews(project, projectPosts)); }, [project.id, project.accounts]); // eslint-disable-line react-hooks/exhaustive-deps

  const readable = READABLE.filter((pid) => project.accounts?.[pid]?.handle || project.accounts?.[pid]?.channelId);
  const refreshAccounts = async () => {
    setReadErr([]);
    const fresh: Partial<Record<PlatformId, AccountSnapshot>> = {};
    for (const pid of readable) {
      const acc = project.accounts![pid]!;
      setReading(pid);
      const r = pid === 'youtube' ? await api.feeds.youtube(acc.channelId || acc.handle) : await api.feeds.profile(project.id, pid, acc.handle);
      if (r.ok) {
        fresh[pid] = r.value;
        saveProject((x) => ({ ...x, accounts: { ...(x.accounts ?? {}), [pid]: r.value }, followers: withFollowerPoint(x.followers, r.value) }));
      } else setReadErr((l) => [...l, `${PLATFORMS[pid].name}: ${r.error}`]);
    }
    setReading(null);
    applyViews(matchAccountViews({ ...project, accounts: { ...(project.accounts ?? {}), ...fresh } } as Project, projectPosts));
  };

  const series = trend(rows, period, (list) =>
    metric === 'posts' ? new Set(list.map((r) => r.post.id)).size : metric === 'views' ? list.reduce((n, r) => n + r.views, 0) : list.reduce((n, r) => n + r.interactions, 0));
  const metricName = metric === 'posts' ? 'Publicaciones' : metric === 'views' ? 'Visualizaciones' : 'Interacciones';

  const groupRows = (groups: Group[], dot?: boolean) =>
    groups.sort((a, b) => (b.erAdj ?? -1) - (a.erAdj ?? -1) || b.medianViews - a.medianViews).map((g) => ({
      key: g.key,
      label: <>{g.pid && !dot ? <PlatformIcon id={g.pid} size={15} /> : <i className="pdot" style={{ background: g.color ?? 'var(--line2)' }} />} <span className="ellipsis">{g.label}</span></>,
      value: s.er != null ? g.s.er ?? 0 : g.medianViews,
      display: s.er != null ? fmtPct(g.s.er) : fmtNum(g.medianViews),
      extra: [fmtNum(g.medianViews), String(g.rows.length)],
    }));
  const groupCols = (first: string) => [first, s.er != null ? 'Tasa de interacción' : 'Visualizaciones (mediana)', 'Mediana vis.', 'Publ.'];

  const hm = heatmap(rows.length >= 5 ? rows : allRows.filter(inNet));
  const bestCells = hm.cells.flatMap((row, d) => row.map((c, b) => ({ d, b, ...c }))).filter((c) => c.n >= 2 && c.score != null).sort((a, b) => b.score! - a.score!).slice(0, 3);

  const ranked = rows.filter((r) => hasData(r.m)).sort((a, b) => (sort === 'er' ? (b.er ?? -1) - (a.er ?? -1) : sort === 'views' ? b.views - a.views : b.interactions - a.interactions));
  const accountItems = READABLE.flatMap((pid) => (project.accounts?.[pid]?.items ?? []).map((i) => ({ pid, i, views: parseCount(i.views) ?? 0 })))
    .filter((x) => x.views > 0 && (net === 'all' || x.pid === net)).sort((a, b) => b.views - a.views).slice(0, 8);

  return (
    <div className="page results">
      <header className="page-head">
        <div>
          <h1>Resultados</h1>
          <p className="muted small">{project.name} · {period.label}{s.rows > 0 && ` · ${s.withData} de ${s.rows} publicaciones con cifras`}</p>
        </div>
        <div className="row gap wrap">
          <div className="seg">
            {PERIODS.map((x) => <button key={x.id} className={periodId === x.id ? 'on' : ''} onClick={() => setPeriodId(x.id)}>{x.label}</button>)}
          </div>
          {nets.length > 1 && (
            <select value={net} onChange={(e) => setNet(e.target.value as PlatformId | 'all')} aria-label="Red">
              <option value="all">Todas las redes</option>
              {nets.map((n) => <option key={n} value={n}>{PLATFORMS[n].name}</option>)}
            </select>
          )}
          {readable.length > 0 && (
            <button className="btn" onClick={refreshAccounts} disabled={!!reading} title="Vuelve a leer tus cuentas: seguidores y visualizaciones de lo publicado">
              {reading ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} {reading ? `Leyendo ${PLATFORMS[reading].name}…` : 'Actualizar desde las cuentas'}
            </button>
          )}
        </div>
      </header>
      <AnalysisTabs />
      {readErr.map((e) => <p key={e} className="hint error">{e}</p>)}

      {stale.length > 0 && (
        <p className="note small res-stale">
          <b>{stale.length === 1 ? '1 publicación tiene' : `${stale.length} publicaciones tienen`} cifras apuntadas en las primeras 48 h.</b>{' '}
          Siguen sumando visualizaciones después, así que salen peor de lo que son al compararlas. Actualízalas para que las medias sean exactas.
        </p>
      )}
      {missingPosts.length > 0 && (
        <section className="card res-missing">
          <div className="card-head">
            <h2 className="card-title"><ClipboardPen size={16} /> {stillMissing.size ? `Te faltan los resultados de ${stillMissing.size} publicación${stillMissing.size > 1 ? 'es' : ''}` : '¡Resultados al día!'}</h2>
          </div>
          <p className="muted small">Apunta las cifras o pega una captura de sus estadísticas: Claude las lee por ti. Cuantos más datos, mejores recomendaciones.</p>
          <div className="missing-list">
            {missingPosts.slice(0, showAll ? 50 : 4).map((post) => {
              const cover = coverOf(post.media, post.thumbnail);
              return (
                <div key={post.id} className="missing-item">
                  <div className="row gap-xs">
                    <div className="mini-cover">{cover ? <img src={cover.url} alt="" /> : <Send size={14} />}</div>
                    <div className="grow missing-text"><b className="small ellipsis">{title(post)}</b>
                      <div className="muted small row gap-xs">{post.platforms.filter((x) => post.publishedOn[x]).map((x) => <PlatformIcon key={x} id={x} size={12} />)} {timeAgo(Math.max(...Object.values(post.publishedOn).map(Number)))}</div>
                    </div>
                    {!stillMissing.has(post.id) && <span className="ok small">✓ Apuntado</span>}
                    <button className={'btn sm' + (editing === post.id || !stillMissing.has(post.id) ? '' : ' primary')}
                      onClick={() => { setEditing(editing === post.id ? null : post.id); setTouched((l) => (l.includes(post.id) ? l : [...l, post.id])); }}>
                      {editing === post.id ? 'Cerrar' : stillMissing.has(post.id) ? 'Apuntar' : 'Editar'}
                    </button>
                  </div>
                  {editing === post.id && <MetricsEditor post={post} compact />}
                </div>
              );
            })}
          </div>
          {missingPosts.length > 4 && <button className="link-btn" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Ver menos' : `Ver las ${missingPosts.length}`}</button>}
        </section>
      )}

      {allRows.length === 0 && (
        <section className="card onboarding">
          <BarChart3 size={22} />
          <div className="grow">
            <b>Aún no hay nada publicado en este proyecto</b>
            <p className="muted small">Cuando marques una publicación como publicada (al terminar la subida guiada o desde el editor), aquí podrás apuntar sus resultados, o pegar una captura para que Claude los lea. Mientras tanto, abajo tienes lo que se lee de tus cuentas.</p>
          </div>
        </section>
      )}

      <div className="res-kpis">
        <Kpi icon={<Send size={14} />} label="Publicaciones" value={String(s.posts)}><Delta now={s.posts} before={p.posts} /></Kpi>
        <Kpi icon={<Eye size={14} />} label="Visualizaciones" value={fmtNum(s.views)}><Delta now={s.views} before={p.views} /></Kpi>
        <Kpi icon={<Heart size={14} />} label="Interacciones" value={fmtNum(s.interactions)}><Delta now={s.interactions} before={p.interactions} /></Kpi>
        <Kpi icon={<MousePointerClick size={14} />} label="Tasa de interacción" value={fmtPct(s.er)}><Delta now={s.er} before={p.er} /></Kpi>
        <Kpi icon={<Users size={14} />} label="Seguidores" value={folDelta != null ? (folDelta >= 0 ? '+' : '') + fmtNum(folDelta) : s.follows ? '+' + fmtNum(s.follows) : '—'}>
          {folDelta != null ? <Delta now={folDelta} before={folPrev} /> : <span className="kpi-delta muted">{s.follows ? 'según tus cifras' : 'actualiza tus cuentas'}</span>}
        </Kpi>
      </div>

      <div className="res-grid">
        <section className="card wide">
          <div className="card-head">
            <h2 className="card-title">Evolución · {metricName.toLowerCase()} por {period.bucket === 'week' ? 'semana' : 'día'}</h2>
            <div className="seg small">
              {(['views', 'interactions', 'posts'] as const).map((m) => <button key={m} className={metric === m ? 'on' : ''} onClick={() => setMetric(m)}>{m === 'views' ? 'Visualizaciones' : m === 'interactions' ? 'Interacciones' : 'Publicaciones'}</button>)}
            </div>
          </div>
          {rows.length ? (
            <ColumnChart data={series.map((d) => ({ label: d.label, value: d.value, detail: `${d.n} publicación${d.n === 1 ? '' : 'es'}` }))} format={fmtNum} avgLabel="Media" />
          ) : <p className="muted small empty-chart">Nada publicado en este periodo.</p>}
        </section>

        {net === 'all' && nets.length > 0 && (
          <section className="card">
            <h2 className="card-title">Por red</h2>
            <BarTable rows={groupRows(byPlatform(rows))} columns={groupCols('Red')} />
            {!rows.length && <p className="muted small">Sin datos en este periodo.</p>}
          </section>
        )}

        <section className="card">
          <h2 className="card-title">Por pilar</h2>
          {rows.length ? <BarTable rows={groupRows(byPillar(rows, project), true)} columns={groupCols('Pilar')} /> : <p className="muted small">Sin datos en este periodo.</p>}
        </section>

        <section className="card">
          <h2 className="card-title">Por formato</h2>
          {rows.length ? <BarTable rows={groupRows(byFormat(rows))} columns={groupCols('Formato')} /> : <p className="muted small">Sin datos en este periodo.</p>}
        </section>

        <section className="card">
          <h2 className="card-title">Tus mejores momentos</h2>
          {hm.n >= 5 ? (
            <>
              <Heatmap rows={DAYS} cols={BANDS.map((b) => b.label)} cells={hm.cells} format={hm.useEr ? (v) => `${fmtPct(v)} de interacción` : (v) => `${fmtNum(v)} visualizaciones de media`} />
              <p className="small">{bestCells.length
                ? <>Lo que mejor te funciona: <b>{bestCells.map((c) => `${DAYS[c.d]} ${BANDS[c.b].label}`).join(', ')}</b>. «Sugerir hora» ya lo tiene en cuenta.</>
                : <span className="muted">Con un par de publicaciones más en la misma franja verás cuál funciona mejor.</span>}</p>
            </>
          ) : <p className="muted small">Necesito al menos 5 publicaciones con cifras para ver qué días y horas te funcionan mejor (ahora {hm.n}).</p>}
        </section>

        {/* Si quedaría sola en su fila, ocupa todo el ancho. */}
        <section className={'card' + ((net === 'all' && nets.length > 0 ? 5 : 4) % 2 ? ' wide' : '')}>
          <h2 className="card-title">Seguidores</h2>
          {followers.length ? (
            <div className="fol-list">
              {followers.map((f) => (
                <div key={f.pid} className="fol-row">
                  <PlatformIcon id={f.pid} size={18} />
                  <div className="grow"><b>{fmtNum(f.end)}</b>
                    <div className={'small ' + (f.delta == null ? 'muted' : f.delta > 0 ? 'ok' : f.delta < 0 ? 'error-text' : 'muted')}>
                      {f.delta == null ? 'sin lectura anterior' : `${f.delta >= 0 ? '+' : ''}${fmtNum(f.delta)} ${f.since ? `desde el ${new Date(f.since).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}` : 'en el periodo'}`}
                    </div>
                  </div>
                  <Sparkline points={f.points.map((x) => ({ at: x.at, v: x.count }))} format={fmtNum} />
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">
              {readable.length ? 'Pulsa «Actualizar desde las cuentas» de vez en cuando (por ejemplo, una vez por semana) para ver cómo crecen.' : 'Lee tus cuentas en Proyecto → Redes y cuentas y aquí verás cómo crecen tus seguidores.'}
            </p>
          )}
        </section>

        <section className="card wide">
          <div className="card-head">
            <h2 className="card-title">Ranking de publicaciones</h2>
            <div className="seg small">
              {(['views', 'interactions', 'er'] as const).map((k) => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{k === 'views' ? 'Visualizaciones' : k === 'interactions' ? 'Interacciones' : 'Tasa'}</button>)}
            </div>
          </div>
          {ranked.length ? (
            <div className="table-wrap">
              <table className="res-table">
                <thead><tr><th>Publicación</th><th>Red</th><th>Fecha</th><th className="n">Vis.</th><th className="n">Interacc.</th><th className="n">Tasa</th><th className="n">Seg.</th></tr></thead>
                <tbody>
                  {ranked.slice(0, 15).map((r, i) => {
                    const cover = coverOf(r.post.media, r.post.thumbnail);
                    return (
                      <tr key={r.post.id + r.pid} onClick={() => openPost(r.post.id)}>
                        <td><div className="row gap-xs"><span className="rank">{i + 1}</span><div className="mini-cover">{cover && <img src={cover.url} alt="" loading="lazy" />}</div><span className="ellipsis">{title(r.post)}</span></div></td>
                        <td><PlatformIcon id={r.pid} size={15} /></td>
                        <td className="muted">{new Date(r.at).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}</td>
                        <td className="n">{fmtNum(r.m?.views)}</td>
                        <td className="n">{fmtNum(r.interactions)}</td>
                        <td className="n">{fmtPct(r.er)}</td>
                        <td className="n">{r.m?.follows != null ? '+' + fmtNum(r.m.follows) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="muted small">Cuando apuntes cifras, aquí verás qué publicaciones funcionan mejor.</p>}
        </section>

        {accountItems.length > 0 && (
          <section className="card wide">
            <h2 className="card-title">Lo más visto en tus cuentas <span className="muted small">· leído de la red</span></h2>
            <div className="acc-top">
              {accountItems.map(({ pid, i, views }) => (
                <button key={pid + i.id} className="acc-top-item" onClick={() => i.url && api.sys.openExternal(i.url)} title={i.title || ''}>
                  <div className={'acc-top-img' + (pid === 'youtube' ? ' wide' : '')}>{i.image && <img src={pathUrl(i.image)!} alt="" loading="lazy" />}<PlatformIcon id={pid} size={14} /></div>
                  <b>{fmtNum(views)} vis.</b>
                  <span className="muted small ellipsis">{i.title || 'Sin título'}</span>
                  {i.url && <ExternalLink size={12} className="muted" />}
                </button>
              ))}
            </div>
            <p className="muted small">Actualizado {timeAgo(Math.max(...READABLE.map((pid) => project.accounts?.[pid]?.fetchedAt ?? 0)))}. Pega el enlace de una publicación en sus resultados y sus visualizaciones se rellenarán solas.</p>
          </section>
        )}
      </div>

      <ReportsPanel period={period} />
    </div>
  );
}
