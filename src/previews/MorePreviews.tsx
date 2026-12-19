// Vistas previas de Bluesky, Threads, Facebook y Pinterest.
import { Ellipsis, Globe2, Heart, MessageCircle, MoreHorizontal, Repeat2, Search, Send, Share, ThumbsUp, Upload } from 'lucide-react';
import type { MediaItem, Post, Profile } from '../lib/types';
import { platformText, platformTitle, resolvePostType } from '../lib/validate';
import { PLATFORMS } from '../data/platforms';
import { Avatar, MediaBox, RichText, coverOf } from './common';

type P = { post: Post; profile: Profile; device: 'mobile' | 'desktop' };

const images = (post: Post) => post.media.filter((m) => m.kind === 'image');
const video = (post: Post) => post.media.find((m) => m.kind === 'video');
const ratioOf = (m: MediaItem, min = 0.75, max = 2) => Math.min(max, Math.max(min, m.width / m.height || 1));

/* ---------------- Bluesky ---------------- */
export function BlueskyPreview({ post, profile, device }: P) {
  const type = resolvePostType('bluesky', post);
  const text = platformText('bluesky', post);
  const media = type.id === 'video' ? [video(post)!].filter(Boolean) : type.id === 'images' ? images(post).slice(0, 4) : [];
  const handle = profile.handle.includes('.') ? profile.handle : `${profile.handle || 'tu-usuario'}.bsky.social`;
  return (
    <div className={'pv bs ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <div className="bs-top"><span className="bs-logo">🦋</span><div className="bs-tabs"><span className="on">Discover</span><span>Following</span></div></div>
      <article className="bs-post">
        <Avatar profile={profile} size={42} />
        <div className="bs-body">
          <div className="bs-head"><strong>{profile.name}</strong><span className="bs-muted">@{handle} · 1m</span></div>
          <RichText text={text || 'Tu post (máx. 300 caracteres)'} linkColor="#1185fe" />
          {media.length === 1 && <div className="bs-media"><MediaBox m={media[0]} ratio={ratioOf(media[0], 0.6, 2)} showDuration /></div>}
          {media.length > 1 && (
            <div className={'bs-media grid n' + media.length}>
              {media.map((m) => <MediaBox key={m.id} m={m} />)}
            </div>
          )}
          <div className="bs-actions">
            <span><MessageCircle size={17} /> 3</span>
            <span><Repeat2 size={18} /> 12</span>
            <span><Heart size={17} /> 48</span>
            <span><Ellipsis size={17} /></span>
          </div>
        </div>
      </article>
      <article className="bs-post ghost-post"><div className="ghost-av" /><div className="bs-body"><div className="ghost-line" /><div className="ghost-line short" /></div></article>
    </div>
  );
}

/* ---------------- Threads ---------------- */
export function ThreadsPreview({ post, profile, device }: P) {
  const type = resolvePostType('threads', post);
  const text = platformText('threads', post);
  const media = type.id === 'media' ? post.media.slice(0, 20) : [];
  return (
    <div className={'pv th ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <div className="th-top"><span className="th-logo">@</span></div>
      <div className="th-tabs"><span className="on">Para ti</span><span>Siguiendo</span></div>
      <article className="th-post">
        <div className="th-left"><Avatar profile={profile} size={36} /></div>
        <div className="th-body">
          <div className="th-head"><strong>{profile.handle || 'tu_usuario'}</strong><span className="th-muted">1 min</span><MoreHorizontal size={18} className="th-muted push" /></div>
          <RichText text={text || 'Tu post (máx. 500 caracteres)'} linkColor="#77b5fe" />
          {media.length === 1 && <div className="th-media one"><MediaBox m={media[0]} ratio={ratioOf(media[0], 0.75, 1.91)} showDuration /></div>}
          {media.length > 1 && (
            <div className="th-media row-scroll">
              {media.map((m) => <div key={m.id} className="th-tile" style={{ aspectRatio: String(ratioOf(m, 0.75, 1.5)) }}><MediaBox m={m} /></div>)}
            </div>
          )}
          <div className="th-actions"><Heart size={19} /><MessageCircle size={19} /><Repeat2 size={20} /><Send size={18} /></div>
        </div>
      </article>
      <article className="th-post ghost-post"><div className="th-left"><div className="ghost-av" /></div><div className="th-body"><div className="ghost-line" /><div className="ghost-line short" /></div></article>
    </div>
  );
}

/* ---------------- Facebook ---------------- */
export function FacebookPreview({ post, profile, device }: P) {
  const type = resolvePostType('facebook', post);
  const text = platformText('facebook', post);
  const imgs = images(post);
  const v = video(post);
  return (
    <div className={'pv fb ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <div className="fb-top"><span className="fb-logo">facebook</span><div className="row gap-xs push"><i className="fb-round"><Search size={16} /></i><i className="fb-round"><MessageCircle size={16} /></i></div></div>
      <div className="fb-card">
        <div className="fb-head">
          <Avatar profile={profile} size={40} />
          <div className="grow">
            <strong>{profile.name}</strong>
            <div className="fb-muted row gap-xs">Ahora · <Globe2 size={11} /></div>
          </div>
          <MoreHorizontal size={20} className="fb-muted" />
        </div>
        <div className="fb-text"><RichText text={text || 'Tu publicación…'} limit={device === 'mobile' ? PLATFORMS.facebook.truncateAt : 480} moreLabel="Ver más" ellipsis="… " linkColor="#0866ff" /></div>
        {type.id === 'video' && v && <MediaBox m={v} ratio={ratioOf(v, 0.8, 16 / 9)} showDuration />}
        {type.id === 'images' && <FbMosaic media={imgs} />}
        <div className="fb-social"><span><i className="fb-like">👍</i><i>❤️</i> 86</span><span>9 comentarios · 3 veces compartido</span></div>
        <div className="fb-actions"><span><ThumbsUp size={18} /> Me gusta</span><span><MessageCircle size={18} /> Comentar</span><span><Share size={18} /> Compartir</span></div>
      </div>
    </div>
  );
}

function FbMosaic({ media }: { media: MediaItem[] }) {
  if (media.length === 1) return <MediaBox m={media[0]} ratio={ratioOf(media[0], 0.8, 1.91)} />;
  const shown = media.slice(0, 5);
  const extra = media.length - shown.length;
  return (
    <div className={'fb-mosaic n' + shown.length}>
      {shown.map((m, i) => (
        <div key={m.id} className="fb-cell">
          <MediaBox m={m} />
          {extra > 0 && i === shown.length - 1 && <span className="fb-more">+{extra}</span>}
        </div>
      ))}
    </div>
  );
}

/* ---------------- Pinterest ---------------- */
const PIN_SHAPES = [1.5, 1.25, 1.8, 1, 1.4, 1.6, 1.2];

export function PinterestPreview({ post, profile, device, variant }: P & { variant: string }) {
  const cover = resolvePostType('pinterest', post).id === 'video' ? video(post) : coverOf(post.media, post.thumbnail);
  const title = platformTitle('pinterest', post);
  const text = platformText('pinterest', post);
  if (variant === 'pin') {
    return (
      <div className={'pv pi ' + (device === 'mobile' ? 'phone' : 'desk')}>
        <div className="pi-detail">
          <div className="pi-detail-img"><MediaBox m={cover} ratio={cover ? ratioOf(cover, 0.5, 1.2) : 2 / 3} showDuration /></div>
          <div className="pi-detail-info">
            <div className="row gap"><Upload size={20} /><MoreHorizontal size={20} /><span className="pi-save push">Guardar</span></div>
            <h3 className="pi-title">{title || 'Título del pin (con tu palabra clave)'}</h3>
            <RichText text={text} limit={PLATFORMS.pinterest.truncateAt * 3} moreLabel="más" />
            <div className="row gap-xs pi-author"><Avatar profile={profile} size={32} /><b>{profile.name}</b></div>
          </div>
        </div>
      </div>
    );
  }
  const cols = device === 'mobile' ? 2 : 4;
  const ghosts = PIN_SHAPES.slice(0, device === 'mobile' ? 5 : 11 - 4);
  const tiles = [{ mine: true, r: cover ? 1 / ratioOf(cover, 0.5, 1.2) : 1.5 }, ...ghosts.map((r) => ({ mine: false, r }))];
  return (
    <div className={'pv pi ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <div className="pi-top"><span className="pi-logo">P</span><div className="pi-search"><Search size={16} /> Buscar</div></div>
      <div className="pi-grid" style={{ columnCount: cols }}>
        {tiles.map((t, i) => (
          <div key={i} className={'pi-tile' + (t.mine ? '' : ' ghost')}>
            <div className="pi-img" style={{ aspectRatio: String(1 / t.r) }}>{t.mine && <MediaBox m={cover} showDuration />}</div>
            {t.mine ? <div className="pi-cap clamp2">{title || 'Título del pin'}</div> : <div className="ghost-line short" />}
            {t.mine && <div className="row gap-xs pi-cap-author"><Avatar profile={profile} size={20} /> {profile.name}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
