import { Link2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { canTrack, linksIn, slug } from '../lib/productivity';

/** Aparece si el texto tiene enlaces: activa el seguimiento UTM (cada red lleva su utm_source). */
export function UtmRow() {
  const { current, setCurrent, project } = useApp();
  const all = linksIn([current.text, current.description, ...Object.values(current.overrides).map((o) => o?.text ?? '')].join('\n'));
  const links = all.filter(canTrack);
  if (!links.length) return null;
  const on = !!current.utm;
  const set = (utm: typeof current.utm) => setCurrent((c) => ({ ...c, utm }));
  return (
    <div className="utm-row">
      <Link2 size={14} />
      <label className="check" title="Añade ?utm_source=instagram (o la red que sea)&utm_medium=social&utm_campaign=… a tus enlaces, para ver en Google Analytics de qué red llegan las visitas">
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked ? { campaign: slug(project.name) } : undefined)} />
        Medir de qué red llegan las visitas (UTM) · {links.length} enlace{links.length === 1 ? '' : 's'}
      </label>
      {on && (
        <>
          <span className="muted small">campaña</span>
          <input className="utm-campaign" value={current.utm!.campaign} onChange={(e) => set({ ...current.utm!, campaign: e.target.value })} placeholder="navidad-2026" />
        </>
      )}
    </div>
  );
}
