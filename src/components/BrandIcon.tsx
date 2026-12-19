// Logotipos oficiales de redes, IAs y servicios (src/data/brandIcons.ts, generado por scripts/brand-icons.mjs).
import { useId } from 'react';
import { BRAND_ICONS, type BrandIconDef as BrandDef, type BrandId } from '../data/brandIcons';

export type { BrandId };

/** Logotipo oficial. `label` se lee en lectores de pantalla; sin él es decorativo (va junto a su nombre). */
export function BrandIcon({ id, size = 18, label, className }: { id: BrandId; size?: number; label?: string | false; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const d = BRAND_ICONS[id] as BrandDef;
  const a11y = label === false || label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label };
  const common = { viewBox: '0 0 24 24', width: size, height: size, className: 'brand-icon' + (className ? ' ' + className : ''), style: { flex: 'none' as const }, ...a11y };

  if (d.svg) {
    // Los degradados llevan id: se hacen únicos para que varios iconos iguales en pantalla no se pisen.
    const html = d.svg.replace(/lobe-icons-([\w-]+?)-_R_0_/g, `bi-$1-${uid}`);
    return <svg {...common} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  if (d.path) {
    return (
      <svg {...common}>
        {d.back && <path d={d.back} fill="#fff" />}
        <path d={d.path} fill={d.fill} />
      </svg>
    );
  }
  // Icono de app: fondo de la marca y el glifo encima.
  const ink = d.tileInk ?? '#fff';
  const glyph = (fill: string, dx = 0, dy = 0) => <path d={d.glyph} fill={fill} transform={`translate(${5.2 + dx} ${5.2 + dy}) scale(0.567)`} />;
  return (
    <svg {...common}>
      {d.tile === 'ig' && (
        <defs>
          <radialGradient id={`ig-${uid}`} cx="0.3" cy="1.07" r="1.3">
            <stop offset="0" stopColor="#FFDD55" />
            <stop offset=".1" stopColor="#FFDD55" />
            <stop offset=".5" stopColor="#FF543E" />
            <stop offset="1" stopColor="#C837AB" />
          </radialGradient>
          <linearGradient id={`ig2-${uid}`} x1="0" y1="0" x2=".2" y2=".9">
            <stop offset="0" stopColor="#3771C8" />
            <stop offset=".13" stopColor="#3771C8" />
            <stop offset=".6" stopColor="#6600FF" stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill={d.tile === 'ig' ? `url(#ig-${uid})` : d.tile}
        stroke={d.tile === '#000000' ? 'rgba(255,255,255,.14)' : d.tile === '#ffffff' ? 'rgba(0,0,0,.12)' : 'none'} />
      {d.tile === 'ig' && <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill={`url(#ig2-${uid})`} />}
      {d.tiktok && glyph('#25F4EE', -0.45, -0.35)}
      {d.tiktok && glyph('#FE2C55', 0.45, 0.35)}
      {glyph(ink)}
    </svg>
  );
}

/** Logotipo de cada fuente de menciones (Análisis → Menciones). */
export const SOURCE_BRAND: Record<string, BrandId> = { news: 'googlenews', youtube: 'youtube', bluesky: 'bluesky', x: 'x', hn: 'hackernews', mastodon: 'mastodon' };

/** Etiqueta con logo y nombre de la fuente. */
export function SourceTag({ source, name }: { source: string; name: string }) {
  return <span className={'src-tag ' + source}>{SOURCE_BRAND[source] && <BrandIcon id={SOURCE_BRAND[source]} size={13} />}{name}</span>;
}
