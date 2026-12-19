import { useEffect, useRef, useState } from 'react';
import { FolderInput } from 'lucide-react';
import { useApp } from '../lib/state';
import { ProjectDot, projectLogo } from './ProjectSwitcher';

/** Botón "Mover a otro proyecto" con la lista de proyectos. No aparece si solo hay uno. */
export function MoveToProject({ from, onMove, label, what = 'publicación' }: { from: string; onMove(projectId: string): void; label?: boolean; what?: string }) {
  const { projects } = useApp();
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setPos(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null); };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', esc); };
  }, [pos]);

  const others = projects.filter((p) => p.id !== from);
  if (!others.length) return null;

  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (pos) return setPos(null);
    const r = e.currentTarget.getBoundingClientRect();
    const h = Math.min(320, 44 + others.length * 36);
    const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - 6 - h) : r.bottom + 6;
    setPos({ top, left: Math.max(8, Math.min(r.left, window.innerWidth - 248)) });
  };

  return (
    <div ref={ref} className="move-proj" onClick={(e) => e.stopPropagation()}>
      <button className={label ? 'btn ghost' : 'icon-btn'} onClick={open} title={`Mover esta ${what} a otro proyecto`}>
        <FolderInput size={label ? 16 : 15} />{label && ' Mover'}
      </button>
      {pos && (
        <div className="proj-menu" style={{ ...pos, maxHeight: 320, overflow: 'auto' }}>
          <div className="proj-menu-title">Mover a…</div>
          {others.map((p) => (
            <button key={p.id} className="proj-item" onClick={() => { setPos(null); onMove(p.id); }}>
              <ProjectDot color={p.color} name={p.name} logo={projectLogo(p)} small /> <span className="grow">{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
