/** Extrae el primer JSON (objeto o lista) de una respuesta de Claude. */
export function extractJson<T>(text: string): T | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = [fenced?.[1], text];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.search(/[[{]/);
    if (start < 0) continue;
    const open = c[start];
    const close = open === '[' ? ']' : '}';
    const end = c.lastIndexOf(close);
    if (end <= start) continue;
    try {
      return JSON.parse(c.slice(start, end + 1)) as T;
    } catch { /* probar el siguiente */ }
  }
  return null;
}

/** Líneas "MEMORIA: ..." que Claude propone guardar. */
export function memorySuggestions(text: string): string[] {
  return [...text.matchAll(/^\s*\**MEMORIA:\**\s*(.+)$/gim)].map((m) => m[1].replace(/\*+$/, '').trim()).filter(Boolean);
}

/** Quita las líneas de MEMORIA del texto mostrado. */
export function stripMemory(text: string): string {
  return text.replace(/^\s*\**MEMORIA:\**\s*.+$/gim, '').trimEnd();
}
