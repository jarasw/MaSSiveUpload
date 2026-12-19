// Prompts de SEO con Claude. Solo se manda la base de UNA red (y sus novedades), nunca todo: menos tokens.
import { PLATFORMS, type PlatformId } from '../data/platforms';
import { EVIDENCE_LABEL, SEO_BASE } from '../data/seo';
import type { Post, SeoNote } from './types';
import { forPlatform, platformText, platformTitle } from './validate';
import type { SeoResult } from './seo';
import { loc } from '../i18n';

const baseText = (pid: PlatformId, notes: SeoNote[] = []) => {
  const b = SEO_BASE[pid];
  return [b.how, ...b.facts.map((f) => `- ${f.text} [${EVIDENCE_LABEL[f.evidence]}]`), ...notes.map((n) => `- ${n.text} [${EVIDENCE_LABEL[n.evidence]}, ${new Date(n.at).toLocaleDateString(loc())}]`)].join('\n');
};

/** Revisión con Claude: propuestas concretas (reescrituras), sin buscar en internet. */
export function seoReviewPrompt(pid: PlatformId, full: Post, r: SeoResult, notes: SeoNote[] = []) {
  const post = forPlatform(pid, full);
  const name = PLATFORMS[pid].name;
  const failing = r.checks.filter((c) => c.value < 1).map((c) => `- ${c.label}: ${c.detail}`).join('\n') || '- (nada)';
  const title = platformTitle(pid, post);
  return `Eres experto en SEO de redes sociales. Revisa esta publicación para ${name} usando SOLO estas bases verificadas (no busques en internet):

BASES DE ${name.toUpperCase()}
${baseText(pid, notes)}

PUBLICACIÓN
Palabra clave: ${r.keyword || '(sin definir)'}
${title ? `Título: ${title}\n` : ''}Texto:
"""
${platformText(pid, post)}
"""
Archivos: ${post.media.length ? post.media.map((m) => `${m.kind === 'video' ? 'vídeo' : 'imagen'}${m.alt ? ` (alt: ${m.alt})` : ''}`).join(', ') : 'ninguno'}
Nota SEO calculada: ${r.score}/100. Puntos que fallan:
${failing}

Responde en español, breve y en Markdown:
1. **Arreglos concretos** (máx. 5), de más a menos importante, cada uno con el texto ya reescrito listo para copiar (primera línea, título, hashtags${pid === 'instagram' || pid === 'pinterest' ? ', texto alternativo' : ''}…).
${r.keyword ? '' : '2. **Palabra clave**: propón 3 frases que buscaría su público en ' + name + ' y di cuál usarías.\n'}No repitas las bases ni des consejos genéricos; respeta los límites de ${name}.`;
}

/** Buscar novedades: solo lo que NO esté ya en la base. Devuelve JSON para añadirlo a las notas. */
export function seoUpdatePrompt(pid: PlatformId, notes: SeoNote[] = []) {
  const name = PLATFORMS[pid].name;
  return `Busca en internet cambios recientes (último año) en cómo ${name} posiciona y recomienda contenido: búsqueda interna, hashtags, límites, señales del algoritmo.

Ya sabemos esto (NO lo repitas):
${baseText(pid, notes)}

Devuelve SOLO un JSON con lo nuevo o lo que contradiga lo anterior, como máximo 5 elementos, o [] si no hay nada nuevo y fiable:
[{"text": "dato en una frase, en español", "evidence": "oficial|estudio|consenso|debatido", "source": {"title": "título de la fuente", "url": "https://…"}}]
"oficial" solo si lo dice ${name} en su web, blog o centro de ayuda; "estudio" si hay datos de muchas publicaciones; "debatido" si hay fuentes en contra. Nada sin fuente comprobable.`;
}
