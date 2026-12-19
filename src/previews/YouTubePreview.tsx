import { Bell, Download, Home, Menu, MessageSquareText, MoreVertical, Plus, Search, Share2, ThumbsDown, ThumbsUp, Clapperboard, Library, Mic } from 'lucide-react';
import type { Post, Profile } from '../lib/types';
import { extractHashtags, platformText, platformTitle, resolvePostType } from '../lib/validate';
import { Avatar, FeedImg, MediaBox, RichText, coverOf, VerifiedBadge, highlight } from './common';
import { timeAgo, useYoutubeHome, type FeedCell } from '../lib/feed';
import { useApp } from '../lib/state';
import { formatDuration } from '../lib/media';

export function YouTubePreview({ post, profile, variant, device }: { post: Post; profile: Profile; variant: string; device: 'mobile' | 'desktop' }) {
  const type = resolvePostType('youtube', post);
  if (type.id === 'short' && variant !== 'search') return <YtShort post={post} profile={profile} />;
  if (variant === 'search') return <YtSearch post={post} profile={profile} device={device} />;
  if (variant === 'watch') return <YtWatch post={post} profile={profile} device={device} />;
  return <YtHome post={post} profile={profile} device={device} />;
}

function Title({ post }: { post: Post }) {
  return <>{platformTitle('youtube', post) || 'Título del vídeo'}</>;
}

function Thumb({ post, ratio = 16 / 9 }: { post: Post; ratio?: number }) {
  const cover = coverOf(post.media, post.thumbnail);
  const v = post.media.find((m) => m.kind === 'video');
  return (
    <MediaBox m={cover} ratio={ratio} playable={false} className="yt-thumb">
      {v?.duration ? <span className="pv-duration">{formatDuration(v.duration)}</span> : null}
    </MediaBox>
  );
}

function YtTop() {
  return (
    <div className="yt-top">
      <Menu size={22} className="desk-only" />
      <span className="yt-logo"><i />YouTube</span>
      <div className="yt-search desk-only"><span>Buscar</span><Search size={18} /></div>
      <div className="row gap push"><Mic size={20} className="desk-only" /><Search size={20} className="mob-only" /><Bell size={20} /></div>
    </div>
  );
}

/** Vídeo de otro canal (competidor o tuyo ya publicado), con sus datos reales. */
function YtOther({ c }: { c: FeedCell }) {
  return (
    <div className="yt-card">
      <div className="yt-thumb-wrap"><FeedImg src={c.img} className="yt-thumb" /></div>
      <div className="yt-meta">
        {c.channel?.avatar ? <img className="yt-av" src={c.channel.avatar} alt="" /> : <div className="yt-av empty" />}
        <div className="grow">
          <div className="yt-title clamp2">{c.title}</div>
          <div className="yt-sub">{c.channel?.name}</div>
          <div className="yt-sub">{c.views ? `${c.views} visualizaciones` : ''}{c.views && c.date ? ' · ' : ''}{timeAgo(c.date)}</div>
        </div>
        <MoreVertical size={18} />
      </div>
    </div>
  );
}

function YtMine({ post, profile }: { post: Post; profile: Profile }) {
  return (
    <div className="yt-card">
      <Thumb post={post} />
      <div className="yt-meta">
        <Avatar profile={profile} size={36} />
        <div className="grow">
          <div className="yt-title clamp2"><Title post={post} /></div>
          <div className="yt-sub">{profile.name}{profile.verified && <VerifiedBadge color="#aaa" size={12} />}</div>
          <div className="yt-sub">0 visualizaciones · hace 1 minuto</div>
        </div>
        <MoreVertical size={18} />
      </div>
    </div>
  );
}

function YtShelf({ cells, device }: { cells: FeedCell[]; device: string }) {
  if (!cells.length) return null;
  return (
    <div className="yt-shelf">
      <div className="yt-shelf-title"><span className="yt-shorts-logo" /> Shorts</div>
      <div className={'yt-shelf-row ' + device}>
        {cells.slice(0, device === 'desktop' ? 5 : 2).map((c) => (
          <div key={c.key} className="yt-short-card">
            <FeedImg src={c.img} className="yt-short-thumb" />
            <div className="yt-title clamp2">{c.title}</div>
            {c.views && <div className="yt-sub">{c.views} visualizaciones</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function YtHome({ post, profile, device }: { post: Post; profile: Profile; device: string }) {
  const others = useYoutubeHome(post);
  const shorts = useYoutubeHome(post, true);
  const desk = device === 'desktop';
  const first = others.slice(0, desk ? 5 : 1);
  const rest = others.slice(desk ? 5 : 1, desk ? 11 : 3);
  return (
    <div className={'pv yt ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <YtTop />
      <div className="yt-chips"><span className="on">Todo</span><span>Videojuegos</span><span>Música</span><span>En directo</span><span>Novedades para ti</span></div>
      <div className={'yt-home ' + device}>
        {first.slice(0, 1).map((c) => <YtOther key={c.key} c={c} />)}
        <YtMine post={post} profile={profile} />
        {first.slice(1).map((c) => <YtOther key={c.key} c={c} />)}
        {!others.length && desk && [1, 2].map((i) => (
          <div className="yt-card ghost" key={i}><div className="ghost-thumb" /><div className="yt-meta"><div className="ghost-av" /><div className="grow"><div className="ghost-line" /><div className="ghost-line short" /></div></div></div>
        ))}
      </div>
      <YtShelf cells={shorts} device={device} />
      {rest.length > 0 && <div className={'yt-home ' + device}>{rest.map((c) => <YtOther key={c.key} c={c} />)}</div>}
      {device === 'mobile' && <YtBottom profile={profile} />}
    </div>
  );
}

function YtSearch({ post, profile, device }: { post: Post; profile: Profile; device: string }) {
  const type = resolvePostType('youtube', post);
  const desc = platformText('youtube', post);
  const others = useYoutubeHome(post);
  return (
    <div className={'pv yt ' + (device === 'mobile' ? 'phone' : 'desk')}>
      <YtTop />
      <div className={'yt-search-row ' + device + (type.id === 'short' ? ' short' : '')}>
        <div className="yt-search-thumb"><Thumb post={post} ratio={type.id === 'short' ? 9 / 16 : 16 / 9} /></div>
        <div className="grow">
          <div className="yt-title clamp2"><Title post={post} /></div>
          <div className="yt-sub">0 visualizaciones · hace 1 minuto</div>
          <div className="yt-sub row gap-xs"><Avatar profile={profile} size={22} /> {profile.name}</div>
          {device === 'desktop' && <div className="yt-sub clamp2">{highlight(desc.replace(/\n+/g, ' ').slice(0, 160))}</div>}
        </div>
      </div>
      {others.slice(0, 4).map((c) => (
        <div key={c.key} className={'yt-search-row ' + device}>
          <div className="yt-search-thumb"><FeedImg src={c.img} className="yt-thumb" /></div>
          <div className="grow">
            <div className="yt-title clamp2">{c.title}</div>
            <div className="yt-sub">{c.views ? `${c.views} visualizaciones · ` : ''}{timeAgo(c.date)}</div>
            <div className="yt-sub row gap-xs">{c.channel?.avatar ? <img className="yt-av sm" src={c.channel.avatar} alt="" /> : null} {c.channel?.name}</div>
          </div>
        </div>
      ))}
      {device === 'mobile' && <YtBottom profile={profile} />}
    </div>
  );
}

function YtWatch({ post, profile, device }: { post: Post; profile: Profile; device: string }) {
  const subs = useApp().project.accounts?.youtube?.subscribers;
  const v = post.media.find((m) => m.kind === 'video');
  const desc = platformText('youtube', post);
  const tags = extractHashtags(desc).slice(0, 3);
  return (
    <div className={'pv yt ' + (device === 'mobile' ? 'phone' : 'desk')}>
      {device === 'desktop' && <YtTop />}
      <div className="yt-watch">
        <MediaBox m={v ?? coverOf(post.media, post.thumbnail)} ratio={16 / 9} fit="contain" className="yt-player" />
        <div className="yt-watch-info">
          {tags.length > 0 && <div className="yt-hashtags">{tags.map((t) => '#' + t).join(' ')}</div>}
          <h2 className="yt-watch-title"><Title post={post} /></h2>
          <div className="yt-channel">
            <Avatar profile={profile} size={38} />
            <div className="grow"><strong className="row gap-xs">{profile.name}{profile.verified && <VerifiedBadge color="#aaa" size={13} />}</strong><span className="yt-sub">{subs || 'suscriptores'}</span></div>
            <span className="yt-subscribe">Suscribirse</span>
          </div>
          <div className="yt-pills">
            <span><ThumbsUp size={16} /> 0 <i /> <ThumbsDown size={16} /></span>
            <span><Share2 size={16} /> Compartir</span>
            <span><Download size={16} /> Descargar</span>
          </div>
          <div className="yt-desc">
            <strong>0 visualizaciones · hace 1 minuto</strong>
            <RichText text={desc || 'Descripción del vídeo…'} limit={device === 'mobile' ? 100 : 157} moreLabel="...más" ellipsis=" " linkColor="#3ea6ff" />
          </div>
          <div className="yt-comments"><MessageSquareText size={16} /> Comentarios 0</div>
        </div>
      </div>
    </div>
  );
}

function YtShort({ post, profile }: { post: Post; profile: Profile }) {
  const v = post.media.find((m) => m.kind === 'video');
  return (
    <div className="pv yt phone full">
      <MediaBox m={v} ratio={9 / 16} className="reel-media" />
      <div className="reel-top"><Search size={22} /><MoreVertical size={22} /></div>
      <div className="reel-rail yt-rail">
        <div><ThumbsUp size={26} fill="#fff" /><span>Me gusta</span></div>
        <div><ThumbsDown size={26} fill="#fff" /><span>No me gusta</span></div>
        <div><MessageSquareText size={26} /><span>0</span></div>
        <div><Share2 size={26} /><span>Compartir</span></div>
        <div className="reel-audio"><Avatar profile={profile} size={28} square /></div>
      </div>
      <div className="reel-bottom">
        <div className="row gap-xs"><Avatar profile={profile} size={30} /><strong>@{profile.handle}</strong><span className="yt-subscribe sm">Suscribirme</span></div>
        <div className="clamp2"><Title post={post} /></div>
      </div>
      <YtBottom profile={profile} dark />
    </div>
  );
}

function YtBottom({ profile, dark }: { profile: Profile; dark?: boolean }) {
  return (
    <div className={'yt-bottom' + (dark ? ' dark' : '')}>
      <div><Home size={22} /><span>Inicio</span></div>
      <div><Clapperboard size={22} /><span>Shorts</span></div>
      <div className="yt-plus"><Plus size={22} /></div>
      <div><Library size={22} /><span>Suscripciones</span></div>
      <div><Avatar profile={profile} size={22} /><span>Tú</span></div>
    </div>
  );
}
