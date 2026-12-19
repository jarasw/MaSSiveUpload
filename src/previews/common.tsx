import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Play } from 'lucide-react';
import type { MediaItem, Profile } from '../lib/types';
import { formatDuration } from '../lib/media';

/** Texto con hashtags, menciones y enlaces resaltados, truncado como en cada red. */
export function RichText({ text, limit, moreLabel = 'más', linkColor, prefix, lines, ellipsis = '… ' }: {
  text: string;
  limit?: number;
  moreLabel?: string;
  linkColor?: string;
  prefix?: ReactNode;
  lines?: number;
  ellipsis?: string;
}) {
  const [open, setOpen] = useState(false);
  const chars = [...text];
  const cut = !open && limit != null && chars.length > limit;
  const shown = cut ? chars.slice(0, limit).join('').replace(/\s+\S*$/, '') : text;
  const style: CSSProperties | undefined = lines && !open ? { WebkitLineClamp: lines, display: '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined;
  return (
    <div className="rt" style={style}>
      {prefix}
      {highlight(shown, linkColor)}
      {cut && (
        <>
          {ellipsis}
          <button className="rt-more" onClick={() => setOpen(true)}>{moreLabel}</button>
        </>
      )}
    </div>
  );
}

export function highlight(text: string, color?: string) {
  const parts = text.split(/((?:^|(?<=\s))[#@][\p{L}\p{N}_]+|https?:\/\/[^\s]+)/gu);
  return parts.map((p, i) =>
    /^[#@][\p{L}\p{N}_]+$/u.test(p) || /^https?:\/\//.test(p) ? (
      <span key={i} className="rt-link" style={color ? { color } : undefined}>
        {/^https?:\/\//.test(p) ? p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 26) + (p.length > 34 ? '…' : '') : p}
      </span>
    ) : (
      p
    ),
  );
}

export function Avatar({ profile, size = 32, ring, square }: { profile: Profile; size?: number; ring?: string; square?: boolean }) {
  const st: CSSProperties = { width: size, height: size, borderRadius: square ? size * 0.18 : '50%' };
  const inner = profile.avatar ? (
    <img src={profile.avatar.url} alt="" style={st} className="pv-avatar" />
  ) : (
    <div className="pv-avatar placeholder" style={{ ...st, fontSize: size * 0.42 }}>{(profile.name || '?').slice(0, 1).toUpperCase()}</div>
  );
  if (!ring) return inner;
  return <div className="pv-ring" style={{ background: ring, padding: 2, borderRadius: '50%' }}><div style={{ padding: 2, borderRadius: '50%', background: 'var(--pv-bg)' }}>{inner}</div></div>;
}

/** Caja con proporción fija que recorta (cover) igual que las redes. */
export function MediaBox({ m, ratio, fit = 'cover', rounded, className, showDuration, playable = true, style, children }: {
  m?: MediaItem | null;
  ratio?: number;
  fit?: 'cover' | 'contain';
  rounded?: number;
  className?: string;
  showDuration?: boolean;
  playable?: boolean;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const [playing, setPlaying] = useState(false);
  const vref = useRef<HTMLVideoElement>(null);
  const st: CSSProperties = { aspectRatio: ratio ? String(ratio) : undefined, borderRadius: rounded, ...style };
  if (!m) {
    return <div className={'pv-media empty ' + (className ?? '')} style={st}>{children}<span>Sin archivo</span></div>;
  }
  return (
    <div className={'pv-media ' + (className ?? '')} style={st}>
      {m.kind === 'video' ? (
        <>
          <video
            ref={vref}
            src={m.url}
            poster={m.poster}
            muted
            loop
            playsInline
            preload="none"
            style={{ objectFit: fit }}
            onClick={() => {
              if (!playable || !vref.current) return;
              if (vref.current.paused) { vref.current.play(); setPlaying(true); } else { vref.current.pause(); setPlaying(false); }
            }}
          />
          {!playing && playable && <span className="pv-play"><Play size={22} fill="#fff" /></span>}
          {showDuration && m.duration ? <span className="pv-duration">{formatDuration(m.duration)}</span> : null}
        </>
      ) : (
        <img src={m.url} alt="" loading="lazy" decoding="async" style={{ objectFit: fit }} />
      )}
      {children}
    </div>
  );
}

/** Imagen de portada: miniatura si existe, si no el fotograma/primer archivo. */
export function coverOf(media: MediaItem[], thumb: MediaItem | null): MediaItem | null {
  if (thumb) return thumb;
  const first = media[0];
  if (!first) return null;
  if (first.kind === 'video' && first.poster) return { ...first, kind: 'image', url: first.poster };
  return first;
}

/** Zona segura superpuesta (en % de la pantalla). */
export function SafeZoneOverlay({ top, bottom, left, right, h = 1920, w = 1080 }: { top: number; bottom: number; left: number; right: number; h?: number; w?: number }) {
  return (
    <div className="pv-safe" aria-hidden>
      <i style={{ top: 0, left: 0, right: 0, height: (top / h) * 100 + '%' }} />
      <i style={{ bottom: 0, left: 0, right: 0, height: (bottom / h) * 100 + '%' }} />
      <i style={{ top: (top / h) * 100 + '%', bottom: (bottom / h) * 100 + '%', left: 0, width: (left / w) * 100 + '%' }} />
      <i style={{ top: (top / h) * 100 + '%', bottom: (bottom / h) * 100 + '%', right: 0, width: (right / w) * 100 + '%' }} />
    </div>
  );
}

/** Escala la vista previa para que quepa en el ancho disponible sin perder proporciones. */
export function FitWidth({ width, children, max = 1 }: { width: number; children: ReactNode; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setZoom(Math.min(max, e.contentRect.width / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, max]);
  return (
    <div ref={ref} className="fit-width">
      <div style={{ width, zoom }}>{children}</div>
    </div>
  );
}

export function useCarousel(count: number) {
  const [i, setI] = useState(0);
  useEffect(() => { if (i >= count) setI(Math.max(0, count - 1)); }, [count, i]);
  return { i, prev: () => setI((x) => Math.max(0, x - 1)), next: () => setI((x) => Math.min(count - 1, x + 1)), set: setI };
}

export function VerifiedBadge({ color = '#1d9bf0', size = 16 }: { color?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ flex: 'none' }} aria-label="Verificado">
      <path fill={color} d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" />
      <path fill="#fff" d="m10.54 16.2-3.74-3.74 1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36z" />
    </svg>
  );
}

export const fmtCount = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '') + ' mil' : String(n));

/** Imagen ya publicada (de tu cuenta o de un competidor). */
export function FeedImg({ src, className }: { src: string | null; className?: string }) {
  return src ? <img className={'feed-img ' + (className ?? '')} src={src} alt="" loading="lazy" draggable={false} /> : <div className={'feed-img empty ' + (className ?? '')} />;
}
