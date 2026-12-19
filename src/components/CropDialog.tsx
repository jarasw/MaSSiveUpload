import { useMemo, useRef, useState } from 'react';
import { Crop, Loader2, X } from 'lucide-react';
import { cropMedia } from '../lib/media';
import { cropRect, ratioName, type CropTarget } from '../lib/productivity';
import { PLATFORMS } from '../data/platforms';
import type { MediaItem } from '../lib/types';

const COMMON = [1, 4 / 5, 9 / 16, 16 / 9, 1.91];

/** Recortar una imagen: eliges la proporción y arrastras para encuadrar. */
export function CropDialog({ media, targets, onClose, onDone }: { media: MediaItem; targets: CropTarget[]; onClose(): void; onDone(item: MediaItem, replace: boolean): void }) {
  const options = useMemo(() => {
    const list: { ratio: number; label: string; hint?: string }[] = targets.map((t) => ({ ratio: t.ratio, label: t.label, hint: t.platforms.map((p) => PLATFORMS[p].name).join(', ') }));
    for (const r of COMMON) if (!list.some((x) => Math.abs(x.ratio - r) < 0.02)) list.push({ ratio: r, label: ratioName(r) });
    return list;
  }, [targets]);
  const [ratio, setRatio] = useState(options[0].ratio);
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);

  const W = media.width, H = media.height;
  const rect = cropRect(W, H, ratio, focus);
  const pct = { left: (rect.x / W) * 100 + '%', top: (rect.y / H) * 100 + '%', width: (rect.w / W) * 100 + '%', height: (rect.h / H) * 100 + '%' };
  const move = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setFocus({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) });
  };

  const run = async (replace: boolean) => {
    setBusy(true);
    setErr('');
    try {
      onDone(await cropMedia(media, rect, ratioName(ratio).replace(/[^\d]+/g, 'x').replace(/x$/, '')), replace);
      onClose();
    } catch (e) {
      setErr('No se pudo recortar: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal crop-modal">
        <div className="modal-head">
          <h2 className="card-title"><Crop size={16} /> Recortar imagen</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        <div className="chips">
          {options.map((o) => (
            <button key={o.label} className={'chip' + (Math.abs(o.ratio - ratio) < 0.001 ? ' on' : '')} onClick={() => setRatio(o.ratio)} title={o.hint}>
              {o.label}{o.hint && <span className="muted small"> · {o.hint}</span>}
            </button>
          ))}
        </div>
        <div className="crop-stage">
          <div className="crop-box" ref={box} style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, calc(56vh * ${W / H}))` }}
            onPointerDown={(e) => { drag.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e); }}
            onPointerMove={(e) => drag.current && move(e)} onPointerUp={() => { drag.current = false; }}>
            <img src={media.url} alt="" draggable={false} />
            <div className="crop-rect" style={pct} />
          </div>
        </div>
        <p className="muted small">Arrastra sobre la imagen para elegir qué parte se queda. Resultado: {rect.w}×{rect.h} px. La original no se toca.</p>
        {err && <p className="hint error">{err}</p>}
        <div className="modal-foot">
          <span />
          <div className="row gap-xs">
            <button className="btn" disabled={busy} onClick={() => run(false)}>Añadir como copia</button>
            <button className="btn primary" disabled={busy} onClick={() => run(true)}>{busy ? <Loader2 size={15} className="spin" /> : <Crop size={15} />} Recortar y sustituir</button>
          </div>
        </div>
      </div>
    </div>
  );
}
