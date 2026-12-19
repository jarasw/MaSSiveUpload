import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, Layers, ListChecks, Loader2, MousePointerClick, PartyPopper, Pencil, Rocket, SkipForward, X } from 'lucide-react';
import { useApp, type QueueRequest } from '../lib/state';
import { api } from '../lib/api';
import { buildQueue, markDone, RANGE_LABEL, type QueueRange, type QueueTask } from '../lib/queue';
import { buildGuidedJob, openGuided, useGuidedStatus } from '../lib/guided';
import { applyOutcome, isConnected, publishTo, useAccountMap } from '../lib/publisher';
import { postTitle } from '../lib/approval';
import { forPlatform } from '../lib/validate';
import { PLATFORMS } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { loc } from '../i18n';

type Item = QueueTask & { done: boolean; gone: boolean };

const hour = (t: number) => new Date(t).toLocaleString(loc(), { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Cola de subida: todo lo que toca publicar, red a red, sin ir abriendo publicación por publicación. */
export function QueueDialog() {
  const { queue } = useApp();
  return queue ? <Queue req={queue} /> : null;
}

function Queue({ req }: { req: QueueRequest }) {
  const { posts, projects, project, openQueue, updatePost, openPost } = useApp();
  const multi = projects.length > 1;
  const [range, setRange] = useState<QueueRange>(req.range ?? 'hoy');
  const [scope, setScope] = useState<string>(req.projectId ?? (req.projectId === null || multi ? 'all' : project.id));
  const [byNetwork, setByNetwork] = useState(() => localStorage.getItem('msu-ui:queueByNet') === '1');
  const accounts = useAccountMap(scope === 'all' ? projects.map((p) => p.id) : [scope]);
  const guided = useGuidedStatus();
  const close = () => openQueue(null);

  const live = useMemo(
    () => buildQueue(posts, projects, { range, byNetwork, projectId: scope === 'all' ? null : scope, connected: (pr, pid) => isConnected(accounts[pr] ?? [], pid) }),
    [posts, projects, range, byNetwork, scope, accounts],
  );

  // Lo ya hecho en esta sesión sigue en la lista (tachado), para ver el avance.
  const settings = `${range}|${scope}|${byNetwork}`;
  const [session, setSession] = useState({ settings, keys: live.map((t) => t.key) });
  const keys = session.settings === settings ? [...session.keys, ...live.map((t) => t.key).filter((k) => !session.keys.includes(k))] : live.map((t) => t.key);
  useEffect(() => {
    if (session.settings !== settings || keys.length !== session.keys.length) setSession({ settings, keys });
  }, [settings, keys.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const items: Item[] = keys.flatMap((key): Item[] => {
    const t = live.find((x) => x.key === key);
    if (t) return [{ ...t, done: false, gone: false }];
    const [postId, pid] = key.split(':') as [string, QueueTask['pid']];
    const post = posts.find((p) => p.id === postId);
    const proj = post && projects.find((p) => p.id === (post.projectId ?? 'default'));
    if (!post || !proj) return [];
    return [{ key, post, pid, project: proj, auto: false, errors: 0, done: !!post.publishedOn?.[pid], gone: !post.publishedOn?.[pid] }];
  });

  const [skipped, setSkipped] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const open = items.filter((i) => !i.done && !i.gone);
  const cur = open.find((i) => i.key === picked) ?? open.find((i) => !skipped.includes(i.key)) ?? open[0];
  const done = items.filter((i) => i.done).length;

  const [busy, setBusy] = useState<string[]>([]);
  const [err, setErr] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState('');

  const finish = (t: Item) => {
    updatePost(t.post.id, (p) => markDone(p, t.pid));
    api.guided.close?.(t.project.id, t.post.id, t.pid);
    setPicked(null);
  };
  const skip = (t: Item) => {
    setSkipped((s) => [...s.filter((k) => k !== t.key), t.key]);
    setPicked(null);
  };
  const guide = async (t: Item) => {
    setErr((e) => ({ ...e, [t.key]: '' }));
    const r = await openGuided(t.pid, t.post, t.project);
    if (!r.ok) setErr((e) => ({ ...e, [t.key]: r.error }));
  };
  const publish = async (list: Item[]) => {
    setBusy((b) => [...b, ...list.map((t) => t.key)]);
    await Promise.all(list.map(async (t) => {
      const out = await publishTo(t.pid, t.post);
      updatePost(t.post.id, (p) => applyOutcome(p, t.pid, out));
      if (out.error) setErr((e) => ({ ...e, [t.key]: out.error! }));
      setBusy((b) => b.filter((k) => k !== t.key));
    }));
  };
  const copy = (key: string, text: string) => {
    api.sys.copy(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 1400);
  };

  const autoReady = open.filter((t) => t.auto && !t.blocked && !t.errors && !busy.includes(t.key));
  const now = Date.now();

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy.length) close(); }}>
      <div className="modal queue-modal">
        <div className="modal-head">
          <h2 className="card-title"><ListChecks size={16} /> Cola de subida</h2>
          <button className="icon-btn" onClick={close} title="Cerrar"><X size={16} /></button>
        </div>
        <div className="row gap-xs wrap">
          <div className="seg small">
            {(Object.keys(RANGE_LABEL) as QueueRange[]).map((r) => (
              <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{RANGE_LABEL[r]}</button>
            ))}
          </div>
          {multi && (
            <select className="queue-select" value={scope} onChange={(e) => setScope(e.target.value)} title="Proyecto">
              <option value="all">Todos los proyectos</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <label className="check" title="Todas las de Instagram seguidas, luego TikTok…: menos cambios de ventana">
            <input type="checkbox" checked={byNetwork} onChange={(e) => { setByNetwork(e.target.checked); localStorage.setItem('msu-ui:queueByNet', e.target.checked ? '1' : '0'); }} />
            <Layers size={14} /> Agrupar por red
          </label>
          <span className="grow" />
          {items.length > 0 && <span className="muted small">{done} de {items.length} subidas hechas</span>}
        </div>
        {items.length > 0 && <div className="progress queue-progress"><i style={{ width: (done / items.length) * 100 + '%' }} /></div>}

        {!items.length ? (
          <div className="empty queue-empty">
            <CheckCircle2 size={28} />
            <p>No hay nada pendiente {range === 'atrasadas' ? 'atrasado' : RANGE_LABEL[range].toLowerCase()}{scope !== 'all' && multi ? ` en ${projects.find((p) => p.id === scope)?.name}` : ''}.</p>
            {range !== 'semana' && <button className="btn sm" onClick={() => setRange('semana')}>Ver los próximos 7 días</button>}
          </div>
        ) : (
          <div className="queue-body">
            <div className="queue-list">
              {autoReady.length > 1 && (
                <button className="btn sm primary" onClick={() => publish(autoReady)}><Rocket size={14} /> Publicar las {autoReady.length} automáticas</button>
              )}
              {items.map((t) => (
                <button key={t.key} className={'queue-item' + (t.key === cur?.key ? ' on' : '') + (t.done ? ' done' : '') + (t.gone ? ' gone' : '')}
                  onClick={() => !t.done && !t.gone && setPicked(t.key)} disabled={t.done || t.gone}>
                  {t.done ? <Check size={15} className="ok" /> : busy.includes(t.key) ? <Loader2 size={15} className="spin" /> : <PlatformIcon id={t.pid} size={15} />}
                  <span className="grow clamp1">{postTitle(t.post)}</span>
                  {multi && scope === 'all' && <span className="proj-dot" style={{ background: t.project.color }} title={t.project.name} />}
                  <span className={'small nowrap ' + (!t.done && t.post.scheduledAt! < now ? 'error-text' : 'muted')}>
                    {t.gone ? 'cambiada' : new Date(t.post.scheduledAt!).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {!t.done && (t.blocked || t.errors > 0) && <AlertTriangle size={13} className="q-warn" />}
                  {!t.done && skipped.includes(t.key) && <SkipForward size={13} className="muted" />}
                </button>
              ))}
            </div>

            {cur ? <Current key={cur.key} t={cur} multi={multi} late={cur.post.scheduledAt! < now} status={guided[cur.key]} busy={busy.includes(cur.key)} err={err[cur.key]} copied={copied}
              onGuide={() => guide(cur)} onPublish={() => publish([cur])} onDone={() => finish(cur)} onSkip={() => skip(cur)} onCopy={copy}
              onEdit={() => { openPost(cur.post.id); close(); }} last={open.length === 1} /> : (
              <div className="queue-current queue-empty">
                <PartyPopper size={30} />
                <p><b>¡Todo subido!</b> {done} subida{done === 1 ? '' : 's'} de {new Set(items.filter((i) => i.done).map((i) => i.post.id)).size} publicaci{new Set(items.filter((i) => i.done).map((i) => i.post.id)).size === 1 ? 'ón' : 'ones'} en esta tanda.</p>
                <button className="btn primary" onClick={close}>Cerrar</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Current(props: {
  t: Item; multi: boolean; late: boolean; last: boolean; busy: boolean; err?: string; copied: string;
  status?: { text: string; attached: boolean; closed?: boolean };
  onGuide(): void; onPublish(): void; onDone(): void; onSkip(): void; onEdit(): void; onCopy(key: string, text: string): void;
}) {
  const { t, status } = props;
  const net = PLATFORMS[t.pid];
  const job = buildGuidedJob(t.pid, t.post, t.project);
  const view = forPlatform(t.pid, t.post);
  const cover = view.thumbnail ?? view.media[0];
  const open = status && !status.closed;

  return (
    <div className="queue-current">
      <div className="row gap-xs wrap">
        <span className="queue-net"><PlatformIcon id={t.pid} size={18} /> {net.name}</span>
        {props.multi && <span className="q-tag"><span className="proj-dot" style={{ background: t.project.color }} /> {t.project.name}</span>}
        <span className={'q-tag' + (props.late ? ' bad' : '')}>{props.late ? 'Atrasada · ' : ''}{hour(t.post.scheduledAt!)}</span>
        {t.auto && <span className="q-tag good">Automática</span>}
      </div>

      <div className="queue-post">
        {cover && (
          <div className="queue-thumb">
            {cover.kind === 'video' && !('poster' in cover && cover.poster) ? <video src={cover.url} muted preload="metadata" /> : <img src={'poster' in cover && cover.poster ? cover.poster : cover.url} alt="" />}
            {view.media.length > 1 && <span className="media-dur">{view.media.length} archivos</span>}
          </div>
        )}
        <div className="queue-fields">
          {job.fields.map((f) => (
            <div key={f.label} className="queue-field">
              <div className="row between"><span className="muted small">{f.label}</span>
                <button className="icon-btn" title={`Copiar ${f.label.toLowerCase()}`} onClick={() => props.onCopy(t.key + f.label, f.value)}>
                  {props.copied === t.key + f.label ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <p className="queue-text">{f.value || <span className="muted">(vacío)</span>}</p>
            </div>
          ))}
        </div>
      </div>

      {t.blocked && <div className="warn-box"><AlertTriangle size={15} /> {t.blocked}. Puedes subirla igualmente si ya te dio el visto bueno por otro lado.</div>}
      {t.errors > 0 && <div className="warn-box"><AlertTriangle size={15} /> {t.errors} error{t.errors === 1 ? '' : 'es'} para {net.name}: revísala en el editor antes de subirla.</div>}
      {props.err && <p className="hint error">{props.err}</p>}

      {status?.closed && !t.auto ? (
        <div className="queue-ask">
          <b>¿Has publicado en {net.name}?</b>
          <div className="row gap-xs wrap">
            <button className="btn primary" onClick={props.onDone}><Check size={15} /> Sí, siguiente</button>
            <button className="btn" onClick={props.onGuide}><MousePointerClick size={15} /> No, abrirla otra vez</button>
          </div>
        </div>
      ) : (
        <div className="row gap-xs wrap queue-actions">
          {t.auto ? (
            <button className="btn primary" disabled={props.busy} onClick={props.onPublish}>{props.busy ? <Loader2 size={15} className="spin" /> : <Rocket size={15} />} Publicar ahora</button>
          ) : api.isDesktop ? (
            <button className="btn primary" onClick={props.onGuide} title="Abre la red con la cuenta del proyecto, los archivos adjuntos y el texto copiado">
              <MousePointerClick size={15} /> {open ? 'Abrir otra vez' : 'Subida guiada'}
            </button>
          ) : (
            <button className="btn primary" onClick={() => { api.sys.copy(job.text); api.sys.openExternal(net.uploadUrl); }}><ExternalLink size={15} /> Copiar texto y abrir {net.name}</button>
          )}
          <button className="btn" onClick={props.onDone} title="Marcarla como publicada en esta red y pasar a la siguiente"><CheckCircle2 size={15} /> Ya está publicada</button>
          {!props.last && <button className="btn ghost" onClick={props.onSkip}><SkipForward size={15} /> Saltar</button>}
          <button className="btn ghost" onClick={props.onEdit}><Pencil size={15} /> Editar</button>
        </div>
      )}
      {open && !t.auto && <p className="muted small">Ventana de {net.name} abierta · {status!.text || 'cargando…'}. El texto ya está copiado: pégalo con Ctrl+V. Cuando publiques, ciérrala o pulsa «Ya está publicada».</p>}
    </div>
  );
}

/** Botón "Subir lo de hoy (n)": abre la cola. Si no hay nada pendiente hasta hoy, no se muestra (salvo `always`). */
export function QueueButton({ projectId, always, className = 'btn' }: { projectId: string | null; always?: boolean; className?: string }) {
  const { posts, projects, openQueue } = useApp();
  const n = useMemo(() => buildQueue(posts, projects, { range: 'hoy', projectId }).length, [posts, projects, projectId]);
  if (!n && !always) return null;
  return (
    <button className={className + (n ? ' primary' : '')} onClick={() => openQueue({ projectId, range: 'hoy' })} title="Todo lo que toca publicar hoy, red a red, una detrás de otra">
      <ListChecks size={15} /> {n ? `Subir lo de hoy (${n})` : 'Cola de subida'}
    </button>
  );
}
