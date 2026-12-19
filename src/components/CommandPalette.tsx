import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CornerDownLeft, FileText, Lightbulb, ListChecks, Plus, Search } from 'lucide-react';
import { useApp, type View } from '../lib/state';
import { matchScore, projectIdOf } from '../lib/agency';
import { STATUS_LABEL } from '../lib/planning';
import { ProjectDot, projectLogo } from './ProjectSwitcher';
import { PlatformIcon } from './PlatformIcon';
import { loc } from '../i18n';

export interface NavEntry { id: View; label: string; icon: typeof Search }

interface Item {
  key: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  score: number;
  run(): void;
}

const POST_STATUS: Record<string, string> = { draft: 'Borrador', scheduled: 'Programada', published: 'Publicada', failed: 'Con error' };
const date = (t?: number | null) => (t ? new Date(t).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) : '');

/** Buscador rápido (Ctrl+K): proyectos, pantallas, publicaciones e ideas de todos los proyectos. */
export function CommandPalette({ nav, onClose }: { nav: NavEntry[]; onClose(): void }) {
  const { projects, project, posts, allIdeas, setActiveProject, setView, openPost, openIdea, startNewPost, openQueue } = useApp();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const multi = projects.length > 1;

  const items = useMemo(() => {
    const out: Item[] = [];
    const pName = (id: string) => projects.find((p) => p.id === id);
    const add = (it: Omit<Item, 'score'>, text: string, boost = 0) => {
      const s = matchScore(text, q);
      if (s) out.push({ ...it, score: s + boost });
    };
    const close = (fn: () => void) => () => { fn(); onClose(); };

    if (multi) for (const p of projects) {
      add({ key: 'p' + p.id, group: 'Proyectos', label: p.name, hint: p.id === project.id ? 'Proyecto actual' : 'Cambiar a este proyecto', icon: <ProjectDot color={p.color} name={p.name} logo={projectLogo(p)} small />, run: close(() => setActiveProject(p.id)) }, `${p.name} ${p.niche ?? ''}`, 4);
    }
    add({ key: 'queue', group: 'Acciones', label: 'Cola de subida', hint: 'todo lo que toca publicar, red a red', icon: <ListChecks size={16} />, run: close(() => openQueue({ range: 'hoy' })) }, 'cola de subida subir publicar pendientes lote hoy', 1);
    add({ key: 'new', group: 'Acciones', label: 'Nueva publicación', hint: multi ? `en ${project.name}` : undefined, icon: <Plus size={16} />, run: close(() => startNewPost()) }, 'nueva publicacion crear post', 2);
    if (multi && q) for (const p of projects) if (p.id !== project.id) {
      add({ key: 'new' + p.id, group: 'Acciones', label: `Nueva publicación en ${p.name}`, icon: <Plus size={16} />, run: close(() => { setActiveProject(p.id); startNewPost(null, { projectId: p.id }); }) }, `nueva publicacion ${p.name}`, 1);
    }
    for (const n of nav) add({ key: 'v' + n.id, group: 'Ir a', label: n.label, icon: <n.icon size={16} />, run: close(() => setView(n.id)) }, n.label, 3);

    if (q.trim().length >= 2) {
      for (const p of posts) {
        const pr = pName(projectIdOf(p));
        if (!pr) continue;
        const label = (p.title || p.text || 'Sin texto').replace(/\s+/g, ' ').slice(0, 90);
        add({
          key: 'post' + p.id, group: 'Publicaciones', label,
          hint: [multi && pr.name, POST_STATUS[p.status], date(p.scheduledAt ?? p.updatedAt)].filter(Boolean).join(' · '),
          icon: <span className="cmd-ico"><FileText size={16} />{p.platforms[0] && <PlatformIcon id={p.platforms[0]} size={10} />}</span>,
          run: close(() => openPost(p.id)),
        }, `${p.title} ${p.text} ${p.tags.join(' ')}`);
      }
      for (const i of allIdeas) {
        const pr = pName(i.projectId);
        if (!pr) continue;
        add({
          key: 'idea' + i.id, group: 'Ideas', label: i.title || 'Idea sin título',
          hint: [multi && pr.name, STATUS_LABEL[i.status ?? 'idea']].filter(Boolean).join(' · '),
          icon: <Lightbulb size={16} />,
          run: close(() => openIdea(i.id)),
        }, `${i.title} ${i.hook ?? ''} ${i.notes}`);
      }
    }

    // Por grupos (en este orden) y, dentro de cada uno, por relevancia; sin búsqueda, menos resultados.
    const ORDER = ['Proyectos', 'Acciones', 'Ir a', 'Publicaciones', 'Ideas'];
    const LIMIT: Record<string, number> = { Proyectos: 8, Acciones: q ? 4 : 1, 'Ir a': q ? 4 : 12, Publicaciones: 8, Ideas: 6 };
    return ORDER.flatMap((g) => out.filter((x) => x.group === g).sort((a, b) => b.score - a.score).slice(0, LIMIT[g]));
  }, [q, projects, project, posts, allIdeas, nav, multi, onClose, setActiveProject, setView, openPost, openIdea, startNewPost]);

  useEffect(() => setSel(0), [q]);
  useEffect(() => { listRef.current?.querySelector('.cmd-item.on')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); items[sel]?.run(); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let lastGroup = '';
  return (
    <div className="modal-back cmd-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmd" role="dialog" aria-label="Buscar">
        <div className="cmd-input">
          <Search size={18} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder={multi ? 'Busca un proyecto, una publicación, una idea o una pantalla…' : 'Busca una publicación, una idea o una pantalla…'} />
          <kbd>Esc</kbd>
        </div>
        <div className="cmd-list" ref={listRef}>
          {items.length === 0 && <p className="muted small cmd-empty">Nada coincide con «{q}».</p>}
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? (lastGroup = it.group) : null;
            return (
              <div key={it.key}>
                {head && <div className="cmd-group">{head}</div>}
                <button className={'cmd-item' + (i === sel ? ' on' : '')} onMouseMove={() => setSel(i)} onClick={it.run}>
                  {it.icon}
                  <span className="grow cmd-label">{it.label}</span>
                  {it.hint && <span className="muted small cmd-hint">{it.hint}</span>}
                  {i === sel ? <CornerDownLeft size={14} className="muted" /> : <ArrowRight size={14} className="cmd-arrow" />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmd-foot muted small"><kbd>↑</kbd><kbd>↓</kbd> moverte · <kbd>Intro</kbd> abrir · busca sin tildes ni mayúsculas</div>
      </div>
    </div>
  );
}
