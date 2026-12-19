// Bandeja de entrada: páginas de mensajes, comentarios y avisos de cada red (se abren con la cuenta del proyecto).
import type { PlatformId } from '../data/platforms';

export interface InboxLink { label: string; url: string }
export const INBOX: Record<PlatformId, InboxLink[]> = {
  instagram: [{ label: 'Mensajes', url: 'https://www.instagram.com/direct/inbox/' }, { label: 'Avisos', url: 'https://www.instagram.com/notifications/' }],
  tiktok: [{ label: 'Comentarios', url: 'https://www.tiktok.com/tiktokstudio/comment' }, { label: 'Mensajes', url: 'https://www.tiktok.com/messages' }],
  x: [{ label: 'Menciones', url: 'https://x.com/notifications/mentions' }, { label: 'Mensajes', url: 'https://x.com/messages' }, { label: 'Avisos', url: 'https://x.com/notifications' }],
  youtube: [{ label: 'Comentarios', url: 'https://studio.youtube.com/channel/UC/comments/inbox' }],
  linkedin: [{ label: 'Mensajes', url: 'https://www.linkedin.com/messaging/' }, { label: 'Avisos', url: 'https://www.linkedin.com/notifications/' }],
  bluesky: [{ label: 'Avisos', url: 'https://bsky.app/notifications' }, { label: 'Mensajes', url: 'https://bsky.app/messages' }],
  threads: [{ label: 'Actividad', url: 'https://www.threads.com/activity' }],
  facebook: [{ label: 'Mensajes', url: 'https://www.facebook.com/messages/' }, { label: 'Avisos', url: 'https://www.facebook.com/notifications' }],
  pinterest: [{ label: 'Avisos', url: 'https://www.pinterest.com/notifications/' }],
};

export const REPLY_TONES = ['Cercano', 'Profesional', 'Divertido', 'Breve', 'Empático (queja)'] as const;

/** Pide a Claude 3 respuestas para un comentario o mensaje, con la voz del proyecto (la memoria del proyecto ya va en el contexto). */
export function replyPrompt(message: string, tone: string, net?: string) {
  return `Un seguidor ha escrito esto${net ? ` en ${net}` : ''}:
"""${message.trim().slice(0, 1500)}"""

Escribe 3 respuestas posibles con tono ${tone.toLowerCase()}, en el idioma del mensaje y con la voz de la marca. Sin hashtags; como mucho un emoji; cortas (1-3 frases). Si es una queja, reconoce el problema y ofrece una salida concreta sin prometer lo que no sepas.
Devuelve SOLO JSON: {"replies":["…","…","…"]}`;
}
