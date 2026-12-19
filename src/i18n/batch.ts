// Traducción de la interfaz por lotes: el mismo prompt y las mismas comprobaciones para el inglés incluido
// (scripts/i18n-translate.mjs) y para los idiomas que el usuario pide desde Ajustes.

/** Cuántos huecos {} o {0}, {1}… tiene un texto. */
export const holes = (s: string) => (s.match(/\{\d*\}/g) ?? []).length;

export function batchPrompt(language: string, items: string[]) {
  const input = Object.fromEntries(items.map((s, i) => [String(i + 1), s]));
  return `Translate these Spanish user-interface strings of "MaSSive Upload" (a desktop app to plan, publish and analyse social media posts for several brands) into ${language}.
Rules:
- Natural, short UI wording; address the user informally if the language allows it (like Spanish «tú»).
- Keep every {} placeholder. Keep their count. If the word order must change, write {0}, {1}… numbered by their order in the Spanish text.
- Keep brand and network names (Instagram, TikTok, X, YouTube, LinkedIn, Bluesky, Threads, Facebook, Pinterest, Claude, Haiku, Sonnet, Opus, Metricool, Brand24, Windows), emojis, symbols (· → « » … %), keyboard keys (Ctrl+V) and leading/trailing spaces or punctuation.
- A string may be a fragment of a sentence: translate it so it still fits.
- Each key is the number of the string: translate each value on its own, never mix them up.
- Return ONLY a JSON object with exactly the same ${items.length} keys ("1" to "${items.length}") and the translations as values.

${JSON.stringify(input, null, 0)}`;
}

/** ¿La traducción se parece en longitud al original? (descarta respuestas cruzadas). */
const plausible = (src: string, t: string) => t.length <= src.length * 3 + 12 && t.length * 3 + 6 >= src.length;

/** Valida la respuesta de un lote: cada número con su texto, mismos huecos y longitud razonable. Devuelve solo los pares correctos. */
export function acceptBatch(items: string[], reply: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!reply || typeof reply !== 'object') return out;
  // Respuesta antigua en lista: solo si tiene exactamente los mismos elementos.
  if (Array.isArray(reply) && reply.length !== items.length) return out;
  const get = (i: number) => (Array.isArray(reply) ? reply[i] : (reply as Record<string, unknown>)[String(i + 1)]);
  items.forEach((src, i) => {
    const t = get(i);
    if (typeof t !== 'string' || !t.trim() || holes(t) !== holes(src) || !plausible(src, t)) return;
    out[src] = t;
  });
  return out;
}

/** Saca el primer objeto o lista JSON de un texto (Claude a veces lo envuelve en ```). */
export function parseArray(text: string): unknown {
  const o = text.indexOf('{'), a = text.indexOf('[');
  const [open, close] = o >= 0 && (a < 0 || o < a) ? ['{', '}'] : ['[', ']'];
  const start = text.indexOf(open), end = text.lastIndexOf(close);
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

export function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Lotes por tamaño aproximado (para no pasarse de longitud de respuesta). */
export function batchesOf(list: string[], maxChars = 6000, maxItems = 120): string[][] {
  const out: string[][] = [];
  let cur: string[] = [], len = 0;
  for (const s of list) {
    if (cur.length && (len + s.length > maxChars || cur.length >= maxItems)) { out.push(cur); cur = []; len = 0; }
    cur.push(s); len += s.length + 4;
  }
  if (cur.length) out.push(cur);
  return out;
}
