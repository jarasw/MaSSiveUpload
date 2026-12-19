import { Bookmark, Heart, Home, Inbox, MessageCircleMore, Music2, Plus, Search, Share2, Users, UserRound } from 'lucide-react';
import type { Post, Profile } from '../lib/types';
import { useAccountFeed } from '../lib/feed';
import { platformText, platformTitle, resolvePostType } from '../lib/validate';
import { FeedImg, Avatar, MediaBox, RichText, SafeZoneOverlay, coverOf, useCarousel, VerifiedBadge } from './common';

export function TikTokPreview({ post, profile, variant, safe }: { post: Post; profile: Profile; variant: string; safe: boolean }) {
  if (variant === 'grid') return <TtGrid post={post} profile={profile} />;
  return <TtFeed post={post} profile={profile} safe={safe} />;
}

function TtFeed({ post, profile, safe }: { post: Post; profile: Profile; safe: boolean }) {
  const type = resolvePostType('tiktok', post);
  const photos = type.id === 'photo' ? post.media.filter((m) => m.kind === 'image') : [];
  const c = useCarousel(photos.length);
  const m = type.id === 'photo' ? photos[c.i] : post.media.find((x) => x.kind === 'video');
  const text = platformText('tiktok', post);
  const title = platformTitle('tiktok', post);
  return (
    <div className="pv tt phone full">
      <MediaBox m={m} ratio={9 / 16} className="reel-media" fit={type.id === 'photo' ? 'contain' : 'cover'} />
      {type.id === 'photo' && photos.length > 1 && (
        <div className="tt-photo-nav" onClick={(e) => { const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); (e.clientX - r.left < r.width / 2 ? c.prev : c.next)(); }} />
      )}
      {safe && <SafeZoneOverlay top={150} bottom={480} left={60} right={150} />}
      <div className="tt-top">
        <span className="tt-live">LIVE</span>
        <span className="muted-tt">Explorar</span>
        <span className="muted-tt">Siguiendo</span>
        <strong className="tt-active">Para ti</strong>
        <Search size={22} />
      </div>
      <div className="tt-rail">
        <div className="tt-av"><Avatar profile={profile} size={46} /><span className="tt-plus"><Plus size={12} strokeWidth={3} /></span></div>
        <div><Heart size={31} fill="#fff" /><span>24,6 mil</span></div>
        <div><MessageCircleMore size={30} fill="#fff" stroke="#000" strokeWidth={1} /><span>312</span></div>
        <div><Bookmark size={29} fill="#fff" /><span>1.840</span></div>
        <div><Share2 size={28} /><span>905</span></div>
        <div className="tt-disc"><Avatar profile={profile} size={26} /></div>
      </div>
      <div className="tt-bottom">
        <div className="row gap-xs"><strong>{profile.name || profile.handle}</strong>{profile.verified && <VerifiedBadge color="#20d5ec" size={13} />}</div>
        {type.id === 'photo' && title && <strong className="tt-title">{title}</strong>}
        <RichText text={text} limit={70} moreLabel="más" ellipsis="… " lines={2} linkColor="#fff" />
        <div className="tt-music"><Music2 size={13} /> sonido original - {profile.handle}</div>
        {type.id === 'photo' && photos.length > 1 && (
          <div className="tt-dots">{photos.slice(0, 35).map((_, i) => <i key={i} className={i === c.i ? 'on' : ''} />)}</div>
        )}
      </div>
      <div className="tt-nav">
        <div className="on"><Home size={22} /><span>Inicio</span></div>
        <div><Users size={22} /><span>Amigos</span></div>
        <div className="tt-create"><Plus size={20} strokeWidth={3} /></div>
        <div><Inbox size={22} /><span>Bandeja</span></div>
        <div><UserRound size={22} /><span>Perfil</span></div>
      </div>
    </div>
  );
}

function TtGrid({ post, profile }: { post: Post; profile: Profile }) {
  const cover = coverOf(post.media, post.thumbnail);
  const { acc, cells } = useAccountFeed('tiktok', post);
  const st = acc?.stats;
  return (
    <div className="pv tt phone light">
      <div className="tt-prof">
        <Avatar profile={profile} size={92} />
        <strong className="row gap-xs">@{profile.handle}{profile.verified && <VerifiedBadge color="#20d5ec" size={14} />}</strong>
        <div className="tt-stats"><div><strong>{st?.following || '—'}</strong>Siguiendo</div><div><strong>{st?.followers || '—'}</strong>Seguidores</div><div><strong>{st?.likes || '—'}</strong>Me gusta</div></div>
        <div className="row gap"><span className="tt-btn red">Seguir</span><span className="tt-btn">Mensaje</span></div>
        <p className="tt-bio">{profile.bio.slice(0, 80) || 'Tu bio (máx. 80 caracteres)'}</p>
      </div>
      <div className="tt-grid">
        <div className="tt-cell"><MediaBox m={cover} ratio={3 / 4} playable={false} /><span className="tt-views">▷ 0</span></div>
        {cells.slice(0, 11).map((c) => (
          <div key={c.key} className="tt-cell"><FeedImg src={c.img} />{c.views && <span className="tt-views">▷ {c.views}</span>}</div>
        ))}
        {Array.from({ length: Math.max(0, 5 - cells.length) }).map((_, i) => <div key={i} className="tt-cell ghost" />)}
      </div>
    </div>
  );
}
