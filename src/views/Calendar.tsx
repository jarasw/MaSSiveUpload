import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, Plus, Repeat } from 'lucide-react';
import { ProjectDot, projectLogo } from '../components/ProjectSwitcher';
import { projectIdOf } from '../lib/agency';
import { AutolistsDialog } from '../components/AutolistsDialog';
import { useApp } from '../lib/state';
import { QueueButton } from '../components/QueueDialog';
import { PlatformIcon } from '../components/PlatformIcon';
import type { Post } from '../lib/types';
import { keyDatesForYear } from '../data/dates';
import { weeklyProgress } from '../lib/planning';
import { loc } from '../i18n';

const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function CalendarView() {
  const { projectPosts, posts: allPosts, projects, project, openPost, startNewPost, updatePost } = useApp();
  // "Todos": el calendario de la agencia, con las publicaciones de todos los proyectos a la vez.
  const [all, setAll] = useState(() => localStorage.getItem('msu-ui:calAll') === '1');
  const [hidden, setHidden] = useState<string[]>([]);
  const [autoOpen, setAutoOpen] = useState(false);
  const global = all && projects.length > 1;
  const projectOf = (p: Post) => projects.find((x) => x.id === projectIdOf(p));
  const posts = useMemo(
    () => (global ? allPosts.filter((p) => projects.some((x) => x.id === projectIdOf(p)) && !hidden.includes(projectIdOf(p))) : projectPosts),
    [global, allPosts, projectPosts, projects, hidden],
  );
  const toggleAll = (v: boolean) => { setAll(v); localStorage.setItem('msu-ui:calAll', v ? '1' : '0'); };
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [dragId, setDragId] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, Post[]>();
    for (const p of posts) {
      if (!p.scheduledAt) continue;
      const k = dayKey(new Date(p.scheduledAt));
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(p);
    }
    for (const l of map.values()) l.sort((a, b) => a.scheduledAt! - b.scheduledAt!);
    return map;
  }, [posts]);

  const days = useMemo(() => {
    const start = new Date(cursor);
    if (mode === 'month') {
      const dow = (start.getDay() + 6) % 7;
      start.setDate(1 - dow);
      return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
    }
    const dow = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [cursor, mode]);

  const shift = (n: number) => {
    const d = new Date(cursor);
    if (mode === 'month') d.setMonth(d.getMonth() + n);
    else d.setDate(d.getDate() + 7 * n);
    setCursor(d);
  };

  const today = dayKey(new Date());
  // En la vista de todos, cada publicación lleva el color de su proyecto; en la de uno, el de su pilar.
  const pillarColor = (p: Post) => (global ? projectOf(p)?.color : project.pillars.find((x) => x.id === p.pillarId)?.color);
  const goals = global ? [] : weeklyProgress(project, posts, mode === 'week' ? days[0] : new Date());
  const keyDates = useMemo(() => {
    const m = new Map<string, string>();
    for (const y of [days[0].getFullYear(), days[days.length - 1].getFullYear()]) for (const k of keyDatesForYear(y)) m.set(dayKey(k.date), k.name);
    return m;
  }, [days]);
  const upcoming = posts.filter((p) => p.scheduledAt && p.scheduledAt >= Date.now() - 864e5 && p.status !== 'published').sort((a, b) => a.scheduledAt! - b.scheduledAt!).slice(0, 12);

  const drop = (d: Date) => {
    if (!dragId) return;
    const p = posts.find((x) => x.id === dragId);
    if (!p?.scheduledAt) return;
    const old = new Date(p.scheduledAt);
    const n = new Date(d);
    n.setHours(old.getHours(), old.getMinutes(), 0, 0);
    updatePost(p.id, { scheduledAt: n.getTime() });
    setDragId(null);
  };

  const title = mode === 'month'
    ? cursor.toLocaleDateString(loc(), { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())
    : `Semana del ${days[0].toLocaleDateString(loc(), { day: 'numeric', month: 'short' })} al ${days[6].toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' })}`;

  return (
    <div className="page calendar-page">
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          <p className="muted small">Arrastra una publicación a otro día para reprogramarla. Haz doble clic en un día para crear una{global ? ` en ${project.name}` : ''}.</p>
          {global && (
            <div className="goal-chips">
              {projects.map((x) => {
                const off = hidden.includes(x.id);
                return (
                  <button key={x.id} className={'proj-chip' + (off ? ' off' : '')} onClick={() => setHidden((h) => (off ? h.filter((i) => i !== x.id) : [...h, x.id]))} title={off ? 'Mostrar' : 'Ocultar'}>
                    <i style={{ background: x.color }} /> {x.name}
                  </button>
                );
              })}
            </div>
          )}
          {goals.length > 0 && (
            <div className="goal-chips" title={mode === 'week' ? 'Objetivo de esta semana' : 'Objetivo de la semana actual'}>
              {goals.map((g) => (
                <span key={g.pid} className={'goal-chip' + (g.planned >= g.goal ? ' ok' : '')}><PlatformIcon id={g.pid} size={12} /> {g.planned}/{g.goal}</span>
              ))}
            </div>
          )}
        </div>
        <div className="row gap wrap">
          <QueueButton projectId={global ? null : project.id} />
          {!global && <button className="btn" onClick={() => setAutoOpen(true)} title="Publicaciones que se reciclan solas en huecos fijos"><Repeat size={15} /> Listas automáticas{(project.autolists ?? []).some((l) => l.active) ? <span className="tab-count">{(project.autolists ?? []).filter((l) => l.active).length}</span> : null}</button>}
          {projects.length > 1 && (
            <div className="seg" title="Ver solo este proyecto o todos a la vez">
              <button className={!global ? 'on' : ''} onClick={() => toggleAll(false)}><ProjectDot color={project.color} name={project.name} logo={projectLogo(project)} small /> {project.name}</button>
              <button className={global ? 'on' : ''} onClick={() => toggleAll(true)}><Layers size={14} /> Todos</button>
            </div>
          )}
          <div className="seg">
            <button className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>Mes</button>
            <button className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Semana</button>
          </div>
          <button className="btn icon" onClick={() => shift(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
          <button className="btn" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); if (mode === 'month') d.setDate(1); setCursor(d); }}>Hoy</button>
          <button className="btn icon" onClick={() => shift(1)} aria-label="Siguiente"><ChevronRight size={18} /></button>
          <button className="btn primary" onClick={() => startNewPost()}><Plus size={16} /> Nueva</button>
        </div>
      </header>
      {autoOpen && <AutolistsDialog onClose={() => setAutoOpen(false)} />}

      <div className="cal-layout">
        <div className={'cal-grid ' + mode}>
          {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}
          {days.map((d) => {
            const k = dayKey(d);
            const list = byDay.get(k) ?? [];
            const out = mode === 'month' && d.getMonth() !== cursor.getMonth();
            return (
              <div
                key={k}
                className={'cal-day' + (out ? ' out' : '') + (k === today ? ' today' : '')}
                onDoubleClick={() => { const n = new Date(d); n.setHours(10, 0, 0, 0); startNewPost(n.getTime()); }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => drop(d)}
              >
                <span className="cal-num">{d.getDate()}</span>
                {keyDates.has(k) && <span className="cal-key" title={keyDates.get(k)}>{keyDates.get(k)}</span>}
                {list.slice(0, mode === 'month' ? 3 : 20).map((p) => (
                  <button
                    key={p.id}
                    className={'cal-post ' + p.status + (pillarColor(p) ? ' has-pillar' : '')}
                    style={pillarColor(p) ? { ['--pl' as string]: pillarColor(p) } : undefined}
                    draggable
                    onDragStart={() => setDragId(p.id)}
                    onClick={() => openPost(p.id)}
                    title={[global && projectOf(p)?.name, p.title || p.text, !global && project.pillars.find((x) => x.id === p.pillarId)?.name].filter(Boolean).join(' · ')}
                  >
                    <span className="cal-time">{new Date(p.scheduledAt!).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="cal-icons">{p.platforms.map((pid) => <PlatformIcon key={pid} id={pid} size={11} />)}</span>
                    {mode === 'week' && <span className="cal-text">{global && <b>{projectOf(p)?.name} · </b>}{p.title || p.text.slice(0, 80) || 'Sin texto'}</span>}
                  </button>
                ))}
                {mode === 'month' && list.length > 3 && <span className="cal-more">+{list.length - 3} más</span>}
              </div>
            );
          })}
        </div>

        <aside className="card agenda">
          <h2 className="card-title">Próximas</h2>
          {upcoming.length === 0 && <p className="muted small">No hay nada programado. Crea una publicación y elige fecha en "Programar".</p>}
          {upcoming.map((p) => {
            const late = p.scheduledAt! < Date.now();
            return (
              <button key={p.id} className="agenda-item" onClick={() => openPost(p.id)}>
                <div className={'agenda-date' + (late ? ' late' : '')}>
                  <strong>{new Date(p.scheduledAt!).getDate()}</strong>
                  <span>{new Date(p.scheduledAt!).toLocaleDateString(loc(), { month: 'short' })}</span>
                </div>
                <div className="grow">
                  <div className="clamp1">{global && <ProjectDot color={projectOf(p)?.color ?? '#888'} name={projectOf(p)?.name ?? '?'} logo={projectLogo(projectOf(p))} small />} {p.title || p.text || 'Sin texto'}</div>
                  <div className="row gap-xs muted small">
                    {new Date(p.scheduledAt!).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}
                    {p.platforms.map((pid) => <PlatformIcon key={pid} id={pid} size={12} />)}
                    {late && <span className="warn">· ¡toca publicar!</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
