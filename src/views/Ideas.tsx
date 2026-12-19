import { useEffect, useMemo, useState } from 'react';
import { Copy, ImagePlus, Lightbulb, Loader2, Plus, Rocket, Search, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import { useApp } from '../lib/state';
import { useClaudeTask } from '../lib/claude';
import { extractJson } from '../lib/json';
import { fileToMedia, uid } from '../lib/media';
import { ideasPrompt, KIND_LABEL, kindFromFormat, STATUS_LABEL, validPlatforms } from '../lib/planning';
import { postSeedFromIdea } from '../lib/ideas';
import { PLATFORMS, PLATFORM_ORDER } from '../data/platforms';
import { PlatformIcon } from '../components/PlatformIcon';
import { CoverStudio } from '../components/CoverStudio';
import { MoveToProject } from '../components/MoveToProject';
import { IdeaTabs } from './Planner';
import type { Idea, IdeaKind, IdeaStatus, Project } from '../lib/types';
import { loc } from '../i18n';

const KINDS: IdeaKind[] = ['video', 'imagen', 'carrusel', 'texto', 'stories', 'evento'];
const STATUSES: IdeaStatus[] = ['idea', 'propuesta', 'borrador', 'material', 'aprobada', 'en-curso', 'publicada'];

export function IdeasView() {
  const { ideas, project, saveIdea, addIdeas, settings, ideaToOpen, consumeIdeaToOpen } = useApp();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<string>('all');
  const [status, setStatus] = useState<string>('all');
  const [pillar, setPillar] = useState<string>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [focus, setFocus] = useState('');
  const gen = useClaudeTask();

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return ideas
      .filter((i) => kind === 'all' || (i.kind ?? 'imagen') === kind)
      .filter((i) => status === 'all' || (i.status ?? 'idea') === status)
      .filter((i) => pillar === 'all' || i.pillarId === pillar)
      .filter((i) => !t || [i.title, i.hook, i.caption, i.notes].some((x) => x?.toLowerCase().includes(t)))
      .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || b.createdAt - a.createdAt);
  }, [ideas, q, kind, status, pillar]);

  const create = () => {
    const i: Idea = { id: uid(), projectId: project.id, title: 'Nueva idea', notes: '', platforms: [], createdAt: Date.now(), kind: 'imagen', status: 'idea' };
    saveIdea(i);
    setOpen(i.id);
  };

  const generate = async () => {
    const txt = await gen.run(ideasPrompt(8, focus), { model: settings.claudeModel, web: settings.claudeWeb }).catch(() => '');
    const arr = extractJson<{ title: string; kind?: string; hook?: string; caption?: string; notes?: string; check?: string; kpi?: string; pillar?: string; platforms?: string[] }[]>(txt);
    if (!Array.isArray(arr)) return;
    addIdeas(arr.filter((x) => x?.title).map((x) => ({
      id: uid(), projectId: project.id, title: x.title, notes: x.notes ?? '', hook: x.hook, caption: x.caption, check: x.check, kpi: x.kpi,
      kind: (KINDS as string[]).includes(x.kind ?? '') ? (x.kind as IdeaKind) : kindFromFormat(x.kind), status: 'propuesta' as IdeaStatus,
      pillarId: project.pillars.find((p) => p.name.toLowerCase() === (x.pillar ?? '').toLowerCase())?.id,
      platforms: validPlatforms(x.platforms), createdAt: Date.now(), source: 'Claude',
    })));
  };

  // Idea pedida desde otra pantalla (Ctrl+K, Agencia).
  useEffect(() => { if (ideaToOpen && ideas.some((i) => i.id === ideaToOpen)) setOpen(consumeIdeaToOpen()); }, [ideaToOpen, ideas, consumeIdeaToOpen]);
  const current = ideas.find((i) => i.id === open);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Ideas y plan</h1>
          <p className="muted small">Ideas visuales y de texto de <b>{project.name}</b>. Dale portada con Claude y, cuando esté lista, ábrela con IA para convertirla en publicación.</p>
        </div>
        <div className="row gap wrap">
          <button className="btn primary" onClick={create}><Plus size={16} /> Nueva idea</button>
        </div>
      </header>
      <IdeaTabs />

      <div className="card ideas-toolbar">
        <div className="search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ideas…" /></div>
        <select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">Todos los tipos</option>
          {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Todos los estados</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select aria-label="Pilar" value={pillar} onChange={(e) => setPillar(e.target.value)}>
          <option value="all">Todos los pilares</option>
          {project.pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div className="grow" />
        <input className="gen-focus" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Tema (opcional)" />
        {gen.status === 'running'
          ? <button className="btn" onClick={gen.cancel}><Loader2 size={14} className="spin" /> Pensando…</button>
          : <button className="btn" onClick={generate}><Sparkles size={15} /> Ideas con Claude</button>}
      </div>
      {gen.error && <p className="hint error">{gen.error}</p>}

      {list.length === 0 ? (
        <div className="card empty-state">
          <Lightbulb size={28} />
          <p>{ideas.length ? 'Ninguna idea con esos filtros.' : 'Aún no hay ideas. Crea una o pide algunas a Claude.'}</p>
        </div>
      ) : (
        <div className="idea-grid">
          {list.map((i) => <IdeaCard key={i.id} idea={i} project={project} onOpen={() => setOpen(i.id)} />)}
        </div>
      )}

      {current && <IdeaEditor idea={current} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Tarjeta con portada; si no tiene, una portada tipográfica con los colores del pilar. */
export function IdeaCard({ idea: i, project, onOpen }: { idea: Idea; project: Project; onOpen(): void }) {
  const pl = project.pillars.find((p) => p.id === i.pillarId);
  const c1 = pl?.color ?? project.palette?.[0] ?? project.color;
  const c2 = project.palette?.[1] ?? '#131D33';
  return (
    <button className="idea-card" onClick={onOpen}>
      <div className="idea-cover" style={{ ['--c1' as string]: c1, ['--c2' as string]: c2 }}>
        {i.cover ? <img src={i.cover.url} alt="" loading="lazy" /> : <span className="idea-cover-text">{i.hook || i.title}</span>}
        <span className={'idea-status s-' + (i.status ?? 'idea')}>{STATUS_LABEL[i.status ?? 'idea']}</span>
        <span className="idea-kind">{KIND_LABEL[i.kind ?? 'imagen']}</span>
      </div>
      <div className="idea-body2">
        <b className="clamp2">{i.title}</b>
        {i.hook && i.cover && <span className="muted small clamp2">“{i.hook}”</span>}
        <div className="row gap-xs small muted wrap">
          {pl && <span className="row gap-xs"><i className="pdot" style={{ background: pl.color }} />{pl.name}</span>}
          {i.date && <span>· {new Date(i.date + 'T12:00').toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: '2-digit' })}</span>}
          <span className="grow" />
          {i.platforms.map((p) => <PlatformIcon key={p} id={p} size={13} />)}
          {i.channels?.filter((c) => !(PLATFORM_ORDER as string[]).includes(c)).map((c) => <span key={c} className="kind">{c}</span>)}
        </div>
      </div>
    </button>
  );
}

function IdeaEditor({ idea, onClose }: { idea: Idea; onClose(): void }) {
  const { project, saveIdea, deleteIdea, startNewPost, settings, openPost, posts, moveIdea } = useApp();
  const [studio, setStudio] = useState<null | 'cover' | 'slides'>(null);
  const set = (patch: Partial<Idea>) => saveIdea({ ...idea, ...patch });
  const linked = idea.postId ? posts.find((p) => p.id === idea.postId) : undefined;

  const develop = () => {
    const { seed, scheduledAt } = postSeedFromIdea(idea, settings.defaultPlatforms);
    const postId = startNewPost(scheduledAt, seed);
    saveIdea({ ...idea, status: 'en-curso', postId });
  };

  const uploadCover = async (f?: File) => {
    if (f) set({ cover: await fileToMedia(f) });
  };

  const coverFormat = idea.kind === 'video' || idea.kind === 'stories' ? 'vertical' : 'feed';

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal idea-editor" role="dialog" aria-label="Idea">
        <header className="modal-head">
          <input className="title-input" value={idea.title} onChange={(e) => set({ title: e.target.value })} />
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        </header>
        {idea.source && <p className="muted small">Origen: {idea.source}</p>}

        <div className="idea-edit-grid">
          <div>
            <div className="idea-cover big" style={{ ['--c1' as string]: project.pillars.find((p) => p.id === idea.pillarId)?.color ?? project.color, ['--c2' as string]: project.palette?.[1] ?? '#131D33' }}>
              {idea.cover ? <img src={idea.cover.url} alt="" /> : <span className="idea-cover-text">{idea.hook || idea.title}</span>}
            </div>
            <div className="row gap-xs wrap cover-actions">
              <button className="btn sm primary" onClick={() => setStudio('cover')}><Wand2 size={14} /> Portada con Claude</button>
              <label className="btn sm"><ImagePlus size={14} /> Subir<input type="file" accept="image/*" hidden onChange={(e) => { uploadCover(e.target.files?.[0]); e.target.value = ''; }} /></label>
              {idea.cover && <button className="icon-btn danger" onClick={() => set({ cover: null })} title="Quitar portada"><Trash2 size={14} /></button>}
            </div>
            <div className="row gap wrap">
              <div className="field grow">
                <label>Tipo</label>
                <select value={idea.kind ?? 'imagen'} onChange={(e) => set({ kind: e.target.value as IdeaKind })}>
                  {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </div>
              <div className="field grow">
                <label>Estado</label>
                <select value={idea.status ?? 'idea'} onChange={(e) => set({ status: e.target.value as IdeaStatus })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
            </div>
            <div className="row gap wrap">
              <div className="field grow">
                <label>Pilar</label>
                <select value={idea.pillarId ?? ''} onChange={(e) => set({ pillarId: e.target.value || undefined })}>
                  <option value="">Sin pilar</option>
                  {project.pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="field grow">
                <label>Fecha sugerida</label>
                <input type="date" value={idea.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} />
              </div>
            </div>
            <div className="field">
              <label>Redes</label>
              <div className="chips small-chips">
                {PLATFORM_ORDER.map((p) => (
                  <button key={p} className={'chip' + (idea.platforms.includes(p) ? ' on' : '')} style={{ ['--pc' as string]: PLATFORMS[p].color }}
                    onClick={() => set({ platforms: idea.platforms.includes(p) ? idea.platforms.filter((x) => x !== p) : [...idea.platforms, p] })}>
                    <PlatformIcon id={p} size={14} />
                  </button>
                ))}
              </div>
              {!!idea.channels?.length && <p className="muted small">Otros canales: {idea.channels.join(', ')}</p>}
            </div>
          </div>

          <div>
            <div className="field"><label>Gancho / primera línea</label><textarea rows={2} value={idea.hook ?? ''} onChange={(e) => set({ hook: e.target.value })} /></div>
            <div className="field"><label>Texto para publicar</label><textarea rows={4} value={idea.caption ?? ''} onChange={(e) => set({ caption: e.target.value })} placeholder="Opcional: Claude lo escribe al desarrollar la idea" /></div>
            <div className="field"><label>Cómo se hace</label><textarea rows={4} value={idea.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
            {!!idea.shots?.length && (
              <div className="field">
                <label>Planos ({idea.shots.reduce((m, s) => Math.max(m, s.to ?? 0), 0)} s)</label>
                <ol className="shots">
                  {idea.shots.map((s, n) => (
                    <li key={n}><span className="shot-time">{s.from ?? ''}–{s.to ?? ''} s</span><div>{s.text && <b>«{s.text}»</b>} <span className="muted">{s.note}</span></div></li>
                  ))}
                </ol>
              </div>
            )}
            {!!idea.slides?.length && (
              <div className="field">
                <label className="row between">Láminas ({idea.slides.length}) <button className="btn sm" onClick={() => setStudio('slides')}><Wand2 size={13} /> Diseñar láminas</button></label>
                <ol className="shots">
                  {idea.slides.map((s, n) => <li key={n}><span className="shot-time">{n + 1}</span><div><b>{s.title}</b> {s.text} {s.image && <span className="muted">[{s.image}]</span>}</div></li>)}
                </ol>
              </div>
            )}
            <div className="field"><label>Qué falta o hay que comprobar</label><textarea rows={2} value={idea.check ?? ''} onChange={(e) => set({ check: e.target.value })} /></div>
            <div className="field"><label>Métrica</label><input value={idea.kpi ?? ''} onChange={(e) => set({ kpi: e.target.value })} /></div>
          </div>
        </div>

        <footer className="modal-foot">
          <div className="row gap">
            <button className="icon-btn danger" onClick={() => { deleteIdea(idea.id); onClose(); }} title="Mover a la papelera"><Trash2 size={15} /></button>
            <MoveToProject what="idea" from={idea.projectId} onMove={(to) => { moveIdea(idea.id, to); onClose(); }} />
            <button className="icon-btn" onClick={() => { saveIdea({ ...idea, id: uid(), title: idea.title + ' (copia)', postId: undefined, sourceId: undefined, createdAt: Date.now() }); }} title="Duplicar"><Copy size={15} /></button>
          </div>
          <div className="row gap wrap">
            {linked && <button className="btn" onClick={() => openPost(linked.id)}>Ver publicación</button>}
            <button className="btn primary" onClick={develop} title="Crea la publicación con todo lo de la idea; allí añades fotos/vídeos o los generas con Claude">
              <Rocket size={15} /> {linked ? 'Desarrollar otra vez' : 'Desarrollar con IA'}
            </button>
          </div>
        </footer>
      </div>

      {studio === 'cover' && (
        <CoverStudio
          title="Portada de la idea"
          format={coverFormat}
          texts={[{ label: 'Gancho', value: idea.hook || idea.title }, { label: 'Texto secundario', value: '' }, { label: 'Llamada a la acción', value: '' }]}
          brief={[idea.title, idea.notes].filter(Boolean).join('. ').slice(0, 400)}
          onClose={() => setStudio(null)}
          onDone={(items) => items[0] && set({ cover: items[0] })}
        />
      )}
      {studio === 'slides' && idea.slides && (
        <CoverStudio
          title="Láminas del carrusel"
          slides={idea.slides}
          brief={idea.notes.slice(0, 300)}
          onClose={() => setStudio(null)}
          onDone={(items) => {
            const { seed, scheduledAt } = postSeedFromIdea(idea, settings.defaultPlatforms);
            const postId = startNewPost(scheduledAt, { ...seed, media: items });
            saveIdea({ ...idea, cover: idea.cover ?? items[0], status: 'en-curso', postId });
          }}
        />
      )}
    </div>
  );
}
