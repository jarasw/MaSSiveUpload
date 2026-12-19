import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Plus, Upload } from 'lucide-react';
import { useApp } from '../lib/state';
import type { Project } from '../lib/types';

/** Logo del proyecto (su foto de perfil). La portada es otra cosa: la cabecera ancha. */
export const projectLogo = (p?: Pick<Project, 'profile'> | null) => p?.profile?.avatar?.url || undefined;

export function ProjectDot({ color, name, logo, small, large }: { color: string; name: string; logo?: string; small?: boolean; large?: boolean }) {
  return (
    <i className={'proj-dot' + (small ? ' sm2' : '') + (large ? ' lg' : '')} style={{ background: color }}>
      {logo ? <img src={logo} alt="" /> : name.slice(0, 1).toUpperCase()}
    </i>
  );
}

/** Selector de proyecto/marca en la barra lateral. */
export function ProjectSwitcher() {
  const { projects, project, setActiveProject, createProject, setView, importProject } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const onImport = async (f?: File) => {
    if (!f) return;
    try {
      const name = importProject(JSON.parse(await f.text()));
      setOpen(false);
      setView('brand');
      window.setTimeout(() => alert(`Proyecto «${name}» importado.`), 50);
    } catch (e) {
      alert('No se pudo importar: ' + (e as Error).message);
    }
  };
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [name, setName] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="proj-switch" ref={ref}>
      <button className="proj-btn" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ top: r.bottom + 6, left: r.left }); setOpen((o) => !o); }} title={`Proyecto: ${project.name}`}>
        <ProjectDot color={project.color} name={project.name} logo={projectLogo(project)} />
        <span className="proj-name">{project.name}</span>
        <ChevronsUpDown size={14} className="proj-chev" />
      </button>
      {open && (
        <div className="proj-menu" style={pos}>
          <div className="proj-menu-title">Proyectos</div>
          {projects.map((p) => (
            <button key={p.id} className="proj-item" onClick={() => { setActiveProject(p.id); setOpen(false); }}>
              <ProjectDot color={p.color} name={p.name} logo={projectLogo(p)} small /> <span className="grow">{p.name}</span>
              {p.id === project.id && <Check size={14} />}
            </button>
          ))}
          <button className="proj-item" onClick={() => fileRef.current?.click()}><Upload size={14} /> <span className="grow">Importar proyecto…</span></button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = ''; }} />
          <form className="proj-new" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { createProject(name.trim()); setName(''); setOpen(false); setView('brand'); } }}>
            <Plus size={14} />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuevo proyecto…" />
          </form>
        </div>
      )}
    </div>
  );
}
