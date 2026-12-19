import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ImagePlus, Loader2, RefreshCw, Sparkles, Square, Wand2, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { useClaudeTask } from '../lib/claude';
import { COVER_FORMATS, coverPrompt, extractSvgs, mediaToDataUrl, renderSvg, saveRendered, slidesPrompt, type CoverFormat } from '../lib/cover';
import { fileToMedia } from '../lib/media';
import type { IdeaSlide, MediaItem } from '../lib/types';

interface Props {
  title?: string;
  /** Textos sugeridos (gancho, subtítulo, llamada a la acción…). */
  texts?: { label: string; value: string }[];
  brief?: string;
  format?: string;
  /** Fotos del usuario que se pueden usar de fondo. */
  backgrounds?: MediaItem[];
  /** Si se indica, genera un carrusel completo (una imagen por lámina). */
  slides?: IdeaSlide[];
  onClose(): void;
  /** Devuelve las imágenes elegidas (una portada o todas las láminas). */
  onDone(items: MediaItem[]): void;
}

interface Variant {
  svg: string;
  png?: string;
  error?: string;
}

/** Estudio de portadas: Claude diseña, la app lo convierte en imagen y tú eliges. */
export function CoverStudio({ title = 'Portada con Claude', texts: initialTexts, brief: initialBrief = '', format = 'feed', backgrounds = [], slides, onClose, onDone }: Props) {
  const { project, settings } = useApp();
  const task = useClaudeTask();
  const isSlides = !!slides?.length;
  const [fmt, setFmt] = useState<CoverFormat>(() => COVER_FORMATS.find((f) => f.id === format) ?? COVER_FORMATS[0]);
  const [texts, setTexts] = useState(() => initialTexts?.length ? initialTexts : [{ label: 'Título', value: '' }, { label: 'Subtítulo', value: '' }]);
  const [brief, setBrief] = useState(initialBrief);
  const [bgList, setBgList] = useState<MediaItem[]>(backgrounds.filter((m) => m.kind === 'image' || m.poster));
  const [bg, setBg] = useState<MediaItem | null>(null);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [picked, setPicked] = useState(0);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const f = isSlides ? COVER_FORMATS[0] : fmt;

  const prompt = useMemo(
    () => (isSlides ? slidesPrompt(slides!, brief, project) : coverPrompt({ format: f, texts, brief, project, withBackground: !!bg, variants: 3 })),
    [isSlides, slides, brief, project, f, texts, bg],
  );

  const render = async (svgs: string[]) => {
    const bgData = bg ? await mediaToDataUrl(bg).catch(() => '') : undefined;
    const out: Variant[] = svgs.map((svg) => ({ svg }));
    setVariants(out.slice());
    for (let i = 0; i < out.length; i++) {
      try {
        out[i] = { svg: out[i].svg, png: await renderSvg(out[i].svg, f.w, f.h, bgData) };
      } catch (e) {
        out[i] = { svg: out[i].svg, error: 'No se pudo dibujar esta propuesta.' };
        console.warn(e);
      }
      setVariants(out.slice());
    }
  };

  const generate = async () => {
    setErr('');
    setVariants([]);
    setPicked(0);
    const txt = await task.run(prompt, { model: settings.claudeModel === 'haiku' ? 'sonnet' : settings.claudeModel, web: false }).catch(() => '');
    const svgs = extractSvgs(txt);
    if (!svgs.length) {
      if (txt) setErr('Claude no devolvió ningún diseño. Prueba otra vez.');
      return;
    }
    await render(svgs);
  };

  // Re-dibuja al cambiar el fondo sin volver a preguntar a Claude.
  const lastBg = useRef(bg);
  useEffect(() => {
    if (lastBg.current !== bg && variants.length && variants.every((v) => v.svg.includes('{{BG}}'))) render(variants.map((v) => v.svg));
    lastBg.current = bg;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bg]);

  const done = async () => {
    setSaving(true);
    try {
      const chosen = isSlides ? variants : [variants[picked]];
      const items: MediaItem[] = [];
      for (let i = 0; i < chosen.length; i++) {
        if (!chosen[i]?.png) continue;
        items.push(await saveRendered(chosen[i].png!, f.w, f.h, isSlides ? `lamina-${i + 1}` : `portada-${f.id}`));
      }
      onDone(items);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const addBg = async (file?: File) => {
    if (!file) return;
    const m = await fileToMedia(file);
    setBgList((l) => [m, ...l]);
    setBg(m);
  };

  const ready = variants.filter((v) => v.png).length;

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && task.status !== 'running' && onClose()}>
      <div className="modal studio" role="dialog" aria-label={title}>
        <header className="modal-head">
          <h2 className="row gap"><Wand2 size={20} /> {title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        </header>
        <p className="muted small">
          Claude diseña la imagen con los colores y el estilo de <b>{project.name}</b> y la app la convierte en PNG. Sin coste: usa tu plan.
          Usa tus textos tal cual; no inventa datos.
        </p>

        <div className="studio-grid">
          <div className="studio-form">
            {!isSlides && (
              <div className="field">
                <label>Formato</label>
                <select value={fmt.id} onChange={(e) => setFmt(COVER_FORMATS.find((x) => x.id === e.target.value)!)}>
                  {COVER_FORMATS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </select>
              </div>
            )}
            {isSlides ? (
              <div className="field">
                <label>Láminas ({slides!.length})</label>
                <ol className="slides-mini">{slides!.map((s, i) => <li key={i}><b>{s.title}</b> {s.text}</li>)}</ol>
              </div>
            ) : (
              texts.map((t, i) => (
                <div className="field" key={i}>
                  <label>{t.label}</label>
                  <textarea rows={t.label === 'Título' || t.label === 'Gancho' ? 2 : 1} value={t.value} onChange={(e) => setTexts((l) => l.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                </div>
              ))
            )}
            <div className="field">
              <label>Qué debe transmitir (opcional)</label>
              <textarea rows={2} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Ej.: misterio, cine negro, que dé ganas de deslizar…" />
            </div>
            {!isSlides && (
              <div className="field">
                <label>Foto de fondo (opcional)</label>
                <div className="bg-picker">
                  <button className={'bg-opt none' + (!bg ? ' on' : '')} onClick={() => setBg(null)}>Sin foto</button>
                  {bgList.map((m) => (
                    <button key={m.id} className={'bg-opt' + (bg?.id === m.id ? ' on' : '')} onClick={() => setBg(m)} title={m.name}>
                      <img src={m.kind === 'video' ? m.poster : m.url} alt="" />
                    </button>
                  ))}
                  <button className="bg-opt none" onClick={() => fileRef.current?.click()} title="Usar una foto tuya"><ImagePlus size={16} /></button>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { addBg(e.target.files?.[0]); e.target.value = ''; }} />
                </div>
              </div>
            )}
            <div className="row gap wrap">
              {task.status === 'running' ? (
                <button className="btn" onClick={task.cancel}><Square size={14} /> Detener</button>
              ) : (
                <button className="btn primary" onClick={generate}>
                  {variants.length ? <RefreshCw size={15} /> : <Sparkles size={15} />} {variants.length ? 'Otra ronda' : isSlides ? `Diseñar ${slides!.length} láminas` : 'Diseñar 3 propuestas'}
                </button>
              )}
            </div>
            {task.status === 'running' && <p className="activity"><Loader2 size={14} className="spin" /> Claude está diseñando… (30–90 s)</p>}
            {(task.error || err) && <p className="hint error">{task.error || err}</p>}
          </div>

          <div className={'studio-out' + (isSlides ? ' slides' : '')}>
            {variants.length === 0 && task.status !== 'running' && (
              <div className="studio-empty" style={{ aspectRatio: `${f.w} / ${f.h}` }}>
                <Sparkles size={26} />
                <span>Aquí aparecerán las propuestas</span>
              </div>
            )}
            {task.status === 'running' && variants.length === 0 && (
              <div className="studio-empty pulse" style={{ aspectRatio: `${f.w} / ${f.h}` }}><Loader2 size={26} className="spin" /></div>
            )}
            {variants.map((v, i) => (
              <button key={i} className={'variant' + (!isSlides && picked === i ? ' on' : '')} onClick={() => setPicked(i)} style={{ aspectRatio: `${f.w} / ${f.h}` }}>
                {v.png ? <img src={v.png} alt={`Propuesta ${i + 1}`} /> : v.error ? <span className="error small">{v.error}</span> : <Loader2 size={20} className="spin" />}
                {!isSlides && picked === i && v.png && <i className="variant-check"><Check size={14} /></i>}
                {isSlides && <i className="variant-num">{i + 1}</i>}
              </button>
            ))}
          </div>
        </div>

        <footer className="modal-foot">
          <span className="muted small">{f.w}×{f.h} px · PNG</span>
          <div className="row gap">
            <button className="btn" onClick={onClose}>Cancelar</button>
            <button className="btn primary" disabled={!ready || saving || (!isSlides && !variants[picked]?.png)} onClick={done}>
              {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />} {isSlides ? `Usar las ${ready} láminas` : 'Usar esta'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
