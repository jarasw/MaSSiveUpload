import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { api, mediaUrlForPath } from '../lib/api';
import { CSV_TEMPLATE, csvToRows, postsToCsv, type CsvRow } from '../lib/productivity';
import { uid } from '../lib/media';
import { fold } from '../lib/agency';
import { PlatformIcon } from './PlatformIcon';
import type { MediaItem, Post } from '../lib/types';
import { loc } from '../i18n';

const download = (text: string, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

const IMG = /\.(jpe?g|png|webp|gif)$/i, VID = /\.(mp4|mov|webm|m4v)$/i;

/** Lee medidas de un archivo del disco (solo escritorio). Si no se puede, se queda sin medidas. */
async function fileMedia(path: string): Promise<MediaItem | null> {
  if (!api.isDesktop || !(IMG.test(path) || VID.test(path))) return null;
  const url = mediaUrlForPath(path);
  const name = path.split(/[\\/]/).pop() ?? path;
  const base = { id: uid(), name, path, url, size: 0 };
  try {
    if (VID.test(path)) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.src = url;
      await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = rej; setTimeout(rej, 8000); });
      return { ...base, kind: 'video', width: v.videoWidth, height: v.videoHeight, duration: v.duration };
    }
    const img = new Image();
    img.src = url;
    await img.decode();
    return { ...base, kind: 'image', width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  }
}

/** Publicaciones → CSV: importar un calendario desde Excel o Google Sheets, o exportar el del proyecto. */
export function CsvDialog({ onClose }: { onClose(): void }) {
  const { project, projectPosts, addPosts, settings, notify } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState('');
  const [parsed, setParsed] = useState<{ rows: CsvRow[]; missing: string[] } | null>(null);
  const [asDraft, setAsDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const defaults = settings.defaultPlatforms?.length ? settings.defaultPlatforms : ['instagram' as const];
  const ok = useMemo(() => parsed?.rows.filter((r) => !r.errors.length) ?? [], [parsed]);

  const read = async (f?: File) => {
    if (!f) return;
    setFile(f.name);
    setParsed(csvToRows(await f.text(), defaults));
  };

  const run = async () => {
    setBusy(true);
    const now = Date.now();
    const posts: Post[] = [];
    for (const r of ok) {
      const media = (await Promise.all(r.files.map(fileMedia))).filter((m): m is MediaItem => !!m);
      const pillar = r.pillar ? project.pillars.find((p) => fold(p.name) === fold(r.pillar!)) : undefined;
      const scheduled = !asDraft && r.scheduledAt && r.scheduledAt > now;
      posts.push({
        id: uid(), createdAt: now, updatedAt: now, status: scheduled ? 'scheduled' : 'draft', scheduledAt: r.scheduledAt,
        title: r.title, text: r.text, description: '', tags: [], media, thumbnail: null, platforms: r.platforms, overrides: {}, publishedOn: {},
        projectId: project.id, pillarId: pillar?.id, sourceId: `csv:${file}:${r.line}`,
        ...(r.notes ? { notes: [{ id: uid(), at: now, text: r.notes }] } : {}),
      });
    }
    addPosts(posts);
    setBusy(false);
    notify(`Importadas ${posts.length} publicaciones en ${project.name}`);
    onClose();
  };

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal proposal-modal">
        <div className="modal-head">
          <h2 className="card-title"><FileSpreadsheet size={16} /> Hoja de cálculo (CSV)</h2>
          <button className="icon-btn" onClick={onClose} title="Cerrar"><X size={16} /></button>
        </div>
        <p className="muted small">
          ¿Tienes el calendario en Excel o Google Sheets? Guárdalo como CSV e impórtalo: cada fila es una publicación. Columnas que entiende:
          <b> fecha, hora, redes, título, texto, pilar, archivos</b> (rutas separadas por |) y <b>notas</b>. Solo «texto» es obligatoria.
        </p>
        <div className="row gap-xs wrap">
          <button className="btn primary" onClick={() => input.current?.click()}><Upload size={15} /> Elegir archivo CSV…</button>
          <button className="btn ghost" onClick={() => download(CSV_TEMPLATE, 'plantilla-massive-upload.csv')}><Download size={15} /> Descargar plantilla</button>
          <button className="btn ghost" disabled={!projectPosts.length} onClick={() => download(postsToCsv(projectPosts, project), `${project.name} publicaciones.csv`)}><Download size={15} /> Exportar las de {project.name} ({projectPosts.length})</button>
          <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
        </div>

        {parsed && (
          parsed.missing.length ? (
            <p className="hint error">«{file}» no tiene la columna «texto». Revisa que la primera fila sean los nombres de las columnas (descarga la plantilla para verlo).</p>
          ) : (
            <>
              <div className="proposal-list">
                {parsed.rows.map((r) => (
                  <div key={r.line} className={'csv-row' + (r.errors.length ? ' bad' : '')}>
                    <span className="muted small">#{r.line}</span>
                    <span className="nowrap small">{r.scheduledAt ? new Date(r.scheduledAt).toLocaleString(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Sin fecha'}</span>
                    <span className="row gap-xs">{r.platforms.map((p) => <PlatformIcon key={p} id={p} size={13} />)}</span>
                    <span className="grow clamp1">{r.title || r.text || r.files[0] || '—'}</span>
                    {r.files.length > 0 && <span className="muted small nowrap">{r.files.length} archivo{r.files.length === 1 ? '' : 's'}</span>}
                    {r.errors.length > 0 && <span className="error-text small"><AlertTriangle size={12} /> {r.errors.join(' · ')}</span>}
                  </div>
                ))}
              </div>
              <label className="check"><input type="checkbox" checked={asDraft} onChange={(e) => setAsDraft(e.target.checked)} /> Importar todas como borrador (sin programar)</label>
            </>
          )
        )}
        <div className="modal-foot">
          <span className="muted small">{parsed && !parsed.missing.length ? `${ok.length} de ${parsed.rows.length} filas listas${parsed.rows.length > ok.length ? ' · las que tienen errores se saltan' : ''}` : ''}</span>
          <button className="btn primary" disabled={!ok.length || busy} onClick={run}><Check size={15} /> Importar {ok.length || ''}</button>
        </div>
      </div>
    </div>
  );
}
