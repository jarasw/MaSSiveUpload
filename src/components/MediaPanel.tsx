import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crop, Film, ImagePlus, Star, Trash2, Upload } from 'lucide-react';
import { fileToMedia, formatBytes, formatDuration, ratioLabel } from '../lib/media';
import type { MediaItem } from '../lib/types';

interface Props {
  media: MediaItem[];
  onChange(media: MediaItem[]): void;
  /** Abrir el recorte de una imagen. */
  onCrop?(m: MediaItem): void;
  /** Guardar en la biblioteca del proyecto (y si ya lo está). */
  onStar?(m: MediaItem): void;
  isStarred?(m: MediaItem): boolean;
  /** Permitir escribir el texto alternativo de cada imagen (por defecto sí). */
  withAlt?: boolean;
}

export function MediaPanel({ media, onChange, onCrop, onStar, isStarred, withAlt = true }: Props) {
  const [altFor, setAltFor] = useState<string | null>(null);
  const altItem = media.find((m) => m.id === altFor);
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function addFiles(files: FileList | File[]) {
    const list = [...files].filter((f) => /^(image|video)\//.test(f.type) || /\.(mp4|mov|webm|m4v|jpe?g|png|webp|gif)$/i.test(f.name));
    if (!list.length) return;
    setBusy(true);
    setErr('');
    const out: MediaItem[] = [];
    for (const f of list) {
      try {
        out.push(await fileToMedia(f));
      } catch (e) {
        setErr(`${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy(false);
    onChange([...media, ...out]);
  }

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= media.length) return;
    const copy = media.slice();
    [copy[i], copy[j]] = [copy[j], copy[i]];
    onChange(copy);
  };

  return (
    <div
      className={'media-panel' + (drag ? ' drag' : '')}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
    >
      <input ref={input} type="file" multiple hidden accept="image/*,video/*" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
      {media.length === 0 ? (
        <button className="dropzone" onClick={() => input.current?.click()}>
          <Upload size={28} />
          <strong>Arrastra aquí fotos o vídeos</strong>
          <span>o haz clic para elegir · JPG, PNG, WEBP, GIF, MP4, MOV, WEBM</span>
        </button>
      ) : (
        <div className="media-grid">
          {media.map((m, i) => (
            <div className="media-card" key={m.id}>
              <div className="media-thumb">
                {m.kind === 'video' ? (
                  m.poster ? <img src={m.poster} alt="" /> : <video src={m.url} muted preload="metadata" />
                ) : (
                  <img src={m.url} alt="" loading="lazy" decoding="async" />
                )}
                <span className="media-index">{i + 1}</span>
                {m.kind === 'video' && <span className="media-dur"><Film size={11} /> {formatDuration(m.duration)}</span>}
              </div>
              <div className="media-meta" title={m.name}>
                <span>{m.width}×{m.height} · {ratioLabel(m.width, m.height)}</span>
                <span className="muted">{formatBytes(m.size)}</span>
              </div>
              <div className="media-actions">
                <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} title="Mover a la izquierda"><ChevronLeft size={14} /></button>
                <button className="icon-btn" disabled={i === media.length - 1} onClick={() => move(i, 1)} title="Mover a la derecha"><ChevronRight size={14} /></button>
                {withAlt && m.kind === 'image' && (
                  <button className={'icon-btn alt-btn' + (m.alt?.trim() ? ' on' : '')} onClick={() => setAltFor(altFor === m.id ? null : m.id)}
                    title={m.alt?.trim() ? `Texto alternativo: ${m.alt}` : 'Añadir texto alternativo (accesibilidad y SEO)'}>ALT</button>
                )}
                {onCrop && m.kind === 'image' && <button className="icon-btn" onClick={() => onCrop(m)} title="Recortar"><Crop size={14} /></button>}
                {onStar && <button className={'icon-btn' + (isStarred?.(m) ? ' starred' : '')} onClick={() => onStar(m)} title={isStarred?.(m) ? 'Ya está en la biblioteca' : 'Guardar en la biblioteca del proyecto'}><Star size={14} /></button>}
                <button className="icon-btn danger" onClick={() => onChange(media.filter((x) => x.id !== m.id))} title="Quitar"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
          <button className="media-add" onClick={() => input.current?.click()} title="Añadir más">
            <ImagePlus size={22} />
            <span>Añadir</span>
          </button>
        </div>
      )}
      {altItem && (
        <div className="alt-editor">
          <label className="small">Texto alternativo de la imagen {media.indexOf(altItem) + 1}</label>
          <input autoFocus value={altItem.alt ?? ''} maxLength={500} placeholder="Describe lo que se ve, con naturalidad. Ej.: Tostada de aguacate y café con leche en una mesa de madera"
            onChange={(e) => onChange(media.map((x) => (x.id === altItem.id ? { ...x, alt: e.target.value } : x)))}
            onKeyDown={(e) => { if (e.key === 'Enter') setAltFor(null); }} />
          <span className="muted small">Lo usan los lectores de pantalla y los buscadores de Instagram, Pinterest, X y LinkedIn. Si encaja, incluye tu palabra clave.</span>
        </div>
      )}
      {busy && <div className="hint">Leyendo archivos…</div>}
      {err && <div className="hint error">{err}</div>}
    </div>
  );
}
