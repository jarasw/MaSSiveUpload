import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { uid } from '../lib/media';
import { loc } from '../i18n';

/** Lo que Claude recuerda siempre de este proyecto. */
export function MemoryPanel() {
  const { project, saveProject } = useApp();
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    saveProject((p) => ({ ...p, memory: [...p.memory, { id: uid(), text: text.trim(), at: Date.now(), source: 'user' }] }));
    setText('');
  };
  return (
    <section className="card memory">
      <p className="muted small">
        Aprendizajes y decisiones del proyecto: qué funciona, qué no, preferencias… Claude los tiene en cuenta siempre. También te
        propondrá guardar cosas desde el Asistente (botón <b>Guardar en memoria</b>).
      </p>
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ej.: Los carruseles con fondo amarillo tienen el doble de guardados" />
        <button className="btn primary" disabled={!text.trim()}><Plus size={15} /> Guardar</button>
      </form>
      <ul className="memory-list">
        {project.memory.length === 0 && <li className="muted">Aún no hay nada guardado.</li>}
        {[...project.memory].reverse().map((m) => (
          <li key={m.id}>
            <span className={'mem-src ' + m.source}>{m.source === 'claude' ? 'Claude' : 'Tú'}</span>
            <input
              className="grow mem-text"
              value={m.text}
              onChange={(e) => saveProject((p) => ({ ...p, memory: p.memory.map((x) => (x.id === m.id ? { ...x, text: e.target.value } : x)) }))}
            />
            <span className="muted small">{new Date(m.at).toLocaleDateString(loc())}</span>
            <button className="icon-btn danger" onClick={() => saveProject((p) => ({ ...p, memory: p.memory.filter((x) => x.id !== m.id) }))}><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
