import type { PlatformId } from '../data/platforms';

export interface MediaItem {
  id: string;
  name: string;
  kind: 'image' | 'video';
  /** Ruta en disco (solo en la app de escritorio). */
  path: string | null;
  /** URL para mostrarlo en pantalla. */
  url: string;
  width: number;
  height: number;
  duration?: number;
  size: number;
  /** Fotograma de vista previa (JPEG pequeño en data URL) para vídeos. */
  poster?: string;
  /** Texto alternativo (accesibilidad y SEO: Instagram, Pinterest, X, LinkedIn…). */
  alt?: string;
}

export type PostStatus = 'draft' | 'scheduled' | 'published' | 'failed';

/** Lo que cambia en una red respecto al contenido común (vacío o sin definir = se usa el común). */
export interface PlatformOverride {
  text?: string;
  title?: string;
  postType?: string;
  /** Archivos propios de esta red (en su orden). Sin definir = los comunes. */
  media?: MediaItem[];
  /** Portada/miniatura propia. Sin definir = la común; null = ninguna. */
  thumbnail?: MediaItem | null;
  /** Primer comentario (o respuesta en X/Threads): enlaces, hashtags extra… */
  firstComment?: string;
  /** Enlace de destino (Pinterest). */
  link?: string;
}

export interface Post {
  id: string;
  createdAt: number;
  updatedAt: number;
  status: PostStatus;
  /** Fecha programada en milisegundos. */
  scheduledAt: number | null;
  title: string;
  text: string;
  /** Descripción larga (YouTube). Si está vacía se usa el texto. */
  description: string;
  tags: string[];
  /** Palabra clave principal (lo que buscaría tu público). La usa el indicador SEO. */
  keyword?: string;
  media: MediaItem[];
  thumbnail: MediaItem | null;
  platforms: PlatformId[];
  overrides: Partial<Record<PlatformId, PlatformOverride>>;
  publishedOn: Partial<Record<PlatformId, number>>;
  /** Resultado de la publicación automática por red (enlace o error). */
  results?: Partial<Record<PlatformId, PublishOutcome>>;
  youtube?: YouTubeOptions;
  /** Publicar sola a la hora programada en las redes conectadas (por defecto sí). */
  autoPublish?: boolean;
  /** Ya se avisó de que toca publicar a mano en las redes no conectadas. */
  remindedAt?: number;
  /** Proyecto/marca al que pertenece. */
  projectId?: string;
  /** Pilar de contenido del proyecto. */
  pillarId?: string;
  /** Datos del plan editorial (formato previsto, gancho, notas). */
  plan?: { format?: string; hook?: string; notes?: string };
  /** Idea de la que nace esta publicación. */
  ideaId?: string;
  /** Identificador de origen (importaciones), para no duplicar. */
  sourceId?: string;
  /** Resultados por red (los apuntas tú, los lee Claude de una captura o se leen de la cuenta). */
  metrics?: Partial<Record<PlatformId, PostMetrics>>;
  /** Aprobación del cliente. */
  approval?: PostApproval;
  /** Cuándo se avisó de que no se publicó por falta de aprobación. */
  approvalWarnedAt?: number;
  /** Notas internas del equipo (no se publican ni salen en la propuesta). */
  notes?: InternalNote[];
  /** Lista de revisión marcada (clave = texto del punto). */
  checks?: Record<string, boolean>;
  /** Seguimiento de enlaces: se añade utm_source con cada red al publicar. */
  utm?: { campaign: string; medium?: string };
  /** Ya se avisó de que conviene apuntar sus resultados. */
  metricsAskedAt?: number;
  /** Copia creada por una lista automática (id de la lista). */
  autolistId?: string;
}

/** Cifras de una publicación en una red. Todas opcionales: cada red muestra unas. */
export interface PostMetrics {
  updatedAt: number;
  /** Enlace a la publicación en la red (sirve para leer sus visualizaciones de la cuenta). */
  url?: string;
  /** Visualizaciones, reproducciones o impresiones. */
  views?: number;
  /** Cuentas alcanzadas. */
  reach?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  clicks?: number;
  /** Seguidores ganados con esta publicación. */
  follows?: number;
  source?: 'manual' | 'claude' | 'cuenta';
}

export type MetricKey = 'views' | 'reach' | 'likes' | 'comments' | 'shares' | 'saves' | 'clicks' | 'follows';

/** Seguidores de una cuenta en un momento dado (se guarda al leer la cuenta). */
export interface FollowerPoint {
  at: number;
  platform: PlatformId;
  count: number;
}

/** Informe de resultados escrito por Claude. */
export interface Report {
  id: string;
  at: number;
  from: number;
  to: number;
  label: string;
  markdown: string;
}

export interface Pillar {
  id: string;
  name: string;
  color: string;
}

export interface MemoryNote {
  id: string;
  text: string;
  at: number;
  source: 'user' | 'claude';
}

/** Proyecto o marca: su "memoria" se envía a Claude en cada consulta. */
/** Una publicación ya existente en una cuenta (tuya o de un competidor). La imagen es una ruta local. */
export interface FeedItem {
  id: string;
  title?: string;
  url?: string;
  kind?: 'image' | 'carousel' | 'reel' | 'video';
  short?: boolean;
  views?: string | number;
  date?: number | null;
  image: string | null;
}

/** Estado real de una cuenta, leído de la red para que las vistas previas sean fieles. */
export interface AccountSnapshot {
  platform: PlatformId;
  handle: string;
  name?: string;
  bio?: string;
  channelId?: string;
  subscribers?: string;
  stats?: { posts?: string; followers?: string; following?: string; likes?: string };
  avatar: string | null;
  items: FeedItem[];
  fetchedAt: number;
}

export interface Project {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  niche: string;
  audience: string;
  tone: string;
  goals: string;
  cta: string;
  avoid: string;
  references: string;
  language: string;
  keywords: string[];
  hashtags: string[];
  pillars: Pillar[];
  /** Objetivo de publicaciones por semana en cada red. */
  frequency: Partial<Record<PlatformId, number>>;
  memory: MemoryNote[];
  profile: Profile;
  /** Imagen de portada del proyecto. */
  cover?: MediaItem | null;
  /** Colores de marca (hex) para portadas y diseños. */
  palette?: string[];
  /** Tipografías y estilo visual. */
  visualStyle?: string;
  /** Contexto editorial largo para Claude (documento de marca, estrategia…). */
  brief?: string;
  /** Lo que ya hay publicado en tus cuentas (para las vistas previas). */
  accounts?: Partial<Record<PlatformId, AccountSnapshot>>;
  /** Cuentas de la competencia (YouTube, Instagram, TikTok, X): última lectura de cada una. */
  competitors?: AccountSnapshot[];
  /** Evolución de seguidores de la competencia (un punto por día y cuenta). */
  competitorHistory?: { key: string; at: number; followers: number | null }[];
  /** Último análisis de la competencia hecho por Claude. */
  competitorAnalysis?: { at: number; text: string };
  /** Escucha social: temas que sigues y menciones encontradas. */
  listening?: Listening;
  /** Listas automáticas: publicaciones que se reciclan solas en huecos fijos (como las autolistas de Metricool). */
  autolists?: AutoList[];
  /** Objetivos medibles con fecha límite (src/lib/goals.ts). */
  targets?: import('./goals').Goal[];
  /** Respuestas guardadas para comentarios y mensajes frecuentes. */
  savedReplies?: { id: string; title: string; text: string }[];
  /** Historial de seguidores por red. */
  followers?: FollowerPoint[];
  /** Informes de resultados guardados. */
  reports?: Report[];
  /** Cliente y aprobación de publicaciones. */
  client?: ClientSettings;
  /** Propuestas enviadas al cliente (las más recientes primero). */
  proposals?: Proposal[];
  /** Plantillas de texto y firmas. */
  templates?: TextTemplate[];
  /** Biblioteca: logos, fotos de producto y demás archivos para reutilizar. */
  library?: MediaItem[];
}

export type IdeaKind = 'video' | 'imagen' | 'carrusel' | 'texto' | 'stories' | 'evento';
export type IdeaStatus = 'idea' | 'propuesta' | 'borrador' | 'material' | 'aprobada' | 'en-curso' | 'publicada';

/** Plano de un guion de vídeo. */
export interface IdeaShot {
  from?: number;
  to?: number;
  /** Rótulo o texto en pantalla (lo que ve el público). */
  text?: string;
  /** Indicación de montaje. */
  note?: string;
}

/** Lámina de un carrusel. */
export interface IdeaSlide {
  title?: string;
  text?: string;
  footer?: string;
  /** Qué imagen lleva. */
  image?: string;
}

export interface Idea {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  pillarId?: string;
  platforms: PlatformId[];
  format?: string;
  createdAt: number;
  kind?: IdeaKind;
  status?: IdeaStatus;
  /** Gancho o primera línea. */
  hook?: string;
  /** Texto listo para publicar. */
  caption?: string;
  shots?: IdeaShot[];
  slides?: IdeaSlide[];
  /** Qué falta o hay que comprobar antes de publicar. */
  check?: string;
  /** Métrica que interesa. */
  kpi?: string;
  /** Fecha sugerida (AAAA-MM-DD). */
  date?: string;
  /** Otros canales sin publicación directa (Discord, Bluesky, web…). */
  channels?: string[];
  cover?: MediaItem | null;
  /** Publicación creada a partir de la idea. */
  postId?: string;
  source?: string;
  sourceId?: string;
}

export interface PublishOutcome {
  at: number;
  url?: string;
  error?: string;
  note?: string;
  warnings?: string[];
}

export interface YouTubeOptions {
  privacy: 'public' | 'unlisted' | 'private' | 'scheduled';
  categoryId: string;
  madeForKids: boolean;
}

export interface Profile {
  name: string;
  handle: string;
  bio: string;
  headline: string;
  avatar: MediaItem | null;
  banner: MediaItem | null;
  verified: boolean;
}

export interface Settings {
  claudeModel: 'haiku' | 'sonnet' | 'opus';
  claudeWeb: boolean;
  /** Ya no se usa (el indicador SEO no gasta tokens); se conserva para datos antiguos. */
  liveSeo?: boolean;
  defaultPlatforms: PlatformId[];
  theme: 'dark' | 'light' | 'system';
  previewDevice: 'mobile' | 'desktop';
  /** Al cerrar la ventana, seguir en la bandeja para publicar a su hora. */
  runInBackground: boolean;
  /** Buscar e instalar actualizaciones solas (por defecto sí). */
  autoUpdate?: boolean;
  /** Idioma de la interfaz: 'es' (original), 'en' u otro que traduce Claude. */
  language?: string;
  /** Escucha social: cada cuántas horas se buscan menciones solas (0 = solo a mano). */
  listenEvery?: number;
  /** Clasificar el sentimiento de las menciones nuevas con Claude (Haiku). */
  listenSentiment?: boolean;
  /** Avisar de picos de menciones y menciones negativas con impacto. */
  listenAlerts?: boolean;
  /** Color de acento, tamaño, densidad, movimiento, contraste y tipografía (src/lib/appearance.ts). */
  appearance?: import('./appearance').Appearance;
  /** Ya pasó por la bienvenida de la primera vez. */
  onboarded?: boolean;
  /** Novedades de SEO que Claude ha encontrado y se añaden a las bases fijas de cada red (src/data/seo.ts). */
  seoNotes?: Partial<Record<PlatformId, SeoNote[]>>;
}

export interface SeoNote {
  at: number;
  text: string;
  evidence: 'oficial' | 'estudio' | 'consenso' | 'debatido';
  source: { title: string; url: string };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  tools?: string[];
  error?: string;
  pending?: boolean;
  at: number;
}

/** Algo borrado que aún se puede recuperar (se borra del todo a los 30 días). */
export interface TrashEntry {
  id: string;
  at: number;
  kind: 'post' | 'idea' | 'project';
  label: string;
  /** Proyecto al que pertenecía (para publicaciones e ideas). */
  projectId?: string;
  post?: Post;
  idea?: Idea;
  /** Proyecto borrado con todo lo suyo. */
  project?: Project;
  posts?: Post[];
  ideas?: Idea[];
}

// ---------- Aprobación con cliente ----------

/** enviada = esperando respuesta del cliente. */
export type ApprovalStatus = 'enviada' | 'aprobada' | 'cambios';

export interface ApprovalEvent {
  at: number;
  status: ApprovalStatus;
  note?: string;
}

export interface PostApproval {
  status: ApprovalStatus;
  at: number;
  /** Lo que ha dicho el cliente (cambios pedidos o comentario). */
  note?: string;
  /** Huella del contenido aprobado: si cambia después, hay que volver a aprobar. */
  fingerprint?: string;
  history: ApprovalEvent[];
}

export interface InternalNote {
  id: string;
  at: number;
  text: string;
  done?: boolean;
}

export interface ClientSettings {
  /** Si está activo, no se publica nada sin aprobar. */
  required: boolean;
  name?: string;
  /** Puntos a revisar antes de enviar o publicar. */
  checklist: string[];
}

export interface Proposal {
  id: string;
  at: number;
  title: string;
  /** Código corto que ve el cliente (A1, A2…) → publicación. */
  items: { code: string; postId: string }[];
  /** Respuesta del cliente pegada tal cual, si se apuntó. */
  reply?: string;
  answeredAt?: number;
}

export interface TextTemplate {
  id: string;
  name: string;
  text: string;
  /** firma = se añade al final del texto. */
  kind?: 'texto' | 'firma';
}

// ---------- Escucha social ----------
export type MentionSource = 'news' | 'youtube' | 'bluesky' | 'x' | 'hn' | 'mastodon';
export type Sentiment = 'pos' | 'neu' | 'neg';
export type TopicKind = 'brand' | 'competitor' | 'topic' | 'hashtag';

export interface ListenTopic {
  id: string;
  name: string;
  kind: TopicKind;
  /** Basta con que aparezca una. Frases entre comillas no hacen falta. */
  keywords: string[];
  /** Si aparece alguna, la mención se descarta (filtra ruido). */
  exclude: string[];
  sources: MentionSource[];
  color: string;
  createdAt: number;
  paused?: boolean;
}

export interface Mention {
  id: string;
  topicIds: string[];
  source: MentionSource;
  url: string;
  author?: string;
  handle?: string;
  title?: string;
  text: string;
  at: number;
  fetchedAt: number;
  likes?: number;
  comments?: number;
  shares?: number;
  views?: number;
  followers?: number;
  /** Medio, comunidad… */
  place?: string;
  sentiment?: Sentiment;
  /** Quién decidió el sentimiento: la propia fuente, Claude, una estimación local o tú. */
  sentimentBy?: 'source' | 'claude' | 'local' | 'user';
  /** Guardada para no perderla (no se borra al limpiar). */
  starred?: boolean;
  /** Ya respondida o atendida (sale de la bandeja de entrada). */
  done?: boolean;
}

export interface Listening {
  topics: ListenTopic[];
  mentions: Mention[];
  lastRun?: number;
  /** Primera búsqueda: desde cuándo se vigila (las comparaciones solo valen con periodos vigilados enteros). */
  since?: number;
  /** Hasta cuándo has visto las menciones (para el contador de nuevas). */
  seenAt?: number;
  /** Último error por fuente, para avisar sin bloquear el resto. */
  errors?: Partial<Record<MentionSource, string>>;
  summary?: { at: number; text: string };
}

// ---------- Listas automáticas ----------
export interface AutoList {
  id: string;
  name: string;
  /** Publicaciones modelo que se copian por turnos. */
  postIds: string[];
  /** Huecos semanales: día 0 = lunes … 6 = domingo, hora 'HH:MM'. */
  slots: { day: number; time: string }[];
  /** Si está vacío, cada copia usa las redes de su publicación modelo. */
  platforms: PlatformId[];
  active: boolean;
  /** Siguiente publicación de la lista que toca. */
  cursor: number;
  /** Hasta qué fecha ya se han creado copias. */
  filledUntil?: number;
  createdAt: number;
}
