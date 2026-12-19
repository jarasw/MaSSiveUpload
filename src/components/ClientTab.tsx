import { useState } from 'react';
import { CheckSquare, Plus, ShieldCheck, Trash2, UserRoundCheck } from 'lucide-react';
import { useApp } from '../lib/state';
import { DEFAULT_CHECKLIST } from '../lib/approval';
import type { ClientSettings } from '../lib/types';

/** Proyecto → Cliente: aprobación de publicaciones y lista de revisión. */
export function ClientTab() {
  const { project, saveProject } = useApp();
  const c: ClientSettings = project.client ?? { required: false, checklist: [] };
  const set = (patch: Partial<ClientSettings>) => saveProject((p) => ({ ...p, client: { ...(p.client ?? { required: false, checklist: [] }), ...patch } }));
  const [item, setItem] = useState('');
  const add = (text: string) => {
    const t = text.trim();
    if (t && !c.checklist.includes(t)) set({ checklist: [...c.checklist, t] });
    setItem('');
  };

  return (
    <div className="project-grid client-tab">
      <section className="card">
        <h2 className="card-title"><UserRoundCheck size={16} /> Aprobación del cliente</h2>
        <p className="muted small">
          Para proyectos de clientes: les envías una propuesta (PDF o texto para WhatsApp o correo), apuntas lo que responden y la app
          sabe qué está aprobado. Si el contenido cambia después de aprobarse, vuelve a pedir aprobación.
        </p>
        <div className="field"><label>Nombre del cliente o de quien aprueba</label><input value={c.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder="Por ejemplo: Laura (Café Sol)" /></div>
        <label className="check">
          <input type="checkbox" checked={c.required} onChange={(e) => set({ required: e.target.checked })} />
          <span><b>No publicar nada sin aprobar</b><br /><span className="muted small">La publicación automática se salta lo que no esté aprobado y te avisa. Al publicar a mano te lo recuerda.</span></span>
        </label>
        {c.required && <p className="hint ok"><ShieldCheck size={14} /> Activo: en Publicaciones verás "Enviar al cliente" y "Apuntar respuesta".</p>}
      </section>

      <section className="card">
        <h2 className="card-title"><CheckSquare size={16} /> Lista de revisión</h2>
        <p className="muted small">Lo que hay que comprobar en cada publicación antes de enviarla o publicarla. Se marca en el editor.</p>
        <div className="checklist-edit">
          {c.checklist.map((t, i) => (
            <div key={i} className="pillar-row">
              <input value={t} onChange={(e) => set({ checklist: c.checklist.map((x, j) => (j === i ? e.target.value : x)) })} />
              <button className="icon-btn danger" title="Quitar" onClick={() => set({ checklist: c.checklist.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
            </div>
          ))}
          <form className="row gap-xs" onSubmit={(e) => { e.preventDefault(); add(item); }}>
            <input className="grow" value={item} onChange={(e) => setItem(e.target.value)} placeholder="Nuevo punto, por ejemplo: Precio correcto" />
            <button className="btn sm" disabled={!item.trim()}><Plus size={14} /> Añadir</button>
          </form>
          {c.checklist.length === 0 && (
            <button className="btn sm ghost" onClick={() => set({ checklist: DEFAULT_CHECKLIST })}>Usar una lista sugerida ({DEFAULT_CHECKLIST.length} puntos)</button>
          )}
        </div>
      </section>
    </div>
  );
}
