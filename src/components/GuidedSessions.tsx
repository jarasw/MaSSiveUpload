import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Loader2, LogIn, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import { ProjectDot, projectLogo } from './ProjectSwitcher';

/**
 * Sesiones de la subida guiada del proyecto activo. Cada proyecto tiene las suyas, aisladas:
 * iniciar sesión en Instagram en un proyecto no afecta a la cuenta de Instagram de otro.
 */
export function GuidedSessions() {
  const { project, projects } = useApp();
  const [map, setMap] = useState<Record<string, boolean>>({});
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState<PlatformId | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [moveTo, setMoveTo] = useState('');

  const pid = project.id;
  const load = useCallback(async () => {
    const [s, o] = await Promise.all([api.guided.sessions(pid), api.guided.legacyOwner()]);
    if (s.ok) setMap(s.value);
    if (o.ok) setOwner(o.value);
  }, [pid]);

  useEffect(() => {
    setMap({});
    setMsg(null);
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const login = async (net: PlatformId) => {
    setBusy(net);
    setMsg(null);
    const r = await api.guided.login(pid, net, project.name);
    setBusy(null);
    if (!r.ok) setMsg({ ok: false, text: r.error });
    else setMsg(r.value
      ? { ok: true, text: `Sesión de ${PLATFORMS[net].name} guardada en «${project.name}».` }
      : { ok: false, text: `No se completó el inicio de sesión en ${PLATFORMS[net].name}.` });
    load();
  };

  const logout = async (net: PlatformId) => {
    await api.guided.clearSession(pid, net);
    load();
  };

  const others = projects.filter((p) => p.id !== pid);
  const isOwner = owner === pid && Object.values(map).some(Boolean);
  const move = async () => {
    const target = projects.find((p) => p.id === moveTo);
    if (!target) return;
    if (!confirm(`¿Pasar las sesiones iniciadas de «${project.name}» a «${target.name}»?\n\n«${project.name}» se quedará sin sesiones y tendrás que entrar con sus cuentas.`)) return;
    const r = await api.guided.moveLegacy(target.id);
    setMsg(r.ok ? { ok: true, text: `Sesiones pasadas a «${target.name}».` } : { ok: false, text: r.error });
    setMoveTo('');
    load();
  };

  const active = PLATFORM_ORDER.filter((n) => map[n]).length;

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="card-title row gap-xs">
          <ProjectDot color={project.color} name={project.name} logo={projectLogo(project)} small /> Sesiones de {project.name}
        </h2>
        <span className="muted small">{active ? `${active} iniciada${active > 1 ? 's' : ''}` : 'Ninguna iniciada'}</span>
      </div>
      <p className="muted small">
        Cada proyecto tiene sus propias sesiones, separadas de las de los demás. Lo que inicies aquí solo se usa en
        «{project.name}»: al cambiar de proyecto podrás entrar con otras cuentas sin que se mezclen.
        La contraseña la escribes tú en la web oficial: la app nunca la ve ni la guarda.
      </p>
      <div className="sessions">
        {PLATFORM_ORDER.map((net) => (
          <div key={net} className="session-row">
            <PlatformIcon id={net} size={20} />
            <span className="grow">{PLATFORMS[net].name}</span>
            {busy === net ? <span className="muted small">Esperando a que inicies sesión…</span>
              : map[net] ? <span className="ok small">Sesión iniciada</span> : <span className="muted small">Sin sesión</span>}
            {map[net] ? (
              <button className="btn sm" onClick={() => logout(net)}>
                <LogOut size={14} /> Cerrar sesión
              </button>
            ) : (
              <button className="btn sm primary" disabled={!!busy} onClick={() => login(net)}>
                {busy === net ? <Loader2 size={14} className="spin" /> : <LogIn size={14} />} Iniciar sesión
              </button>
            )}
          </div>
        ))}
      </div>
      {isOwner && others.length > 0 && (
        <div className="hint row gap-xs wrap">
          <span className="grow small">
            Estas sesiones son las que tenías antes de separarlas por proyecto. ¿Son de otro proyecto?
          </span>
          <select aria-label="Mover a" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
            <option value="">Elige proyecto…</option>
            {others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn sm" disabled={!moveTo} onClick={move}><ArrowRightLeft size={14} /> Pasarlas</button>
        </div>
      )}
      {msg && <p className={'hint ' + (msg.ok ? 'ok' : 'error')}>{msg.text}</p>}
    </section>
  );
}
