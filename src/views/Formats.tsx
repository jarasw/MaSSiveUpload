import { useState } from 'react';
import { Clock, FileType, HardDrive, Lightbulb, Sparkles, Star } from 'lucide-react';
import { PLATFORMS, PLATFORM_ORDER, type FormatKind, type FormatSpec, type PlatformId } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { useApp } from '../lib/state';
import { formatDuration } from '../lib/media';
import { loc } from '../i18n';

const KIND_LABEL: Record<FormatKind, string> = {
  image: 'Imagen', video: 'Vídeo', carousel: 'Carrusel', document: 'Documento', profile: 'Perfil', banner: 'Banner', thumbnail: 'Miniatura', logo: 'Logo', story: 'Historia',
};

/** Guía visual de todas las medidas, con la forma dibujada a escala. */
export function FormatsView() {
  const { askAssistant } = useApp();
  const [pid, setPid] = useState<PlatformId | 'all'>('all');
  const [kind, setKind] = useState<FormatKind | 'all'>('all');
  const nets = pid === 'all' ? PLATFORM_ORDER : [pid];
  const kinds = Array.from(new Set(PLATFORM_ORDER.flatMap((p) => PLATFORMS[p].formats.map((f) => f.kind))));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Formatos y medidas</h1>
          <p className="muted small">Medidas recomendadas a diciembre de 2026. Las redes cambian: pulsa "Verificar" para que Claude lo compruebe en directo.</p>
        </div>
        <button className="btn primary" onClick={() => askAssistant('Busca en la web los cambios más recientes (últimos 3 meses) en medidas, límites de caracteres, duración de vídeos y hashtags de ' + PLATFORM_ORDER.map((p) => PLATFORMS[p].name).join(', ') + '. Dime solo lo que haya cambiado respecto a: ' + PLATFORM_ORDER.map((p) => `${PLATFORMS[p].name} texto ${PLATFORMS[p].textLimit}${PLATFORMS[p].hashtagLimit ? `, hashtags máx ${PLATFORMS[p].hashtagLimit}` : ''}`).join('; ') + '.')}>
          <Sparkles size={16} /> Verificar cambios recientes
        </button>
      </header>
      <div className="row gap wrap filters">
        <div className="seg">
          <button className={pid === 'all' ? 'on' : ''} onClick={() => setPid('all')}>Todas</button>
          {PLATFORM_ORDER.map((p) => (
            <button key={p} className={pid === p ? 'on' : ''} onClick={() => setPid(p)}><PlatformIcon id={p} size={15} /> {PLATFORMS[p].name}</button>
          ))}
        </div>
        <div className="seg small">
          <button className={kind === 'all' ? 'on' : ''} onClick={() => setKind('all')}>Todo</button>
          {kinds.map((k) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}
        </div>
      </div>

      {nets.map((p) => {
        const net = PLATFORMS[p];
        const formats = net.formats.filter((f) => kind === 'all' || f.kind === kind);
        if (!formats.length) return null;
        return (
          <section key={p} className="format-section">
            <h2 className="row gap"><PlatformIcon id={p} size={24} /> {net.name}</h2>
            <div className="limits">
              <span><b>{net.textLimit.toLocaleString(loc())}</b> caracteres</span>
              <span>Se ven <b>{net.truncateAt}</b> antes de "más"</span>
              {net.titleLimit && <span>Título <b>{net.titleLimit}</b></span>}
              <span>Hashtags {net.hashtagLimit ? <>máx. <b>{net.hashtagLimit}</b></> : <>recom. <b>{net.hashtagRecommended.join('–')}</b></>}</span>
              <span>Bio <b>{net.bioLimit}</b></span>
              <span><Clock size={13} /> {net.bestTimes}</span>
            </div>
            <div className="format-grid">
              {formats.map((f) => <FormatCard key={f.id} f={f} color={net.color} />)}
            </div>
            <details className="tips">
              <summary><Lightbulb size={14} /> Consejos para {net.name}</summary>
              <ul>{net.tips.map((t) => <li key={t}>{t}</li>)}</ul>
            </details>
          </section>
        );
      })}
    </div>
  );
}

function FormatCard({ f, color }: { f: FormatSpec; color: string }) {
  const box = 96;
  const r = f.width / f.height;
  const w = r >= 1 ? box : box * r;
  const h = r >= 1 ? box / r : box;
  const sz = f.safeZone;
  return (
    <div className="format-card">
      <div className="format-shape">
        <div className={'shape' + (f.kind === 'profile' ? ' round' : '')} style={{ width: w, height: h, borderColor: color }}>
          {sz && (
            <i className="shape-safe" style={{ top: (sz.top / f.height) * 100 + '%', bottom: (sz.bottom / f.height) * 100 + '%', left: (sz.left / f.width) * 100 + '%', right: (sz.right / f.width) * 100 + '%' }} />
          )}
          <span>{f.ratio}</span>
        </div>
      </div>
      <div className="format-body">
        <div className="row gap-xs">
          <strong>{f.name}</strong>
          {f.recommended && <Star size={13} className="star" fill="currentColor" />}
          <span className="kind push">{KIND_LABEL[f.kind]}</span>
        </div>
        <div className="format-dim">{f.width} × {f.height} px</div>
        <div className="format-meta">
          {f.durationSec && <span><Clock size={12} /> {f.durationSec.min ? f.durationSec.min + ' s – ' : 'hasta '}{formatDuration(f.durationSec.max)}</span>}
          {f.maxItems && <span>Hasta {f.maxItems}</span>}
          {f.maxSizeMB && <span><HardDrive size={12} /> {f.maxSizeMB >= 1024 ? (f.maxSizeMB / 1024).toFixed(0) + ' GB' : f.maxSizeMB + ' MB'}</span>}
          {f.fileTypes && <span><FileType size={12} /> {f.fileTypes.join(', ')}</span>}
        </div>
        {f.notes && <p className="format-notes">{f.notes}</p>}
        {sz && <p className="format-notes safe">Zona segura: margen sup. {sz.top}px, inf. {sz.bottom}px, izq. {sz.left}px, der. {sz.right}px</p>}
      </div>
    </div>
  );
}
