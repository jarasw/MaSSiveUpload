import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Globe2, MessageSquare, MoreHorizontal, Repeat2, Send, ThumbsUp, X as Close, Maximize2 } from 'lucide-react';
import type { MediaItem, Post, Profile } from '../lib/types';
import { platformText, platformTitle, resolvePostType } from '../lib/validate';
import { PLATFORMS } from '../data/platforms';
import { Avatar, MediaBox, RichText, useCarousel } from './common';

/** Imágenes de ejemplo para simular cuántas fotos lleva el post. */
function sampleMedia(n: number, real: MediaItem[]): MediaItem[] {
  const imgs = real.filter((m) => m.kind === 'image');
  return Array.from({ length: n }, (_, i) => imgs[i % Math.max(1, imgs.length)] ?? placeholder(i)).map((m, i) => ({ ...m, id: m.id + '-' + i }));
}

const HUES = [210, 340, 160, 40, 270, 190, 10];
function placeholder(i: number): MediaItem {
  const h = HUES[i % HUES.length];
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1080' height='1080'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${h},70%,55%)'/><stop offset='1' stop-color='hsl(${h + 40},70%,35%)'/></linearGradient></defs><rect width='100%' height='100%' fill='url(#g)'/><text x='50%' y='54%' font-family='Segoe UI,Arial' font-size='260' font-weight='700' fill='rgba(255,255,255,.85)' text-anchor='middle'>${i + 1}</text></svg>`;
  return { id: 'ph' + i, name: `ejemplo ${i + 1}`, kind: 'image', path: null, url: 'data:image/svg+xml,' + encodeURIComponent(svg), width: 1080, height: 1080, size: 0 };
}

export function LinkedInPreview({ post, profile, device, variant }: { post: Post; profile: Profile; device: 'mobile' | 'desktop'; variant: string }) {
  const type = resolvePostType('linkedin', post);
  const text = platformText('linkedin', post);
  const sim = /^n(\d+)$/.exec(variant);
  const truncate = device === 'mobile' ? 140 : PLATFORMS.linkedin.truncateAt;

  let body: ReactNode = null;
  if (sim) body = <LiImages media={sampleMedia(Number(sim[1]), post.media)} />;
  else if (type.id === 'images') body = <LiImages media={post.media.filter((m) => m.kind === 'image')} />;
  else if (type.id === 'video') body = <MediaBox m={post.media.find((m) => m.kind === 'video')} ratio={clampVideo(post.media.find((m) => m.kind === 'video'))} fit="cover" showDuration />;
  else if (type.id === 'document') body = <LiDocument media={post.media} title={platformTitle('linkedin', post) || 'Documento'} />;

  return (
    <div className={'pv li ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <div className="li-card">
        <div className="li-head">
          <Avatar profile={profile} size={48} />
          <div className="grow">
            <strong>{profile.name}</strong> <span className="li-muted">· 1er</span>
            <div className="li-muted clamp1">{profile.headline || 'Tu titular profesional'}</div>
            <div className="li-muted row gap-xs">1 min · <Globe2 size={12} /></div>
          </div>
          <MoreHorizontal size={20} className="li-muted" />
          <Close size={20} className="li-muted" />
        </div>
        <div className="li-text">
          <RichText text={text} limit={truncate} moreLabel="…más" ellipsis="" linkColor="#0a66c2" />
        </div>
        {body}
        <div className="li-social">
          <span className="li-reacts"><i className="r1">👍</i><i className="r2">❤️</i><i className="r3">👏</i> 128</span>
          <span>12 comentarios · 4 veces compartido</span>
        </div>
        <div className="li-actions">
          <span><ThumbsUp size={18} /> Recomendar</span>
          <span><MessageSquare size={18} /> Comentar</span>
          <span><Repeat2 size={18} /> Compartir</span>
          <span><Send size={18} /> Enviar</span>
        </div>
      </div>
    </div>
  );
}

function clampVideo(m?: MediaItem) {
  if (!m) return 16 / 9;
  return Math.min(16 / 9, Math.max(9 / 16, m.width / m.height));
}

/** Distribución de LinkedIn según el número de imágenes. */
function LiImages({ media }: { media: MediaItem[] }) {
  const n = media.length;
  if (n === 0) return null;
  if (n === 1) {
    const m = media[0];
    const r = Math.min(1.91, Math.max(0.8, m.width / m.height));
    return <div className="li-media"><MediaBox m={m} ratio={r} /></div>;
  }
  if (n === 2) {
    return <div className="li-media li-g2">{media.map((m) => <MediaBox key={m.id} m={m} ratio={0.8} />)}</div>;
  }
  if (n === 3 || n === 4) {
    return (
      <div className="li-media li-gtop">
        <MediaBox m={media[0]} ratio={1.91} />
        <div className={'li-row n' + (n - 1)}>{media.slice(1).map((m) => <MediaBox key={m.id} m={m} ratio={1} />)}</div>
      </div>
    );
  }
  const extra = n - 5;
  return (
    <div className="li-media li-g5">
      <div className="li-row n2">{media.slice(0, 2).map((m) => <MediaBox key={m.id} m={m} ratio={1} />)}</div>
      <div className="li-row n3">
        {media.slice(2, 5).map((m, i) => (
          <MediaBox key={m.id} m={m} ratio={1}>{i === 2 && extra > 0 && <span className="li-more">+{extra}</span>}</MediaBox>
        ))}
      </div>
    </div>
  );
}

function LiDocument({ media, title }: { media: MediaItem[]; title: string }) {
  const pages = media.filter((m) => m.kind === 'image');
  const c = useCarousel(pages.length);
  return (
    <div className="li-doc">
      <div className="li-doc-bar"><span className="clamp1">{title} · {pages.length} páginas</span><Maximize2 size={14} /></div>
      <div className="li-doc-page">
        <MediaBox m={pages[c.i]} ratio={0.8} fit="contain" />
        {c.i > 0 && <button className="car-btn left" onClick={c.prev}><ChevronLeft size={16} /></button>}
        {c.i < pages.length - 1 && <button className="car-btn right" onClick={c.next}><ChevronRight size={16} /></button>}
      </div>
      <div className="li-doc-foot">{c.i + 1} / {pages.length || 1}<div className="li-doc-progress"><i style={{ width: ((c.i + 1) / Math.max(1, pages.length)) * 100 + '%' }} /></div></div>
    </div>
  );
}
