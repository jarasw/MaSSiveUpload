import { useRef } from 'react';
import { ImageUp, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../lib/state';
import { PLATFORMS, PLATFORM_ORDER } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { fileToMedia, ratioLabel } from '../lib/media';
import { profilePrompt } from '../lib/prompts';
import { Avatar, FitWidth, MediaBox, VerifiedBadge } from '../previews/common';
import type { MediaItem, Profile } from '../lib/types';

/** Identidad común: nombre, usuario, bio, foto y banner, con vista previa por red. */
export function ProfileView({ embedded = false }: { embedded?: boolean }) {
  const { profile, setProfile, askAssistant, project } = useApp();
  // Sin cabecera propia para redes, las vistas previas usan la portada del proyecto.
  const shown = profile.banner ? profile : { ...profile, banner: project.cover ?? null };
  const set = (p: Partial<Profile>) => setProfile({ ...profile, ...p });
  const bioLen = [...profile.bio].length;

  return (
    <div className={embedded ? '' : 'page'}>
      <header className={embedded ? 'row gap wrap between sub-head' : 'page-head'}>
        <div>
          {!embedded && <h1>Perfil</h1>}
          <p className="muted small">Se usa en las vistas previas. Comprueba cómo quedan tu foto, banner y bio en cada red.</p>
        </div>
        <button className="btn primary" onClick={() => askAssistant(profilePrompt(profile.bio, profile.name))}><Sparkles size={16} /> Optimizar bio con Claude</button>
      </header>
      <div className="profile-layout">
        <section className="card">
          <div className="row gap wrap">
            <div className="field grow"><label>Nombre / marca</label><input value={profile.name} onChange={(e) => set({ name: e.target.value })} /></div>
            <div className="field grow"><label>Usuario (sin @)</label><input value={profile.handle} onChange={(e) => set({ handle: e.target.value.replace(/^@/, '').replace(/\s/g, '') })} /></div>
          </div>
          <div className="field"><label>Titular (LinkedIn) <span className="muted small">{profile.headline.length}/220</span></label><input value={profile.headline} onChange={(e) => set({ headline: e.target.value })} placeholder="Ej.: Diseñador de producto · Ayudo a marcas a…" /></div>
          <div className="field">
            <label>Bio</label>
            <textarea rows={4} value={profile.bio} onChange={(e) => set({ bio: e.target.value })} placeholder="Qué haces, para quién y una llamada a la acción." />
            <div className="counters">
              {PLATFORM_ORDER.map((pid) => {
                const lim = pid === 'linkedin' ? 2600 : PLATFORMS[pid].bioLimit;
                return (
                  <div key={pid} className={'mini-counter' + (bioLen > lim ? ' over' : '')} title={`${PLATFORMS[pid].name}: máx. ${lim}`}>
                    <PlatformIcon id={pid} size={13} />
                    <div className="bar"><i style={{ width: Math.min(100, (bioLen / lim) * 100) + '%' }} /></div>
                    <span>{bioLen}/{lim}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <label className="check"><input type="checkbox" checked={profile.verified} onChange={(e) => set({ verified: e.target.checked })} /> Cuenta verificada</label>
          <div className="row gap wrap">
            <ImageSlot label="Logo (foto de perfil)" hint="Es el mismo logo del proyecto (Marca)" value={profile.avatar} onChange={(avatar) => set({ avatar })} round />
            <ImageSlot label="Cabecera en redes" hint={project.cover ? 'Vacía: se usa la portada del proyecto' : 'YouTube 2560×1440 · X 1500×500 · LinkedIn 1584×396'} value={profile.banner} onChange={(banner) => set({ banner })} />
          </div>
        </section>
        <section className="profile-previews">
          <ProfileHeader kind="x" profile={shown} />
          <ProfileHeader kind="youtube" profile={shown} />
          <ProfileHeader kind="linkedin" profile={shown} />
        </section>
      </div>
    </div>
  );
}

function ImageSlot({ label, hint, value, onChange, round }: { label: string; hint: string; value: MediaItem | null; onChange(m: MediaItem | null): void; round?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="field grow">
      <label>{label}</label>
      <div className="image-slot">
        <div className={'slot-img' + (round ? ' round' : '')}>{value ? <img src={value.url} alt="" /> : <ImageUp size={22} />}</div>
        <div className="grow">
          <p className="muted small">{value ? `${value.width}×${value.height} · ${ratioLabel(value.width, value.height)}` : hint}</p>
          <div className="row gap">
            <input ref={ref} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onChange(await fileToMedia(f)); }} />
            <button className="btn sm" onClick={() => ref.current?.click()}>Elegir</button>
            {value && <button className="icon-btn danger" onClick={() => onChange(null)}><Trash2 size={14} /></button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileHeader({ kind, profile }: { kind: 'x' | 'youtube' | 'linkedin'; profile: Profile }) {
  const ratio = kind === 'x' ? 3 : kind === 'linkedin' ? 4 : 1546 / 423;
  const bioLimit = PLATFORMS[kind].bioLimit;
  return (
    <div className="card ph">
      <div className="ph-label"><PlatformIcon id={kind} size={14} /> {PLATFORMS[kind].name}</div>
      <FitWidth width={560}>
        <div className={'ph-box ' + kind}>
          <MediaBox m={profile.banner} ratio={ratio} playable={false} className="ph-banner" />
          <div className="ph-row">
            <div className="ph-avatar"><Avatar profile={profile} size={kind === 'youtube' ? 72 : 96} /></div>
            <div className="ph-info">
              <strong className="row gap-xs">{profile.name}{profile.verified && <VerifiedBadge color={kind === 'x' ? '#1d9bf0' : '#888'} size={15} />}</strong>
              <span className="muted small">@{profile.handle}{kind === 'youtube' ? ' · 12,5 mil suscriptores · 128 vídeos' : ''}</span>
              {kind === 'linkedin' && <span className="small">{profile.headline || 'Tu titular profesional'}</span>}
              <p className="small ph-bio">{(kind === 'linkedin' ? '' : profile.bio.slice(0, bioLimit)) || (kind === 'linkedin' ? '' : 'Tu bio…')}</p>
            </div>
          </div>
        </div>
      </FitWidth>
    </div>
  );
}
