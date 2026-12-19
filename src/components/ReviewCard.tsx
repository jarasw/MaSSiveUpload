import { useState } from 'react';
import { Check, CheckCircle2, Clock, MessageSquareWarning, NotebookPen, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { APPROVAL_LABEL, approvalState, checklistState, requiresApproval, withApproval, type ApprovalState } from '../lib/approval';
import { uid } from '../lib/media';
import { timeAgo } from '../lib/feed';
import type { ApprovalStatus, Post } from '../lib/types';

export const APPROVAL_ICON: Record<ApprovalState, typeof Clock> = {
  'sin-enviar': Send, enviada: Clock, aprobada: CheckCircle2, cambiada: MessageSquareWarning, cambios: MessageSquareWarning,
};

/** Etiqueta pequeña con el estado de aprobación. */
export function ApprovalBadge({ post, short }: { post: Post; short?: boolean }) {
  const s = approvalState(post);
  const Icon = APPROVAL_ICON[s];
  const label = short ? { 'sin-enviar': 'Sin enviar', enviada: 'Esperando', aprobada: 'Aprobada', cambiada: 'Cambiada', cambios: 'Cambios' }[s] : APPROVAL_LABEL[s];
  return <span className={'appr-badge ' + s} title={post.approval?.note ? `${APPROVAL_LABEL[s]}: ${post.approval.note}` : APPROVAL_LABEL[s]}><Icon size={12} /> {label}</span>;
}

/** Editor → Revisión: aprobación del cliente, lista de revisión y notas internas. */
export function ReviewCard() {
  const { current, setCurrent, project, setView, posts, updatePost } = useApp();
  // En una publicación ya guardada, la aprobación se apunta al momento (la ven Publicaciones, Agencia y la publicación automática).
  const saved = posts.some((p) => p.id === current.id);
  const change = (fn: (p: Post) => Partial<Post>) => (saved ? updatePost(current.id, fn) : setCurrent((c) => ({ ...c, ...fn(c) })));
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState('');
  const [asking, setAsking] = useState<ApprovalStatus | null>(null);
  const client = requiresApproval(project) || !!current.approval;
  const list = project.client?.checklist ?? [];
  const cs = checklistState(current, project);
  const state = approvalState(current);
  const notes = current.notes ?? [];
  const patch = (p: Partial<Post>) => change(() => p);

  const decide = (status: ApprovalStatus, text?: string) => {
    change((c) => ({ approval: withApproval(c, status, text) }));
    setAsking(null);
    setFeedback('');
  };
  const addNote = () => {
    const t = note.trim();
    if (!t) return;
    patch({ notes: [...notes, { id: uid(), at: Date.now(), text: t }] });
    setNote('');
  };

  if (!client && !list.length && !notes.length) {
    return (
      <section className="card review-card compact">
        <div className="card-head">
          <h2 className="card-title"><NotebookPen size={16} /> Notas internas</h2>
          <button className="link-btn" onClick={() => setView('client')} title="Proyecto → Cliente">Aprobación del cliente y lista de revisión</button>
        </div>
        <form className="row gap-xs" onSubmit={(e) => { e.preventDefault(); addNote(); }}>
          <input className="grow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Una nota para ti o tu equipo (no se publica)…" />
          <button className="btn sm" disabled={!note.trim()}>Añadir</button>
        </form>
      </section>
    );
  }

  return (
    <section className="card review-card">
      <div className="card-head">
        <h2 className="card-title"><NotebookPen size={16} /> Revisión</h2>
        {client && <ApprovalBadge post={current} />}
      </div>

      {client && (
        <div className="review-block">
          <div className="muted small">
            {state === 'sin-enviar' && <>Aún no se ha enviado a {project.client?.name || 'el cliente'}. Envíala desde Publicaciones → Enviar al cliente, o márcala aquí.</>}
            {state === 'enviada' && <>Enviada {timeAgo(current.approval!.at)}. Esperando respuesta.</>}
            {state === 'aprobada' && <>Aprobada {timeAgo(current.approval!.at)}.{current.approval?.note && <> Comentario: «{current.approval.note}»</>}</>}
            {state === 'cambiada' && <>Se aprobó {timeAgo(current.approval!.at)}, pero has cambiado el contenido después: vuelve a pedir aprobación o márcala como aprobada si el cliente ya lo ha visto.</>}
            {state === 'cambios' && <>Cambios pedidos {timeAgo(current.approval!.at)}:</>}
          </div>
          {state === 'cambios' && current.approval?.note && <blockquote className="client-note">{current.approval.note}</blockquote>}
          <div className="row gap-xs wrap">
            {state !== 'aprobada' && <button className="btn sm ok" onClick={() => decide('aprobada')}><Check size={14} /> Aprobada</button>}
            {state !== 'cambios' && <button className="btn sm" onClick={() => setAsking('cambios')}><MessageSquareWarning size={14} /> Pide cambios</button>}
            {state !== 'enviada' && <button className="btn sm ghost" onClick={() => decide('enviada')}><Clock size={14} /> {state === 'cambios' || state === 'cambiada' ? 'Enviada otra vez' : 'Enviada al cliente'}</button>}
            {current.approval && <button className="btn sm ghost" title="Quitar el estado de aprobación" onClick={() => patch({ approval: undefined })}><RotateCcw size={14} /></button>}
          </div>
          {asking && (
            <form className="row gap-xs" onSubmit={(e) => { e.preventDefault(); decide('cambios', feedback); }}>
              <input className="grow" autoFocus value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="¿Qué ha pedido cambiar? (por ejemplo: otra foto más luminosa)" />
              <button className="btn sm">Guardar</button>
            </form>
          )}
        </div>
      )}

      {list.length > 0 && (
        <div className="review-block">
          <div className="row between small"><b>Lista de revisión</b><span className={cs.done === cs.total ? 'ok-text' : 'muted'}>{cs.done}/{cs.total}</span></div>
          <div className="review-checks">
            {list.map((t) => (
              <label key={t} className="check">
                <input type="checkbox" checked={!!current.checks?.[t]} onChange={(e) => patch({ checks: { ...current.checks, [t]: e.target.checked } })} /> {t}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="review-block">
        <b className="small">Notas internas <span className="muted">· solo para ti y tu equipo, no salen en la propuesta</span></b>
        {notes.map((n) => (
          <div key={n.id} className={'int-note' + (n.done ? ' done' : '')}>
            <input type="checkbox" checked={!!n.done} title="Hecho" onChange={(e) => patch({ notes: notes.map((x) => (x.id === n.id ? { ...x, done: e.target.checked } : x)) })} />
            <span className="grow">{n.text}<span className="muted small"> · {timeAgo(n.at)}</span></span>
            <button className="icon-btn" title="Borrar nota" onClick={() => patch({ notes: notes.filter((x) => x.id !== n.id) })}><Trash2 size={13} /></button>
          </div>
        ))}
        <form className="row gap-xs" onSubmit={(e) => { e.preventDefault(); addNote(); }}>
          <input className="grow" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Añadir una nota…" />
          <button className="btn sm" disabled={!note.trim()}>Añadir</button>
        </form>
      </div>
    </section>
  );
}
