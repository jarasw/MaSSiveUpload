import { useRef, useState } from 'react';
import { Camera, ImageUp, X } from 'lucide-react';
import { captureFrame, dataUrlToMedia, fileToMedia, formatDuration, imageSize, ratioLabel } from '../lib/media';
import type { MediaItem } from '../lib/types';

interface Props {
  video: MediaItem | undefined;
  thumbnail: MediaItem | null;
  onChange(t: MediaItem | null): void;
}

/** Miniatura / portada: subir una imagen o capturar un fotograma del vídeo. */
export function ThumbnailPicker({ video, thumbnail, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [t, setT] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function capture() {
    if (!video) return;
    setBusy(true);
    setErr('');
    try {
      const data = await captureFrame(video.url, t);
      const { width, height } = await imageSize(data);
      onChange(dataUrlToMedia(data, `fotograma-${Math.round(t)}s.jpg`, width, height));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="thumb-picker">
      <div className="thumb-preview">
        {thumbnail ? (
          <>
            <img src={thumbnail.url} alt="Miniatura" />
            <button className="icon-btn thumb-remove" onClick={() => onChange(null)} title="Quitar miniatura"><X size={14} /></button>
            <span className="thumb-dim">{thumbnail.width}×{thumbnail.height} · {ratioLabel(thumbnail.width, thumbnail.height)}</span>
          </>
        ) : (
          <span className="muted">Sin miniatura<br /><small>YouTube 1280×720 · Reels/TikTok 1080×1920</small></span>
        )}
      </div>
      <div className="thumb-tools">
        <input ref={input} type="file" accept="image/*" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onChange(await fileToMedia(f));
        }} />
        <button className="btn sm" onClick={() => input.current?.click()}><ImageUp size={15} /> Subir imagen</button>
        {video && (
          <div className="frame-pick">
            <input type="range" min={0} max={Math.max(0.1, video.duration ?? 1)} step={0.1} value={t} onChange={(e) => setT(Number(e.target.value))} />
            <button className="btn sm" disabled={busy} onClick={capture}><Camera size={15} /> Usar fotograma {formatDuration(t) || '0:00'}</button>
          </div>
        )}
        {err && <span className="hint error">{err}</span>}
      </div>
    </div>
  );
}
