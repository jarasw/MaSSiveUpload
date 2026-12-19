import { PLATFORMS, type PlatformId } from '../data/platforms';
import type { Post } from './types';
import { platformText, platformTitle, resolvePostType } from './validate';
import { formatDuration } from './media';
import { loc } from '../i18n';

function describePost(post: Post) {
  const media = post.media.length
    ? post.media.map((m, i) => `${i + 1}. ${m.kind === 'video' ? 'vídeo' : 'imagen'} ${m.width}×${m.height}${m.duration ? ' ' + formatDuration(m.duration) : ''} (${m.name})`).join('\n')
    : 'sin archivos';
  const per = post.platforms
    .map((pid) => {
      const t = resolvePostType(pid, post);
      const txt = platformText(pid, post);
      const ttl = platformTitle(pid, post);
      return `- ${PLATFORMS[pid].name} (${t.name})${ttl ? ` — título: "${ttl}"` : ''}${txt !== post.text ? `\n  texto propio: """${txt}"""` : ''}`;
    })
    .join('\n');
  return `TÍTULO: ${post.title || '(vacío)'}
TEXTO PRINCIPAL:
"""
${post.text || '(vacío)'}
"""
${post.description ? `DESCRIPCIÓN YOUTUBE:\n"""\n${post.description}\n"""\n` : ''}ETIQUETAS: ${post.tags.join(', ') || '(ninguna)'}
ARCHIVOS:
${media}
REDES Y TIPOS:
${per || '(ninguna seleccionada)'}
${post.scheduledAt ? `PROGRAMADO PARA: ${new Date(post.scheduledAt).toLocaleString(loc())}` : ''}`;
}

export function seoPrompt(post: Post, live: boolean) {
  const nets = post.platforms.map((p) => PLATFORMS[p].name).join(', ') || 'todas';
  if (live) {
    return `Analiza rápido esta publicación para ${nets} y da SEO en directo. Sé breve (máx. 180 palabras):
1. **Nota SEO** de 0 a 10 y el fallo principal.
2. **Palabras clave** (5) que debería incluir según el tema.
3. **Hashtags** recomendados por red (respetando el límite de cada una; Instagram máx. 5).
4. **Gancho** mejorado para la primera línea.

${describePost(post)}`;
  }
  return `Haz un análisis SEO completo de esta publicación para ${nets}. Si el tema lo merece, busca en la web tendencias y búsquedas actuales relacionadas (diciembre 2026) y úsalas.

Devuelve:
## Diagnóstico
Nota 0–10 por red y lo más importante a corregir.
## Palabras clave
Principales y secundarias, con por qué.
## Textos optimizados
Para cada red seleccionada, el texto listo para copiar en un bloque \`\`\` respetando su límite y estilo (X ≤ 280, LinkedIn gancho en 2 líneas, YouTube título ≤ 70 + descripción con capítulos si aplica, TikTok con palabra clave al principio, Instagram con máx. 5 hashtags).
## Hashtags y etiquetas
Por red. Para YouTube, etiquetas separadas por comas (≤ 500 caracteres).
## Mejor momento para publicar
Día y hora recomendados en horario de España.
## Miniatura / portada
Ideas concretas de texto y composición.

${describePost(post)}`;
}

export function rewritePrompt(pid: PlatformId, post: Post) {
  const p = PLATFORMS[pid];
  return `Reescribe este texto adaptado a ${p.name} (${resolvePostType(pid, post).name}). Límite ${p.textLimit} caracteres; se ven ${p.truncateAt} antes de "más". Hashtags: ${p.hashtagLimit ? `máximo ${p.hashtagLimit}` : `${p.hashtagRecommended[0]}–${p.hashtagRecommended[1]}`}.
Devuelve SOLO el texto final, sin explicaciones ni comillas ni bloques de código.

${describePost(post)}`;
}

export function titlePrompt(post: Post) {
  return `Propón 5 títulos para YouTube (≤ 70 caracteres, palabra clave al principio, que generen curiosidad sin clickbait engañoso) para esta publicación. Uno por línea, numerados, sin más texto.

${describePost(post)}`;
}

export function profilePrompt(bio: string, name: string) {
  return `Optimiza mi bio para cada red social respetando los límites: Instagram 150, TikTok 80, X 160, YouTube (descripción del canal) 1000, LinkedIn titular 220. Nombre/marca: "${name}". Bio actual:
"""
${bio || '(vacía)'}
"""
Devuelve cada versión en su propio bloque \`\`\` con un título corto de la red encima. Incluye palabras clave SEO para que me encuentren.`;
}
