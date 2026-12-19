import { useState } from 'react';
import { CalendarPlus, Lightbulb, Loader2, Sparkles, Square, Wand2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { useClaudeTask } from '../lib/claude';
import { extractJson } from '../lib/json';
import { uid } from '../lib/media';
import { kindFromFormat, planPrompt, validPlatforms, type PlanItem } from '../lib/planning';
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { Markdown } from '../components/Markdown';
import { ViewTabs } from '../components/ViewTabs';
import type { Post } from '../lib/types';
import { loc } from '../i18n';

const todayISO = () => new Date(Date.now() + 864e5).toISOString().slice(0, 10);

/** Ideas y Plan con Claude: dos pestañas de un mismo apartado. */
export function IdeaTabs() {
  const { ideas } = useApp();
  return <ViewTabs tabs={[{ id: 'ideas', label: 'Banco de ideas', icon: Lightbulb, count: ideas.length }, { id: 'planner', label: 'Plan con Claude', icon: Wand2 }]} />;
}

export function PlannerView() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Ideas y plan</h1>
          <p className="muted small">Genera tu calendario editorial con Claude. Lo que no quieras fechar aún, guárdalo en Ideas.</p>
        </div>
      </header>
      <IdeaTabs />
      <div className="planner single">
        <PlanGenerator />
      </div>
    </div>
  );
}

function PlanGenerator() {
  const { project, addPosts, addIdeas, setView, settings } = useApp();
  const task = useClaudeTask();
  const [start, setStart] = useState(todayISO);
  const [days, setDays] = useState(7);
  const [nets, setNets] = useState<PlatformId[]>(() => PLATFORM_ORDER.filter((p) => (project.frequency[p] ?? 0) > 0));
  const [focus, setFocus] = useState('');
  const [web, setWeb] = useState(settings.claudeWeb);
  const [items, setItems] = useState<(PlanItem & { _id: string; on: boolean })[]>([]);
  const [msg, setMsg] = useState('');

  const generate = async () => {
    setItems([]);
    setMsg('');
    const txt = await task.run(planPrompt({ start, days, platforms: nets, focus, project, web }), { model: settings.claudeModel === 'haiku' ? 'sonnet' : settings.claudeModel, web }).catch(() => '');
    const list = extractJson<PlanItem[]>(txt);
    if (Array.isArray(list)) setItems(list.filter((x) => x?.date && x?.title).map((x) => ({ ...x, _id: uid(), on: true })));
    else if (txt) setMsg('Claude no devolvió un plan con el formato esperado. Prueba de nuevo.');
  };

  const pillarId = (name?: string) => project.pillars.find((p) => p.name.toLowerCase() === (name ?? '').toLowerCase())?.id;
  const chosen = items.filter((i) => i.on);

  const toCalendar = () => {
    const now = Date.now();
    const posts: Post[] = chosen.map((i) => {
      const [h, m] = (i.time || '12:00').split(':').map(Number);
      const d = new Date(i.date + 'T00:00:00');
      d.setHours(h || 12, m || 0, 0, 0);
      const platforms = validPlatforms(i.platforms);
      return {
        id: uid(), createdAt: now, updatedAt: now, status: 'draft', scheduledAt: +d,
        title: i.title, text: i.caption || i.hook || '', description: '', tags: [], media: [], thumbnail: null,
        platforms: platforms.length ? platforms : nets, overrides: {}, publishedOn: {},
        projectId: project.id, pillarId: pillarId(i.pillar), plan: { format: i.format, hook: i.hook, notes: i.notes },
      };
    });
    addPosts(posts);
    setItems((l) => l.filter((i) => !i.on));
    setMsg(`${posts.length} publicaciones añadidas al calendario como borradores. Añádeles los archivos cuando los tengas.`);
  };

  const toIdeas = () => {
    addIdeas(chosen.map((i) => ({
      id: uid(), projectId: project.id, title: i.title, notes: i.notes ?? '', hook: i.hook, caption: i.caption, date: i.date,
      kind: kindFromFormat(i.format), status: 'propuesta' as const, source: 'Plan de Claude',
      pillarId: pillarId(i.pillar), platforms: validPlatforms(i.platforms), format: i.format, createdAt: Date.now(),
    })));
    setItems((l) => l.filter((i) => !i.on));
    setMsg(`${chosen.length} ideas guardadas en el banco.`);
  };

  return (
    <section className="card">
      <h2 className="card-title"><Wand2 size={16} /> Plan editorial con Claude</h2>
      {!project.niche && <p className="hint warn">Consejo: rellena el nicho y el público en «Proyecto» para que el plan sea mucho más preciso.</p>}
      <div className="row gap wrap">
        <div className="field"><label>Desde</label><input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
        <div className="field">
          <label>Duración</label>
          <div className="seg">{[7, 14, 30].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d === 7 ? '1 semana' : d === 14 ? '2 semanas' : '1 mes'}</button>)}</div>
        </div>
      </div>
      <div className="field">
        <label>Redes</label>
        <div className="chips">
          {PLATFORM_ORDER.map((p) => (
            <button key={p} className={'chip' + (nets.includes(p) ? ' on' : '')} style={{ ['--pc' as string]: PLATFORMS[p].color }}
              onClick={() => setNets((n) => (n.includes(p) ? n.filter((x) => x !== p) : [...n, p]))}>
              <PlatformIcon id={p} size={16} /> {PLATFORMS[p].name} <span className="muted small">{project.frequency[p] ?? 0}/sem</span>
            </button>
          ))}
        </div>
      </div>
      <div className="field"><label>Enfoque (opcional)</label><input value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Ej.: lanzamiento de mi curso, campaña de Navidad, crecer en TikTok…" /></div>
      <div className="row gap wrap">
        {task.status === 'running' ? (
          <button className="btn" onClick={task.cancel}><Square size={14} /> Detener</button>
        ) : (
          <button className="btn primary" onClick={generate} disabled={!nets.length}><Sparkles size={15} /> Generar plan</button>
        )}
        <label className="switch small"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /><span />Usar tendencias de la web</label>
      </div>
      {task.status === 'running' && (
        <p className="activity"><Loader2 size={14} className="spin" /> {task.activity || 'Planificando…'} (puede tardar 1–2 min)</p>
      )}
      {task.error && <p className="hint error">{task.error}</p>}
      {msg && <p className="hint ok">{msg} {msg.includes('calendario') ? <button className="link-btn inline" onClick={() => setView('calendar')}>Ver calendario</button> : <button className="link-btn inline" onClick={() => setView('ideas')}>Ver ideas</button>}</p>}
      {!items.length && task.status !== 'running' && task.text && !extractJson(task.text) && <Markdown text={task.text} />}

      {items.length > 0 && (
        <>
          <div className="plan-list">
            {items.map((i) => {
              const pl = project.pillars.find((p) => p.name.toLowerCase() === (i.pillar ?? '').toLowerCase());
              return (
                <label key={i._id} className={'plan-item' + (i.on ? '' : ' off')}>
                  <input type="checkbox" checked={i.on} onChange={(e) => setItems((l) => l.map((x) => (x._id === i._id ? { ...x, on: e.target.checked } : x)))} />
                  <div className="plan-date">
                    <strong>{new Date(i.date + 'T00:00:00').toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
                    <span>{i.time}</span>
                  </div>
                  <div className="grow">
                    <div className="row gap-xs wrap">
                      <b>{i.title}</b>
                      {i.format && <span className="kind">{i.format}</span>}
                      {i.pillar && <span className="pill" style={{ ['--c' as string]: pl?.color ?? '#888' }}>{i.pillar}</span>}
                      <span className="row gap-xs">{validPlatforms(i.platforms).map((p) => <PlatformIcon key={p} id={p} size={13} />)}</span>
                    </div>
                    {i.hook && <div className="small">“{i.hook}”</div>}
                    {i.notes && <div className="muted small">{i.notes}</div>}
                  </div>
                </label>
              );
            })}
          </div>
          <div className="row gap wrap">
            <button className="btn primary" disabled={!chosen.length} onClick={toCalendar}><CalendarPlus size={15} /> Añadir {chosen.length} al calendario</button>
            <button className="btn" disabled={!chosen.length} onClick={toIdeas}><Lightbulb size={15} /> Guardar como ideas</button>
          </div>
        </>
      )}
    </section>
  );
}
