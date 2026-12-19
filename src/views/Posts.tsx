import { useMemo, useState } from 'react';
import { Copy, Eye, FileSpreadsheet, Inbox, Search, Send, Trash2 } from 'lucide-react';
import { CsvDialog } from '../components/CsvDialog';
import { QueueButton } from '../components/QueueDialog';
import { ProposalDialog } from '../components/ProposalDialog';
import { ReplyDialog } from '../components/ReplyDialog';
import { ApprovalBadge } from '../components/ReviewCard';
import { approvalState, requiresApproval } from '../lib/approval';
import { TrashPanel } from '../components/TrashPanel';
import { MoveToProject } from '../components/MoveToProject';
import { fmtNum, fmtPct, publishedRows, summarize } from '../lib/metrics';
import { useApp } from '../lib/state';
import { PlatformIcon } from '../components/PlatformIcon';
import { coverOf } from '../previews/common';
import type { PostStatus } from '../lib/types';
import { loc } from '../i18n';

const LABEL: Record<PostStatus, string> = { draft: 'Borrador', scheduled: 'Programada', published: 'Publicada', failed: 'Error' };

export function PostsView() {
  const { projectPosts: posts, openPost, deletePost, duplicatePost, trash, project, movePost } = useApp();
  const [showTrash, setShowTrash] = useState(false);
  const inTrash = trash.filter((e) => e.kind === 'project' || e.projectId === project.id).length;
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<PostStatus | 'all' | 'approval'>('all');
  const [dialog, setDialog] = useState<'send' | 'reply' | 'csv' | null>(null);
  // La aprobación aparece si el proyecto la usa (activada o con propuestas ya enviadas).
  const client = requiresApproval(project) || !!project.proposals?.length;
  const toApprove = posts.filter((p) => p.status !== 'published' && approvalState(p) !== 'aprobada');
  const [confirm, setConfirm] = useState<string | null>(null);

  const list = useMemo(() => {
    const s = q.toLowerCase();
    return posts
      .filter((p) => filter === 'all' || (filter === 'approval' ? p.status !== 'published' && approvalState(p) !== 'aprobada' : p.status === filter))
      .filter((p) => !s || (p.title + ' ' + p.text).toLowerCase().includes(s))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [posts, q, filter]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Publicaciones</h1>
          <p className="muted small">{posts.length} guardadas</p>
        </div>
        <div className="row gap wrap">
          <div className="search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" /></div>
          <div className="seg">
            {(['all', 'draft', 'scheduled', 'published'] as const).map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'Todas' : LABEL[f]}</button>
            ))}
            {client && <button className={filter === 'approval' ? 'on' : ''} onClick={() => setFilter('approval')}>Por aprobar{toApprove.length > 0 && ` (${toApprove.length})`}</button>}
          </div>
          {client && <button className="btn" onClick={() => setDialog('reply')} disabled={!project.proposals?.length} title="Apunta lo que ha contestado el cliente"><Inbox size={15} /> Apuntar respuesta</button>}
          {client && <button className="btn primary" onClick={() => setDialog('send')}><Send size={15} /> Enviar al cliente</button>}
          <QueueButton projectId={project.id} />
          <button className="btn" onClick={() => setDialog('csv')} title="Importar o exportar en CSV (Excel, Google Sheets)"><FileSpreadsheet size={15} /> CSV</button>
          <button className={'btn' + (showTrash ? ' primary' : '')} onClick={() => setShowTrash((v) => !v)}><Trash2 size={15} /> Papelera{inTrash > 0 && ` (${inTrash})`}</button>
        </div>
      </header>
      {showTrash && <TrashPanel onlyProject />}
      {dialog === 'send' && <ProposalDialog onClose={() => setDialog(null)} />}
      {dialog === 'reply' && <ReplyDialog onClose={() => setDialog(null)} />}
      {dialog === 'csv' && <CsvDialog onClose={() => setDialog(null)} />}
      {list.length === 0 ? (
        <div className="empty">Aún no hay publicaciones aquí. Pulsa "Guardar" en el editor para guardarlas.</div>
      ) : (
        <div className="post-grid">
          {list.map((p) => {
            const cover = coverOf(p.media, p.thumbnail);
            return (
              <article key={p.id} className="post-card" onClick={() => openPost(p.id)}>
                <div className="post-cover">
                  {cover ? <img src={cover.url} alt="" loading="lazy" decoding="async" /> : <span className="muted">Solo texto</span>}
                  <span className={'status ' + p.status}>{LABEL[p.status]}</span>
                  {client && p.status !== 'published' && <ApprovalBadge post={p} short />}
                </div>
                <div className="post-info">
                  <div className="clamp2">{p.title || p.text || 'Sin texto'}</div>
                  <div className="row gap-xs muted small">
                    {p.platforms.map((pid) => <PlatformIcon key={pid} id={pid} size={13} />)}
                    <span className="push">{p.scheduledAt ? new Date(p.scheduledAt).toLocaleString(loc(), { dateStyle: 'short', timeStyle: 'short' }) : new Date(p.updatedAt).toLocaleDateString(loc())}</span>
                  </div>
                  {p.metrics && (() => {
                    const s = summarize(publishedRows([p]));
                    return s.withData ? <div className="row gap-xs small post-metrics"><Eye size={13} /> {fmtNum(s.views)}<span className="muted">· {fmtNum(s.interactions)} interacciones{s.er != null && ` · ${fmtPct(s.er)}`}</span></div> : null;
                  })()}
                </div>
                <div className="post-actions" onClick={(e) => e.stopPropagation()}>
                  <button className="icon-btn" title="Duplicar" onClick={() => duplicatePost(p.id)}><Copy size={15} /></button>
                  <MoveToProject from={project.id} onMove={(to) => movePost(p.id, to)} />
                  {confirm === p.id ? (
                    <button className="btn sm danger" onClick={() => { deletePost(p.id); setConfirm(null); }}>¿A la papelera?</button>
                  ) : (
                    <button className="icon-btn danger" title="Mover a la papelera" onClick={() => setConfirm(p.id)}><Trash2 size={15} /></button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
