import { useMemo, useRef, useState } from 'react';
import { Check, Film, FolderHeart, ImagePlus, Search, Star, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { fileToMedia, formatDuration, ratioLabel, uid } from '../lib/media';
import { fold } from '../lib/agency';
import type { MediaItem } from '../lib/types';

const keyOf = (m: MediaItem) => m.path ?? m.url;
/** Copia limpia (sin datos de la lista) y con id propio: el mismo archivo puede estar en varias publicaciones. */
const clean = (m: MediaItem & { usedIn?: string }): MediaItem => {
  const { usedIn: _u, ...rest } = m;
  return { ...rest, id: uid() };
};

/** Biblioteca del proyecto: archivos guardados (logos, producto…) y todo lo usado en sus publicaciones. */
export function LibraryDialog({ onClose, onPick }: { onClose(): void; onPick(items: MediaItem[]): void }) {
  const { project, projectPosts, saveProject } = useApp();
  const saved = project.library ?? [];
  const used = useMemo(() => {
    const seen = new Set(saved.map(keyOf));
    const out: (MediaItem & { usedIn: string })[] = [];
    for (const p of [...projectPosts].sort((a, b) => b.updatedAt - a.updatedAt)) {
      const extra = Object.values(p.overrides ?? {}).flatMap((o) => [...(o?.media ?? []), ...(o?.thumbnail ? [o.thumbnail] : [])]);
      for (const m of [...p.media, ...(p.thumbnail ? [p.thumbnail] : []), ...extra]) {
        const k = keyOf(m);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ ...m, usedIn: p.title || p.text.slice(0, 50) || 'Publicación' });
      }
    }
    return out;
  }, [projectPosts, saved]);
  const [tab, setTab] = useState<'saved' | 'used'>(saved.length ? 'saved' : 'used');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const list = (tab === 'saved' ? saved : used).filter((m) => !q || fold(m.name + ' ' + ('usedIn' in m ? m.usedIn : '')).includes(fold(q)));
  const all = [...saved, ...used];
  const toggle = (m: MediaItem) => setSel((s) => (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]));
  const keep = (m: MediaItem) => saveProject((p) => ((p.library ?? []).some((x) => keyOf(x) === keyOf(m)) ? p : { ...p, library: [clean(m), ...(p.library ?? [])] }));
  const drop = (m: MediaItem) => saveProject((p) => ({ ...p, library: (p.library ?? []).filter((x) => x.id !== m.id) }));

  const upload = async (files: FileList) => {
    setBusy(true);
    const items: MediaItem[] = [];
    for (const f of [...files]) {
      try { items.push(await fileToMedia(f)); } catch { /* se ignora el que no se pueda leer */ }
    }
    saveProject((p) => ({ ...p, library: [...items, ...(p.library ?? [])] }));
    setBusy(false);
    setTab('saved');
  };

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal library-modal">
        <div className="modal-head">
          <h2 className="card-title"><FolderHeart size={16} /> Biblioteca de {project.name}</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        <div className="row gap-xs wrap">
          <div className="seg">
            <button className={tab === 'saved' ? 'on' : ''} onClick={() => setTab('saved')}><Star size={14} /> Guardados ({saved.length})</button>
            <button className={tab === 'used' ? 'on' : ''} onClick={() => setTab('used')}>En publicaciones ({used.length})</button>
          </div>
          <div className="search grow"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre…" /></div>
          <button className="btn sm" disabled={busy} onClick={() => input.current?.click()}><ImagePlus size={14} /> Subir a la biblioteca</button>
          <input ref={input} type="file" multiple hidden accept="image/*,video/*" onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ''; }} />
        </div>
        {tab === 'saved' && !saved.length && <p className="muted small">Guarda aquí lo que reutilizas: logos, fotos de producto, del local o del equipo. También con la ★ de cada archivo en el editor.</p>}
        <div className="library-grid">
          {list.map((m) => (
            <div key={m.id} className={'library-item' + (sel.includes(m.id) ? ' on' : '')} onClick={() => toggle(m)} title={m.name}>
              {m.kind === 'video' ? (m.poster ? <img src={m.poster} alt="" /> : <video src={m.url} muted preload="metadata" />) : <img src={m.url} alt="" loading="lazy" decoding="async" />}
              {sel.includes(m.id) && <span className="library-check"><Check size={14} /></span>}
              {m.kind === 'video' && <span className="media-dur"><Film size={11} /> {formatDuration(m.duration)}</span>}
              <div className="library-meta">
                <span className="clamp1">{'usedIn' in m && m.usedIn ? String(m.usedIn) : m.name}</span>
                <span className="muted">{ratioLabel(m.width, m.height)}</span>
              </div>
              <div className="library-actions" onClick={(e) => e.stopPropagation()}>
                {tab === 'used'
                  ? <button className="icon-btn" title="Guardar en la biblioteca" onClick={() => keep(m)}><Star size={13} /></button>
                  : <button className="icon-btn danger" title="Quitar de la biblioteca (el archivo no se borra)" onClick={() => drop(m)}><Trash2 size={13} /></button>}
              </div>
            </div>
          ))}
        </div>
        <div className="modal-foot">
          <span className="muted small">{sel.length ? `${sel.length} seleccionado${sel.length === 1 ? '' : 's'}` : 'Haz clic para elegir uno o varios'}</span>
          <button className="btn primary" disabled={!sel.length} onClick={() => { onPick(sel.map((id) => all.find((m) => m.id === id)).filter((m): m is MediaItem => !!m).map(clean)); onClose(); }}>
            <Check size={15} /> Añadir a la publicación
          </button>
        </div>
      </div>
    </div>
  );
}
