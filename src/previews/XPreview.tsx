import { BarChart2, Bookmark, Heart, MessageCircle, MoreHorizontal, Repeat2, Share } from 'lucide-react';
import type { MediaItem, Post, Profile } from '../lib/types';
import { platformText, resolvePostType, xLength } from '../lib/validate';
import { Avatar, MediaBox, RichText, VerifiedBadge } from './common';

export function XPreview({ post, profile, device }: { post: Post; profile: Profile; device: 'mobile' | 'desktop' }) {
  const type = resolvePostType('x', post);
  const text = platformText('x', post);
  const over = xLength(text) > 280;
  const media = type.id === 'video' ? post.media.filter((m) => m.kind === 'video').slice(0, 1) : type.id === 'images' ? post.media.filter((m) => m.kind === 'image').slice(0, 4) : [];
  return (
    <div className={'pv xx ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <div className="xx-tabs"><span className="on">Para ti</span><span>Siguiendo</span></div>
      <article className="xx-post">
        <Avatar profile={profile} size={40} />
        <div className="xx-body">
          <div className="xx-head">
            <strong>{profile.name}</strong>
            {profile.verified && <VerifiedBadge />}
            <span className="xx-muted">@{profile.handle} · 1 min</span>
            <MoreHorizontal size={18} className="xx-muted push" />
          </div>
          <RichText text={over ? [...text].slice(0, 280).join('') : text} linkColor="#1d9bf0" />
          {over && <div className="xx-over">⚠ Supera 280 caracteres: en cuenta gratuita no se podrá publicar.</div>}
          {media.length > 0 && <XMedia media={media} />}
          <div className="xx-actions">
            <span><MessageCircle size={18} /> 12</span>
            <span><Repeat2 size={19} /> 34</span>
            <span><Heart size={18} /> 256</span>
            <span><BarChart2 size={18} /> 8,2 mil</span>
            <span className="row gap"><Bookmark size={18} /><Share size={18} /></span>
          </div>
        </div>
      </article>
      <article className="xx-post ghost-post">
        <div className="ghost-av" />
        <div className="xx-body"><div className="ghost-line" /><div className="ghost-line short" /></div>
      </article>
    </div>
  );
}

function XMedia({ media }: { media: MediaItem[] }) {
  if (media.length === 1) {
    const m = media[0];
    const r = Math.min(2, Math.max(0.75, m.width / m.height));
    return <div className="xx-media"><MediaBox m={m} ratio={r} showDuration /></div>;
  }
  return (
    <div className={`xx-media grid n${media.length}`}>
      {media.map((m) => <MediaBox key={m.id} m={m} />)}
    </div>
  );
}
