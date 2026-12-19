import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { ExternalLink, ImagePlus, Loader2, ScanText, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/state';
import { askClaude } from '../lib/claude';
import { extractJson } from '../lib/json';
import { METRIC_FIELDS, erOf, fmtNum, fmtPct, interactionsOf, metricLabel, parseCount } from '../lib/metrics';
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { PlatformIcon } from './PlatformIcon';
import type { MetricKey, Post, PostMetrics } from '../lib/types';

/** Campo numérico que acepta "12,3 mil", "1.2K"… y guarda al salir. */
function CountField({ label, value, onCommit }: { label: string; value?: number; onCommit(v: number | undefined): void }) {
  const [draft, setDraft] = useState(value != null ? String(value) : '');
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setDraft(value != null ? String(value) : ''); }, [value]);
  const commit = () => {
    focused.current = false;
    const v = draft.trim() ? parseCount(draft) : undefined;
    setDraft(v != null ? String(v) : '');
    if (v !== value) onCommit(v);
  };
  return (
    <label className="metric-field">
      <span>{label}</span>
      <input inputMode="numeric" value={draft} placeholder="—" onFocus={() => (focused.current = true)} onChange={(e) => setDraft(e.target.value)}
        onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </label>
  );
}

const screenshotPrompt = (pid: PlatformId, path: string) => {
  const fields = METRIC_FIELDS[pid].map((k) => `"${k}" (${metricLabel(pid, k)})`).join(', ');
  return `Mira la imagen ${path} con la herramienta Read: es una captura de las estadísticas de una publicación de ${PLATFORMS[pid].name}.
Extrae solo las cifras que aparezcan claramente. Claves posibles: ${fields}.
Convierte abreviaturas a número entero (12,3 mil → 12300; 1.2K → 1200). No inventes nada: si una cifra no aparece, no la pongas.
Si en la captura aparece el enlace de la publicación, añádelo en "url".
Devuelve SOLO JSON, por ejemplo: {"views": 12300, "likes": 540}`;
};

/** Resultados de una publicación por red: a mano o leyendo una captura de sus estadísticas con Claude. */
export function MetricsEditor({ post, compact }: { post: Post; compact?: boolean }) {
  const { updatePost } = useApp();
  const nets = post.platforms.filter((p) => post.publishedOn?.[p]);
  const [pid, setPid] = useState<PlatformId | undefined>(nets[0]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!pid || !nets.includes(pid)) setPid(nets[0]); }, [nets.join(','), pid]);

  if (!nets.length) return <p className="muted small">Cuando la marques como publicada podrás apuntar aquí sus resultados.</p>;
  const net = pid && nets.includes(pid) ? pid : nets[0];
  const m = post.metrics?.[net];

  const save = (patch: Partial<PostMetrics>, source: PostMetrics['source'] = 'manual') =>
    updatePost(post.id, (p) => {
      const prev = p.metrics?.[net] ?? { updatedAt: 0 };
      const next: PostMetrics = { ...prev, ...patch, updatedAt: Date.now(), source };
      for (const k of Object.keys(next) as (keyof PostMetrics)[]) if (next[k] === undefined) delete next[k];
      return { metrics: { ...(p.metrics ?? {}), [net]: next } };
    });

  const readScreenshot = async (file: File) => {
    if (!file.type.startsWith('image/')) return setNote({ ok: false, text: 'Eso no es una imagen.' });
    setBusy(true);
    setNote(null);
    try {
      let path = api.sys.pathForFile(file);
      if (!path) {
        const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
        path = (await api.sys.saveImage(dataUrl, 'captura-estadisticas'))?.path ?? null;
      }
      if (!path) throw new Error('No se pudo guardar la captura.');
      const txt = await askClaude(screenshotPrompt(net, path), { model: 'sonnet', web: false, noContext: true, files: [path] }).promise;
      const j = extractJson<Record<string, unknown>>(txt);
      if (!j || typeof j !== 'object') throw new Error('Claude no encontró cifras en la captura.');
      const patch: Partial<PostMetrics> = {};
      for (const k of METRIC_FIELDS[net]) { const v = parseCount(j[k]); if (v != null) patch[k] = v; }
      if (typeof j.url === 'string' && /^https?:\/\//.test(j.url) && !m?.url) patch.url = j.url;
      const n = Object.keys(patch).filter((k) => k !== 'url').length;
      if (!n) throw new Error('Claude no encontró cifras en la captura.');
      save(patch, 'claude');
      setNote({ ok: true, text: `Claude ha leído ${n} cifra${n > 1 ? 's' : ''}. Revísalas por si acaso.` });
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); readScreenshot(f); }
  };

  const er = erOf(m);
  return (
    <div className={'metrics-editor' + (compact ? ' compact' : '')} onPaste={onPaste}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) readScreenshot(f); }}>
      {nets.length > 1 && (
        <div className="seg small">
          {nets.map((n) => (
            <button key={n} className={n === net ? 'on' : ''} onClick={() => { setPid(n); setNote(null); }}>
              <PlatformIcon id={n} size={13} /> {PLATFORMS[n].short}{post.metrics?.[n] ? ' ✓' : ''}
            </button>
          ))}
        </div>
      )}
      <div className="metric-grid">
        {METRIC_FIELDS[net].map((k: MetricKey) => <CountField key={`${net}:${k}`} label={metricLabel(net, k)} value={m?.[k]} onCommit={(v) => save({ [k]: v })} />)}
      </div>
      <div className="row gap-xs wrap metric-url">
        <input className="grow" value={m?.url ?? ''} placeholder={`Enlace de la publicación en ${PLATFORMS[net].name} (opcional)`}
          onChange={(e) => save({ url: e.target.value.trim() || undefined }, m?.source ?? 'manual')} />
        {m?.url && /^https?:\/\//.test(m.url) && <button className="icon-btn" title="Abrir" onClick={() => api.sys.openExternal(m.url!)}><ExternalLink size={15} /></button>}
      </div>
      <div className="row gap-xs wrap metric-foot">
        <button className="btn sm" disabled={busy} onClick={() => fileRef.current?.click()} title="También puedes pegarla con Ctrl+V o arrastrarla aquí">
          {busy ? <Loader2 size={14} className="spin" /> : <ScanText size={14} />} {busy ? 'Leyendo la captura…' : 'Leer captura con Claude'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) readScreenshot(f); e.target.value = ''; }} />
        <span className="muted small grow"><ImagePlus size={12} /> o pégala con Ctrl+V</span>
        {m && (
          <span className="small metric-sum">
            {fmtNum(interactionsOf(m))} interacciones{er != null && <> · <b>{fmtPct(er)}</b></>}
            {m.source === 'claude' && <span className="muted"> · leído por Claude</span>}
            {m.source === 'cuenta' && <span className="muted"> · leído de la cuenta</span>}
          </span>
        )}
        {m && <button className="icon-btn" title="Borrar las cifras de esta red" onClick={() => updatePost(post.id, (p) => { const x = { ...(p.metrics ?? {}) }; delete x[net]; return { metrics: x }; })}><X size={14} /></button>}
      </div>
      {note && <p className={'hint ' + (note.ok ? 'ok' : 'error')}>{note.text}</p>}
    </div>
  );
}
