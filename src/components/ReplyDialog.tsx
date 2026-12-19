import { useEffect, useMemo, useState } from 'react';
import { Check, Inbox, Loader2, MessageSquareWarning, Sparkles, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { askClaude } from '../lib/claude';
import { extractJson } from '../lib/json';
import { cleanDecisions, postTitle, quickParse, replyPrompt, withApproval, type Decision } from '../lib/approval';
import { timeAgo } from '../lib/feed';
import { ApprovalBadge } from './ReviewCard';

type Choice = { status: 'aprobada' | 'cambios' | null; note: string };

/** Publicaciones → Apuntar respuesta: lo que contesta el cliente a una propuesta. */
export function ReplyDialog({ onClose }: { onClose(): void }) {
  const { project, posts, saveProject, updatePost, notify } = useApp();
  const proposals = project.proposals ?? [];
  const [pid, setPid] = useState(() => (proposals.find((p) => !p.answeredAt) ?? proposals[0])?.id ?? '');
  const proposal = proposals.find((p) => p.id === pid);
  const items = useMemo(
    () => (proposal?.items ?? []).map((x) => ({ code: x.code, post: posts.find((p) => p.id === x.postId) })).filter((x): x is { code: string; post: NonNullable<typeof x.post> } => !!x.post),
    [proposal, posts],
  );
  const codes = items.map((x) => x.code);
  const [reply, setReply] = useState('');
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setChoices({}); setReply(proposal?.reply ?? ''); }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = (list: Decision[]) => setChoices((c) => {
    const next = { ...c };
    for (const d of list) next[d.code] = { status: d.status, note: d.note ?? '' };
    return next;
  });
  // Lectura rápida mientras pegas o escribes la respuesta.
  useEffect(() => { if (reply.trim()) apply(quickParse(reply, codes)); }, [reply]); // eslint-disable-line react-hooks/exhaustive-deps

  const withClaude = async () => {
    setReading(true);
    setError('');
    try {
      const txt = await askClaude(replyPrompt(items, reply), { model: 'sonnet', web: false, noContext: true }).promise;
      const list = cleanDecisions(extractJson(txt), codes);
      if (!list.length) setError('Claude no ha encontrado decisiones claras en la respuesta. Márcalas a mano.');
      apply(list);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  };

  const set = (code: string, patch: Partial<Choice>) => setChoices((c) => ({ ...c, [code]: { ...(c[code] ?? { status: null, note: '' }), ...patch } }));
  const decided = items.filter((x) => choices[x.code]?.status);

  const save = () => {
    for (const { code, post } of decided) {
      const ch = choices[code];
      updatePost(post.id, (p) => ({ approval: withApproval(p, ch.status!, ch.note) }));
    }
    saveProject((p) => ({ ...p, proposals: (p.proposals ?? []).map((x) => (x.id === pid ? { ...x, reply: reply.trim() || x.reply, answeredAt: Date.now() } : x)) }));
    const ok = decided.filter((x) => choices[x.code].status === 'aprobada').length;
    const ch = decided.length - ok;
    notify(`Apuntado: ${ok} aprobada${ok === 1 ? '' : 's'}${ch ? ` y ${ch} con cambios` : ''}`);
    onClose();
  };

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal proposal-modal">
        <div className="modal-head">
          <h2 className="card-title"><Inbox size={16} /> Apuntar la respuesta del cliente</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        {!proposals.length ? (
          <p className="muted">Aún no has enviado ninguna propuesta. Usa «Enviar al cliente» primero.</p>
        ) : (
          <>
            <div className="field">
              <label>Propuesta</label>
              <select value={pid} onChange={(e) => setPid(e.target.value)}>
                {proposals.map((p) => <option key={p.id} value={p.id}>{p.title} · {p.items.length} publicaciones · enviada {timeAgo(p.at)}{p.answeredAt ? ' · ya respondida' : ''}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Pega aquí lo que ha contestado <span className="muted small">· se lee solo; si es un mensaje largo o lioso, pulsa «Leer con Claude»</span></label>
              <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Por ejemplo: ${codes[0] ?? 'A1'} OK, ${codes[1] ?? 'A2'} cambiar la foto por una más luminosa`} />
              <div className="row gap-xs">
                <button className="btn sm" disabled={!reply.trim() || reading} onClick={withClaude}>{reading ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Leer con Claude</button>
                {error && <span className="error-text small">{error}</span>}
              </div>
            </div>
            <div className="proposal-list">
              {items.map(({ code, post }) => {
                const ch = choices[code];
                return (
                  <div key={code} className="reply-row">
                    <div className="row gap-xs">
                      <b className="reply-code">{code}</b>
                      <span className="grow clamp1">{postTitle(post)}</span>
                      <ApprovalBadge post={post} short />
                      <button className={'btn sm' + (ch?.status === 'aprobada' ? ' ok on' : '')} onClick={() => set(code, { status: ch?.status === 'aprobada' ? null : 'aprobada' })}><Check size={14} /> Aprobada</button>
                      <button className={'btn sm' + (ch?.status === 'cambios' ? ' warn on' : '')} onClick={() => set(code, { status: ch?.status === 'cambios' ? null : 'cambios' })}><MessageSquareWarning size={14} /> Cambios</button>
                    </div>
                    {ch?.status && (
                      <input value={ch.note} onChange={(e) => set(code, { note: e.target.value })} placeholder={ch.status === 'cambios' ? '¿Qué hay que cambiar?' : 'Comentario (opcional)'} />
                    )}
                  </div>
                );
              })}
              {items.length === 0 && <p className="muted small">Las publicaciones de esta propuesta ya no existen.</p>}
            </div>
          </>
        )}
        <div className="modal-foot">
          <span className="muted small">{decided.length} de {items.length} con respuesta</span>
          <button className="btn primary" disabled={!decided.length} onClick={save}><Check size={15} /> Guardar</button>
        </div>
      </div>
    </div>
  );
}
