// Aprobación con cliente: estados, lista de revisión, propuesta y lectura de la respuesta del cliente.
import type { ApprovalStatus, Post, PostApproval, Project, Proposal } from './types';
import { PLATFORMS } from '../data/platforms';
import { loc } from '../i18n';

export type ApprovalState = 'sin-enviar' | 'enviada' | 'aprobada' | 'cambiada' | 'cambios';

export const APPROVAL_LABEL: Record<ApprovalState, string> = {
  'sin-enviar': 'Sin enviar al cliente',
  enviada: 'Esperando al cliente',
  aprobada: 'Aprobada',
  cambiada: 'Cambiada tras aprobar',
  cambios: 'Cambios pedidos',
};

export const DEFAULT_CHECKLIST = [
  'Ortografía y datos revisados',
  'Logo y colores de la marca',
  'Enlace y llamada a la acción correctos',
  'Hashtags y menciones revisados',
];

/** Huella del contenido (texto, archivos, redes y textos por red). La fecha no cuenta: se puede mover sin volver a aprobar. */
export function fingerprint(p: Post): string {
  // Los archivos y portadas propios de cada red cuentan por su id (la URL cambia al reiniciar la app).
  const overrides = Object.fromEntries(Object.entries(p.overrides ?? {}).map(([k, o]) => [k, {
    ...o, media: o?.media?.map((m) => m.id), thumbnail: o?.thumbnail === undefined ? undefined : o.thumbnail?.id ?? null,
  }]));
  const parts: unknown[] = [p.title, p.text, p.description, p.media.map((m) => m.id), p.thumbnail?.id ?? null, [...p.platforms].sort(), overrides];
  // Lo añadido después solo entra si tiene valor: así lo aprobado antes no aparece como cambiado.
  const alts = [...p.media, ...Object.values(p.overrides ?? {}).flatMap((o) => o?.media ?? [])].map((m) => m.alt ?? '').filter(Boolean);
  if (p.keyword || alts.length) parts.push(p.keyword ?? '', alts);
  const src = JSON.stringify(parts);
  let h = 5381;
  for (let i = 0; i < src.length; i++) h = ((h * 33) ^ src.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function approvalState(p: Post): ApprovalState {
  const a = p.approval;
  if (!a) return 'sin-enviar';
  if (a.status === 'aprobada') return a.fingerprint && a.fingerprint !== fingerprint(p) ? 'cambiada' : 'aprobada';
  return a.status;
}

export const requiresApproval = (project?: Project) => !!project?.client?.required;
const isPublished = (p: Post) => p.status === 'published' || Object.keys(p.publishedOn ?? {}).length > 0;

/** ¿Le falta la aprobación del cliente para poder publicarse? */
export function needsApproval(p: Post, project?: Project): boolean {
  return requiresApproval(project) && !isPublished(p) && approvalState(p) !== 'aprobada';
}

/** Nuevo estado de aprobación, guardando el historial. */
export function withApproval(p: Post, status: ApprovalStatus, note?: string, at = Date.now()): PostApproval {
  const n = note?.trim() || undefined;
  return {
    status,
    at,
    note: n,
    fingerprint: status === 'aprobada' ? fingerprint(p) : undefined,
    history: [...(p.approval?.history ?? []), { at, status, ...(n ? { note: n } : {}) }].slice(-30),
  };
}

export function checklistState(p: Post, project?: Project) {
  const list = project?.client?.checklist ?? [];
  const missing = list.filter((c) => !p.checks?.[c]);
  return { total: list.length, done: list.length - missing.length, missing };
}

// ---------- Propuesta ----------

/** Letra de la siguiente propuesta (A, B, C…): así "B2" no se confunde con la propuesta anterior. */
export const nextLetter = (proposals: Proposal[] = []) => String.fromCharCode(65 + (proposals.length % 26));

export const postTitle = (p: Post) => (p.title || p.text || 'Sin texto').replace(/\s+/g, ' ').trim();

export const whenText = (t?: number | null) =>
  t ? new Date(t).toLocaleString(loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Sin fecha';

/** Texto para pegar en WhatsApp o en un correo. */
export function proposalText(project: Project, items: { code: string; post: Post }[]): string {
  const head = `*Propuesta de publicaciones · ${project.name}*${project.client?.name ? `\nPara: ${project.client.name}` : ''}`;
  const body = items.map(({ code, post }) => {
    const nets = post.platforms.map((pid) => PLATFORMS[pid].name).join(', ');
    const text = post.text.trim().length > 700 ? post.text.trim().slice(0, 700) + '…' : post.text.trim();
    return [`*${code}* · ${whenText(post.scheduledAt)} · ${nets}`, post.title && post.title !== post.text ? `_${post.title}_` : '', text].filter(Boolean).join('\n');
  });
  const ex = items.slice(0, 2).map((x, i) => (i === 0 ? `${x.code} OK` : `${x.code} cambiar la foto`)).join(', ');
  return [head, ...body, `Respóndeme con el código y "OK" o los cambios que quieras.${ex ? ` Por ejemplo: «${ex}».` : ''}`].join('\n\n');
}

// ---------- Respuesta del cliente ----------

export interface Decision { code: string; status: 'aprobada' | 'cambios'; note?: string }

// Límites de palabra que entienden tildes (\b de JavaScript no las reconoce).
const W = (body: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`, 'iu');
const OK = W('ok|okay|okey|vale|perfect[oa]?|aprobad[oa]s?|apruebo|bien|genial|adelante|s[ií]|me gusta|de acuerdo|list[oa]|correct[oa]|👍|✅');
const CHANGE = /(?<![\p{L}])(cambi|quit|pon[ea]?r?(?![\p{L}])|mejor|corrig|modific|sustitu|falta|añad|en vez|otr[ao]|revis|no (?:me )?gusta|no (?:est|va|vale|sirve))/iu;
const ALL_OK = /(?<![\p{L}])(todo|todas|todos)(?![\p{L}])[^.\n]{0,20}(ok|bien|perfect|aprobad|vale|genial)/iu;

/** Lectura rápida (sin Claude) de respuestas como «A1 OK, A2 cambiar la foto». */
export function quickParse(reply: string, codes: string[]): Decision[] {
  const out: Decision[] = [];
  const re = new RegExp(`\\b(${codes.map((c) => c.replace(/[^\w]/g, '')).join('|')})\\b`, 'gi');
  const hits = [...reply.matchAll(re)];
  hits.forEach((m, i) => {
    const code = codes.find((c) => c.toLowerCase() === m[1].toLowerCase())!;
    const seg = reply.slice(m.index! + m[0].length, hits[i + 1]?.index ?? reply.length).replace(/^[\s:.,;\-–—=]+|[\s,;.]+$/g, '').trim();
    if (out.some((d) => d.code === code)) return;
    if (OK.test(seg) && !CHANGE.test(seg)) out.push({ code, status: 'aprobada', ...(seg.length > 12 ? { note: seg } : {}) });
    else if (seg) out.push({ code, status: 'cambios', note: seg });
  });
  if (!hits.length && ALL_OK.test(reply) && !CHANGE.test(reply)) return codes.map((code) => ({ code, status: 'aprobada' }));
  return out;
}

export function replyPrompt(items: { code: string; post: Post }[], reply: string): string {
  const list = items.map(({ code, post }) => `${code}: ${postTitle(post).slice(0, 140)}`).join('\n');
  return `Un cliente ha respondido a una propuesta de publicaciones para redes sociales. Cada publicación tiene un código.

PUBLICACIONES:
${list}

RESPUESTA DEL CLIENTE:
"""${reply.trim()}"""

Para cada publicación sobre la que el cliente diga algo, decide si la aprueba ("aprobada") o pide cambios ("cambios"). En "note" resume en una frase, en español, los cambios pedidos o el comentario (vacío si solo aprueba). Si dice que aprueba todo, incluye todas. No incluyas las que no menciona.
Devuelve SOLO JSON: [{"code":"A1","status":"aprobada","note":""}]`;
}

/** Valida lo que devuelve Claude. */
export function cleanDecisions(raw: unknown, codes: string[]): Decision[] {
  if (!Array.isArray(raw)) return [];
  const out: Decision[] = [];
  for (const x of raw as { code?: unknown; status?: unknown; note?: unknown }[]) {
    const code = codes.find((c) => c.toLowerCase() === String(x?.code ?? '').trim().toLowerCase());
    if (!code || out.some((d) => d.code === code)) continue;
    const status = x.status === 'aprobada' ? 'aprobada' : x.status === 'cambios' ? 'cambios' : null;
    if (!status) continue;
    const note = typeof x.note === 'string' && x.note.trim() ? x.note.trim().slice(0, 500) : undefined;
    out.push({ code, status, ...(note ? { note } : {}) });
  }
  return out;
}
