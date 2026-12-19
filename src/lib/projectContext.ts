import { PLATFORMS } from '../data/platforms';
import type { Post, Project } from './types';
import { performanceContext } from './metrics';
import { loc } from '../i18n';

/** Resume el proyecto activo para que Claude lo tenga siempre presente. */
export function projectContext(p: Project, posts: Post[]): string {
  const line = (label: string, v: string | undefined) => (v && v.trim() ? `${label}: ${v.trim()}` : '');
  const freq = Object.entries(p.frequency)
    .filter(([, n]) => n)
    .map(([pid, n]) => `${PLATFORMS[pid as keyof typeof PLATFORMS].name} ${n}/semana`)
    .join(', ');
  const recent = posts
    .filter((x) => x.text || x.title)
    .sort((a, b) => (b.scheduledAt ?? b.updatedAt) - (a.scheduledAt ?? a.updatedAt))
    .slice(0, 10)
    .map((x) => {
      const d = new Date(x.scheduledAt ?? x.updatedAt).toLocaleDateString(loc());
      const pillar = p.pillars.find((pl) => pl.id === x.pillarId)?.name;
      return `- ${d} [${x.platforms.map((n) => PLATFORMS[n].short).join(',')}]${pillar ? ` (${pillar})` : ''} ${(x.title || x.text).replace(/\s+/g, ' ').slice(0, 90)}`;
    });

  const parts = [
    `PROYECTO ACTIVO: ${p.name}`,
    line('Nicho / temática', p.niche),
    line('Público objetivo', p.audience),
    line('Tono de voz', p.tone),
    line('Objetivos', p.goals),
    p.pillars.length ? `Pilares de contenido: ${p.pillars.map((x) => x.name).join(', ')}` : '',
    p.keywords.length ? `Palabras clave SEO: ${p.keywords.join(', ')}` : '',
    p.hashtags.length ? `Hashtags de marca: ${p.hashtags.map((h) => '#' + h).join(' ')}` : '',
    line('Llamadas a la acción habituales', p.cta),
    line('Evitar', p.avoid),
    line('Referentes / competencia', p.references),
    line('Idioma', p.language),
    p.palette?.length ? `Colores de marca: ${p.palette.join(', ')}` : '',
    line('Estilo visual', p.visualStyle),
    freq ? `Frecuencia objetivo: ${freq}` : '',
    line('Perfil', `${p.profile.name} (@${p.profile.handle})${p.profile.bio ? ' — ' + p.profile.bio : ''}`),
    p.brief?.trim() ? `CONTEXTO EDITORIAL (documento del proyecto):\n${p.brief.trim().slice(0, 6000)}` : '',
    p.memory.length ? `MEMORIA DEL PROYECTO (aprendizajes y decisiones guardadas):\n${p.memory.slice(-25).map((m) => `- ${m.text}`).join('\n')}` : '',
    recent.length ? `ÚLTIMAS PUBLICACIONES (no repitas temas ni ganchos):\n${recent.join('\n')}` : '',
    performanceContext(p, posts),
    `Fecha de hoy: ${new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`,
  ].filter(Boolean);

  return parts.join('\n');
}
