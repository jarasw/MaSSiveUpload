// Bases de SEO de cada red: lo que se sabe con fuentes, revisado el 18/12/2026.
// El indicador 0/100 (src/lib/seo.ts) se calcula con estas reglas sin gastar tokens. Claude solo las lee
// cuando pides un análisis a fondo, y las novedades que encuentre se guardan aparte (se añaden, no se vuelve a investigar todo).
import type { PlatformId } from './platforms';

/** Qué tan seguro es un dato: lo dice la propia red, lo mide un estudio grande, lo repiten muchas fuentes, o hay datos en contra. */
export type Evidence = 'oficial' | 'estudio' | 'consenso' | 'debatido';

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  oficial: 'Lo dice la red',
  estudio: 'Estudio con muchos datos',
  consenso: 'Coinciden varias fuentes',
  debatido: 'Hay datos en contra',
};

export interface SeoSource { title: string; url: string }
export interface SeoFact { text: string; evidence: Evidence; source: SeoSource }
export interface SeoBase {
  /** Cómo encuentra la gente el contenido en esa red. */
  how: string;
  facts: SeoFact[];
}

export const SEO_UPDATED = '2026-12-18';

const S = {
  igLimit: { title: 'Instagram limita a 5 hashtags por publicación (Social Media Today, dic. 2025)', url: 'https://www.socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309/' },
  igSearch: { title: 'Instagram SEO: cómo posiciona la búsqueda (Buffer)', url: 'https://buffer.com/library/instagram-search/' },
  igSeo: { title: 'Instagram SEO (Later)', url: 'https://later.com/blog/instagram-seo/' },
  igGoogle: { title: 'Las publicaciones de Instagram aparecen en Google desde el 10/07/2025 (PPC Land)', url: 'https://ppc.land/instagram-content-becomes-searchable-on-google-starting-july-10/' },
  ttSeo: { title: 'TikTok SEO (Hootsuite)', url: 'https://blog.hootsuite.com/tiktok-seo/' },
  ttSearch: { title: 'TikTok Search (Shopify)', url: 'https://www.shopify.com/blog/tiktok-search' },
  ytSearch: { title: 'Cómo funciona la búsqueda de YouTube (Ayuda de YouTube)', url: 'https://support.google.com/youtube/answer/16090438' },
  ytFaq: { title: 'Preguntas sobre rendimiento: etiquetas "no importantes" (Ayuda de YouTube)', url: 'https://support.google.com/youtube/answer/141805' },
  ytHash: { title: 'Hashtags en YouTube: más de 60 se ignoran (Ayuda de YouTube)', url: 'https://support.google.com/youtube/answer/6390658' },
  liDwell: { title: 'Dwell time en el feed de LinkedIn (LinkedIn Engineering)', url: 'https://engineering.linkedin.com/blog/2020/understanding-feed-dwell-time' },
  liAlgo: { title: 'Algoritmo de LinkedIn (Sendible)', url: 'https://www.sendible.com/insights/linkedin-algorithm' },
  liLinks: { title: 'Estudio: los enlaces en LinkedIn suben interacciones un 13% (Search Engine Journal / Metricool)', url: 'https://www.searchenginejournal.com/linkedin-study-finds-adding-links-boosts-engagement-by-13/544524/' },
  xLinks: { title: 'Enlaces en X: 18,8 millones de posts analizados (Buffer)', url: 'https://buffer.com/resources/links-on-x/' },
  xAlgo: { title: 'Algoritmo de X (Sprout Social)', url: 'https://sproutsocial.com/insights/twitter-algorithm/' },
  thTags: { title: 'Consejos de Threads: una etiqueta por publicación (Instagram, ene. 2025)', url: 'https://about.instagram.com/blog/tips-and-tricks/instagram-threads-tips/' },
  fbSpam: { title: 'Meta: original y como mucho 5 hashtags (Facebook Creators)', url: 'https://creators.facebook.com/blog/cracking-down-on-spammy-content' },
  fbAlgo: { title: 'Algoritmo de Facebook (Hootsuite)', url: 'https://blog.hootsuite.com/facebook-algorithm/' },
  pinSeo: { title: 'Pinterest SEO: consejos oficiales (Pinterest Create)', url: 'https://create.pinterest.com/blog/pinterest-seo-tips/' },
  pinHub: { title: 'SEO para Pinterest (HubSpot)', url: 'https://blog.hubspot.com/marketing/pinterest-seo-tips' },
  bsky: { title: 'Bluesky: feeds personalizados y búsqueda por texto (Bluesky)', url: 'https://bsky.social/about/blog/7-27-2023-custom-feeds' },
} satisfies Record<string, SeoSource>;

export const SEO_SOURCES = S;

export const SEO_BASE: Record<PlatformId, SeoBase> = {
  instagram: {
    how: 'La búsqueda de Instagram empareja lo que se escribe con el pie de foto, los hashtags, el texto alternativo y el nombre/usuario; después pesa la interacción (sobre todo guardados y envíos). Las publicaciones de cuentas profesionales públicas aparecen también en Google.',
    facts: [
      { text: 'Máximo 5 hashtags por publicación y reel (desde diciembre de 2025). Mosseri: los hashtags apenas dan alcance; mejor pocos y concretos.', evidence: 'oficial', source: S.igLimit },
      { text: 'Las palabras clave en el pie de foto ayudan a aparecer en la búsqueda; mejor al principio, que es lo que se ve antes de "más" (~125 caracteres).', evidence: 'consenso', source: S.igSearch },
      { text: 'El texto alternativo de las imágenes se usa para entender la foto; sirve si describe la imagen, sin rellenar de palabras clave.', evidence: 'consenso', source: S.igSeo },
      { text: 'Desde el 10/07/2025 las publicaciones de cuentas profesionales públicas pueden salir en Google: el pie de foto funciona como meta descripción.', evidence: 'consenso', source: S.igGoogle },
      { text: 'Los enlaces del pie de foto no se pueden pulsar: mejor en la bio o en una historia con enlace.', evidence: 'consenso', source: S.igSeo },
    ],
  },
  tiktok: {
    how: 'TikTok funciona como buscador: empareja la búsqueda con el texto de la publicación, los hashtags, el texto en pantalla (hecho con la herramienta de texto de TikTok) y lo que se dice en el audio. El "Para ti" pesa más la retención.',
    facts: [
      { text: 'La palabra clave debe estar en la descripción, en el texto en pantalla y dicha en voz alta al principio del vídeo.', evidence: 'consenso', source: S.ttSearch },
      { text: 'Palabras clave naturales y de cola larga (1–2); el relleno de palabras clave resta confianza y calidad.', evidence: 'consenso', source: S.ttSeo },
      { text: 'Pocos hashtags relevantes (3–5) en vez de muchos genéricos.', evidence: 'consenso', source: S.ttSeo },
      { text: 'Busca la frase en la barra de TikTok y mira el autocompletado o "Creator Search Insights" para elegir la palabra clave.', evidence: 'consenso', source: S.ttSearch },
    ],
  },
  youtube: {
    how: 'YouTube ordena la búsqueda por relevancia (lo bien que el título, la descripción y el contenido encajan con la búsqueda), interacción y calidad. Fuera de la búsqueda, la miniatura y el título deciden el clic.',
    facts: [
      { text: 'La relevancia se mide por cómo encajan el título, las etiquetas, la descripción y el contenido del vídeo con la búsqueda.', evidence: 'oficial', source: S.ytSearch },
      { text: 'Las etiquetas "no son importantes": sirven sobre todo para errores de escritura frecuentes. Priorizar título y descripción.', evidence: 'oficial', source: S.ytFaq },
      { text: 'Con más de 60 hashtags, YouTube los ignora todos; los 3 primeros pueden mostrarse junto al título.', evidence: 'oficial', source: S.ytHash },
      { text: 'Título con la palabra clave al principio y que no se corte (~70 caracteres en búsqueda); las 2 primeras líneas de la descripción se ven sin abrirla.', evidence: 'consenso', source: S.ytSearch },
      { text: 'Miniatura propia 1280×720 (16:9): es lo que más influye en el clic junto al título.', evidence: 'consenso', source: S.ytSearch },
    ],
  },
  linkedin: {
    how: 'El feed de LinkedIn prioriza lo que genera conversación y tiempo de lectura (dwell time). La búsqueda de publicaciones es por texto. Documentos/carruseles y vídeo nativo retienen más.',
    facts: [
      { text: 'El tiempo que la gente pasa leyendo una publicación (dwell time) es una señal del ranking.', evidence: 'oficial', source: S.liDwell },
      { text: 'Documentos/carruseles son el formato con más interacción citado por varias fuentes, por el tiempo que se pasa deslizando.', evidence: 'consenso', source: S.liAlgo },
      { text: 'Enlaces externos: muchas guías dicen que restan alcance, pero un estudio de 577.000 publicaciones encontró un 13% más de interacciones con enlace. Dudoso: si lo pones, que aporte.', evidence: 'debatido', source: S.liLinks },
      { text: 'Hashtags: sin prueba sólida de que den alcance; 0–3 relevantes como mucho.', evidence: 'debatido', source: S.liAlgo },
      { text: 'Lo que se ve antes de "ver más" (~210 caracteres) decide si se abre: gancho y tema al principio.', evidence: 'consenso', source: S.liAlgo },
    ],
  },
  x: {
    how: 'X ordena con un modelo que predice interacción (respuestas, reposts, me gusta, tiempo). La búsqueda es por texto. Los enlaces externos reducen mucho el alcance, sobre todo en cuentas sin Premium.',
    facts: [
      { text: 'Desde marzo de 2025 los posts con enlace de cuentas sin Premium tienen una interacción mediana de cero (18,8 millones de posts analizados). Mejor el enlace en una respuesta.', evidence: 'estudio', source: S.xLinks },
      { text: 'Más de 2 hashtags rinde peor y parece spam: 0–2.', evidence: 'consenso', source: S.xAlgo },
      { text: 'Las respuestas y conversaciones pesan mucho en el ranking: terminar con una pregunta ayuda.', evidence: 'consenso', source: S.xAlgo },
    ],
  },
  threads: {
    how: 'Threads encuentra contenido por el texto, por una única etiqueta de tema por publicación y por la actividad en las respuestas.',
    facts: [
      { text: 'Solo se puede poner una etiqueta de tema por publicación: elige la más relevante (puede tener espacios).', evidence: 'oficial', source: S.thTags },
      { text: 'Tocar una etiqueta abre la búsqueda de ese tema: la etiqueta funciona como palabra clave.', evidence: 'oficial', source: S.thTags },
      { text: 'Las respuestas son la señal principal: invitar a responder ayuda.', evidence: 'consenso', source: S.thTags },
    ],
  },
  facebook: {
    how: 'Facebook predice si vas a ver, comentar o compartir. Premia el contenido original y castiga el reciclado y el clickbait.',
    facts: [
      { text: 'Meta prioriza a quien publica contenido original y castiga reutilizar contenido ajeno sin aportar.', evidence: 'oficial', source: S.fbSpam },
      { text: 'Lo que mejor funciona son 5 hashtags o menos; los irrelevantes reducen el alcance a la larga.', evidence: 'oficial', source: S.fbSpam },
      { text: 'Los enlaces a webs externas tienen menos alcance que el contenido nativo (cifra exacta no confirmada por Meta).', evidence: 'debatido', source: S.fbAlgo },
      { text: 'Señales predichas: tiempo de visualización, comentarios, compartidos; el clickbait y las webs de mala calidad se penalizan.', evidence: 'consenso', source: S.fbAlgo },
    ],
  },
  pinterest: {
    how: 'Pinterest es un buscador visual: se guía por las palabras clave del título, la descripción, el texto alternativo y el tablero, y por que imagen, texto y página de destino coincidan.',
    facts: [
      { text: 'Un buen título empieza por el tema principal, con palabras de búsqueda, concreto y natural.', evidence: 'oficial', source: S.pinSeo },
      { text: 'Imagen, título, descripción y página de destino deben coincidir: así el pin funciona mejor.', evidence: 'oficial', source: S.pinSeo },
      { text: 'Del título se ven unos 40 caracteres y de la descripción unos 50: las palabras clave, al principio.', evidence: 'consenso', source: S.pinHub },
      { text: 'Las palabras clave cuentan en título, descripción, nombre del tablero y texto alternativo. El autocompletado de Pinterest sirve para elegirlas.', evidence: 'consenso', source: S.pinHub },
    ],
  },
  bluesky: {
    how: 'Bluesky no tiene un algoritmo central: la gente sigue feeds personalizados (muchos por palabras o hashtags) y la búsqueda es por texto. Los enlaces muestran tarjeta y no se penalizan.',
    facts: [
      { text: 'Los feeds personalizados filtran por palabras y hashtags: el tema tiene que estar escrito en el texto.', evidence: 'oficial', source: S.bsky },
      { text: 'El texto alternativo en las imágenes es muy valorado por la comunidad (accesibilidad).', evidence: 'consenso', source: S.bsky },
    ],
  },
};
