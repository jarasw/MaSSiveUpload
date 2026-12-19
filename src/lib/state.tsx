import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { moveIdeaTo, movePostTo } from './agency';
import { refreshMediaUrl, uid } from './media';
import type { Idea, MediaItem, Post, Profile, Project, Settings, TrashEntry } from './types';
import { MAIN_PLATFORMS } from '../data/platforms';
import { setClaudeContext } from './claude';
import { projectContext } from './projectContext';
import { applyLanguage } from '../i18n';
import { applyAppearance } from './appearance';
import type { QueueRange } from './queue';

export interface QueueRequest { projectId?: string | null; range?: QueueRange }

export type View =
  | 'agency' | 'home' | 'composer' | 'calendar' | 'planner' | 'ideas' | 'posts' | 'results' | 'rivals' | 'listening' | 'inbox' | 'formats'
  | 'brand' | 'networks' | 'client' | 'assistant' | 'memory' | 'settings';

const DEFAULT_SETTINGS: Settings = {
  claudeModel: 'sonnet',
  claudeWeb: true,
  defaultPlatforms: [...MAIN_PLATFORMS],
  theme: 'dark',
  previewDevice: 'mobile',
  runInBackground: true,
};

const DEFAULT_PROFILE: Profile = {
  name: 'Tu Marca',
  handle: 'tumarca',
  bio: '',
  headline: '',
  avatar: null,
  banner: null,
  verified: false,
};

export const DEFAULT_PROJECT_ID = 'default';
export const PROJECT_COLORS = ['#7c5cff', '#ff5c8a', '#3ccf8e', '#f5b041', '#3ea6ff', '#e85d75', '#a0e05c', '#ff8a3d'];

export function makeProject(name: string, color = PROJECT_COLORS[0], id = uid()): Project {
  return {
    id, name, color, createdAt: Date.now(),
    niche: '', audience: '', tone: '', goals: '', cta: '', avoid: '', references: '', language: 'Español (España)',
    keywords: [], hashtags: [],
    pillars: [
      { id: uid(), name: 'Educar', color: '#3ea6ff' },
      { id: uid(), name: 'Inspirar', color: '#ff5c8a' },
      { id: uid(), name: 'Entretener', color: '#f5b041' },
      { id: uid(), name: 'Vender', color: '#3ccf8e' },
    ],
    frequency: { instagram: 4, tiktok: 4, x: 5, youtube: 1, linkedin: 3 },
    memory: [],
    profile: { ...DEFAULT_PROFILE, name },
  };
}

export function newPost(settings: Settings, projectId: string): Post {
  const now = Date.now();
  return {
    id: uid(), createdAt: now, updatedAt: now, status: 'draft', scheduledAt: null,
    title: '', text: '', description: '', tags: [], media: [], thumbnail: null,
    platforms: [...settings.defaultPlatforms], overrides: {}, publishedOn: {}, projectId,
  };
}

export interface ProjectFile {
  msuProject: 1;
  project: Project;
  /** replacesTitle: corrige en su sitio una idea existente con ese título (conserva portada y publicación). */
  ideas?: (Idea & { pillarName?: string; replacesTitle?: string })[];
  posts?: (Post & { pillarName?: string })[];
  /** Si ya existe un proyecto con ese nombre, añade a él en vez de crear otro. */
  merge?: boolean;
}

const uniq = <T,>(a: T[]) => [...new Set(a)];

/** Días que se guarda lo borrado antes de eliminarlo del todo. */
export const TRASH_DAYS = 30;

const fixOverrides = (o: Post['overrides']): Post['overrides'] => {
  if (!o) return o;
  const out: Post['overrides'] = {};
  for (const [k, v] of Object.entries(o) as [keyof Post['overrides'], NonNullable<Post['overrides'][keyof Post['overrides']]>][]) {
    out[k] = { ...v, ...(v.media ? { media: v.media.map(refreshMediaUrl) } : {}), ...(v.thumbnail ? { thumbnail: refreshMediaUrl(v.thumbnail) } : {}) };
  }
  return out;
};
const fixMedia = (post: Post): Post => ({ ...post, media: post.media.map(refreshMediaUrl), thumbnail: post.thumbnail ? refreshMediaUrl(post.thumbnail) : null, overrides: fixOverrides(post.overrides) });
const fixProfile = (p: Profile): Profile => ({ ...DEFAULT_PROFILE, ...p, avatar: p.avatar ? refreshMediaUrl(p.avatar) : null, banner: p.banner ? refreshMediaUrl(p.banner) : null });

interface AppState {
  ready: boolean;
  /** Primera vez que se abre la app: se muestra la bienvenida. */
  onboarding: boolean;
  finishOnboarding(): void;
  view: View;
  setView(v: View): void;
  /** Todas las publicaciones (de todos los proyectos). */
  posts: Post[];
  /** Publicaciones del proyecto activo. */
  projectPosts: Post[];
  current: Post;
  setCurrent(p: Post | ((p: Post) => Post)): void;
  saveCurrent(patch?: Partial<Post>): Post;
  openPost(id: string): void;
  startNewPost(scheduledAt?: number | null, seed?: Partial<Post>): string;
  addPosts(list: Post[]): void;
  deletePost(id: string): void;
  duplicatePost(id: string): void;
  /** Quita publicaciones sin pasar por la papelera (copias automáticas que se pueden regenerar). */
  removePosts(ids: string[]): void;
  updatePost(id: string, patch: Partial<Post> | ((p: Post) => Partial<Post>)): void;
  /** Pasa una publicación a otro proyecto (sale con las cuentas de ese proyecto). */
  movePost(id: string, projectId: string): void;
  moveIdea(id: string, projectId: string): void;
  /** Abre una idea (de cualquier proyecto) en la pantalla de Ideas. */
  openIdea(id: string): void;
  /** Idea pendiente de abrir en la pantalla de Ideas. */
  ideaToOpen: string | null;
  consumeIdeaToOpen(): string | null;
  projects: Project[];
  project: Project;
  setActiveProject(id: string): void;
  saveProject(p: Project | ((p: Project) => Project)): void;
  /** Cambia un proyecto concreto (aunque no sea el activo), p. ej. desde tareas en segundo plano. */
  updateProject(id: string, fn: (p: Project) => Project): void;
  createProject(name: string): void;
  deleteProject(id: string): void;
  /** Importa un proyecto exportado (con sus ideas y publicaciones). Devuelve su nombre. */
  importProject(file: ProjectFile): string;
  /** Prepara el proyecto activo para exportarlo. */
  exportProject(): ProjectFile;
  profile: Profile;
  setProfile(p: Profile): void;
  /** Ideas del proyecto activo. */
  ideas: Idea[];
  /** Ideas de todos los proyectos. */
  allIdeas: Idea[];
  saveIdea(i: Idea): void;
  addIdeas(list: Idea[]): void;
  deleteIdea(id: string): void;
  /** Lo borrado (recuperable durante TRASH_DAYS días). */
  trash: TrashEntry[];
  restoreTrash(entryId: string): void;
  /** Elimina definitivamente una entrada, o todas con 'all'. */
  purgeTrash(entryId: string | 'all'): void;
  /** Aviso breve en la parte de abajo (por ejemplo, "Movida a…"). */
  notice: string | null;
  notify(text: string | null): void;
  /** Cola de subida abierta (todo lo pendiente, red a red). */
  queue: QueueRequest | null;
  openQueue(req?: QueueRequest | null): void;
  /** Lo último que se ha borrado (para "Deshacer"). */
  undo: TrashEntry | null;
  dismissUndo(): void;
  settings: Settings;
  /** Idioma ya aplicado a la interfaz (cambia cuando termina de cargarse su traducción). */
  uiLang: string;
  setSettings(s: Settings): void;
  /** Texto enviado al asistente desde otras pantallas. */
  assistantSeed: string | null;
  askAssistant(prompt: string): void;
  consumeAssistantSeed(): string | null;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>('home');
  const [posts, setPosts] = useState<Post[]>([]);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeId, setActiveId] = useState(DEFAULT_PROJECT_ID);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [current, setCurrentState] = useState<Post>(() => newPost(DEFAULT_SETTINGS, DEFAULT_PROJECT_ID));
  const [assistantSeed, setAssistantSeed] = useState<string | null>(null);
  const [ideaToOpen, setIdeaToOpen] = useState<string | null>(null);
  const [notice, notify] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueueRequest | null>(null);
  const openQueue = useCallback((req?: QueueRequest | null) => setQueue(req === null ? null : req ?? {}), []);
  const [trash, setTrash] = useState<TrashEntry[]>([]);
  const [undo, setUndo] = useState<TrashEntry | null>(null);
  const saveTimer = useRef<number>(0);

  useEffect(() => {
    (async () => {
      const [p, s, oldProfile, cur, prj, act, ids, tr] = await Promise.all([
        api.store.get<Post[]>('posts'),
        api.store.get<Settings>('settings'),
        api.store.get<Profile>('profile'),
        api.store.get<Post>('currentDraft'),
        api.store.get<Project[]>('projects'),
        api.store.get<string>('activeProject'),
        api.store.get<Idea[]>('ideas'),
        api.store.get<TrashEntry[]>('trash'),
      ]);
      // Papelera: lo que lleva más de 30 días se borra del todo (los proyectos, también con sus sesiones).
      const limit = Date.now() - TRASH_DAYS * 864e5;
      for (const e of tr ?? []) if (e.at < limit && e.kind === 'project' && e.project) api.guided.forgetProject(e.project.id);
      setTrash((tr ?? []).filter((e) => e.at >= limit));
      let st = { ...DEFAULT_SETTINGS, ...(s ?? {}) };
      // Migración: la primera versión tenía un único perfil y ningún proyecto.
      let list = prj?.length ? prj : [{ ...makeProject('Mi proyecto', PROJECT_COLORS[0], DEFAULT_PROJECT_ID), profile: oldProfile ?? { ...DEFAULT_PROFILE } }];
      list = list.map((x) => ({ ...makeProject(x.name, x.color, x.id), ...x, profile: fixProfile(x.profile ?? DEFAULT_PROFILE), cover: x.cover ? refreshMediaUrl(x.cover) : x.cover }));
      // Primera vez: un único proyecto sin tocar y nada publicado → bienvenida. Quien ya usaba la app no la ve.
      if (!st.onboarded) {
        const untouched = list.length === 1 && list[0].id === DEFAULT_PROJECT_ID && list[0].name === 'Mi proyecto' && !list[0].niche && !p?.length;
        if (untouched) setOnboarding(true);
        else { st = { ...st, onboarded: true }; api.store.set('settings', st); }
      }
      setSettingsState(st);
      setProjects(list);
      const active = list.some((x) => x.id === act) ? act! : list[0].id;
      setActiveId(active);
      // Limpieza: los borradores del calendario de ChatGPT repetían las ideas (variantes A/B del mismo vídeo).
      // Ya viven en Ideas con su fecha; se quitan los que sigan vacíos (sin archivos ni publicar).
      const redundant = (x: Post) => x.sourceId?.startsWith('chatgpt-cal:') && !x.media.length && !Object.keys(x.publishedOn ?? {}).length;
      if (p) setPosts(p.filter((x) => !redundant(x)).map((x) => fixMedia({ ...x, projectId: x.projectId ?? list[0].id })));
      if (ids) setIdeas(ids.map((i) => (i.cover ? { ...i, cover: refreshMediaUrl(i.cover) } : i)));
      setCurrentState(cur ? fixMedia({ ...cur, projectId: cur.projectId ?? active }) : newPost(st, active));
      setReady(true);
    })();
  }, []);

  /** Si la publicación en edición ya está guardada, pasa sus cambios a la lista (así no se pierden ni se publica una versión vieja). */
  const syncSaved = useCallback((c: Post) => {
    setPosts((l) => {
      const i = l.findIndex((x) => x.id === c.id);
      if (i < 0 || l[i] === c || l[i].updatedAt >= c.updatedAt) return l;
      const copy = l.slice();
      copy[i] = { ...c, projectId: c.projectId ?? l[i].projectId };
      return copy;
    });
  }, []);

  // Guarda el borrador actual con un pequeño retraso para no escribir en cada tecla.
  useEffect(() => {
    if (!ready) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => { api.store.set('currentDraft', current); syncSaved(current); }, 400);
  }, [current, ready, syncSaved]);

  useEffect(() => { if (ready) api.store.set('posts', posts); }, [posts, ready]);
  useEffect(() => { if (ready) api.store.set('projects', projects); }, [projects, ready]);
  useEffect(() => { if (ready) api.store.set('ideas', ideas); }, [ideas, ready]);
  useEffect(() => { if (ready) api.store.set('trash', trash); }, [trash, ready]);

  const toTrash = useCallback((entry: Omit<TrashEntry, 'id' | 'at'>) => {
    const e: TrashEntry = { ...entry, id: uid(), at: Date.now() };
    setTrash((l) => [e, ...l]);
    setUndo(e);
  }, []);
  useEffect(() => { if (ready) api.store.set('activeProject', activeId); }, [activeId, ready]);


  // Idioma de la interfaz (el traductor cambia los textos en pantalla; tu contenido no se toca).
  const [uiLang, setUiLang] = useState('es');
  const [onboarding, setOnboarding] = useState(false);
  useEffect(() => {
    if (!ready) return;
    applyLanguage(settings.language ?? 'es').then((ok) => setUiLang(ok ? settings.language ?? 'es' : 'es')).catch(() => setUiLang('es'));
  }, [settings.language, ready]);

  const project = projects.find((x) => x.id === activeId) ?? projects[0] ?? makeProject('Mi proyecto', PROJECT_COLORS[0], DEFAULT_PROJECT_ID);

  // Tema y apariencia (también si cambias el modo claro/oscuro o el contraste de Windows con la app abierta).
  useEffect(() => {
    const apply = () => applyAppearance(settings, project.color);
    apply();
    const queries = ['(prefers-color-scheme: light)', '(prefers-contrast: more)'].map((q) => matchMedia(q));
    queries.forEach((q) => q.addEventListener('change', apply));
    return () => queries.forEach((q) => q.removeEventListener('change', apply));
  }, [settings.theme, settings.appearance, project.color]); // eslint-disable-line react-hooks/exhaustive-deps
  const projectPosts = useMemo(() => posts.filter((p) => (p.projectId ?? DEFAULT_PROJECT_ID) === project.id), [posts, project.id]);

  // La memoria del proyecto activo acompaña a todas las consultas a Claude.
  useEffect(() => { setClaudeContext(projectContext(project, projectPosts)); }, [project, projectPosts]);

  const setSettings = useCallback((s: Settings) => {
    setSettingsState(s);
    api.store.set('settings', s);
  }, []);
  const finishOnboarding = useCallback(() => {
    setOnboarding(false);
    setSettingsState((s) => { const n = { ...s, onboarded: true }; api.store.set('settings', n); return n; });
  }, []);

  const saveProject = useCallback((p: Project | ((p: Project) => Project)) => {
    setProjects((list) => list.map((x) => (x.id === (typeof p === 'function' ? activeId : p.id) ? (typeof p === 'function' ? p(x) : p) : x)));
  }, [activeId]);

  const updateProject = useCallback((id: string, fn: (p: Project) => Project) => {
    setProjects((list) => list.map((x) => (x.id === id ? fn(x) : x)));
  }, []);

  const setProfile = useCallback((profile: Profile) => saveProject((p) => ({ ...p, profile })), [saveProject]);

  const setActiveProject = useCallback((id: string) => {
    setActiveId(id);
    setCurrentState((c) => (c.text || c.title || c.media.length ? c : { ...c, projectId: id }));
  }, []);

  const createProject = useCallback((name: string) => {
    setProjects((list) => {
      const p = makeProject(name, PROJECT_COLORS[list.length % PROJECT_COLORS.length]);
      setActiveId(p.id);
      return [...list, p];
    });
  }, []);

  // Borrar un proyecto lo manda a la papelera con sus publicaciones e ideas. Sus sesiones se conservan
  // hasta que se elimine del todo, para que al recuperarlo siga todo como estaba.
  const deleteProject = useCallback((id: string) => {
    if (projects.length <= 1) return;
    const prj = projects.find((x) => x.id === id);
    if (!prj) return;
    const own = (x: Post) => (x.projectId ?? DEFAULT_PROJECT_ID) === id;
    toTrash({ kind: 'project', label: prj.name, project: prj, posts: posts.filter(own), ideas: ideas.filter((x) => x.projectId === id) });
    const rest = projects.filter((x) => x.id !== id);
    setProjects(rest);
    setActiveId((a) => (a === id ? rest[0].id : a));
    setPosts((l) => l.filter((x) => !own(x)));
    setIdeas((l) => l.filter((x) => x.projectId !== id));
  }, [projects, posts, ideas, toTrash]);

  const restoreTrash = useCallback((entryId: string) => {
    const e = trash.find((x) => x.id === entryId);
    if (!e) return;
    const exists = (pid?: string) => !!pid && projects.some((x) => x.id === pid);
    if (e.kind === 'project' && e.project) {
      const prj = e.project;
      setProjects((l) => (l.some((x) => x.id === prj.id) ? l : [...l, prj]));
      setPosts((l) => [...(e.posts ?? []).filter((p) => !l.some((x) => x.id === p.id)).map(fixMedia), ...l]);
      setIdeas((l) => [...(e.ideas ?? []).filter((i) => !l.some((x) => x.id === i.id)), ...l]);
      setActiveId(prj.id);
    } else if (e.kind === 'post' && e.post) {
      // Si su proyecto ya no existe, vuelve al proyecto activo.
      const p = { ...fixMedia(e.post), projectId: exists(e.post.projectId) ? e.post.projectId : activeId };
      setPosts((l) => (l.some((x) => x.id === p.id) ? l : [p, ...l]));
    } else if (e.kind === 'idea' && e.idea) {
      const i = { ...e.idea, projectId: exists(e.idea.projectId) ? e.idea.projectId : activeId };
      setIdeas((l) => (l.some((x) => x.id === i.id) ? l : [i, ...l]));
    }
    setTrash((l) => l.filter((x) => x.id !== entryId));
    setUndo((u) => (u?.id === entryId ? null : u));
  }, [trash, projects, activeId]);

  const purgeTrash = useCallback((entryId: string | 'all') => {
    const list = entryId === 'all' ? trash : trash.filter((x) => x.id === entryId);
    if (!list.length) return;
    // Antes de eliminar nada del todo, copia de seguridad.
    api.backups.create(entryId === 'all' ? 'antes-de-vaciar' : 'antes-de-borrar');
    for (const e of list) if (e.kind === 'project' && e.project && !projects.some((x) => x.id === e.project!.id)) api.guided.forgetProject(e.project.id);
    const ids = new Set(list.map((x) => x.id));
    setTrash((l) => l.filter((x) => !ids.has(x.id)));
    setUndo((u) => (u && ids.has(u.id) ? null : u));
  }, [trash, projects]);

  const dismissUndo = useCallback(() => setUndo(null), []);

  const importProject = useCallback((file: ProjectFile) => {
    if (file?.msuProject !== 1 || !file.project?.name) throw new Error('El archivo no es un proyecto de MaSSive Upload.');
    // Importar puede cambiar mucho: antes, copia de seguridad.
    api.backups.create('antes-de-importar');
    const existing = file.merge ? projects.find((x) => x.name.toLowerCase() === file.project.name.toLowerCase()) : undefined;
    let target: Project;
    if (existing) {
      // Fusión: completa el proyecto sin borrar lo que ya tienes.
      const fp = file.project;
      const pillars = [...existing.pillars];
      for (const pl of fp.pillars ?? []) if (!pillars.some((x) => x.name.toLowerCase() === pl.name.toLowerCase())) pillars.push({ ...pl, id: uid() });
      const memory = [...existing.memory];
      for (const m of fp.memory ?? []) if (!memory.some((x) => x.text === m.text)) memory.push({ ...m, id: uid() });
      target = {
        ...existing,
        ...Object.fromEntries(Object.entries(fp).filter(([k, v]) => typeof v === 'string' && v && !['id', 'name', 'color'].includes(k))),
        palette: fp.palette?.length ? fp.palette : existing.palette,
        keywords: uniq([...existing.keywords, ...(fp.keywords ?? [])]),
        hashtags: uniq([...existing.hashtags, ...(fp.hashtags ?? [])]),
        pillars, memory,
        cover: fp.cover ? fixMedia({ media: [fp.cover] } as Post).media[0] : existing.cover,
      };
      setProjects((list) => list.map((x) => (x.id === existing.id ? target : x)));
    } else {
      const base = makeProject(file.project.name, file.project.color);
      target = { ...base, ...file.project, id: uid(), createdAt: Date.now(), profile: fixProfile({ ...base.profile, ...(file.project.profile ?? {}) }) };
      setProjects((list) => [...list, target]);
    }
    const id = target.id;
    const pillarId = (x: { pillarId?: string; pillarName?: string }) =>
      x.pillarName ? target.pillars.find((p) => p.name.toLowerCase() === x.pillarName!.toLowerCase())?.id : existing ? undefined : x.pillarId;
    const fixCover = (c?: MediaItem | null) => (c ? fixMedia({ media: [c] } as Post).media[0] : c);
    // Los identificadores se crean fuera de los actualizadores para enlazar publicaciones con su idea.
    // Las ideas que ya existen (mismo origen o título a sustituir) se actualizan en su sitio.
    const own = ideas.filter((i) => i.projectId === id);
    const updated = new Map<string, Idea>();
    const newIdeas: Idea[] = [];
    for (const { pillarName, replacesTitle, ...i } of file.ideas ?? []) {
      const old = own.find((o) => (i.sourceId && o.sourceId === i.sourceId) || (replacesTitle && o.title === replacesTitle));
      const pid = pillarId({ pillarId: i.pillarId, pillarName });
      if (old) {
        const keep = old.status === 'en-curso' || old.status === 'publicada';
        updated.set(old.id, { ...old, ...i, id: old.id, projectId: id, pillarId: pid ?? old.pillarId, cover: i.cover ? fixCover(i.cover) : old.cover,
          postId: old.postId, status: keep ? old.status : i.status ?? old.status, createdAt: old.createdAt });
      } else newIdeas.push({ ...i, id: uid(), projectId: id, pillarId: pid, cover: fixCover(i.cover) });
    }
    const ideaIds = new Map([...newIdeas, ...updated.values()].filter((i) => i.sourceId).map((i) => [i.sourceId!, i.id]));
    const newPosts = (file.posts ?? []).map(({ pillarName, ...x }) => fixMedia({
      ...x, id: uid(), projectId: id, publishedOn: x.publishedOn ?? {}, overrides: x.overrides ?? {},
      pillarId: pillarId({ pillarId: x.pillarId, pillarName }), ideaId: x.ideaId ? ideaIds.get(x.ideaId) : undefined,
    }));
    setIdeas((l) => {
      const known = new Set(l.filter((i) => i.projectId === id && i.sourceId).map((i) => i.sourceId));
      return [...newIdeas.filter((i) => !i.sourceId || !known.has(i.sourceId)), ...l.map((i) => updated.get(i.id) ?? i)];
    });
    setPosts((l) => {
      const known = new Set(l.filter((x) => x.projectId === id && x.sourceId).map((x) => x.sourceId));
      return [...newPosts.filter((x) => !x.sourceId || !known.has(x.sourceId)), ...l];
    });
    setActiveId(id);
    return target.name;
  }, [projects, ideas]);

  const exportProject = useCallback((): ProjectFile => ({
    msuProject: 1,
    project: project,
    ideas: ideas.filter((i) => i.projectId === project.id),
    posts: posts.filter((x) => (x.projectId ?? DEFAULT_PROJECT_ID) === project.id),
  }), [project, ideas, posts]);

  const setCurrent = useCallback((p: Post | ((p: Post) => Post)) => {
    setCurrentState((prev) => {
      const next = typeof p === 'function' ? p(prev) : p;
      return { ...next, updatedAt: Date.now() };
    });
  }, []);

  const saveCurrent = useCallback(
    (patch?: Partial<Post>) => {
      const saved = { ...current, ...(patch ?? {}), projectId: current.projectId ?? activeId, updatedAt: Date.now() };
      setCurrentState(saved);
      setPosts((list) => {
        const i = list.findIndex((x) => x.id === saved.id);
        if (i < 0) return [saved, ...list];
        const copy = list.slice();
        copy[i] = saved;
        return copy;
      });
      return saved;
    },
    [current, activeId],
  );

  const openPost = useCallback(
    (id: string) => {
      const p = posts.find((x) => x.id === id);
      if (p) {
        // Al abrir una publicación de otro proyecto (calendario global, Ctrl+K), se cambia a su proyecto:
        // así Claude, las cuentas y las vistas previas son las suyas.
        const pid = p.projectId ?? DEFAULT_PROJECT_ID;
        if (pid !== activeId && projects.some((x) => x.id === pid)) setActiveId(pid);
        syncSaved(current);
        setCurrentState(p.id === current.id && current.updatedAt > p.updatedAt ? current : p);
        setView('composer');
      }
    },
    [posts, activeId, projects, current, syncSaved],
  );

  const startNewPost = useCallback(
    (scheduledAt?: number | null, seed?: Partial<Post>) => {
      const p = { ...newPost(settings, activeId), ...(seed ?? {}) };
      if (scheduledAt) p.scheduledAt = scheduledAt;
      syncSaved(current);
      setCurrentState(p);
      setView('composer');
      return p.id;
    },
    [settings, activeId, current, syncSaved],
  );

  const addPosts = useCallback((list: Post[]) => setPosts((l) => [...list, ...l]), []);

  const removePosts = useCallback((ids: string[]) => { const set = new Set(ids); setPosts((l) => l.filter((x) => !set.has(x.id))); }, []);

  const deletePost = useCallback((id: string) => {
    const p = posts.find((x) => x.id === id);
    if (p) toTrash({ kind: 'post', label: (p.title || p.text || 'Publicación sin texto').replace(/\s+/g, ' ').slice(0, 80), projectId: p.projectId, post: p });
    setPosts((l) => l.filter((x) => x.id !== id));
    setCurrentState((c) => (c.id === id ? newPost(settings, activeId) : c));
  }, [posts, settings, activeId, toTrash]);

  const duplicatePost = useCallback((id: string) => {
    setPosts((l) => {
      const p = l.find((x) => x.id === id);
      if (!p) return l;
      const now = Date.now();
      // La copia es contenido nuevo: sin resultados ni aprobación de la original.
      return [{ ...p, id: uid(), status: 'draft', scheduledAt: null, createdAt: now, updatedAt: now, publishedOn: {}, results: {}, remindedAt: undefined,
        metrics: undefined, metricsAskedAt: undefined, approval: undefined, approvalWarnedAt: undefined, checks: undefined }, ...l];
    });
  }, []);

  // Acepta una función para aplicar cambios sobre el estado más reciente (publicaciones en paralelo).
  const updatePost = useCallback((id: string, patch: Partial<Post> | ((p: Post) => Partial<Post>)) => {
    const apply = (x: Post) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch), updatedAt: Date.now() });
    setPosts((l) => l.map((x) => (x.id === id ? apply(x) : x)));
    setCurrentState((c) => (c.id === id ? apply(c) : c));
  }, []);

  const movePost = useCallback((id: string, projectId: string) => {
    const to = projects.find((x) => x.id === projectId);
    if (!to) return;
    const move = (p: Post) => movePostTo(p, projects.find((x) => x.id === (p.projectId ?? DEFAULT_PROJECT_ID)), to);
    setPosts((l) => l.map((x) => (x.id === id ? move(x) : x)));
    setCurrentState((c) => (c.id === id ? move(c) : c));
    notify(`Movida a ${to.name}: saldrá con las cuentas de ese proyecto`);
  }, [projects]);

  const moveIdea = useCallback((id: string, projectId: string) => {
    const to = projects.find((x) => x.id === projectId);
    if (!to) return;
    setIdeas((l) => l.map((x) => (x.id === id ? moveIdeaTo(x, projects.find((p) => p.id === x.projectId), to) : x)));
    notify(`Idea movida a ${to.name}`);
  }, [projects]);

  const openIdea = useCallback((id: string) => {
    const i = ideas.find((x) => x.id === id);
    if (!i) return;
    if (i.projectId !== activeId && projects.some((x) => x.id === i.projectId)) setActiveId(i.projectId);
    setIdeaToOpen(id);
    setView('ideas');
  }, [ideas, activeId, projects]);

  const consumeIdeaToOpen = useCallback(() => {
    const v = ideaToOpen;
    if (v) setIdeaToOpen(null);
    return v;
  }, [ideaToOpen]);

  const saveIdea = useCallback((i: Idea) => setIdeas((l) => (l.some((x) => x.id === i.id) ? l.map((x) => (x.id === i.id ? i : x)) : [i, ...l])), []);
  const addIdeas = useCallback((list: Idea[]) => setIdeas((l) => [...list, ...l]), []);
  const deleteIdea = useCallback((id: string) => {
    const i = ideas.find((x) => x.id === id);
    if (i) toTrash({ kind: 'idea', label: i.title || 'Idea sin título', projectId: i.projectId, idea: i });
    setIdeas((l) => l.filter((x) => x.id !== id));
  }, [ideas, toTrash]);

  const askAssistant = useCallback((prompt: string) => {
    setAssistantSeed(prompt);
    setView('assistant');
  }, []);

  const consumeAssistantSeed = useCallback(() => {
    const s = assistantSeed;
    setAssistantSeed(null);
    return s;
  }, [assistantSeed]);

  const projectIdeas = useMemo(() => ideas.filter((i) => i.projectId === project.id), [ideas, project.id]);

  const value = useMemo<AppState>(
    () => ({
      ready, view, setView, posts, projectPosts, current, setCurrent, saveCurrent, openPost, startNewPost, addPosts, deletePost, duplicatePost, removePosts, updatePost,
      movePost, moveIdea, openIdea, ideaToOpen, consumeIdeaToOpen, allIdeas: ideas, notice, notify, queue, openQueue,
      projects, project, setActiveProject, saveProject, updateProject, createProject, deleteProject, importProject, exportProject,
      profile: project.profile, setProfile, ideas: projectIdeas, saveIdea, addIdeas, deleteIdea, trash, restoreTrash, purgeTrash, undo, dismissUndo,
      settings, setSettings, uiLang, assistantSeed, askAssistant, consumeAssistantSeed, onboarding, finishOnboarding,
    }),
    [ready, view, posts, projectPosts, current, setCurrent, saveCurrent, openPost, startNewPost, addPosts, deletePost, duplicatePost, removePosts, updatePost,
      movePost, moveIdea, openIdea, ideaToOpen, consumeIdeaToOpen, ideas, notice, queue, openQueue,
      projects, project, setActiveProject, saveProject, updateProject, createProject, deleteProject, importProject, exportProject, setProfile, projectIdeas, saveIdea, addIdeas, deleteIdea, trash, restoreTrash, purgeTrash, undo, dismissUndo,
      settings, setSettings, uiLang, assistantSeed, askAssistant, consumeAssistantSeed, onboarding, finishOnboarding],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp fuera de AppProvider');
  return c;
}
