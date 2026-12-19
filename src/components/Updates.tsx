// Actualizaciones: aviso cuando hay una versión nueva lista y tarjeta en Ajustes.
import { useState } from 'react';
import { ArrowDownCircle, CheckCircle2, CircleAlert, Loader2, RefreshCw, Rocket, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { useUpdateStatus } from '../lib/updates';
import { loc } from '../i18n';

const pretty = (v?: string) => (v ?? '').replace(/-beta\.?/i, ' beta ');

/** Aviso abajo: versión nueva descargada → reiniciar ahora o se instala al cerrar. */
export function UpdateToast() {
  const st = useUpdateStatus();
  const [hidden, setHidden] = useState<string | null>(null);
  const [notes, setNotes] = useState(false);
  if (st.state !== 'ready' || hidden === st.version) return null;
  return (
    <div className="toast2 update-toast" role="status">
      <Rocket size={18} className="update-ico" />
      <span className="grow">
        <b>Nueva versión {pretty(st.version)} lista.</b> Reinicia para usarla; si no, se instala sola al cerrar la app. Tus datos se copian antes.
        {notes && st.notes && <span className="update-notes">{st.notes}</span>}
      </span>
      {st.notes && <button className="btn sm ghost" onClick={() => setNotes((n) => !n)}>{notes ? 'Ocultar' : 'Novedades'}</button>}
      <button className="btn sm primary" onClick={() => api.sys.update?.install()}>Reiniciar y actualizar</button>
      <button className="icon-btn" title="Más tarde" aria-label="Más tarde" onClick={() => setHidden(st.version ?? '')}><X size={15} /></button>
    </div>
  );
}

/** Ajustes → General → Actualizaciones. */
export function UpdatesCard() {
  const { settings, setSettings } = useApp();
  const st = useUpdateStatus();
  const [busy, setBusy] = useState(false);
  const auto = settings.autoUpdate !== false;
  const desktop = !!api.sys.update && st.state !== 'dev';
  const check = async () => { setBusy(true); await api.sys.update?.check(); setBusy(false); };
  const toggle = (on: boolean) => { setSettings({ ...settings, autoUpdate: on }); api.sys.update?.setEnabled(on); };

  let line: React.ReactNode;
  switch (st.state) {
    case 'checking': line = <><Loader2 size={14} className="spin" /> Buscando actualizaciones…</>; break;
    case 'downloading': line = <><ArrowDownCircle size={14} /> Descargando la versión {pretty(st.version)}… {st.percent ?? 0} %</>; break;
    case 'ready': line = <><Rocket size={14} /> La versión {pretty(st.version)} está lista para instalarse.</>; break;
    case 'latest': line = <><CheckCircle2 size={14} className="ok" /> Tienes la última versión{st.at ? ` (comprobado ${new Date(st.at).toLocaleString(loc(), { timeStyle: 'short', dateStyle: 'short' })})` : ''}.</>; break;
    case 'error': line = <><CircleAlert size={14} className="warn" /> No se pudo comprobar: {st.error}</>; break;
    case 'off': line = <>Las actualizaciones automáticas están desactivadas.</>; break;
    default: line = desktop ? <>Se comprobará al abrir la app.</> : <>Las actualizaciones funcionan en la app instalada.</>;
  }

  return (
    <section className="card">
      <h2 className="card-title"><RefreshCw size={15} /> Actualizaciones</h2>
      <p className="update-line" aria-live="polite">{line}</p>
      {st.state === 'downloading' && <div className="goal-track" aria-hidden><i style={{ width: `${st.percent ?? 0}%`, background: 'var(--accent)' }} /></div>}
      {st.notes && (st.state === 'ready' || st.state === 'downloading') && <pre className="update-notes">{st.notes}</pre>}
      <div className="row gap wrap">
        <label className="check"><input type="checkbox" checked={auto} disabled={!desktop} onChange={(e) => toggle(e.target.checked)} /> Buscar y descargar actualizaciones solas al abrir la app (y cada 6 h)</label>
      </div>
      <div className="row gap wrap" style={{ marginTop: 10 }}>
        {st.state === 'ready'
          ? <button className="btn primary" onClick={() => api.sys.update?.install()}><Rocket size={15} /> Reiniciar y actualizar</button>
          : <button className="btn" disabled={!desktop || busy || st.state === 'checking' || st.state === 'downloading'} onClick={check}>{busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />} Buscar ahora</button>}
        <span className="muted small">Se descargan de la página oficial de versiones de MaSSive Upload en GitHub. Antes de instalar se hace una copia de seguridad de tus datos.</span>
      </div>
    </section>
  );
}
