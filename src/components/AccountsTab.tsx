import { useState } from 'react';
import { Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { pathUrl, timeAgo } from '../lib/feed';
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { GuidedSessions } from './GuidedSessions';
import type { AccountSnapshot } from '../lib/types';
import { withFollowerPoint } from '../lib/metrics';

// Todas las redes: YouTube, Bluesky y Pinterest se leen de su página o API pública; el resto, con la sesión del proyecto.
const HINT: Record<PlatformId, string> = {
  instagram: 'Con la sesión de Instagram de este proyecto.',
  tiktok: 'Con la sesión de TikTok de este proyecto.',
  x: 'Fotos y vídeos de tu perfil, con la sesión de X de este proyecto.',
  youtube: 'De la página pública de tu canal.',
  linkedin: 'Con la sesión de LinkedIn. Escribe tu usuario o pega la URL de tu perfil o página de empresa.',
  bluesky: 'De la API pública de Bluesky (no hace falta sesión).',
  threads: 'Con la sesión de Threads de este proyecto.',
  facebook: 'Fotos de tu página o perfil, con la sesión de Facebook de este proyecto.',
  pinterest: 'Del RSS público de tu perfil (no hace falta sesión).',
};

/** Proyecto → Cuentas: el estado real de tus cuentas y los competidores, para que las vistas previas sean fieles. */
export function AccountsTab() {
  const { project } = useApp();
  return (
    <div className="accounts-tab">
      <GuidedSessions />
      <section className="card">
        <h2 className="card-title">Tus cuentas</h2>
        <p className="muted small">
          MaSSive Upload descarga las miniaturas de tus últimas publicaciones para que la vista previa del perfil muestre tu cuenta tal y como está.
          Lo que publiques desde la app se añade solo encima. Solo lectura: no se publica ni se cambia nada.
        </p>
        <div className="acc-list">{PLATFORM_ORDER.map((pid) => <AccountRow key={`${project.id}:${pid}`} pid={pid} acc={project.accounts?.[pid]} />)}</div>
      </section>
      <p className="muted small center">Las cuentas de la competencia están en Análisis → Competencia.</p>
    </div>
  );
}

function AccountRow({ pid, acc }: { pid: PlatformId; acc?: AccountSnapshot }) {
  const { project, saveProject } = useApp();
  const [handle, setHandle] = useState(acc?.handle ?? project.profile.handle ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const read = async () => {
    setBusy(true);
    setErr('');
    const r = pid === 'youtube' ? await api.feeds.youtube(handle) : await api.feeds.profile(project.id, pid, handle);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    // Cada lectura guarda también los seguidores de ese día (para ver su evolución en Resultados).
    saveProject((p) => ({ ...p, accounts: { ...(p.accounts ?? {}), [pid]: r.value }, followers: withFollowerPoint(p.followers, r.value) }));
  };

  return (
    <div className="acc-row">
      <div className="acc-head">
        <PlatformIcon id={pid} size={22} />
        <b className="acc-name">{PLATFORMS[pid].name}</b>
        <input className="acc-handle" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder={pid === 'youtube' ? '@tucanal' : pid === 'linkedin' ? 'usuario o URL del perfil' : pid === 'bluesky' ? '@usuario.bsky.social' : '@usuario'}
          aria-label={`Tu usuario en ${PLATFORMS[pid].name}`}
          onKeyDown={(e) => e.key === 'Enter' && handle.trim() && read()} />
        <button className="btn sm primary" onClick={read} disabled={busy || !handle.trim()}>
          {busy ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />} {acc ? 'Actualizar' : 'Leer mi cuenta'}
        </button>
        {acc && <button className="btn sm ghost" title="Olvidar lo leído" onClick={() => saveProject((p) => { const a = { ...(p.accounts ?? {}) }; delete a[pid]; return { ...p, accounts: a }; })}><Trash2 size={14} /></button>}
      </div>
      {busy && <p className="activity small"><Loader2 size={13} className="spin" /> Leyendo {PLATFORMS[pid].name}… puede tardar unos segundos.</p>}
      {err && <p className="hint error">{err}</p>}
      {acc ? (
        <div className="acc-body">
          {acc.avatar && <img className="acc-av" src={pathUrl(acc.avatar)!} alt="" />}
          <div className="acc-info small">
            <b>{acc.name || acc.handle}</b>
            <span className="muted">
              {[acc.subscribers, acc.stats?.followers && `${acc.stats.followers} seguidores`, `${acc.items.length} publicaciones leídas`, `actualizado ${timeAgo(acc.fetchedAt)}`].filter(Boolean).join(' · ')}
            </span>
          </div>
          <div className="acc-strip">
            {acc.items.slice(0, 8).map((i) => <img key={i.id} src={pathUrl(i.image) ?? ''} alt="" className={pid === 'youtube' ? 'wide' : ''} />)}
          </div>
        </div>
      ) : (
        <p className="muted small">{HINT[pid]}</p>
      )}
    </div>
  );
}

