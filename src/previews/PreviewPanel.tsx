import { memo, useState } from 'react';
import { Monitor, ScanEye, Smartphone, LayoutGrid } from 'lucide-react';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { useApp } from '../lib/state';
import type { Post } from '../lib/types';
import { forPlatform, resolvePostType } from '../lib/validate';
import { PlatformIcon } from '../components/PlatformIcon';
import { FitWidth } from './common';
import { displayProfile } from '../lib/feed';
import { InstagramPreview } from './InstagramPreview';
import { TikTokPreview } from './TikTokPreview';
import { XPreview } from './XPreview';
import { YouTubePreview } from './YouTubePreview';
import { LinkedInPreview } from './LinkedInPreview';
import { BlueskyPreview, FacebookPreview, PinterestPreview, ThreadsPreview } from './MorePreviews';

type Variant = { id: string; label: string };

function variantsFor(pid: PlatformId, post: Post): Variant[] {
  const type = resolvePostType(pid, post).id;
  switch (pid) {
    case 'instagram':
      return [{ id: 'feed', label: type === 'reel' ? 'Reel' : type === 'story' ? 'Historia' : 'Feed' }, { id: 'grid', label: 'Perfil' }];
    case 'tiktok':
      return [{ id: 'feed', label: 'Para ti' }, { id: 'grid', label: 'Perfil' }];
    case 'youtube':
      return type === 'short'
        ? [{ id: 'home', label: 'Short' }, { id: 'search', label: 'Búsqueda' }]
        : [{ id: 'home', label: 'Inicio' }, { id: 'search', label: 'Búsqueda' }, { id: 'watch', label: 'Reproducción' }];
    case 'linkedin':
      return [{ id: 'real', label: 'Real' }, { id: 'n1', label: '1 foto' }, { id: 'n2', label: '2' }, { id: 'n3', label: '3' }, { id: 'n4', label: '4' }, { id: 'n5', label: '5' }, { id: 'n8', label: '8+' }];
    case 'pinterest':
      return [{ id: 'home', label: 'Inicio' }, { id: 'pin', label: 'Pin' }];
    case 'facebook':
      return [{ id: 'feed', label: 'Noticias' }];
    default:
      return [{ id: 'feed', label: 'Timeline' }];
  }
}

const hasDevice = (pid: PlatformId, post: Post) =>
  pid === 'x' || pid === 'linkedin' || pid === 'bluesky' || pid === 'threads' || pid === 'facebook' || pid === 'pinterest' || (pid === 'youtube' && resolvePostType('youtube', post).id !== 'short');
const hasSafe = (pid: PlatformId, post: Post) => {
  const t = resolvePostType(pid, post).id;
  return pid === 'tiktok' || (pid === 'instagram' && (t === 'reel' || t === 'story'));
};

export const PreviewOne = memo(function PreviewOne({ pid, post: full, variant, device, safe }: { pid: PlatformId; post: Post; variant: string; device: 'mobile' | 'desktop'; safe: boolean }) {
  // Cada red se ve con sus propios archivos y portada.
  const post = forPlatform(pid, full);
  const { profile: base, project } = useApp();
  const profile = displayProfile(base, project.accounts?.[pid]);
  const dev = hasDevice(pid, post) ? device : 'mobile';
  const width = dev === 'desktop' ? ((pid === 'youtube' && variant !== 'watch') || pid === 'pinterest' ? 760 : 560) : 375;
  return (
    <FitWidth width={width}>
      {pid === 'instagram' && <InstagramPreview post={post} profile={profile} variant={variant} safe={safe} />}
      {pid === 'tiktok' && <TikTokPreview post={post} profile={profile} variant={variant} safe={safe} />}
      {pid === 'x' && <XPreview post={post} profile={profile} device={dev} />}
      {pid === 'youtube' && <YouTubePreview post={post} profile={profile} variant={variant} device={dev} />}
      {pid === 'linkedin' && <LinkedInPreview post={post} profile={profile} variant={variant} device={dev} />}
      {pid === 'bluesky' && <BlueskyPreview post={post} profile={profile} device={dev} />}
      {pid === 'threads' && <ThreadsPreview post={post} profile={profile} device={dev} />}
      {pid === 'facebook' && <FacebookPreview post={post} profile={profile} device={dev} />}
      {pid === 'pinterest' && <PinterestPreview post={post} profile={profile} device={dev} variant={variant} />}
    </FitWidth>
  );
});

export function PreviewPanel({ post, active, onActive }: { post: Post; active?: PlatformId; onActive(p: PlatformId): void }) {
  const { settings, setSettings, project, setView } = useApp();
  const [all, setAll] = useState(false);
  const [variants, setVariants] = useState<Partial<Record<PlatformId, string>>>({});
  const [safe, setSafe] = useState(false);
  const device = settings.previewDevice;
  const pid = active && post.platforms.includes(active) ? active : post.platforms[0];

  if (!pid) {
    return <div className="preview-empty"><ScanEye size={32} /><p>Elige al menos una red para ver la vista previa.</p></div>;
  }

  const vlist = variantsFor(pid, post);
  const variant = vlist.find((v) => v.id === variants[pid])?.id ?? vlist[0].id;

  return (
    <div className="preview-panel">
      <div className="preview-bar">
        <div className="seg">
          <button className={all ? 'on' : ''} onClick={() => setAll(true)} title="Ver todas las redes a la vez"><LayoutGrid size={15} /></button>
          {post.platforms.map((p) => (
            <button key={p} className={!all && p === pid ? 'on' : ''} onClick={() => { setAll(false); onActive(p); }} title={PLATFORMS[p].name}>
              <PlatformIcon id={p} size={16} />
            </button>
          ))}
        </div>
        <div className="seg">
          <button className={device === 'mobile' ? 'on' : ''} onClick={() => setSettings({ ...settings, previewDevice: 'mobile' })} title="Móvil"><Smartphone size={15} /></button>
          <button className={device === 'desktop' ? 'on' : ''} onClick={() => setSettings({ ...settings, previewDevice: 'desktop' })} title="Escritorio"><Monitor size={15} /></button>
        </div>
      </div>
      {!all && (
        <div className="preview-bar sub">
          <div className="seg small">
            {vlist.map((v) => (
              <button key={v.id} className={v.id === variant ? 'on' : ''} onClick={() => setVariants({ ...variants, [pid]: v.id })}>{v.label}</button>
            ))}
          </div>
          {hasSafe(pid, post) && (
            <label className="switch small"><input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} /><span />Zona segura</label>
          )}
        </div>
      )}
      <div className={'preview-stage' + (all ? ' all' : '')}>
        {all ? (
          post.platforms.map((p) => (
            <div key={p} className="preview-tile" onClick={() => { setAll(false); onActive(p); }}>
              <div className="preview-tile-label"><PlatformIcon id={p} size={14} /> {PLATFORMS[p].name} · {resolvePostType(p, post).name}</div>
              <PreviewOne pid={p} post={post} variant={variantsFor(p, post)[0].id} device="mobile" safe={false} />
            </div>
          ))
        ) : (
          <PreviewOne pid={pid} post={post} variant={variant} device={device} safe={safe} />
        )}
      </div>
      {!all && (pid === 'instagram' || pid === 'tiktok' || pid === 'youtube') && !project.accounts?.[pid] && (
        <p className="muted small center">
          Para ver tu perfil y tus publicaciones reales, <button className="link-btn inline" onClick={() => setView('networks')}>lee tu cuenta en Proyecto → Redes y cuentas</button>.
        </p>
      )}
      {!all && pid === 'youtube' && variant === 'home' && !project.competitors?.some((c) => c.platform === 'youtube') && (
        <p className="muted small center">Añade canales de YouTube en Análisis → Competencia para ver tu miniatura entre sus vídeos.</p>
      )}
      {!all && pid === 'linkedin' && variant !== 'real' && (
        <p className="muted small center">Simulación con {variant.slice(1)} imágenes (repite las tuyas o usa ejemplos).</p>
      )}
    </div>
  );
}
