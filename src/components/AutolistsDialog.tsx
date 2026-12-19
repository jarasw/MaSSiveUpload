import { useMemo, useState } from 'react';
import { ArrowLeft, Pause, Play, Plus, Repeat, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { uid } from '../lib/media';
import { DAY_NAMES, HORIZON_DAYS, upcomingCopies } from '../lib/autolists';
import { interactionsOf } from '../lib/metrics';
import { PLATFORM_ORDER, PLATFORMS, type PlatformId } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import type { AutoList, Post } from '../lib/types';
import { loc } from '../i18n';

const label = (p: Post) => (p.title || p.text || 'Publicación sin texto').replace(/\s+/g, ' ').slice(0, 90);
const fmt = (t: number) => new Date(t).toLocaleString(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Lo bien que funcionó una publicación (visualizaciones + interacciones de todas sus redes). */
const score = (p: Post) => Object.values(p.metrics ?? {}).reduce((s, m) => s + (m?.views ?? 0) + interactionsOf(m) * 10, 0);

/** Calendario → Listas automáticas: publicaciones que se reciclan solas en huecos fijos de la semana. */
export function AutolistsDialog({ onClose }: { onClose(): void }) {
  const { project, saveProject, projectPosts, removePosts } = useApp();
  const lists = project.autolists ?? [];
  const [editing, setEditing] = useState<AutoList | null>(null);

  const save = (l: AutoList) => {
    // Al cambiar una lista se rehacen sus copias futuras con la nueva configuración.
    removePosts(upcomingCopies(l, projectPosts).map((p) => p.id));
    saveProject((p) => {
      const cur = p.autolists ?? [];
      const next = { ...l, filledUntil: 0 };
      return { ...p, autolists: cur.some((x) => x.id === l.id) ? cur.map((x) => (x.id === l.id ? next : x)) : [...cur, next] };
    });
  };
  const remove = (l: AutoList) => {
    if (!confirm(`¿Borrar la lista «${l.name}»? Se quitan sus copias programadas; tus publicaciones originales no se tocan.`)) return;
    removePosts(upcomingCopies(l, projectPosts).map((p) => p.id));
    saveProject((p) => ({ ...p, autolists: (p.autolists ?? []).filter((x) => x.id !== l.id) }));
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal autolist-modal">
        <div className="modal-head">
          <h2 className="row gap">{editing && <button className="icon-btn" title="Volver" onClick={() => setEditing(null)}><ArrowLeft size={16} /></button>}<Repeat size={18} /> Listas automáticas</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        {editing ? <Editor list={editing} onCancel={() => setEditing(null)} onSave={(l) => { save(l); setEditing(null); }} /> : (
          <>
            <p className="muted small">Vuelve a publicar por turnos tus publicaciones que siempre funcionan (consejos, preguntas frecuentes, tu mejor vídeo…) en huecos fijos de la semana. Las copias se programan con {HORIZON_DAYS} días de antelación: las verás en el calendario y puedes cambiarlas o borrarlas.</p>
            <div className="autolists">
              {lists.map((l) => {
                const up = upcomingCopies(l, projectPosts);
                return (
                  <div key={l.id} className={'autolist' + (l.active ? '' : ' off')}>
                    <div className="grow">
                      <b>{l.name}</b>
                      <div className="muted small">
                        {l.postIds.length} {l.postIds.length === 1 ? 'publicación' : 'publicaciones'} · {l.slots.map((s) => `${DAY_NAMES[s.day].slice(0, 3)} ${s.time}`).join(', ') || 'sin huecos'}
                        {l.active && up[0] ? ` · próxima: ${fmt(up[0].scheduledAt!)}` : !l.active ? ' · en pausa' : ''}
                      </div>
                    </div>
                    <button className="btn sm ghost" title={l.active ? 'Pausar (quita las copias programadas)' : 'Reanudar'} onClick={() => save({ ...l, active: !l.active })}>{l.active ? <><Pause size={14} /> Pausar</> : <><Play size={14} /> Reanudar</>}</button>
                    <button className="btn sm" onClick={() => setEditing(l)}>Editar</button>
                    <button className="icon-btn danger" title="Borrar la lista" onClick={() => remove(l)}><Trash2 size={14} /></button>
                  </div>
                );
              })}
              {!lists.length && <p className="muted small center">Aún no tienes listas automáticas.</p>}
            </div>
            <div className="modal-foot">
              <span />
              <button className="btn primary" onClick={() => setEditing({ id: uid(), name: 'Contenido de fondo', postIds: [], slots: [{ day: 1, time: '18:00' }, { day: 4, time: '18:00' }], platforms: [], active: true, cursor: 0, createdAt: Date.now() })}>
                <Plus size={15} /> Nueva lista
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Editor({ list, onSave, onCancel }: { list: AutoList; onSave(l: AutoList): void; onCancel(): void }) {
  const { projectPosts } = useApp();
  const [l, setL] = useState(list);
  const [q, setQ] = useState('');
  const [day, setDay] = useState(0);
  const [time, setTime] = useState('10:00');
  const patch = (p: Partial<AutoList>) => setL((x) => ({ ...x, ...p }));
  // Originales (no copias automáticas), las que mejor funcionaron primero.
  const candidates = useMemo(() => {
    const nq = q.trim().toLowerCase();
    return projectPosts.filter((p) => !p.autolistId && p.platforms.length && (!nq || label(p).toLowerCase().includes(nq)))
      .sort((a, b) => Number(l.postIds.includes(b.id)) - Number(l.postIds.includes(a.id)) || score(b) - score(a) || b.updatedAt - a.updatedAt).slice(0, 60);
  }, [projectPosts, q, l.postIds]);
  const togglePost = (id: string) => patch({ postIds: l.postIds.includes(id) ? l.postIds.filter((x) => x !== id) : [...l.postIds, id] });
  const addSlot = () => { if (!l.slots.some((s) => s.day === day && s.time === time)) patch({ slots: [...l.slots, { day, time }].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time)) }); };
  const togglePlatform = (p: PlatformId) => patch({ platforms: l.platforms.includes(p) ? l.platforms.filter((x) => x !== p) : [...l.platforms, p] });
  const valid = l.name.trim() && l.postIds.length && l.slots.length;

  return (
    <>
      <div className="field"><label>Nombre</label><input value={l.name} onChange={(e) => patch({ name: e.target.value })} /></div>
      <div className="field">
        <label>Publicaciones que se reciclan <span className="muted small">· {l.postIds.length} elegidas, por turnos en este orden de selección</span></label>
        <div className="search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar publicación…" /></div>
        <div className="autolist-posts">
          {candidates.map((p) => (
            <label key={p.id} className={'onboard-item' + (l.postIds.includes(p.id) ? ' on' : '')}>
              <input type="checkbox" checked={l.postIds.includes(p.id)} onChange={() => togglePost(p.id)} />
              {l.postIds.includes(p.id) && <b className="turn">{l.postIds.indexOf(p.id) + 1}</b>}
              <span className="grow clamp1">{label(p)}</span>
              <span className="row gap-xs">{p.platforms.map((x) => <PlatformIcon key={x} id={x} size={12} />)}</span>
              {score(p) > 0 && <span className="muted small" title="Visualizaciones + interacciones">★</span>}
            </label>
          ))}
          {!candidates.length && <p className="muted small">No hay publicaciones con redes elegidas en este proyecto.</p>}
        </div>
      </div>
      <div className="field">
        <label>Huecos de la semana</label>
        <div className="chips slots">
          {l.slots.map((s, i) => (
            <span key={i} className="chip on">{DAY_NAMES[s.day]} {s.time}<button className="icon-btn" title="Quitar" onClick={() => patch({ slots: l.slots.filter((_, j) => j !== i) })}><X size={12} /></button></span>
          ))}
        </div>
        <div className="row gap wrap">
          <select value={day} onChange={(e) => setDay(Number(e.target.value))}>{DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={{ width: 'auto' }} />
          <button className="btn sm" onClick={addSlot}><Plus size={13} /> Añadir hueco</button>
        </div>
      </div>
      <div className="field">
        <label>Redes <span className="muted small">· vacío = las de cada publicación</span></label>
        <div className="chips">
          {PLATFORM_ORDER.map((p) => <button key={p} className={'chip' + (l.platforms.includes(p) ? ' on' : '')} onClick={() => togglePlatform(p)}><PlatformIcon id={p} size={13} /> {PLATFORMS[p].name}</button>)}
        </div>
      </div>
      <div className="modal-foot">
        <span className="muted small">Al guardar se rehacen las copias de los próximos {HORIZON_DAYS} días.</span>
        <div className="row gap">
          <button className="btn" onClick={onCancel}>Cancelar</button>
          <button className="btn primary" disabled={!valid} onClick={() => onSave({ ...l, name: l.name.trim() })}>Guardar lista</button>
        </div>
      </div>
    </>
  );
}
