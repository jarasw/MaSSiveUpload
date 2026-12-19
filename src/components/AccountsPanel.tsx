import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, Copy, ExternalLink, Loader2, LogIn, LogOut, PlugZap, ShieldCheck } from 'lucide-react';
import { api, type AccountStatus } from '../lib/api';
import { AUTO_PLATFORMS, refreshAccounts, setAccount, useAccounts } from '../lib/publisher';
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { useApp } from '../lib/state';

const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} onClick={(e) => { e.preventDefault(); api.sys.openExternal(href); }}>{children} <ExternalLink size={11} /></a>
);

function Copyable({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <span className="copyable">
      <code>{text}</code>
      <button className="icon-btn" title="Copiar" onClick={() => { api.sys.copy(text); setOk(true); setTimeout(() => setOk(false), 1200); }}>
        {ok ? <CheckCircle2 size={14} /> : <Copy size={14} />}
      </button>
    </span>
  );
}

const GUIDES: Record<'youtube' | 'linkedin', { steps: ReactNode[]; notes: ReactNode[]; idLabel: string; secretLabel: string }> = {
  youtube: {
    idLabel: 'ID de cliente',
    secretLabel: 'Secreto del cliente',
    steps: [
      <>Abre <Link href="https://console.cloud.google.com/projectcreate">Google Cloud Console</Link> y crea un proyecto llamado <b>MaSSive Upload</b> (gratis, no pide tarjeta).</>,
      <>Activa la API: <Link href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</Link> → <b>Habilitar</b>.</>,
      <>Configura la <Link href="https://console.cloud.google.com/auth/overview">pantalla de consentimiento</Link>: tipo <b>Externo</b>, nombre de la app y tu correo. En <b>Público → Usuarios de prueba</b> añade tu cuenta de Google.</>,
      <>Recomendado: en <b>Público</b> pulsa <b>Publicar app</b> (pasar a producción) para que la conexión no caduque cada 7 días. Al conectar, Google avisará de "app no verificada": pulsa <i>Configuración avanzada → Ir a MaSSive Upload</i>. Es tu propia app.</>,
      <>Ve a <Link href="https://console.cloud.google.com/auth/clients">Clientes</Link> → <b>Crear cliente</b> → tipo <b>App de escritorio</b>. Copia el ID y el secreto abajo y pulsa <b>Guardar</b>, luego <b>Conectar</b>.</>,
    ],
    notes: [
      <>⚠ Google deja <b>privados</b> los vídeos subidos por API desde proyectos sin auditar. Para que salgan públicos, solicita la auditoría gratuita en el <Link href="https://support.google.com/youtube/contact/yt_api_form">formulario de YouTube API Services</Link> (uso personal: subir tus propios vídeos). Mientras tanto, cambia la visibilidad a mano en YouTube Studio.</>,
      <>Para miniaturas personalizadas el canal debe estar <Link href="https://www.youtube.com/verify">verificado por teléfono</Link>.</>,
      <>La cuota gratuita diaria permite varias subidas al día.</>,
    ],
  },
  linkedin: {
    idLabel: 'Client ID',
    secretLabel: 'Client Secret',
    steps: [
      <>LinkedIn exige asociar la app a una <b>página de empresa</b>. Si no tienes, crea una gratis: <Link href="https://www.linkedin.com/company/setup/new/">crear página</Link> (puede ser tu marca personal).</>,
      <>Ve a <Link href="https://www.linkedin.com/developers/apps/new">LinkedIn Developers → Create app</Link>: nombre <b>MaSSive Upload</b>, elige tu página, sube un logo y acepta las condiciones.</>,
      <>En la pestaña <b>Settings</b> pulsa <b>Verify</b> y aprueba el enlace como administrador de la página.</>,
      <>En <b>Products</b> solicita <b>Share on LinkedIn</b> y <b>Sign In with LinkedIn using OpenID Connect</b> (se aprueban al momento).</>,
      <>En <b>Auth → Authorized redirect URLs</b> añade exactamente: <Copyable text="http://localhost:53682/callback" /> Copia el Client ID y el Client Secret abajo, pulsa <b>Guardar</b> y luego <b>Conectar</b>.</>,
    ],
    notes: [
      <>Publica en tu <b>perfil personal</b>. La conexión dura 60 días; la app te avisará para reconectar.</>,
      <>LinkedIn no permite programar por API: MaSSive Upload publica a la hora elegida si está abierta o en la bandeja.</>,
    ],
  },
};

function AccountCard({ a }: { a: AccountStatus }) {
  const { project } = useApp();
  const g = GUIDES[a.id];
  const [open, setOpen] = useState(!a.configured);
  const [clientId, setClientId] = useState(a.clientId);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'connect' | 'out'>('');
  const [err, setErr] = useState(a.error ?? '');

  useEffect(() => setClientId(a.clientId), [a.clientId]);

  const run = async (kind: 'save' | 'connect' | 'out', fn: () => Promise<{ ok: boolean; value?: AccountStatus; error?: string }>) => {
    setBusy(kind);
    setErr('');
    const r = await fn();
    setBusy('');
    if (r.ok && r.value) { setAccount(project.id, r.value); if (kind === 'save') setSecret(''); if (kind === 'connect') api.sys.focus(); }
    else setErr(r.error ?? 'Error');
  };

  const expiresIn = a.expiresAt ? Math.round((a.expiresAt - Date.now()) / 864e5) : null;

  return (
    <div className={'account-card' + (a.connected ? ' connected' : '')}>
      <div className="account-head">
        <PlatformIcon id={a.id} size={28} />
        <div className="grow">
          <strong>{PLATFORMS[a.id].name}</strong>
          <div className="small">
            {a.connected && a.account ? (
              <span className="ok row gap-xs">
                {a.account.avatar && <img className="acc-av" src={a.account.avatar} alt="" referrerPolicy="no-referrer" />}
                Conectado como {a.account.name}{expiresIn != null && expiresIn < 15 ? <span className="warn"> · caduca en {expiresIn} días</span> : null}
              </span>
            ) : a.configured ? <span className="muted">Credenciales guardadas · falta conectar</span> : <span className="muted">Sin configurar</span>}
          </div>
        </div>
        {a.connected ? (
          <button className="btn sm" disabled={!!busy} onClick={() => run('out', () => api.accounts.disconnect(project.id, a.id))}><LogOut size={14} /> Desconectar</button>
        ) : (
          <button className="btn sm primary" disabled={!a.configured || !!busy} onClick={() => run('connect', () => api.accounts.connect(project.id, a.id))}>
            {busy === 'connect' ? <Loader2 size={14} className="spin" /> : <PlugZap size={14} />} {busy === 'connect' ? 'Esperando al navegador…' : 'Conectar'}
          </button>
        )}
      </div>
      {err && <p className="hint error">{err}</p>}
      <button className="link-btn guide-toggle" onClick={() => setOpen((o) => !o)}>
        <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : undefined }} /> {open ? 'Ocultar guía y credenciales' : 'Guía paso a paso y credenciales'}
      </button>
      {open && (
        <div className="guide">
          <ol>{g.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <div className="row gap wrap">
            <div className="field grow"><label>{g.idLabel}</label><input value={clientId} onChange={(e) => setClientId(e.target.value)} spellCheck={false} /></div>
            <div className="field grow">
              <label>{g.secretLabel}</label>
              <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={a.configured ? '•••••••• (guardado)' : ''} spellCheck={false} autoComplete="off" />
            </div>
          </div>
          <div className="row gap wrap">
            <button className="btn sm" disabled={!clientId.trim() || (!secret.trim() && !a.configured) || !!busy} onClick={() => run('save', () => api.accounts.setCredentials(project.id, a.id, { clientId, clientSecret: secret || undefined }))}>
              {busy === 'save' ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />} Guardar (cifrado en este equipo)
            </button>
          </div>
          <ul className="guide-notes">{g.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export function AccountsPanel() {
  const { project, setView } = useApp();
  const list = useAccounts(project.id);
  useEffect(() => { refreshAccounts(project.id); }, [project.id]);
  const others = PLATFORM_ORDER.filter((p) => !AUTO_PLATFORMS.includes(p));

  return (
    <>
      {!api.isDesktop && <p className="hint">Las cuentas solo se pueden conectar en la app de escritorio.</p>}
      <div className="accounts-list">
        {list.map((a) => <AccountCard key={a.id} a={a} />)}
        {/* El resto de redes no tiene API gratuita para publicar: se publican con la sesión del proyecto (subida asistida). */}
        {others.map((pid: PlatformId) => (
          <div key={pid} className="account-card">
            <div className="account-head">
              <PlatformIcon id={pid} size={28} />
              <div className="grow">
                <strong>{PLATFORMS[pid].name}</strong>
                <div className="small muted">Sin API gratuita: se publica con la sesión de {project.name} (subida asistida)</div>
              </div>
              <button className="btn sm" onClick={() => setView('networks')}><LogIn size={14} /> Sesiones</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
