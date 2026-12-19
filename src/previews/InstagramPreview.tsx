import { Bookmark, ChevronLeft, ChevronRight, Heart, Home, MessageCircle, MoreHorizontal, Music2, PlusSquare, Search, Send, Clapperboard, Camera, Grid3x3, X as Close } from 'lucide-react';
import type { Post, Profile } from '../lib/types';
import { useAccountFeed } from '../lib/feed';
import { platformText, resolvePostType } from '../lib/validate';
import { PLATFORMS } from '../data/platforms';
import { FeedImg, Avatar, MediaBox, RichText, SafeZoneOverlay, coverOf, useCarousel, VerifiedBadge } from './common';

const IG_RING = 'linear-gradient(45deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5)';

export function InstagramPreview({ post, profile, variant, safe }: { post: Post; profile: Profile; variant: string; safe: boolean }) {
  const type = resolvePostType('instagram', post);
  if (variant === 'grid') return <IgGrid post={post} profile={profile} />;
  if (type.id === 'reel') return <IgReel post={post} profile={profile} safe={safe} />;
  if (type.id === 'story') return <IgStory post={post} profile={profile} safe={safe} />;
  return <IgFeed post={post} profile={profile} />;
}

function IgTopBar() {
  return (
    <div className="ig-top">
      <span className="ig-logo">Instagram</span>
      <div className="row gap"><Heart size={24} /><MessageCircle size={24} /></div>
    </div>
  );
}

function IgBottomBar({ profile }: { profile: Profile }) {
  return (
    <div className="ig-bottom">
      <Home size={25} /><Search size={25} /><PlusSquare size={25} /><Clapperboard size={25} /><Avatar profile={profile} size={26} />
    </div>
  );
}

function IgFeed({ post, profile }: { post: Post; profile: Profile }) {
  const items = post.media.length ? post.media : [];
  const c = useCarousel(items.length);
  const first = items[0];
  // Instagram recorta todo el carrusel a la proporción del primero, entre 3:4 y 1.91:1.
  const r = first ? Math.min(1.91, Math.max(0.75, first.width / first.height)) : 0.8;
  const text = platformText('instagram', post);
  return (
    <div className="pv ig phone">
      <IgTopBar />
      <div className="ig-stories">
        {[profile.name, 'amigo_1', 'marca', 'viajes', 'diseño'].map((n, i) => (
          <div key={i} className="ig-story-bubble">
            {i === 0 ? <Avatar profile={profile} size={58} ring={IG_RING} /> : <div className="pv-ring" style={{ background: IG_RING, padding: 2, borderRadius: '50%' }}><div className="ig-fake-av" /></div>}
            <span>{i === 0 ? 'Tu historia' : n}</span>
          </div>
        ))}
      </div>
      <div className="ig-post-head">
        <Avatar profile={profile} size={32} ring={IG_RING} />
        <div className="grow">
          <div className="row gap-xs"><strong>{profile.handle}</strong>{profile.verified && <VerifiedBadge color="#0095f6" size={13} />}</div>
        </div>
        <MoreHorizontal size={20} />
      </div>
      <div className="ig-media-wrap">
        <MediaBox m={items[c.i]} ratio={r} />
        {items.length > 1 && (
          <>
            <span className="ig-counter">{c.i + 1}/{items.length}</span>
            {c.i > 0 && <button className="car-btn left" onClick={c.prev}><ChevronLeft size={16} /></button>}
            {c.i < items.length - 1 && <button className="car-btn right" onClick={c.next}><ChevronRight size={16} /></button>}
          </>
        )}
      </div>
      <div className="ig-actions">
        <Heart size={24} /><MessageCircle size={24} /><Send size={23} />
        {items.length > 1 && (
          <div className="ig-dots">{items.slice(0, 20).map((_, i) => <i key={i} className={i === c.i ? 'on' : ''} />)}</div>
        )}
        <Bookmark size={24} className="push" />
      </div>
      <div className="ig-caption">
        <strong className="ig-likes">1.284 Me gusta</strong>
        <RichText text={text} limit={PLATFORMS.instagram.truncateAt} moreLabel="más" linkColor="#e0f1ff" prefix={<strong>{profile.handle} </strong>} />
        <span className="muted-ig">Ver los 48 comentarios</span>
        <span className="muted-ig tiny">Hace 1 minuto</span>
      </div>
      <IgBottomBar profile={profile} />
    </div>
  );
}

function IgReel({ post, profile, safe }: { post: Post; profile: Profile; safe: boolean }) {
  const v = post.media.find((m) => m.kind === 'video') ?? post.media[0];
  const text = platformText('instagram', post);
  return (
    <div className="pv ig phone full">
      <MediaBox m={v} ratio={9 / 16} className="reel-media" />
      {safe && <SafeZoneOverlay top={220} bottom={420} left={60} right={140} />}
      <div className="reel-top"><strong>Reels</strong><Camera size={24} /></div>
      <div className="reel-rail">
        <div><Heart size={27} /><span>12,4 mil</span></div>
        <div><MessageCircle size={27} /><span>218</span></div>
        <div><Send size={25} /><span>1.023</span></div>
        <div><MoreHorizontal size={24} /></div>
        <div className="reel-audio"><Avatar profile={profile} size={26} square /></div>
      </div>
      <div className="reel-bottom">
        <div className="row gap-xs"><Avatar profile={profile} size={30} /><strong>{profile.handle}</strong>{profile.verified && <VerifiedBadge color="#0095f6" size={13} />}<span className="reel-follow">Seguir</span></div>
        <RichText text={text} limit={60} moreLabel="más" ellipsis="… " lines={2} />
        <div className="reel-music"><Music2 size={12} /> {profile.handle} · Audio original</div>
      </div>
      <IgBottomBar profile={profile} />
    </div>
  );
}

function IgStory({ post, profile, safe }: { post: Post; profile: Profile; safe: boolean }) {
  const m = post.media[0];
  return (
    <div className="pv ig phone full story">
      <MediaBox m={m} ratio={9 / 16} className="reel-media" />
      {safe && <SafeZoneOverlay top={250} bottom={250} left={60} right={60} />}
      <div className="story-bars"><i className="on" /></div>
      <div className="story-head"><Avatar profile={profile} size={32} /><strong>{profile.handle}</strong><span>1 min</span><MoreHorizontal size={20} className="push" /><Close size={22} /></div>
      <div className="story-reply"><span>Enviar mensaje</span><Heart size={24} /><Send size={22} /></div>
    </div>
  );
}

function IgGrid({ post, profile }: { post: Post; profile: Profile }) {
  const cover = coverOf(post.media, post.thumbnail);
  const type = resolvePostType('instagram', post);
  const { acc, cells } = useAccountFeed('instagram', post);
  const st = acc?.stats;
  return (
    <div className="pv ig phone">
      <div className="ig-top"><strong className="row gap-xs">{profile.handle}{profile.verified && <VerifiedBadge color="#0095f6" size={14} />}</strong><div className="row gap"><PlusSquare size={24} /><MoreHorizontal size={24} /></div></div>
      <div className="ig-profile">
        <Avatar profile={profile} size={84} ring={IG_RING} />
        <div className="ig-stats"><div><strong>{st?.posts ?? '—'}</strong>publicaciones</div><div><strong>{st?.followers ?? '—'}</strong>seguidores</div><div><strong>{st?.following ?? '—'}</strong>seguidos</div></div>
      </div>
      <div className="ig-bio"><strong>{profile.name}</strong><RichText text={profile.bio || 'Tu bio aparecerá aquí (máx. 150 caracteres).'} /></div>
      <div className="ig-prof-btns"><span>Editar perfil</span><span>Compartir perfil</span></div>
      <div className="ig-grid-tabs"><Grid3x3 size={22} className="on" /><Clapperboard size={22} /></div>
      <div className="ig-grid">
        <div className="ig-cell">
          <MediaBox m={cover} ratio={3 / 4} playable={false} />
          {type.id === 'carousel' && <span className="ig-cell-icon">❐</span>}
          {type.id === 'reel' && <Clapperboard size={16} className="ig-cell-icon" />}
        </div>
        {cells.slice(0, 14).map((c) => (
          <div key={c.key} className="ig-cell">
            <FeedImg src={c.img} />
            {c.kind === 'carousel' && <span className="ig-cell-icon">❐</span>}
            {(c.kind === 'reel' || c.kind === 'video') && <Clapperboard size={16} className="ig-cell-icon" />}
          </div>
        ))}
        {Array.from({ length: Math.max(0, 8 - cells.length) }).map((_, i) => <div key={i} className="ig-cell ghost" />)}
      </div>
    </div>
  );
}
