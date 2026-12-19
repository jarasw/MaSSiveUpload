import { useMemo, useRef, useState } from 'react';
import { Pencil, Crop, FolderHeart, AlertTriangle, CalendarClock, CircleAlert, Lightbulb, Loader2, Plus, Save, Send, Sparkles, Wand2 } from 'lucide-react';
import { EXTRA_PLATFORMS, MAIN_PLATFORMS, PLATFORMS, PLATFORM_ORDER, type PlatformId } from '../data/platforms';
import { useApp } from '../lib/state';
import { validate, issueSummary, resolvePostType, platformText, platformTitle, platformMedia, textLength, extractHashtags, autoPostType, usesCover, COVER_LABEL } from '../lib/validate';
import { ALT_NETS } from '../lib/guided';
import { useClaudeTask } from '../lib/claude';
import { rewritePrompt, titlePrompt } from '../lib/prompts';
import { PlatformIcon } from '../components/PlatformIcon';
import { MediaPanel } from '../components/MediaPanel';
import { ThumbnailPicker } from '../components/ThumbnailPicker';
import { TagInput } from '../components/TagInput';
import { SeoPanel, SeoBadge, useSeoScores } from '../components/SeoPanel';
import { PublishDialog } from '../components/PublishDialog';
import { MetricsEditor } from '../components/MetricsEditor';
import { PreviewPanel } from '../previews/PreviewPanel';
import type { Post, YouTubeOptions } from '../lib/types';
import { DEFAULT_YT, YT_CATEGORIES, isConnected, useAccounts } from '../lib/publisher';
import { suggestSlots } from '../lib/planning';
import { CoverStudio } from '../components/CoverStudio';
import { postTextsPrompt } from '../lib/ideas';
import { extractJson } from '../lib/json';
import { MoveToProject } from '../components/MoveToProject';
import { ReviewCard } from '../components/ReviewCard';
import { TemplatePicker } from '../components/TemplatePicker';
import { UtmRow } from '../components/UtmRow';
import { cropTargets, cropRect, insertTemplate } from '../lib/productivity';
import { LibraryDialog } from '../components/LibraryDialog';
import { CropDialog } from '../components/CropDialog';
import { cropMedia, uid as newId } from '../lib/media';
import type { MediaItem as MItem } from '../lib/types';
import type { PlatformOverride } from '../lib/types';
import { loc } from '../i18n';

function toLocalInput(ms: number | null) {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function Composer() {
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [library, setLibrary] = useState(false);
  const [cropping, setCropping] = useState<MItem | null>(null);
  const [autoCropping, setAutoCropping] = useState(false);
  const { current, setCurrent, saveCurrent, startNewPost, posts, project, projectPosts, ideas, setView, movePost, setActiveProject, saveProject } = useApp();
  // Recorte: proporción que muestra sin recortar cada red elegida (según el tipo de publicación).
  const needs = current.platforms
    .filter((pid) => current.overrides[pid]?.media === undefined)
    .map((pid) => ({ pid, type: resolvePostType(pid, current) }))
    .filter((x) => x.type.accepts === 'image' || x.type.accepts === 'image+video')
    .map((x) => ({ pid: x.pid, range: x.type.ratioRange }));
  const targets = cropTargets(current.media, needs);
  const autoCrop = async (ratio: number, label: string) => {
    setAutoCropping(true);
    try {
      const out: MItem[] = [];
      for (const m of current.media) {
        const r = m.width / m.height;
        out.push(m.kind === 'image' && Math.abs(r - ratio) > 0.01 ? await cropMedia(m, cropRect(m.width, m.height, ratio), label.replace(/[^\d]+/g, 'x').replace(/x$/, '')) : m);
      }
      setCurrent((c) => ({ ...c, media: out }));
    } finally {
      setAutoCropping(false);
    }
  };
  const idea = current.ideaId ? ideas.find((i) => i.id === current.ideaId) : undefined;
  const writer = useClaudeTask();
  const [studio, setStudio] = useState<null | 'image' | 'slides' | 'thumb'>(null);
  const [writeMsg, setWriteMsg] = useState('');
  const [moreNets, setMoreNets] = useState(false);
  const showExtra = moreNets || current.platforms.some((p) => EXTRA_PLATFORMS.includes(p));
  const [slots, setSlots] = useState<number[]>([]);
  const accounts = useAccounts(current.projectId ?? project.id);
  const autoNets = current.platforms.filter((pid) => isConnected(accounts, pid));
  const manualNets = current.platforms.filter((pid) => !isConnected(accounts, pid));
  const [tab, setTab] = useState<PlatformId>(current.platforms[0] ?? 'instagram');
  const [publishOpen, setPublishOpen] = useState(false);
  const [flash, setFlash] = useState('');
  const rewrite = useClaudeTask();
  const titles = useClaudeTask();

  const patch = (p: Partial<Post>) => setCurrent((c) => ({ ...c, ...p }));

  // Claude escribe el texto común y el de cada red a partir de la idea.
  const writeTexts = async () => {
    setWriteMsg('');
    const txt = await writer.run(postTextsPrompt(idea, current), { model: 'sonnet', web: false }).catch(() => '');
    const j = extractJson<Record<string, string>>(txt);
    if (!j) { if (txt) setWriteMsg('Claude no devolvió el formato esperado. Prueba otra vez.'); return; }
    setCurrent((c) => {
      const overrides: Partial<Record<PlatformId, PlatformOverride>> = { ...c.overrides };
      for (const pid of c.platforms) if (typeof j[pid] === 'string' && j[pid].trim()) overrides[pid] = { ...(overrides[pid] ?? {}), text: j[pid].trim() };
      return { ...c, title: j.title?.trim() || c.title, text: j.text?.trim() || c.text, overrides };
    });
    setWriteMsg('Textos escritos: revisa cada red en las pestañas de abajo.');
  };
  const isSaved = posts.some((p) => p.id === current.id);

  const results = useMemo(
    () => Object.fromEntries(current.platforms.map((pid) => [pid, validate(pid, current)])) as Record<PlatformId, ReturnType<typeof validate>>,
    [current],
  );

  const activeTab = current.platforms.includes(tab) ? tab : current.platforms[0];
  const video = current.media.find((m) => m.kind === 'video');
  const titleNets = current.platforms.filter((pid) => resolvePostType(pid, current).needsTitle || (pid === 'tiktok' && resolvePostType(pid, current).id === 'photo') || pid === 'pinterest');
  const needsTitle = titleNets.length > 0;
  const hasYouTube = current.platforms.includes('youtube');
  // Portada común: solo si alguna red elegida la usa (en un carrusel o una foto, la portada es la primera imagen).
  const coverNets = current.platforms.filter((pid) => usesCover(pid, current) && current.overrides[pid]?.thumbnail === undefined);

  const togglePlatform = (pid: PlatformId) => {
    const on = current.platforms.includes(pid);
    const platforms = on ? current.platforms.filter((x) => x !== pid) : PLATFORM_ORDER.filter((x) => x === pid || current.platforms.includes(x));
    patch({ platforms });
    if (!on) setTab(pid);
  };

  // Un valor undefined quita esa personalización (vuelve a lo común).
  const setOverride = (pid: PlatformId, o: Partial<PlatformOverride>) =>
    setCurrent((c) => {
      const next: PlatformOverride = { ...c.overrides[pid], ...o };
      for (const k of Object.keys(next) as (keyof PlatformOverride)[]) if (next[k] === undefined) delete next[k];
      const overrides = { ...c.overrides };
      if (Object.keys(next).length) overrides[pid] = next; else delete overrides[pid];
      return { ...c, overrides };
    });

  const notify = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(''), 1800);
  };

  const save = () => {
    saveCurrent();
    notify('Borrador guardado');
  };

  const schedule = () => {
    if (!current.scheduledAt) return;
    saveCurrent({ status: 'scheduled' });
    notify('Programado para ' + new Date(current.scheduledAt).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' }));
  };

  const runRewrite = (pid: PlatformId) => {
    rewrite.run(rewritePrompt(pid, current), { model: 'sonnet', web: false }).then((t) => setOverride(pid, { text: t.trim() })).catch(() => {});
  };

  const totalErrors = current.platforms.reduce((n, pid) => n + issueSummary(results[pid]).errors, 0);
  const seo = useSeoScores();

  return (
    <div className="composer">
      <div className="composer-edit">
        <header className="page-head">
          <div>
            <h1>{isSaved ? 'Editar publicación' : 'Nueva publicación'}</h1>
            <p className="muted small">
              {current.status === 'scheduled' && current.scheduledAt
                ? `Programada · ${new Date(current.scheduledAt).toLocaleString(loc(), { dateStyle: 'full', timeStyle: 'short' })}`
                : current.status === 'published' ? 'Publicada' : 'Borrador · se guarda solo mientras escribes'}
            </p>
          </div>
          <div className="row gap wrap">
            <MoveToProject label from={current.projectId ?? project.id} onMove={(to) => { movePost(current.id, to); setActiveProject(to); }} />
            <button className="btn ghost" onClick={() => startNewPost()} title="Empezar otra publicación"><Plus size={16} /> Nueva</button>
            <button className="btn" onClick={save}><Save size={16} /> Guardar</button>
            <button className="btn primary" onClick={() => setPublishOpen(true)} disabled={!current.platforms.length}>
              <Send size={16} /> Publicar
            </button>
          </div>
        </header>
        {flash && <div className="toast">{flash}</div>}

        <section className="card">
          <div className="card-head">
            <h2 className="card-title">Redes</h2>
            {!current.platforms.some((p) => EXTRA_PLATFORMS.includes(p)) && (
              <button className="link-btn" onClick={() => setMoreNets((v) => !v)}>{showExtra ? 'Menos redes' : `+ Más redes (${EXTRA_PLATFORMS.map((p) => PLATFORMS[p].name).join(', ')})`}</button>
            )}
          </div>
          <div className="chips">
            {(showExtra ? PLATFORM_ORDER : MAIN_PLATFORMS).map((pid) => {
              const on = current.platforms.includes(pid);
              const sum = on ? issueSummary(results[pid]) : null;
              return (
                <button key={pid} className={'chip' + (on ? ' on' : '') + (EXTRA_PLATFORMS.includes(pid) ? ' extra' : '')} onClick={() => togglePlatform(pid)} style={{ ['--pc' as string]: PLATFORMS[pid].color }}>
                  <PlatformIcon id={pid} size={18} />
                  {PLATFORMS[pid].name}
                  {sum && (sum.errors ? <CircleAlert size={14} className="error" /> : sum.warns ? <AlertTriangle size={14} className="warn" /> : null)}
                </button>
              );
            })}
          </div>
        </section>

        {(idea || current.plan?.notes) && (
          <section className="card idea-banner">
            {idea?.cover && <img className="idea-banner-cover" src={idea.cover.url} alt="" />}
            <div className="grow">
              <div className="small muted">{idea ? 'Desde la idea' : 'Del plan'}</div>
              <b>{idea?.title ?? current.title}</b>
              {(idea?.check) && <div className="small warn">Comprobar: {idea.check}</div>}
              <div className="row gap-xs wrap idea-banner-actions">
                <button className="btn sm primary" onClick={writeTexts} disabled={writer.status === 'running' || !current.platforms.length}>
                  {writer.status === 'running' ? <Loader2 size={14} className="spin" /> : <Wand2 size={14} />} Escribir textos con Claude
                </button>
                <button className="btn sm" onClick={() => setStudio('image')}><Sparkles size={14} /> Diseñar imagen</button>
                {!!idea?.slides?.length && <button className="btn sm" onClick={() => setStudio('slides')}><Sparkles size={14} /> Diseñar las {idea.slides.length} láminas</button>}
                {idea && <button className="btn sm ghost" onClick={() => setView('ideas')}>Ver idea</button>}
              </div>
              {writer.status === 'running' && <p className="activity small"><Loader2 size={13} className="spin" /> {writer.activity || 'Escribiendo…'}</p>}
              {(writer.error || writeMsg) && <p className={'hint ' + (writer.error ? 'error' : 'ok')}>{writer.error || writeMsg}</p>}
            </div>
          </section>
        )}

        <section className="card">
          <div className="card-head">
            <h2 className="card-title">Archivos <span className="muted small">· el orden es el del carrusel</span></h2>
            <div className="row gap-xs wrap">
              <button className="btn sm" onClick={() => setLibrary(true)} title="Logos, fotos de producto y todo lo usado en el proyecto"><FolderHeart size={14} /> Biblioteca</button>
              <button className="btn sm" onClick={() => setStudio('image')} title="Claude diseña una imagen con tus colores y textos"><Sparkles size={14} /> Crear imagen con Claude</button>
            </div>
          </div>
          <MediaPanel media={current.media} onChange={(media) => patch({ media })} onCrop={setCropping}
            onStar={(m) => saveProject((p) => ((p.library ?? []).some((x) => (x.path ?? x.url) === (m.path ?? m.url)) ? p : { ...p, library: [{ ...m, id: newId() }, ...(p.library ?? [])] }))}
            isStarred={(m) => (project.library ?? []).some((x) => (x.path ?? x.url) === (m.path ?? m.url))} />
          {targets.map((t) => (
            <div key={t.label} className="crop-suggest">
              <Crop size={15} />
              <span className="grow">{t.platforms.map((p) => PLATFORMS[p].name).join(' y ')} {t.platforms.length > 1 ? 'recortarán' : 'recortará'} {current.media.filter((m) => m.kind === 'image').length > 1 ? 'tus imágenes' : 'tu imagen'}. Mejor a {t.label}.</span>
              <button className="btn sm" disabled={autoCropping} onClick={() => autoCrop(t.ratio, t.label)}>{autoCropping ? <Loader2 size={14} className="spin" /> : null} Recortar al centro</button>
              {current.media.filter((m) => m.kind === 'image').length === 1 && <button className="btn sm ghost" onClick={() => setCropping(current.media.find((m) => m.kind === 'image')!)}>Elegir encuadre</button>}
            </div>
          ))}
        </section>
        {library && <LibraryDialog onClose={() => setLibrary(false)} onPick={(items) => setCurrent((c) => ({ ...c, media: [...c.media, ...items] }))} />}
        {cropping && (
          <CropDialog media={cropping} targets={cropTargets([cropping], needs)} onClose={() => setCropping(null)}
            onDone={(item, replace) => setCurrent((c) => ({ ...c, media: replace ? c.media.map((m) => (m.id === cropping.id ? item : m)) : [...c.media, item] }))} />
        )}
        {studio === 'image' && (
          <CoverStudio
            title="Imagen con Claude"
            format={current.platforms.some((p) => p === 'tiktok' || p === 'youtube') && !current.platforms.includes('linkedin') ? 'vertical' : 'feed'}
            texts={[{ label: 'Título', value: idea?.hook || current.plan?.hook || current.title }, { label: 'Texto secundario', value: '' }, { label: 'Llamada a la acción', value: '' }]}
            brief={[idea?.title, idea?.notes].filter(Boolean).join('. ').slice(0, 400)}
            backgrounds={current.media}
            onClose={() => setStudio(null)}
            onDone={(items) => setCurrent((c) => ({ ...c, media: [...c.media, ...items] }))}
          />
        )}
        {studio === 'slides' && idea?.slides && (
          <CoverStudio title="Láminas del carrusel" slides={idea.slides} brief={idea.notes.slice(0, 300)} onClose={() => setStudio(null)}
            onDone={(items) => setCurrent((c) => ({ ...c, media: [...c.media, ...items] }))} />
        )}
        {studio === 'thumb' && (
          <CoverStudio title="Miniatura con Claude" format="wide" texts={[{ label: 'Título', value: current.title || idea?.hook || '' }]} backgrounds={current.media}
            onClose={() => setStudio(null)} onDone={(items) => items[0] && patch({ thumbnail: items[0] })} />
        )}

        <section className="card">
          {needsTitle && (
            <div className="field">
              <label>
                Título <span className="muted small">· {titleNets.map((p) => PLATFORMS[p].name).join(', ')} · cámbialo por red en su pestaña</span>
                {hasYouTube && (
                  <button className="link-btn" onClick={() => titles.run(titlePrompt(current), { model: 'sonnet', web: false })} disabled={titles.status === 'running'}>
                    {titles.status === 'running' ? <Loader2 size={13} className="spin" /> : <Wand2 size={13} />} Sugerir títulos
                  </button>
                )}
              </label>
              <div className="input-wrap">
                <input value={current.title} onChange={(e) => patch({ title: e.target.value })} placeholder="Un título claro con la palabra clave al principio" />
                <span className={'counter' + (current.title.length > 100 ? ' over' : current.title.length > 70 ? ' near' : '')}>{current.title.length}/100</span>
              </div>
              {titles.text && (
                <div className="suggestions">
                  {titles.text.split('\n').map((l) => l.replace(/^\s*\d+[.)]\s*/, '').replace(/^["“]|["”]$/g, '').trim()).filter(Boolean).slice(0, 5).map((t) => (
                    <button key={t} className="suggestion" onClick={() => patch({ title: t })}>{t} <span className="muted small">{t.length}</span></button>
                  ))}
                </div>
              )}
              {titles.error && <p className="hint error">{titles.error}</p>}
            </div>
          )}
          <div className="field">
            <label>Palabra clave principal <span className="muted small">· lo que escribiría tu público en el buscador; la usa el indicador SEO</span></label>
            <input value={current.keyword ?? ''} onChange={(e) => patch({ keyword: e.target.value || undefined })} placeholder="Ej.: recetas fáciles de cena, ahorrar dinero, zapatillas running" />
            {!current.keyword && project.keywords.length > 0 && (
              <div className="chips slots">
                {project.keywords.slice(0, 8).map((k) => <button key={k} className="chip" onClick={() => patch({ keyword: k })}>{k}</button>)}
              </div>
            )}
          </div>
          <div className="field">
            <label>
              Texto / descripción
              <TemplatePicker current={current.text} at={current.scheduledAt} onInsert={(tpl, filled) => {
                const r = insertTemplate(current.text, tpl, filled, textRef.current?.selectionStart);
                patch({ text: r.text });
                requestAnimationFrame(() => { textRef.current?.focus(); textRef.current?.setSelectionRange(r.cursor, r.cursor); });
              }} />
            </label>
            <textarea
              ref={textRef}
              rows={7}
              value={current.text}
              onChange={(e) => patch({ text: e.target.value })}
              placeholder="Escribe el texto común. Empieza con un gancho: es lo único que se ve antes de 'más'. Puedes adaptarlo a cada red abajo."
            />
            <div className="counters">
              {current.platforms.map((pid) => {
                const len = textLength(pid, platformText(pid, current));
                const lim = PLATFORMS[pid].textLimit;
                const pct = Math.min(100, (len / lim) * 100);
                return (
                  <div key={pid} className={'mini-counter' + (len > lim ? ' over' : '')} title={`${PLATFORMS[pid].name}: ${len}/${lim}`}>
                    <PlatformIcon id={pid} size={13} />
                    <div className="bar"><i style={{ width: pct + '%' }} /></div>
                    <span>{len}/{lim}</span>
                  </div>
                );
              })}
              <span className="muted small">#{extractHashtags(current.text).length}</span>
            </div>
            <UtmRow />
          </div>
          {coverNets.length > 0 && (
            <div className="field">
              <label>Portada / miniatura <span className="muted small">· {coverNets.map((p) => PLATFORMS[p].name).join(', ')}</span></label>
              <ThumbnailPicker video={video} thumbnail={current.thumbnail} onChange={(thumbnail) => patch({ thumbnail })} />
              <button className="link-btn" onClick={() => setStudio('thumb')}><Sparkles size={13} /> Diseñar miniatura con Claude</button>
            </div>
          )}
          {current.plan && (current.plan.hook || current.plan.notes || current.plan.format) && (
            <div className="plan-note">
              <b>Del plan:</b> {current.plan.format && <span className="kind">{current.plan.format}</span>}
              {current.plan.hook && <div>Gancho: “{current.plan.hook}”</div>}
              {current.plan.notes && <div className="muted">{current.plan.notes}</div>}
            </div>
          )}
        </section>


        {activeTab && (
          <section className="card">
            <div className="tabs">
              {current.platforms.map((pid) => {
                const s = issueSummary(results[pid]);
                return (
                  <button key={pid} className={'tab' + (pid === activeTab ? ' on' : '')} onClick={() => setTab(pid)}>
                    <PlatformIcon id={pid} size={15} /> {PLATFORMS[pid].name}
                    {seo[pid] && <SeoBadge score={seo[pid].score} />}
                    {s.errors > 0 && <em className="dot error" />}
                    {!s.errors && s.warns > 0 && <em className="dot warn" />}
                  </button>
                );
              })}
            </div>
            <PlatformTab
              pid={activeTab}
              post={current}
              onPatch={patch}
              issues={results[activeTab]}
              onOverride={(o) => setOverride(activeTab, o)}
              onRewrite={() => runRewrite(activeTab)}
              rewriting={rewrite.status === 'running'}
              rewriteError={rewrite.error}
            />
          </section>
        )}

        {Object.keys(current.publishedOn ?? {}).length > 0 && (
          <section className="card">
            <div className="card-head">
              <h2 className="card-title">Resultados</h2>
              <button className="link-btn" onClick={() => setView('results')}>Ver estadísticas</button>
            </div>
            <MetricsEditor post={current} />
          </section>
        )}

        <ReviewCard />
        <SeoPanel active={activeTab} onActive={setTab} />

        <section className="card">
          <h2 className="card-title"><CalendarClock size={15} /> Cuándo y cómo</h2>
          {project.pillars.length > 0 && (
            <div className="field">
              <label>Pilar de contenido</label>
              <div className="chips">
                {project.pillars.map((pl) => (
                  <button key={pl.id} className={'chip' + (current.pillarId === pl.id ? ' on' : '')} style={{ ['--pc' as string]: pl.color }}
                    onClick={() => patch({ pillarId: current.pillarId === pl.id ? undefined : pl.id })}>
                    <i className="pdot" style={{ background: pl.color }} /> {pl.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <label>Programar</label>
            <div className="row gap wrap">
              <input type="datetime-local" value={toLocalInput(current.scheduledAt)} onChange={(e) => patch({ scheduledAt: e.target.value ? new Date(e.target.value).getTime() : null })} />
              <button className="btn" disabled={!current.scheduledAt} onClick={schedule}>Programar</button>
              <button className="btn ghost" onClick={() => setSlots(suggestSlots(current.platforms, projectPosts.filter((p) => p.id !== current.id)))} title="Huecos libres en las mejores horas de tu red principal (según tus propios resultados cuando ya hay datos)">
                <Lightbulb size={14} /> Sugerir hora
              </button>
              {current.status === 'scheduled' && <button className="btn ghost" onClick={() => saveCurrent({ status: 'draft' })}>Quitar de la agenda</button>}
            </div>
            {slots.length > 0 && (
              <div className="chips slots">
                {slots.map((t) => (
                  <button key={t} className={'chip' + (current.scheduledAt === t ? ' on' : '')} onClick={() => { patch({ scheduledAt: t }); setSlots([]); }}>
                    {new Date(t).toLocaleString(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </button>
                ))}
              </div>
            )}
            <label className="check">
              <input type="checkbox" checked={current.autoPublish !== false} onChange={(e) => patch({ autoPublish: e.target.checked })} />
              Publicar sola a esa hora en las redes conectadas
            </label>
            <p className="hint">
              {autoNets.length > 0 && <>Automático: {autoNets.map((p) => PLATFORMS[p].name).join(', ')}. </>}
              {manualNets.length > 0 && <>Te avisaré para hacer la subida guiada en: {manualNets.map((p) => PLATFORMS[p].name).join(', ')}. </>}
              La app debe estar abierta o en la bandeja a esa hora.
            </p>
          </div>
        </section>
        {totalErrors > 0 && <p className="hint error center">Hay {totalErrors} error(es) que impedirían publicar en alguna red.</p>}
      </div>

      <aside className="composer-preview">
        <PreviewPanel post={current} active={activeTab} onActive={setTab} />
      </aside>

      {publishOpen && <PublishDialog onClose={() => setPublishOpen(false)} />}
    </div>
  );
}

/** Redes donde el título se ve (y se puede cambiar por red). */
const TITLE_NETS: PlatformId[] = ['youtube', 'tiktok', 'pinterest', 'linkedin'];
const TITLE_HINT: Partial<Record<PlatformId, string>> = {
  youtube: 'Título del vídeo', tiktok: 'Título de las fotos (solo carrusel de fotos)', pinterest: 'Título del pin', linkedin: 'Título del documento (solo PDF/carrusel)',
};
/** Redes donde sirve dejar algo en el primer comentario o en una respuesta. */
const COMMENT_NETS: PlatformId[] = ['instagram', 'tiktok', 'facebook', 'linkedin', 'youtube', 'x', 'threads', 'bluesky'];
const COMMENT_HINT: Partial<Record<PlatformId, string>> = {
  linkedin: 'Pon aquí el enlace: en el texto le resta alcance.',
  x: 'Respuesta a tu propio post: buen sitio para el enlace.',
  threads: 'Respuesta a tu propio hilo.',
  bluesky: 'Respuesta a tu propio post.',
  youtube: 'Comentario fijado: enlace, pregunta para comentar…',
  instagram: 'Para enlaces o una pregunta que invite a comentar.',
};

function PlatformTab({ pid, post, issues, onOverride, onPatch, onRewrite, rewriting, rewriteError }: {
  pid: PlatformId;
  post: Post;
  onPatch(p: Partial<Post>): void;
  issues: ReturnType<typeof validate>;
  onOverride(o: Partial<PlatformOverride>): void;
  onRewrite(): void;
  rewriting: boolean;
  rewriteError: string;
}) {
  const p = PLATFORMS[pid];
  const o = post.overrides[pid] ?? {};
  const type = resolvePostType(pid, post);
  const auto = autoPostType(pid, platformMedia(pid, post));
  const len = textLength(pid, platformText(pid, post));
  const { setCurrent } = useApp();
  const yt = { ...DEFAULT_YT, ...(post.youtube ?? {}) };
  const setYt = (o: Partial<YouTubeOptions>) => setCurrent((c) => ({ ...c, youtube: { ...DEFAULT_YT, ...(c.youtube ?? {}), ...o } }));
  const ownMedia = o.media !== undefined;
  const ownThumb = o.thumbnail !== undefined;
  const showTitle = TITLE_NETS.includes(pid) && (pid !== 'tiktok' || type.id === 'photo') && (pid !== 'linkedin' || type.id === 'document');
  const custom = [o.text && 'texto', o.title && 'título', ownMedia && 'archivos', ownThumb && 'portada', o.postType && 'tipo'].filter(Boolean) as string[];
  const title = platformTitle(pid, post);
  const video = platformMedia(pid, post).find((m) => m.kind === 'video');

  return (
    <div className="platform-tab">
      <div className={'custom-bar' + (custom.length ? ' on' : '')}>
        {custom.length
          ? <><span className="grow">Personalizado para {p.name}: <b>{custom.join(', ')}</b>. Lo demás usa el contenido común.</span>
            <button className="btn sm ghost" onClick={() => onOverride({ text: undefined, title: undefined, media: undefined, thumbnail: undefined, postType: undefined })}>Volver a lo común</button></>
          : <span>{p.name} usa el contenido común. Cambia aquí lo que quieras que sea distinto solo en {p.name}.</span>}
      </div>
      <div className="row gap wrap">
        <div className="field grow">
          <label>Tipo de publicación</label>
          <select value={o.postType ?? ''} onChange={(e) => onOverride({ postType: e.target.value || undefined })}>
            <option value="">Automático ({p.postTypes.find((t) => t.id === auto)?.name})</option>
            {p.postTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div className="field grow">
          <label>Mejor horario orientativo</label>
          <div className="static">{p.bestTimes}</div>
        </div>
      </div>
      {pid === 'youtube' && (
        <div className="row gap wrap">
          <div className="field grow">
            <label>Visibilidad</label>
            <select value={yt.privacy} onChange={(e) => setYt({ privacy: e.target.value as YouTubeOptions['privacy'] })}>
              <option value="public">Público</option>
              <option value="unlisted">Oculto (solo con enlace)</option>
              <option value="private">Privado</option>
              <option value="scheduled">Programado en YouTube (usa la fecha de "Programar")</option>
            </select>
          </div>
          <div className="field grow">
            <label>Categoría</label>
            <select value={yt.categoryId} onChange={(e) => setYt({ categoryId: e.target.value })}>
              {YT_CATEGORIES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
          <label className="check grow"><input type="checkbox" checked={yt.madeForKids} onChange={(e) => setYt({ madeForKids: e.target.checked })} /> Creado para niños</label>
        </div>
      )}
      {pid === 'youtube' && yt.privacy === 'scheduled' && (
        <p className="hint">Con "Programado en YouTube" puedes pulsar Publicar ya: el vídeo se sube ahora y YouTube lo hace público a la hora elegida, aunque tengas el PC apagado.</p>
      )}
      {pid === 'youtube' && (
        <>
          <div className="field">
            <label>Descripción larga <span className="muted small">· opcional; vacía = el texto</span></label>
            <textarea rows={4} value={post.description} onChange={(e) => onPatch({ description: e.target.value })} placeholder={'Resumen en las 2 primeras líneas…\n\n00:00 Intro\n01:15 …'} />
          </div>
          <div className="field">
            <label>Etiquetas <span className="muted small">· YouTube dice que importan poco; sirven sobre todo para errores de escritura</span></label>
            <TagInput tags={post.tags} onChange={(tags) => onPatch({ tags })} placeholder="palabra clave, otra, … (Enter o coma)" limit={500} />
          </div>
        </>
      )}

      {showTitle && (
        <div className="field">
          <label>{TITLE_HINT[pid]} <span className="muted small">· vacío = el título común</span></label>
          <div className="input-wrap">
            <input value={o.title ?? ''} onChange={(e) => onOverride({ title: e.target.value || undefined })} placeholder={post.title || 'Título solo para ' + p.name} />
            {p.titleLimit && <span className={'counter' + (title.length > p.titleLimit ? ' over' : '')}>{title.length}/{p.titleLimit}</span>}
          </div>
        </div>
      )}

      <div className="field">
        <label>
          Texto solo para {p.name} <span className="muted small">· vacío = el texto común</span>
          <span className="row gap-xs">
            {!o.text && post.text && <button className="link-btn" onClick={() => onOverride({ text: post.text })}><Pencil size={13} /> Partir del común</button>}
            <button className="link-btn" onClick={onRewrite} disabled={rewriting}>
              {rewriting ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} Adaptar con Claude
            </button>
          </span>
        </label>
        <div className="input-wrap">
          <textarea rows={4} value={o.text ?? ''} onChange={(e) => onOverride({ text: e.target.value || undefined })} placeholder={post.text || 'Texto específico para esta red'} />
          <span className={'counter' + (len > p.textLimit ? ' over' : '')}>{len}/{p.textLimit}</span>
        </div>
        {rewriteError && <p className="hint error">{rewriteError}</p>}
      </div>

      <div className="field">
        <label>Archivos en {p.name}</label>
        <div className="seg small">
          <button className={!ownMedia ? 'on' : ''} onClick={() => onOverride({ media: undefined })}>Los comunes ({post.media.length})</button>
          <button className={ownMedia ? 'on' : ''} onClick={() => !ownMedia && onOverride({ media: post.media.map((m) => ({ ...m })) })}>Propios para {p.name}</button>
        </div>
        {ownMedia && (
          <>
            <p className="muted small">Quita, reordena o añade fotos y vídeos solo para {p.name}. Los comunes no cambian.</p>
            <MediaPanel media={o.media!} onChange={(media) => onOverride({ media })} withAlt={ALT_NETS.includes(pid)} />
          </>
        )}
      </div>

      {usesCover(pid, post) && (
        <div className="field">
          <label>{COVER_LABEL[pid]}</label>
          <div className="seg small">
            <button className={!ownThumb ? 'on' : ''} onClick={() => onOverride({ thumbnail: undefined })}>La común</button>
            <button className={ownThumb ? 'on' : ''} onClick={() => !ownThumb && onOverride({ thumbnail: post.thumbnail })}>Propia para {p.name}</button>
          </div>
          {ownThumb && <ThumbnailPicker video={video} thumbnail={o.thumbnail ?? null} onChange={(thumbnail) => onOverride({ thumbnail })} />}
        </div>
      )}

      {pid === 'pinterest' && (
        <div className="field">
          <label>Enlace de destino <span className="muted small">· a dónde lleva el pin (tu web, producto, artículo)</span></label>
          <input value={o.link ?? ''} onChange={(e) => onOverride({ link: e.target.value || undefined })} placeholder="https://…" />
        </div>
      )}

      {COMMENT_NETS.includes(pid) && (
        <div className="field">
          <label>{pid === 'x' || pid === 'threads' || pid === 'bluesky' ? 'Respuesta' : 'Primer comentario'} <span className="muted small">· opcional · {COMMENT_HINT[pid] ?? 'se copia en la subida guiada'}</span></label>
          <textarea rows={2} value={o.firstComment ?? ''} onChange={(e) => onOverride({ firstComment: e.target.value || undefined })} placeholder={pid === 'linkedin' ? 'Enlace al artículo: https://…' : ''} />
        </div>
      )}

      <ul className="issues">
        {issues.length === 0 && <li className="ok">Todo correcto para {type.name}.</li>}
        {issues.map((i, k) => (
          <li key={k} className={i.level}>
            {i.level === 'error' ? <CircleAlert size={14} /> : i.level === 'warn' ? <AlertTriangle size={14} /> : <Lightbulb size={14} />}
            {i.msg}
          </li>
        ))}
      </ul>
    </div>
  );
}
