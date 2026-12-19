import { useCallback, useEffect, useState } from 'react';
import { CloudUpload, FileDown, FileUp, FolderOpen, History, Loader2, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { api, type BackupInfo, type BackupStatus } from '../lib/api';
import { timeAgo } from '../lib/feed';
import { loc } from '../i18n';

const contents = (b: { projects?: number; posts?: number; ideas?: number }) =>
  [`${b.projects ?? 0} proyecto${b.projects === 1 ? '' : 's'}`, `${b.posts ?? 0} publicaciones`, `${b.ideas ?? 0} ideas`].join(' · ');

const when = (t: number) => new Date(t).toLocaleString(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Copias de seguridad: automáticas cada día, manuales, en otra carpeta (nube) y restaurar. */
export function BackupPanel() {
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    const [l, s] = await Promise.all([api.backups.list(), api.backups.status()]);
    if (l.ok) setList(l.value);
    setStatus(s);
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async <T,>(key: string, fn: () => Promise<{ ok: true; value: T } | { ok: false; error: string }>, ok: (v: T) => string | null) => {
    setBusy(key);
    setMsg(null);
    const r = await fn();
    setBusy('');
    if (!r.ok) setMsg({ ok: false, text: r.error });
    else { const t = ok(r.value); if (t) setMsg({ ok: true, text: t }); }
    load();
  };

  const restore = (nameOrFile: string, label: string, b: { projects?: number; posts?: number; ideas?: number }) => {
    if (!confirm(`¿Restaurar ${label}?\n\nContiene: ${contents(b)}.\n\nTus datos actuales se sustituirán por los de la copia, pero antes se guarda una copia de cómo están ahora, así que podrás volver atrás.`)) return;
    run('restore', () => api.backups.restore(nameOrFile), () => 'Copia restaurada. Recargando…');
  };

  const fromFile = () => run('file', () => api.backups.pickFile(), (v) => { if (v) restore(v.file, 'la copia de ese archivo', v); return null; });

  const last = list?.[0];
  const shown = (list ?? []).slice(0, all ? 60 : 6);
  if (!api.isDesktop) return null;

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="card-title"><ShieldCheck size={16} /> Copias de seguridad</h2>
        <span className="muted small">{last ? `Última: ${timeAgo(last.at)}` : 'Aún no hay copias'}</span>
      </div>
      <p className="muted small">
        Cada día se guarda una copia automática de todos tus proyectos, publicaciones, ideas y resultados (se conservan las 14 últimas),
        y también antes de importar, restaurar o vaciar la papelera. Los archivos de imagen y vídeo no se copian: se quedan en sus carpetas.
      </p>
      <div className="row gap-xs wrap">
        <button className="btn sm primary" disabled={!!busy} onClick={() => run('create', () => api.backups.create('manual'), () => 'Copia creada.')}>
          {busy === 'create' ? <Loader2 size={14} className="spin" /> : <History size={14} />} Crear copia ahora
        </button>
        <button className="btn sm" disabled={!!busy} onClick={() => run('export', () => api.backups.exportTo(), (p) => (p ? `Guardada en ${p}` : null))}><FileDown size={14} /> Guardar copia en…</button>
        <button className="btn sm" disabled={!!busy} onClick={fromFile}><FileUp size={14} /> Restaurar desde archivo…</button>
        <button className="btn sm ghost" onClick={() => api.backups.openFolder()}><FolderOpen size={14} /> Abrir carpeta</button>
      </div>

      <div className="backup-extra">
        <CloudUpload size={18} />
        <div className="grow small">
          <b>Duplicar en otra carpeta</b>
          <div className="muted">
            {status?.extraDir
              ? <>Las copias diarias también se guardan en <code>{status.extraDir}</code>{!status.extraOk && <span className="error-text"> · ahora no está disponible</span>}</>
              : 'Elige una carpeta de OneDrive, Google Drive o un disco externo: así tus datos sobreviven aunque se estropee el equipo.'}
          </div>
        </div>
        <button className="btn sm" disabled={!!busy} onClick={() => run('extra', () => api.backups.chooseExtra(), (p) => (p ? 'Carpeta guardada: ya tiene la primera copia.' : null))}>{status?.extraDir ? 'Cambiar' : 'Elegir carpeta'}</button>
        {status?.extraDir && <button className="icon-btn" title="Dejar de duplicar" onClick={() => run('clear', () => api.backups.clearExtra(), () => null)}><X size={14} /></button>}
      </div>

      {msg && <p className={'hint ' + (msg.ok ? 'ok' : 'error')}>{msg.text}</p>}

      {list && list.length > 0 && (
        <div className="backup-list">
          {shown.map((b) => (
            <div key={b.name} className="backup-row">
              <div className="grow">
                <b className="small">{when(b.at)}</b> <span className="tag-chip">{b.label}</span>
                <div className="muted small">{b.damaged ? 'Archivo dañado' : contents(b)}{b.projectNames?.length ? ` · ${b.projectNames.join(', ')}` : ''}</div>
              </div>
              <button className="btn sm" disabled={!!busy || b.damaged} onClick={() => restore(b.name, `la copia del ${when(b.at)}`, b)}>
                {busy === 'restore' ? <Loader2 size={14} className="spin" /> : <RotateCcw size={14} />} Restaurar
              </button>
            </div>
          ))}
          {list.length > 6 && <button className="link-btn" onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver las ${list.length} copias`}</button>}
        </div>
      )}
    </section>
  );
}
