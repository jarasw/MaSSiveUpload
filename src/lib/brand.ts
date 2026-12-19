// Estrategia de marca propuesta por la IA a partir de lo que ya se sabe del proyecto (Proyecto → Marca y bienvenida).
import type { Project } from './types';
import { extractJson } from './json';
import { uid } from './media';
import { PROJECT_COLORS } from './state';

export interface BrandFill { audience?: string; tone?: string; goals?: string; cta?: string; avoid?: string; keywords?: string[]; hashtags?: string[]; pillars?: string[] }
const DEFAULT_PILLARS = ['Educar', 'Inspirar', 'Entretener', 'Vender'];

export function brandFillPrompt(p: Project) {
  const known = [
    `Nombre: ${p.name}`,
    p.niche && `De qué va: ${p.niche}`,
    p.audience && `Público: ${p.audience}`,
    p.tone && `Tono: ${p.tone}`,
    p.goals && `Objetivos: ${p.goals}`,
    `Idioma de las publicaciones: ${p.language}`,
  ].filter(Boolean).join('\n');
  return `Con la información que ya tengo del proyecto, propón su estrategia de marca.
${known}

Devuelve SOLO un JSON con estas claves (texto en el idioma de las publicaciones):
{"audience": "público objetivo concreto", "tone": "tono de voz en una frase", "goals": "2-3 objetivos medibles", "cta": "2-3 llamadas a la acción", "avoid": "qué evitar", "keywords": ["8 palabras clave SEO"], "hashtags": ["6 hashtags sin #"], "pillars": ["4 pilares de contenido"]}`;
}

/** Rellena solo lo que falta (nunca pisa lo que escribiste tú). */
export function applyBrandFill(p: Project, text: string): Project {
  const j = extractJson<BrandFill>(text);
  if (!j) return p;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String).map((x) => x.trim()).filter(Boolean) : []);
  const pillars = list(j.pillars);
  return {
    ...p,
    audience: p.audience || str(j.audience),
    tone: p.tone || str(j.tone),
    goals: p.goals || str(j.goals),
    cta: p.cta || str(j.cta),
    avoid: p.avoid || str(j.avoid),
    keywords: p.keywords.length ? p.keywords : list(j.keywords).slice(0, 12),
    hashtags: p.hashtags.length ? p.hashtags : list(j.hashtags).map((h) => h.replace(/^#/, '')).slice(0, 12),
    pillars: pillars.length && p.pillars.every((x) => DEFAULT_PILLARS.includes(x.name))
      ? pillars.slice(0, 6).map((name, i) => ({ id: uid(), name, color: p.pillars[i]?.color ?? PROJECT_COLORS[(i + 3) % PROJECT_COLORS.length] }))
      : p.pillars,
  };
}
