import { FileText, FolderHeart, Lightbulb, RotateCcw, Trash2 } from 'lucide-react';
import { TRASH_DAYS, useApp } from '../lib/state';
import { timeAgo } from '../lib/feed';
import type { TrashEntry } from '../lib/types';

const ICON = { post: FileText, idea: Lightbulb, project: FolderHeart };
const KIND = { post: 'Publicación', idea: 'Idea', project: 'Proyecto' };

function detail(e: TrashEntry) {
  if (e.kind === 'project') return `con ${e.posts?.length ?? 0} publicaciones y ${e.ideas?.length ?? 0} ideas, y sus sesiones de redes`;
  return '';
}

/** Papelera: lo borrado se puede recuperar durante 30 días. */
export function TrashPanel({ onlyProject }: { onlyProject?: boolean }) {
  const { trash, restoreTrash, purgeTrash, projects, project } = useApp();
  const list = onlyProject ? trash.filter((e) => e.kind === 'project' || e.projectId === project.id) : trash;
  const nameOf = (id?: string) => projects.find((p) => p.id === id)?.name;
  const daysLeft = (e: TrashEntry) => Math.max(0, Math.ceil((e.at + TRASH_DAYS * 864e5 - Date.now()) / 864e5));

  const purge = (e: TrashEntry) => {
    if (confirm(`¿Eliminar «${e.label}» definitivamente?\n\nYa no se podrá recuperar desde la papelera${e.kind === 'project' ? ' y se cerrarán sus sesiones de redes' : ''}. (Antes se hace una copia de seguridad.)`)) purgeTrash(e.id);
  };
  const empty = () => {
    if (confirm(`¿Vaciar la papelera?\n\nSe eliminarán definitivamente ${trash.length} elemento${trash.length === 1 ? '' : 's'}. Antes se hace una copia de seguridad, por si acaso.`)) purgeTrash('all');
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="card-title"><Trash2 size={16} /> Papelera {list.length > 0 && <span className="muted small">· {list.length}</span>}</h2>
        {!onlyProject && trash.length > 0 && <button className="btn sm danger" onClick={empty}>Vaciar papelera</button>}
      </div>
      <p className="muted small">Lo que borras se queda aquí {TRASH_DAYS} días por si te arrepientes. Después se elimina solo.</p>
      {list.length === 0 ? <p className="muted small">La papelera está vacía.</p> : (
        <div className="trash-list">
          {list.map((e) => {
            const Icon = ICON[e.kind];
            const from = e.kind !== 'project' ? nameOf(e.projectId) : undefined;
            return (
              <div key={e.id} className="trash-row">
                <Icon size={16} className="muted" />
                <div className="grow">
                  <b className="small ellipsis">{e.label}</b>
                  <div className="muted small">
                    {KIND[e.kind]}{from && ` de ${from}`}{e.kind !== 'project' && e.projectId && !from && ' (su proyecto ya no existe: vuelve al proyecto activo)'}
                    {detail(e) && ` ${detail(e)}`} · borrado {timeAgo(e.at)} · se elimina en {daysLeft(e)} día{daysLeft(e) === 1 ? '' : 's'}
                  </div>
                </div>
                <button className="btn sm" onClick={() => restoreTrash(e.id)}><RotateCcw size={14} /> Recuperar</button>
                <button className="icon-btn danger" title="Eliminar definitivamente" onClick={() => purge(e)}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
