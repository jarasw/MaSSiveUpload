import type { AccountSnapshot } from './types';
// Acceso al proceso principal de Electron. Si la interfaz se abre en un navegador
// normal (modo desarrollo web), usa localStorage y desactiva lo que no está disponible.

/** Mención tal y como la devuelve una fuente (ver electron/listening.cjs). */
export interface RawMention {
  id: string; source: string; url: string; author?: string; handle?: string; title?: string; text: string; at: number;
  likes?: number; comments?: number; shares?: number; views?: number; followers?: number; place?: string; sentiment?: 'pos' | 'neg'; lang?: string;
}

export interface ClaudeEvent {
  id: string;
  type: 'delta' | 'tool' | 'done';
  text?: string;
  name?: string;
  input?: Record<string, unknown>;
  error?: string;
}

export interface ClaudeStatus {
  ok: boolean;
  path: string | null;
  version?: string;
  error?: string;
  /** IA a la que se refiere (claude, chatgpt, gemini, local). */
  provider?: AiProvider;
  /** Codex instalado pero sin sesión de ChatGPT. */
  needsLogin?: boolean;
}

export type AiProvider = 'claude' | 'chatgpt' | 'gemini' | 'local';
export interface AiConfig {
  provider: AiProvider;
  label: string;
  gemini: { hasKey: boolean; model: string };
  chatgpt: { path: string; model: string };
  local: { preset: string; baseUrl: string; model: string; hasKey: boolean };
}
/** Lo que se puede cambiar (las claves se mandan pero nunca vuelven). */
export interface AiConfigPatch {
  provider?: AiProvider;
  geminiKey?: string; geminiModel?: string;
  codexPath?: string; codexModel?: string;
  localPreset?: string; localBase?: string; localModel?: string; localKey?: string;
}
export interface AiDetect { claude: boolean; claudeInstalled: boolean; chatgpt: boolean; gemini: boolean; ollama: boolean; lmstudio: boolean }

export interface AccountStatus {
  id: 'youtube' | 'linkedin';
  configured: boolean;
  connected: boolean;
  account: { id: string; name: string; avatar: string | null; handle?: string } | null;
  redirectUri: string;
  clientId: string;
  expiresAt?: number | null;
  error?: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export interface PublishJob {
  title: string;
  text: string;
  description: string;
  tags: string[];
  media: { name: string; kind: 'image' | 'video'; path: string | null; url: string; width: number; height: number }[];
  thumbnail: { name: string; path: string | null; url: string } | null;
  postType: string;
  scheduledAt: number | null;
  options?: { privacy?: string; categoryId?: string; madeForKids?: boolean };
}

export interface PublishResult {
  id: string;
  url: string;
  warnings: string[];
  note?: string;
}

export interface PublishProgress {
  jobId: string;
  platform: string;
  phase: string;
  pct: number;
}

export interface GuidedJob {
  platform: string;
  postId: string;
  /** Proyecto cuya sesión se usa (cada proyecto tiene sus propias cuentas). */
  projectId: string;
  projectName?: string;
  projectColor?: string;
  text: string;
  fields: { label: string; value: string }[];
  files: string[];
  pdfImages?: { path: string | null; url: string; width: number; height: number }[];
  kinds: 'image' | 'video' | 'mixed' | 'document';
  testUrl?: string;
}

export interface GuidedStatus {
  platform: string;
  postId: string;
  text: string;
  attached: boolean;
  closed?: boolean;
}

export interface BackupInfo {
  name: string;
  at: number;
  reason: string;
  label: string;
  size: number;
  projects?: number;
  projectNames?: string[];
  posts?: number;
  ideas?: number;
  damaged?: boolean;
}

export interface BackupStatus {
  /** Si al arrancar los datos estaban dañados: archivo apartado y copia recuperada. */
  recovery: { damagedFile: string | null; restored: BackupInfo | null } | null;
  dir: string;
  extraDir: string | null;
  extraOk: boolean;
}

interface Bridge {
  isDesktop: boolean;
  store: { get<T>(key: string): Promise<T | null>; set(key: string, value: unknown): Promise<boolean> };
  sys: {
    /** Versión de la app (opcional: no existe en apps abiertas antes de actualizar). */
    version?(): Promise<{ version: string; packaged: boolean }>;
    /** Actualizaciones automáticas (solo escritorio). */
    update?: {
      status(): Promise<import('./updates').UpdateStatus>;
      check(): Promise<import('./updates').UpdateStatus>;
      install(): Promise<boolean>;
      setEnabled(on: boolean): Promise<import('./updates').UpdateStatus>;
      onStatus(cb: (s: import('./updates').UpdateStatus) => void): () => void;
    };
    openExternal(url: string): Promise<void>;
    copy(text: string): Promise<void>;
    showInFolder(p: string): Promise<void>;
    pickFiles(opts?: { multi?: boolean }): Promise<{ path: string; name: string; size: number }[]>;
    fileExists(p: string): Promise<boolean>;
    exportPackage(payload: { postId: string; items: { platform: string; text: string; files: string[] }[] }): Promise<string | null>;
    /** Guarda una imagen (data URL) y devuelve su ruta. En la web devuelve null. */
    saveImage(dataUrl: string, name: string): Promise<{ path: string; size: number } | null>;
    /** Convierte un documento HTML en PDF y pregunta dónde guardarlo. Devuelve la ruta o null. */
    exportPdf(html: string, name: string): Promise<string | null>;
    pathForFile(file: File): string | null;
    getAutoStart(): Promise<boolean>;
    setAutoStart(on: boolean): Promise<boolean>;
    focus(): Promise<void>;
  };
  claude: {
    status(): Promise<ClaudeStatus>;
    ask(req: { id: string; prompt: string; model?: string; web?: boolean; effort?: string; context?: string; files?: string[]; lang?: string }): Promise<{ started: boolean }>;
    cancel(id: string): Promise<boolean>;
    setPath(p: string | null): Promise<ClaudeStatus>;
    onEvent(cb: (e: ClaudeEvent) => void): () => void;
  };
  /** Qué IA usa la app y su configuración (electron/ai.cjs). Solo en la app de escritorio. */
  ai?: {
    config(): Promise<AiConfig>;
    setConfig(patch: AiConfigPatch): Promise<AiConfig>;
    statusOf(p: AiProvider): Promise<ClaudeStatus>;
    detect(): Promise<AiDetect>;
    models(p: AiProvider): Promise<string[]>;
    test(p: AiProvider): Promise<{ ok: boolean; text?: string; error?: string; ms?: number }>;
    login(p: AiProvider): Promise<{ ok: boolean; error?: string }>;
  };
  accounts: {
    list(projectId: string): Promise<Result<AccountStatus[]>>;
    setCredentials(projectId: string, id: string, creds: { clientId: string; clientSecret?: string }): Promise<Result<AccountStatus>>;
    connect(projectId: string, id: string): Promise<Result<AccountStatus>>;
    disconnect(projectId: string, id: string): Promise<Result<AccountStatus>>;
  };
  publish: {
    run(req: { jobId: string; projectId: string; platform: string; job: PublishJob }): Promise<Result<PublishResult>>;
    onProgress(cb: (p: PublishProgress) => void): () => void;
  };
  feeds: {
    /** Canal de YouTube (tuyo o de un competidor): datos y últimos vídeos. */
    youtube(handle: string): Promise<Result<AccountSnapshot>>;
    /** Tu perfil de Instagram, TikTok o X, leído con la sesión guardada del proyecto. */
    profile(projectId: string, platform: string, handle: string): Promise<Result<AccountSnapshot>>;
  };
  /** Escucha social: menciones públicas en fuentes abiertas. Opcional por la misma razón. */
  listen?: {
    search(source: string, query: string, opts?: { projectId?: string; lang?: string }): Promise<Result<RawMention[]>>;
  };
  guided: {
    open(job: GuidedJob): Promise<Result<{ opened: boolean; files: number }>>;
    /** Opcional: una app abierta antes de actualizar no lo tiene. */
    close?(projectId: string, postId: string, platform: string): Promise<Result<boolean>>;
    /** Abre una página de la red (bandeja, notificaciones…) con la cuenta del proyecto. Opcional: apps abiertas antes de actualizar no lo tienen. */
    page?(projectId: string, platform: string, url: string, label: string, projectName?: string): Promise<Result<boolean>>;
    openInBrowser(platform: string, job?: Partial<GuidedJob>): Promise<Result<void>>;
    clearSession(projectId: string, platform: string): Promise<Result<boolean>>;
    sessions(projectId: string): Promise<Result<Record<string, boolean>>>;
    login(projectId: string, platform: string, projectName?: string): Promise<Result<boolean>>;
    /** Proyecto al que pertenecen las sesiones iniciadas antes de separarlas por proyecto. */
    legacyOwner(): Promise<Result<string>>;
    moveLegacy(projectId: string): Promise<Result<boolean>>;
    /** Borra las sesiones y conexiones de un proyecto eliminado. */
    forgetProject(projectId: string): Promise<Result<boolean>>;
    onStatus(cb: (s: GuidedStatus) => void): () => void;
  };
  backups: {
    status(): Promise<BackupStatus>;
    list(): Promise<Result<BackupInfo[]>>;
    create(reason?: string): Promise<Result<BackupInfo | null>>;
    openFolder(): Promise<string>;
    chooseExtra(): Promise<Result<string | null>>;
    clearExtra(): Promise<Result<boolean>>;
    exportTo(): Promise<Result<string | null>>;
    pickFile(): Promise<Result<({ file: string } & Omit<BackupInfo, 'name' | 'at' | 'reason' | 'label' | 'size'>) | null>>;
    /** Restaura una copia (nombre o ruta). La app se recarga con los datos restaurados. */
    restore(nameOrFile: string): Promise<Result<{ projects: number; posts: number; ideas: number }>>;
  };
  onSchedulerTick(cb: (t: number) => void): () => void;
}

declare global {
  interface Window {
    msu?: Bridge;
  }
}

const webFallback: Bridge = {
  isDesktop: false,
  store: {
    async get(key) {
      const raw = localStorage.getItem('msu:' + key);
      return raw ? JSON.parse(raw) : null;
    },
    async set(key, value) {
      localStorage.setItem('msu:' + key, JSON.stringify(value));
      return true;
    },
  },
  sys: {
    async openExternal(url) { window.open(url, '_blank', 'noopener'); },
    async copy(text) { await navigator.clipboard?.writeText(text); },
    async showInFolder() {},
    async pickFiles() { return []; },
    async fileExists() { return false; },
    async exportPackage() { alert('Exportar solo está disponible en la app de escritorio.'); return null; },
    async saveImage() { return null; },
    async exportPdf(html) { const w = window.open('', '_blank'); w?.document.write(html); w?.print(); return null; },
    pathForFile() { return null; },
    async getAutoStart() { return false; },
    async setAutoStart() { return false; },
    async focus() {},
  },
  accounts: {
    async list() {
      // En el navegador se muestran sin conectar (solo para ver la interfaz).
      const base = { configured: false, connected: false, account: null, clientId: '' };
      return { ok: true, value: [
        { id: 'youtube', ...base, redirectUri: 'http://127.0.0.1 (automático)' },
        { id: 'linkedin', ...base, redirectUri: 'http://localhost:53682/callback' },
      ] };
    },
    async setCredentials() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async connect() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async disconnect() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
  },
  feeds: {
    async youtube() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async profile() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
  },
  guided: {
    async open() { return { ok: false, error: 'La subida guiada solo funciona en la app de escritorio.' }; },
    async openInBrowser() { return { ok: true, value: undefined }; },
    async clearSession() { return { ok: true, value: true }; },
    async sessions() { return { ok: true, value: {} }; },
    async login() { return { ok: false, error: 'Iniciar sesión solo funciona en la app de escritorio.' }; },
    async legacyOwner() { return { ok: true, value: '' }; },
    async moveLegacy() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async forgetProject() { return { ok: true, value: true }; },
    onStatus() { return () => {}; },
  },
  publish: {
    async run() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    onProgress() { return () => {}; },
  },
  claude: {
    async status() { return { ok: false, path: null, error: 'Claude solo está disponible en la app de escritorio.' }; },
    async ask() { return { started: false }; },
    async cancel() { return true; },
    async setPath() { return { ok: false, path: null }; },
    onEvent() { return () => {}; },
  },
  backups: {
    async status() { return { recovery: null, dir: '', extraDir: null, extraOk: false }; },
    async list() { return { ok: true, value: [] }; },
    async create() { return { ok: true, value: null }; },
    async openFolder() { return ''; },
    async chooseExtra() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async clearExtra() { return { ok: true, value: true }; },
    async exportTo() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async pickFile() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
    async restore() { return { ok: false, error: 'Solo en la app de escritorio.' }; },
  },
  onSchedulerTick(cb) {
    const t = setInterval(() => cb(Date.now()), 60_000);
    return () => clearInterval(t);
  },
};

// Si la app se abrió con una versión anterior del proceso principal (sin copias), no se rompe: hasta reiniciarla, las copias quedan inactivas.
export const api: Bridge = window.msu ? { ...window.msu, backups: window.msu.backups ?? webFallback.backups } : webFallback;

/** URL para mostrar un archivo local guardado (sobrevive a reinicios de la app). */
export function mediaUrlForPath(p: string) {
  return 'media://local/' + encodeURIComponent(p);
}
