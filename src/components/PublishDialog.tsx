import { useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, FolderDown, Loader2, MousePointerClick, Rocket, X } from 'lucide-react';
import { openGuided, useGuidedStatus } from '../lib/guided';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { useApp } from '../lib/state';
import { api } from '../lib/api';
import { platformMedia, platformText, platformThumb, platformTitle, resolvePostType, validate, issueSummary } from '../lib/validate';
import { applyOutcome, isConnected, projectOf, publishTo, useAccounts, usePublishProgress } from '../lib/publisher';
import { APPROVAL_LABEL, approvalState, checklistState, needsApproval } from '../lib/approval';
import { PlatformIcon } from './PlatformIcon';
import { loc } from '../i18n';

/**
 * Publicar: automático en las redes conectadas (YouTube, LinkedIn) y asistido en el resto
 * (copia el texto, abre la página de subida y exporta los archivos ordenados).
 */
export function PublishDialog({ onClose }: { onClose(): void }) {
  const { current, saveCurrent, updatePost, projects, project } = useApp();
  // Se publica con las cuentas del proyecto de la publicación.
  const postProject = projects.find((p) => p.id === projectOf(current)) ?? project;
  const accounts = useAccounts(postProject.id);
  const progress = usePublishProgress();
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState<PlatformId[]>([]);
  const guided = useGuidedStatus();
  const [guideErr, setGuideErr] = useState<Partial<Record<PlatformId, string>>>({});

  const startGuided = async (pid: PlatformId) => {
    setGuideErr((g) => ({ ...g, [pid]: '' }));
    const r = await openGuided(pid, saveCurrent(), postProject);
    if (!r.ok) setGuideErr((g) => ({ ...g, [pid]: r.error }));
  };

  const fullText = (pid: PlatformId) => {
    const title = platformTitle(pid, current);
    const text = platformText(pid, current);
    if (pid === 'youtube') return `${title}\n\n${text}${current.tags.length ? `\n\nEtiquetas: ${current.tags.join(', ')}` : ''}`;
    return text;
  };

  const copy = (key: string, text: string) => {
    api.sys.copy(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 1400);
  };

  const markPublished = (pid: PlatformId) => {
    const publishedOn = { ...current.publishedOn, [pid]: Date.now() };
    const all = current.platforms.every((p) => publishedOn[p]);
    saveCurrent({ publishedOn, status: all ? 'published' : current.status });
  };

  // Publica en varias redes; cada resultado se guarda en cuanto llega.
  const publishAuto = async (pids: PlatformId[]) => {
    setBusy((b) => [...b, ...pids]);
    const post = saveCurrent();
    await Promise.all(
      pids.map(async (pid) => {
        const out = await publishTo(pid, post);
        updatePost(post.id, (p) => applyOutcome(p, pid, out));
        setBusy((b) => b.filter((x) => x !== pid));
      }),
    );
  };

  const autoReady = current.platforms.filter((pid) => isConnected(accounts, pid) && !current.publishedOn[pid] && !busy.includes(pid));

  const exportAll = () =>
    api.sys.exportPackage({
      postId: current.id,
      items: current.platforms.map((pid) => ({
        platform: PLATFORMS[pid].name,
        text: fullText(pid),
        files: [
          ...platformMedia(pid, current).map((m) => m.path).filter((p): p is string => !!p),
          ...(platformThumb(pid, current)?.path ? [platformThumb(pid, current)!.path!] : []),
        ],
      })),
    });

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && !busy.length && onClose()}>
      <div className="modal" role="dialog" aria-label="Publicar">
        <header className="modal-head">
          <h2>Publicar</h2>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </header>
        {needsApproval(current, postProject) && (
          <p className="hint warn-box">
            <b>Sin aprobar por {postProject.client?.name || 'el cliente'}</b> ({APPROVAL_LABEL[approvalState(current)].toLowerCase()}). Este proyecto pide aprobación antes de publicar: asegúrate de que el cliente lo ha visto.
          </p>
        )}
        {checklistState(current, postProject).missing.length > 0 && (
          <p className="hint warn-box">Falta por revisar: {checklistState(current, postProject).missing.join(' · ')}</p>
        )}
        <p className="muted small">
          <b>Subida guiada:</b> se abre la red en una ventana con tu sesión (inicias sesión solo la primera vez), tus archivos
          se adjuntan solos y el texto queda escrito o copiado (Ctrl+V). Tú revisas y pulsas "Publicar" en la red.
        </p>
        <div className="publish-list">
          {current.platforms.map((pid) => {
            const p = PLATFORMS[pid];
            const sum = issueSummary(validate(pid, current));
            const done = current.publishedOn[pid];
            const res = current.results?.[pid];
            const auto = isConnected(accounts, pid);
            const running = busy.includes(pid);
            const prog = progress[`${current.id}:${pid}`];
            return (
              <div className="publish-row" key={pid}>
                <PlatformIcon id={pid} size={26} />
                <div className="grow">
                  <strong>{p.name}</strong> <span className="muted small">· {resolvePostType(pid, current).name}{auto ? ' · automático' : ''}</span>
                  <div className="small">
                    {running ? (
                      <span className="row gap-xs"><Loader2 size={12} className="spin" /> {prog?.phase ?? 'Iniciando…'} {prog ? `${prog.pct}%` : ''}</span>
                    ) : done ? (
                      <span className="ok">
                        Publicado {new Date(done).toLocaleString(loc(), { dateStyle: 'short', timeStyle: 'short' })}
                        {res?.url && <> · <a href={res.url} onClick={(e) => { e.preventDefault(); api.sys.openExternal(res.url!); }}>Ver publicación</a></>}
                        {res?.note && <> · {res.note}</>}
                      </span>
                    ) : res?.error ? <span className="error">{res.error}</span>
                      : sum.errors ? <span className="error">{sum.errors} error(es) por corregir</span>
                      : sum.warns ? <span className="warn">{sum.warns} aviso(s)</span>
                      : <span className="ok">Listo</span>}
                    {res?.warnings?.map((w) => <div key={w} className="warn">{w}</div>)}
                    {!auto && guided[`${current.id}:${pid}`] && !guided[`${current.id}:${pid}`].closed && (
                      <div className="muted">Ventana abierta · {guided[`${current.id}:${pid}`].text || 'cargando…'}</div>
                    )}
                    {guideErr[pid] && <div className="error">{guideErr[pid]}</div>}
                  </div>
                  {running && <div className="progress"><i style={{ width: (prog?.pct ?? 2) + '%' }} /></div>}
                </div>
                {auto ? (
                  <button className="btn sm primary" disabled={running || !!sum.errors} onClick={() => publishAuto([pid])}>
                    {running ? <Loader2 size={14} className="spin" /> : <Rocket size={14} />} {done ? 'Publicar otra vez' : 'Publicar'}
                  </button>
                ) : (
                  <>
                    <button className="btn sm primary" onClick={() => startGuided(pid)} disabled={!api.isDesktop} title="Abre la red con tus archivos ya adjuntos">
                      <MousePointerClick size={14} /> Subida guiada
                    </button>
                    <button className="icon-btn" onClick={() => copy(pid, fullText(pid))} title="Copiar texto">
                      {copied === pid ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <button className="icon-btn" onClick={() => api.sys.openExternal(p.uploadUrl)} title="Abrir en mi navegador"><ExternalLink size={14} /></button>
                    <button className={'icon-btn' + (done ? ' ok' : '')} onClick={() => markPublished(pid)} title="Marcar como publicado"><CheckCircle2 size={15} /></button>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <footer className="modal-foot">
          <button className="btn" onClick={exportAll} disabled={!api.isDesktop}><FolderDown size={16} /> Exportar paquete por red</button>
          <div className="row gap">
            {autoReady.length > 1 && (
              <button className="btn primary" onClick={() => publishAuto(autoReady)}><Rocket size={16} /> Publicar en las {autoReady.length} conectadas</button>
            )}
            <button className="btn" onClick={onClose} disabled={busy.length > 0}>{busy.length ? 'Publicando…' : 'Cerrar'}</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
