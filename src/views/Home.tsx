import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, BellRing, CalendarHeart, ChevronRight, Clock, Lightbulb, PenSquare, RefreshCw, Sparkles, Target, Wand2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { QueueButton } from '../components/QueueDialog';
import { MAIN_PLATFORMS, PLATFORMS } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { ProjectDot, projectLogo } from '../components/ProjectSwitcher';
import { upcomingKeyDates } from '../data/dates';
import { KIND_LABEL, pillarBalance, weekRange, weeklyProgress } from '../lib/planning';
import { postSeedFromIdea } from '../lib/ideas';
import type { Post } from '../lib/types';
import { loc } from '../i18n';
import { GoalsCard } from '../components/GoalsCard';

const DAY = 864e5;
const fmtTime = (t: number) => new Date(t).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
const fmtDay = (t: number | Date) => new Date(t).toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' });

/** Imagen que representa la publicación: miniatura, primera foto o fotograma del vídeo. */
function coverUrl(p: Post): string | null {
  const m = p.thumbnail ?? p.media.find((x) => x.kind === 'image') ?? p.media[0];
  if (!m) return null;
  return m.kind === 'video' ? m.poster ?? null : m.url;
}

function inWords(t: number) {
  const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY);
  if (d === 0) return `hoy a las ${fmtTime(t)}`;
  if (d === 1) return `mañana a las ${fmtTime(t)}`;
  return `en ${d} días · ${fmtDay(t)}`;
}

export function HomeView() {
  const { project, projectPosts, ideas: allIdeas, openPost, startNewPost, setView, askAssistant, saveIdea, settings, openQueue } = useApp();
  const ideas = useMemo(() => allIdeas.filter((i) => i.status !== 'en-curso' && i.status !== 'publicada' && i.kind !== 'evento'), [allIdeas]);
  const now = Date.now();
  const h = new Date().getHours();
  const greeting = h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';

  // Pendientes: su hora ya pasó y queda alguna red sin publicar.
  const pending = useMemo(
    () => projectPosts.filter((p) => p.scheduledAt && p.scheduledAt <= now && p.platforms.some((pid) => !p.publishedOn[pid])).sort((a, b) => b.scheduledAt! - a.scheduledAt!),
    [projectPosts, now],
  );
  const upcoming = useMemo(() => projectPosts.filter((p) => p.scheduledAt && p.scheduledAt > now).sort((a, b) => a.scheduledAt! - b.scheduledAt!), [projectPosts, now]);
  const textOnly = new Set(['x', 'linkedin', 'bluesky', 'threads', 'facebook']);
  const noFiles = upcoming.filter((p) => !p.media.length && p.platforms.some((x) => !textOnly.has(x))).length;

  // Los próximos 7 días, con lo que hay programado en cada uno.
  const days = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const s = +start + i * DAY;
      return { date: new Date(s), posts: projectPosts.filter((p) => p.scheduledAt && p.scheduledAt >= s && p.scheduledAt < s + DAY).sort((a, b) => a.scheduledAt! - b.scheduledAt!) };
    });
  }, [projectPosts]);

  const week = weeklyProgress(project, projectPosts);
  const goalTotal = week.reduce((n, w) => n + w.goal, 0);
  const plannedTotal = week.reduce((n, w) => n + Math.min(w.planned, w.goal), 0);
  const { start, end } = weekRange();
  const weekPlanned = projectPosts.filter((p) => p.scheduledAt && p.scheduledAt >= start && p.scheduledAt < end).length;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const balance = pillarBalance(project, projectPosts, +monthStart, +monthStart + 31 * DAY);
  const keyDates = upcomingKeyDates(60).slice(0, 4);
  const [ideaIdx, setIdeaIdx] = useState(() => Math.floor(Math.random() * 1000));
  const idea = ideas.length ? ideas[ideaIdx % ideas.length] : null;
  const readyIdeas = allIdeas.filter((i) => i.status === 'aprobada' || i.status === 'borrador').length;

  const tip = useMemo(() => {
    const all = (settings.defaultPlatforms.length ? settings.defaultPlatforms : MAIN_PLATFORMS).flatMap((pid) => PLATFORMS[pid].tips.map((t) => ({ pid, t })));
    return all[Math.floor(Date.now() / DAY) % all.length];
  }, []);

  const next = upcoming[0];
  const develop = () => {
    if (!idea) return;
    const { seed, scheduledAt } = postSeedFromIdea(idea, settings.defaultPlatforms);
    const postId = startNewPost(scheduledAt, seed);
    saveIdea({ ...idea, status: 'en-curso', postId });
  };
  const list = [...pending.slice(0, 3).map((p) => ({ p, late: true })), ...upcoming.slice(0, 6 - Math.min(3, pending.length)).map((p) => ({ p, late: false }))];

  return (
    <div className="page home2">
      {/* Cabecera con la portada del proyecto */}
      <header
        className={'h2-hero' + (project.cover ? '' : ' plain')}
        style={project.cover ? { backgroundImage: `url("${project.cover.url}")` } : { ['--c1' as string]: project.color, ['--c2' as string]: project.palette?.[3] ?? project.palette?.[1] ?? '#1b1530' }}
      >
        <div className="h2-hero-shade" />
        <div className="h2-hero-content">
          <div className="h2-hello">
            <ProjectDot color={project.color} name={project.name} logo={projectLogo(project)} large />
            <div>
              <h1>{greeting}</h1>
              <p>{new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' })} · <b>{project.name}</b></p>
            </div>
          </div>
          <div className="h2-hero-actions">
            <button className="btn primary" onClick={() => startNewPost()}><PenSquare size={16} /> Nueva publicación</button>
            <button className="btn glass" onClick={() => setView('planner')}><Wand2 size={16} /> Planificar</button>
          </div>
        </div>
      </header>

      {!project.niche && (
        <div className="card onboarding">
          <Sparkles size={20} />
          <div className="grow">
            <b>Cuéntale a Claude de qué va tu proyecto</b>
            <p className="muted small">Con el nicho, público y tono, todas las sugerencias, textos y planes saldrán hechos a tu medida.</p>
          </div>
          <button className="btn primary sm" onClick={() => setView('brand')}>Configurar proyecto <ChevronRight size={14} /></button>
        </div>
      )}

      {/* Cifras clave */}
      <div className="h2-stats">
        <button className="h2-stat" onClick={() => next && openPost(next.id)} disabled={!next}>
          <span className="h2-stat-icon accent"><Clock size={18} /></span>
          <span className="h2-stat-body">
            <span className="h2-stat-label">Próxima publicación</span>
            <span className="h2-stat-value ellipsis">{next ? next.title || 'Sin título' : 'Nada programado'}</span>
            {next && <span className="h2-stat-sub">{inWords(next.scheduledAt!)}</span>}
          </span>
        </button>
        <button className="h2-stat" onClick={() => setView('calendar')}>
          <span className="h2-stat-icon ok"><Target size={18} /></span>
          <span className="h2-stat-body">
            <span className="h2-stat-label">Objetivo semanal</span>
            <span className="h2-stat-value">{goalTotal ? `${plannedTotal} de ${goalTotal}` : weekPlanned}<small> publicaciones</small></span>
            {goalTotal > 0 && <span className="h2-meter"><i style={{ width: `${Math.min(100, (plannedTotal / goalTotal) * 100)}%` }} /></span>}
          </span>
        </button>
        <button className={'h2-stat' + (pending.length ? ' alert' : '')} onClick={() => pending.length === 1 ? openPost(pending[0].id) : openQueue({ projectId: project.id, range: 'atrasadas' })} disabled={!pending.length}>
          <span className={'h2-stat-icon ' + (pending.length ? 'bad' : 'ok')}><BellRing size={18} /></span>
          <span className="h2-stat-body">
            <span className="h2-stat-label">Pendiente de publicar</span>
            <span className="h2-stat-value">{pending.length ? pending.length : 'Todo al día'}</span>
            <span className="h2-stat-sub">{pending.length ? 'ya pasó su hora' : 'nada atrasado'}</span>
          </span>
        </button>
        <button className="h2-stat" onClick={() => setView('ideas')}>
          <span className="h2-stat-icon warm"><Lightbulb size={18} /></span>
          <span className="h2-stat-body">
            <span className="h2-stat-label">Ideas</span>
            <span className="h2-stat-value">{allIdeas.length}</span>
            <span className="h2-stat-sub">{readyIdeas} en borrador o aprobadas</span>
          </span>
        </button>
      </div>

      <div className="h2-main">
        <div className="h2-col">
          {/* Próximos 7 días */}
          <section className="card">
            <div className="card-head">
              <h2 className="card-title">Próximos 7 días</h2>
              <button className="link-btn" onClick={() => setView('calendar')}>Calendario <ArrowRight size={13} /></button>
            </div>
            <div className="h2-week">
              {days.map(({ date, posts }, i) => (
                <div key={i} className={'h2-day' + (i === 0 ? ' today' : '')}>
                  <div className="h2-day-head"><span>{i === 0 ? 'Hoy' : date.toLocaleDateString(loc(), { weekday: 'short' })}</span><b>{date.getDate()}</b></div>
                  <div className="h2-day-posts">
                    {posts.map((p) => {
                      const img = coverUrl(p);
                      return (
                        <button key={p.id} className="h2-dpost" onClick={() => openPost(p.id)} title={p.title}>
                          {img ? <img src={img} alt="" /> : <span className="h2-dpost-empty">{(p.title || '·').slice(0, 1)}</span>}
                          <span className="h2-dpost-time">{fmtTime(p.scheduledAt!)}</span>
                        </button>
                      );
                    })}
                    {!posts.length && (
                      <button className="h2-day-add" onClick={() => { const d = new Date(date); d.setHours(19, 0, 0, 0); startNewPost(+d); }} title="Programar algo este día">+</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Lo que viene, con miniatura */}
          {list.length > 0 && (
            <section className="card">
              <div className="card-head">
                <h2 className="card-title">{pending.length ? 'Pendientes y próximas' : 'Próximas publicaciones'}</h2>
                <div className="row gap-xs">
                  <QueueButton projectId={project.id} className="btn sm" />
                  <button className="link-btn" onClick={() => setView('posts')}>Todas <ArrowRight size={13} /></button>
                </div>
              </div>
              <div className="h2-list">
                {list.map(({ p, late }) => {
                  const img = coverUrl(p);
                  return (
                    <button key={p.id} className={'h2-row' + (late ? ' late' : '')} onClick={() => openPost(p.id)}>
                      <span className="h2-thumb">{img ? <img src={img} alt="" /> : <PenSquare size={16} />}</span>
                      <span className="grow h2-row-text">
                        <b className="ellipsis">{p.title || p.text || 'Sin título'}</b>
                        <span className="muted small">{late ? `Era para el ${fmtDay(p.scheduledAt!)}` : `${fmtDay(p.scheduledAt!)} · ${fmtTime(p.scheduledAt!)}`}</span>
                      </span>
                      {!p.media.length && !late && <span className="kind warn">sin archivos</span>}
                      <span className="row gap-xs h2-nets">{p.platforms.map((pid) => <span key={pid} className={p.publishedOn[pid] ? 'dim' : ''}><PlatformIcon id={pid} size={16} /></span>)}</span>
                    </button>
                  );
                })}
              </div>
              {noFiles > 0 && <p className="hint warn row gap-xs"><AlertTriangle size={13} /> {noFiles} publicación(es) próximas aún no tienen foto o vídeo.</p>}
            </section>
          )}

          {/* Fechas clave */}
          <section className="card">
            <h2 className="card-title"><CalendarHeart size={16} /> Fechas clave</h2>
            <div className="h2-dates">
              {keyDates.map((k) => {
                const d = Math.round((+k.date - new Date().setHours(0, 0, 0, 0)) / DAY);
                return (
                  <div key={k.name} className="h2-date">
                    <div className="kd-when"><strong>{k.date.getDate()}</strong><span>{k.date.toLocaleDateString(loc(), { month: 'short' })}</span></div>
                    <div className="grow">
                      <b>{k.name}</b>
                      <div className="muted small">{d === 0 ? 'hoy' : `en ${d} días`}</div>
                    </div>
                    <button className="icon-btn" title="Pedir ideas a Claude para esta fecha" onClick={() => askAssistant(`Dame 3 ideas de publicación para ${k.name} (${k.date.toLocaleDateString(loc())}) adaptadas a mi proyecto, con gancho, formato y red recomendada.`)}>
                      <Sparkles size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="h2-col">
          {/* Idea del día, en grande */}
          <section className="card h2-idea">
            <div className="card-head">
              <h2 className="card-title"><Lightbulb size={16} /> Idea del día</h2>
              {ideas.length > 1 && <button className="icon-btn" title="Otra idea" onClick={() => setIdeaIdx((i) => i + 1)}><RefreshCw size={15} /></button>}
            </div>
            {idea ? (
              <>
                <div className="h2-idea-cover" style={{ ['--c1' as string]: project.pillars.find((p) => p.id === idea.pillarId)?.color ?? project.color, ['--c2' as string]: project.palette?.[3] ?? '#1b1530' }}>
                  {idea.cover ? <img src={idea.cover.url} alt="" /> : <span className="h2-idea-hook">{idea.hook || idea.title}</span>}
                  {idea.kind && <span className="h2-idea-kind">{KIND_LABEL[idea.kind]}</span>}
                </div>
                <b className="h2-idea-title">{idea.title}</b>
                <div className="row gap-xs">
                  <button className="btn sm primary grow" onClick={develop}><PenSquare size={14} /> Desarrollar</button>
                  <button className="btn sm" onClick={() => setView('ideas')}>Ver todas</button>
                </div>
              </>
            ) : (
              <div className="empty-state small">
                <p>Aún no hay ideas.</p>
                <button className="btn sm" onClick={() => setView('ideas')}><Sparkles size={14} /> Pedir ideas a Claude</button>
              </div>
            )}
          </section>

          <GoalsCard />

          {/* Objetivo semanal */}
          <section className="card">
            <h2 className="card-title"><Target size={16} /> Objetivo de la semana</h2>
            {week.length === 0 ? <p className="muted small">Define cuántas veces quieres publicar en «Proyecto».</p> : (
              <div className="goals">
                {week.map((w) => (
                  <div key={w.pid} className="goal">
                    <PlatformIcon id={w.pid} size={16} />
                    <span className="goal-name">{w.name}</span>
                    <div className="goal-bar"><i style={{ width: Math.min(100, (w.planned / w.goal) * 100) + '%', background: PLATFORMS[w.pid].color }} /></div>
                    <span className={'goal-num' + (w.planned >= w.goal ? ' ok' : '')}>{w.planned}/{w.goal}</span>
                  </div>
                ))}
              </div>
            )}
            {balance.some((b) => b.count) && (
              <>
                <div className="sub-title">Pilares este mes</div>
                <div className="balance">
                  {balance.filter((b) => b.count).map((b) => <i key={b.id} style={{ flex: b.count, background: b.color }} title={`${b.name}: ${b.count}`} />)}
                </div>
                <div className="h2-pillars">{balance.filter((b) => b.count).map((b) => <span key={b.id}><i className="pdot" style={{ background: b.color }} />{b.name} <b>{b.pct}%</b></span>)}</div>
              </>
            )}
          </section>

          {/* Consejo del día */}
          <section className="card h2-tip" style={{ ['--pc' as string]: PLATFORMS[tip.pid].color }}>
            <div className="h2-tip-head"><PlatformIcon id={tip.pid} size={18} /> Consejo de {PLATFORMS[tip.pid].name}</div>
            <p>{tip.t}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
