import { useMemo } from 'react';
import { AlertTriangle, BarChart3, CalendarDays, CalendarClock, Eye, FolderOpen, Info, Send, Sparkles } from 'lucide-react';
import { useApp } from '../lib/state';
import { QueueButton } from '../components/QueueDialog';
import { byUrgency, projectIdOf, projectStatus, type ProjectStatus } from '../lib/agency';
import { change, fmtNum, fmtPct } from '../lib/metrics';
import { ProjectDot, projectLogo } from '../components/ProjectSwitcher';
import { PlatformIcon } from '../components/PlatformIcon';
import type { Post, Project } from '../lib/types';
import { loc } from '../i18n';

const when = (t: number) => {
  const d = new Date(t);
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  const time = d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  if (days === 0) return `hoy ${time}`;
  if (days === 1) return `mañana ${time}`;
  if (days === -1) return `ayer ${time}`;
  if (days > 1 && days < 7) return `${d.toLocaleDateString(loc(), { weekday: 'short' })} ${d.getDate()}, ${time}`;
  return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + `, ${time}`;
};
const title = (p: Post) => (p.title || p.text || 'Sin texto').replace(/\s+/g, ' ');

/** Todos los proyectos de un vistazo: qué está atrasado, qué sale ahora y cómo va cada uno. */
export function AgencyView() {
  const { projects, posts, allIdeas, setActiveProject, setView, openPost } = useApp();
  const list = useMemo(() => byUrgency(projects.map((p) => projectStatus(p, posts, allIdeas))), [projects, posts, allIdeas]);
  const colorOf = (id: string) => projects.find((p) => p.id === id);

  const overdue = list.flatMap((s) => s.overdue);
  const now = Date.now();
  const soon = posts
    .filter((p) => p.status === 'scheduled' && p.scheduledAt && p.scheduledAt > now && p.scheduledAt < now + 7 * 864e5 && projects.some((x) => x.id === projectIdOf(p)))
    .sort((a, b) => a.scheduledAt! - b.scheduledAt!);
  const totals = {
    week: list.reduce((n, s) => n + s.week.planned, 0),
    goal: list.reduce((n, s) => n + s.week.goal, 0),
    published: list.reduce((n, s) => n + s.published30, 0),
    views: list.reduce((n, s) => n + s.views30, 0),
    viewsPrev: list.reduce((n, s) => n + s.viewsPrev30, 0),
  };

  const go = (id: string, view: Parameters<typeof setView>[0]) => {
    if (view === 'calendar') localStorage.setItem('msu-ui:calAll', '0');
    setActiveProject(id);
    setView(view);
  };
  const allCalendar = () => { localStorage.setItem('msu-ui:calAll', '1'); setView('calendar'); };

  return (
    <div className="page agency">
      <header className="page-head">
        <div>
          <h1>Agencia</h1>
          <p className="muted small">Tus {projects.length} proyectos de un vistazo. Primero los que necesitan atención.</p>
        </div>
        <div className="row gap wrap">
          <QueueButton projectId={null} always />
          <button className="btn" onClick={allCalendar}><CalendarDays size={15} /> Calendario de todos</button>
        </div>
      </header>

      <div className="res-kpis agency-kpis">
        <div className={'kpi' + (overdue.length ? ' kpi-alert' : '')}>
          <span className="kpi-label"><AlertTriangle size={14} /> Atrasadas</span>
          <span className="kpi-value">{overdue.length}</span>
          <span className="kpi-delta muted">{overdue.length ? 'programadas sin publicar' : 'todo al día'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label"><CalendarClock size={14} /> Esta semana</span>
          <span className="kpi-value">{totals.goal ? `${totals.week}/${totals.goal}` : totals.week}</span>
          <span className="kpi-delta muted">{totals.goal ? 'del objetivo de todos' : 'programadas'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label"><Send size={14} /> Publicadas</span>
          <span className="kpi-value">{totals.published}</span>
          <span className="kpi-delta muted">últimos 30 días</span>
        </div>
        <div className="kpi">
          <span className="kpi-label"><Eye size={14} /> Visualizaciones</span>
          <span className="kpi-value">{fmtNum(totals.views)}</span>
          <Trend now={totals.views} before={totals.viewsPrev} />
        </div>
      </div>

      <div className="agency-layout">
        <div className="agency-grid">
          {list.map((s) => <ProjectCard key={s.project.id} s={s} go={go} openPost={openPost} />)}
        </div>

        <aside className="card agenda">
          <h2 className="card-title">Próximos 7 días</h2>
          {overdue.map((p) => (
            <AgendaRow key={p.id} p={p} late project={colorOf(projectIdOf(p))} onClick={() => openPost(p.id)} />
          ))}
          {soon.length === 0 && overdue.length === 0 && <p className="muted small">Nada programado en ningún proyecto.</p>}
          {soon.slice(0, 20).map((p) => <AgendaRow key={p.id} p={p} project={colorOf(projectIdOf(p))} onClick={() => openPost(p.id)} />)}
          {soon.length > 20 && <button className="link-btn" onClick={allCalendar}>Ver las {soon.length} en el calendario</button>}
        </aside>
      </div>
    </div>
  );
}

function Trend({ now, before }: { now: number; before: number }) {
  const c = change(now, before);
  if (c == null) return <span className="kpi-delta muted">últimos 30 días</span>;
  const up = c >= 0.5, down = c <= -0.5;
  return <span className={'kpi-delta ' + (up ? 'good' : down ? 'bad' : 'muted')}>{up ? '+' : down ? '−' : ''}{Math.abs(Math.round(c))} % <span className="muted">vs. 30 días antes</span></span>;
}

function AgendaRow({ p, project, late, onClick }: { p: Post; project?: Project; late?: boolean; onClick(): void }) {
  return (
    <button className="agenda-item" onClick={onClick} title={`Abrir en ${project?.name ?? 'su proyecto'}`}>
      <ProjectDot color={project?.color ?? '#888'} name={project?.name ?? '?'} logo={projectLogo(project)} />
      <div className="grow">
        <div className="clamp1">{title(p)}</div>
        <div className="row gap-xs muted small">
          <span className={late ? 'warn' : ''}>{when(p.scheduledAt!)}{late && ' · ¡toca publicar!'}</span>
          {p.platforms.map((pid) => <PlatformIcon key={pid} id={pid} size={12} />)}
        </div>
      </div>
    </button>
  );
}

function ProjectCard({ s, go, openPost }: { s: ProjectStatus; go(id: string, v: 'home' | 'calendar' | 'results' | 'ideas' | 'posts'): void; openPost(id: string): void }) {
  const p = s.project;
  const next = s.upcoming[0];
  const pct = s.week.goal ? Math.min(100, (s.week.planned / s.week.goal) * 100) : 0;
  const ICON = { danger: AlertTriangle, warn: AlertTriangle, info: Info };
  const act = (text: string) => {
    if (text.includes('sin aprobar') && s.approval.unapprovedSoon[0]) return openPost(s.approval.unapprovedSoon[0].id);
    if (text.includes('cliente')) return go(p.id, 'posts');
    if (text.includes('atrasad') && s.overdue[0]) return openPost(s.overdue[0].id);
    if (text.includes('resultados')) return go(p.id, 'results');
    if (text.includes('idea')) return go(p.id, 'ideas');
    go(p.id, 'calendar');
  };
  return (
    <section className="card agency-card" style={{ ['--pc' as string]: p.color }}>
      <header className="agency-head">
        <ProjectDot color={p.color} name={p.name} logo={projectLogo(p)} large />
        <div className="grow">
          <h2>{p.name}</h2>
          <div className="muted small clamp1">{p.niche || 'Sin describir'}</div>
        </div>
        <button className="btn sm" onClick={() => go(p.id, 'home')}><FolderOpen size={14} /> Abrir</button>
      </header>

      <div className="agency-week">
        <div className="row between small">
          <span>Objetivo semanal</span>
          <b>{s.week.goal ? `${s.week.planned} de ${s.week.goal}` : 'sin objetivo'}</b>
        </div>
        {s.week.goal > 0 && <div className="progress"><i style={{ width: pct + '%' }} /></div>}
      </div>

      <dl className="agency-stats">
        <div><dt>Próxima</dt><dd>{next ? <button className="link-btn" onClick={() => openPost(next.id)} title={title(next)}>{when(next.scheduledAt!)}</button> : '—'}</dd></div>
        <div><dt>Borradores</dt><dd>{s.drafts}</dd></div>
        <div><dt>Publicadas 30 d</dt><dd>{s.published30}</dd></div>
        <div><dt>Visualizaciones</dt><dd>{fmtNum(s.views30)}</dd></div>
        <div><dt>Interacción</dt><dd>{fmtPct(s.er30)}</dd></div>
      </dl>

      {s.alerts.length > 0 ? (
        <div className="agency-alerts">
          {s.alerts.map((a) => {
            const Icon = ICON[a.level];
            return <button key={a.text} className={'agency-alert ' + a.level} onClick={() => act(a.text)}><Icon size={13} /> {a.text}</button>;
          })}
        </div>
      ) : <p className="agency-ok small"><Sparkles size={13} /> Todo en orden</p>}

      <footer className="row gap-xs wrap">
        <button className="btn sm ghost" onClick={() => go(p.id, 'calendar')}><CalendarDays size={14} /> Calendario</button>
        <button className="btn sm ghost" onClick={() => go(p.id, 'results')}><BarChart3 size={14} /> Resultados</button>
      </footer>
    </section>
  );
}
