import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, FileText, PenLine, Trash2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { TEMPLATE_VARS, fillTemplate } from '../lib/productivity';
import { uid } from '../lib/media';
import type { TextTemplate } from '../lib/types';

/** Botón "Plantillas": inserta textos y firmas guardados del proyecto, o guarda el texto actual como plantilla. */
export function TemplatePicker({ current, at, onInsert }: { current: string; at?: number | null; onInsert(tpl: TextTemplate, filled: string): void }) {
  const { project, saveProject } = useApp();
  const list = project.templates ?? [];
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'texto' | 'firma'>('texto');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) { setOpen(false); setSaving(false); } };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const save = () => {
    const t: TextTemplate = { id: uid(), name: name.trim() || current.trim().slice(0, 40), text: current.trim(), kind };
    saveProject((p) => ({ ...p, templates: [...(p.templates ?? []), t] }));
    setSaving(false);
    setName('');
  };

  return (
    <div className="tpl-picker" ref={ref}>
      <button type="button" className="link-btn" onClick={() => setOpen((o) => !o)}><FileText size={13} /> Plantillas{list.length > 0 && ` (${list.length})`}</button>
      {open && (
        <div className="tpl-menu">
          {list.length === 0 && !saving && <p className="muted small">Guarda aquí textos que repites: firmas, llamadas a la acción, bloques de hashtags, horarios…</p>}
          {list.map((t) => (
            <div key={t.id} className="tpl-item">
              <button type="button" className="grow" onClick={() => { onInsert(t, fillTemplate(t.text, { project, at })); setOpen(false); }} title={t.text}>
                <b>{t.kind === 'firma' ? <PenLine size={12} /> : null} {t.name}</b>
                <span className="muted small clamp1">{t.text}</span>
              </button>
              <button type="button" className="icon-btn" title="Borrar plantilla" onClick={() => saveProject((p) => ({ ...p, templates: (p.templates ?? []).filter((x) => x.id !== t.id) }))}><Trash2 size={13} /></button>
            </div>
          ))}
          {saving ? (
            <form className="tpl-save" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la plantilla" />
              <div className="seg">
                <button type="button" className={kind === 'texto' ? 'on' : ''} onClick={() => setKind('texto')}>Texto</button>
                <button type="button" className={kind === 'firma' ? 'on' : ''} onClick={() => setKind('firma')} title="Se añade siempre al final">Firma</button>
              </div>
              <button className="btn sm primary">Guardar</button>
            </form>
          ) : (
            <button type="button" className="btn sm ghost" disabled={!current.trim()} onClick={() => setSaving(true)}><BookmarkPlus size={14} /> Guardar el texto actual como plantilla</button>
          )}
          <p className="muted small tpl-vars">Variables: {TEMPLATE_VARS.join(' ')}</p>
        </div>
      )}
    </div>
  );
}
