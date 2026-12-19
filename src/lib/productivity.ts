// Herramientas de productividad: plantillas, enlaces con UTM, recorte a formato e importación CSV.
import type { PlatformId } from '../data/platforms';
import { PLATFORMS, PLATFORM_ORDER } from '../data/platforms';
import type { Post, Project, TextTemplate } from './types';
import { loc } from '../i18n';

// ---------- Plantillas ----------

/** Variables que se pueden usar en una plantilla. */
export const TEMPLATE_VARS = ['{proyecto}', '{fecha}', '{dia}', '{hora}', '{cliente}'];

export function fillTemplate(text: string, ctx: { project: Project; at?: number | null }): string {
  const d = ctx.at ? new Date(ctx.at) : new Date();
  const map: Record<string, string> = {
    proyecto: ctx.project.name,
    cliente: ctx.project.client?.name ?? ctx.project.name,
    fecha: d.toLocaleDateString(loc(), { day: 'numeric', month: 'long' }),
    dia: d.toLocaleDateString(loc(), { weekday: 'long' }),
    hora: d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }),
  };
  return text.replace(/\{(proyecto|cliente|fecha|dia|día|hora)\}/gi, (_m, k: string) => map[k.toLowerCase().replace('í', 'i')]);
}

/** Inserta la plantilla: si el texto está vacío lo sustituye; si es una firma, va al final; si no, en el cursor. */
export function insertTemplate(text: string, tpl: TextTemplate, filled: string, cursor?: number): { text: string; cursor: number } {
  if (!text.trim()) return { text: filled, cursor: filled.length };
  if (tpl.kind === 'firma') {
    const out = text.replace(/\s+$/, '') + '\n\n' + filled;
    return { text: out, cursor: out.length };
  }
  const at = cursor == null || cursor > text.length ? text.length : cursor;
  const before = text.slice(0, at), after = text.slice(at);
  const sepA = before && !/\s$/.test(before) ? ' ' : '';
  const sepB = after && !/^\s/.test(after) ? ' ' : '';
  return { text: before + sepA + filled + sepB + after, cursor: (before + sepA + filled).length };
}

// ---------- UTM ----------

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
/** Enlaces a las propias redes o a mensajería no llevan UTM. */
const NO_UTM = /(^|\.)(instagram\.com|tiktok\.com|x\.com|twitter\.com|youtube\.com|youtu\.be|linkedin\.com|facebook\.com|fb\.me|threads\.net|bsky\.app|pinterest\.[a-z.]+|wa\.me|whatsapp\.com|t\.me)$/i;

export const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export const linksIn = (text: string) => [...new Set(text.match(URL_RE) ?? [])].map((u) => u.replace(/[.,;:!?]+$/, ''));

export function canTrack(url: string): boolean {
  try {
    return !NO_UTM.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Añade utm_source (la red), utm_medium y utm_campaign a los enlaces del texto. Respeta los UTM que ya tenga un enlace. */
export function withUtm(text: string, pid: PlatformId, utm: { campaign: string; medium?: string }): string {
  return text.replace(URL_RE, (raw) => {
    const trail = /[.,;:!?]+$/.exec(raw)?.[0] ?? '';
    const url = trail ? raw.slice(0, -trail.length) : raw;
    if (!canTrack(url)) return raw;
    try {
      const u = new URL(url);
      if (u.searchParams.has('utm_source')) return raw;
      u.searchParams.set('utm_source', pid);
      u.searchParams.set('utm_medium', utm.medium || 'social');
      if (utm.campaign) u.searchParams.set('utm_campaign', slug(utm.campaign) || utm.campaign);
      return u.toString() + trail;
    } catch {
      return raw;
    }
  });
}

// ---------- Recorte ----------

export interface CropTarget { label: string; ratio: number; platforms: PlatformId[] }
export interface Rect { x: number; y: number; w: number; h: number }

const RATIO_NAMES: [number, string][] = [[1, '1:1'], [4 / 5, '4:5'], [9 / 16, '9:16'], [16 / 9, '16:9'], [1.91, '1,91:1'], [2 / 3, '2:3'], [3 / 4, '3:4'], [4 / 3, '4:3']];
export const ratioName = (r: number) => RATIO_NAMES.find(([v]) => Math.abs(v - r) < 0.02)?.[1] ?? r.toFixed(2);

/** Proporción más cercana dentro del rango que la red muestra sin recortar (null si ya está dentro). */
export function fitRatio(w: number, h: number, range: [number, number]): number | null {
  const r = w / h;
  if (r >= range[0] - 0.01 && r <= range[1] + 0.01) return null;
  return r < range[0] ? range[0] : range[1];
}

/** Recortes que harían falta para las redes elegidas, agrupando las que piden la misma proporción. */
export function cropTargets(media: { kind: string; width: number; height: number }[], needs: { pid: PlatformId; range: [number, number] }[]): CropTarget[] {
  const out: CropTarget[] = [];
  for (const { pid, range } of needs) {
    for (const m of media) {
      if (m.kind !== 'image' || !m.width || !m.height) continue;
      const r = fitRatio(m.width, m.height, range);
      if (r == null) continue;
      const t = out.find((x) => Math.abs(x.ratio - r) < 0.02);
      if (t) { if (!t.platforms.includes(pid)) t.platforms.push(pid); }
      else out.push({ label: ratioName(r), ratio: r, platforms: [pid] });
    }
  }
  return out;
}

/** El mayor rectángulo con esa proporción, centrado en el punto de interés (0–1) sin salirse de la imagen. */
export function cropRect(w: number, h: number, ratio: number, focus = { x: 0.5, y: 0.5 }): Rect {
  let cw = w, ch = Math.round(w / ratio);
  if (ch > h) { ch = h; cw = Math.round(h * ratio); }
  const x = Math.round(Math.min(w - cw, Math.max(0, focus.x * w - cw / 2)));
  const y = Math.round(Math.min(h - ch, Math.max(0, focus.y * h - ch / 2)));
  return { x, y, w: cw, h: ch };
}

// ---------- CSV ----------

/** Lee CSV con comas o punto y coma (Excel en español), comillas y saltos de línea dentro de campos. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : (first.match(/\t/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && !cell) q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const csvCell = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (rows: string[][]) => '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');

const COLS: Record<string, string[]> = {
  fecha: ['fecha', 'date', 'dia', 'día'],
  hora: ['hora', 'time'],
  redes: ['redes', 'red', 'plataformas', 'plataforma', 'networks', 'platforms'],
  texto: ['texto', 'text', 'copy', 'descripcion', 'descripción', 'caption'],
  titulo: ['titulo', 'título', 'title'],
  archivos: ['archivos', 'archivo', 'imagen', 'imagenes', 'imágenes', 'video', 'vídeo', 'media', 'files'],
  pilar: ['pilar', 'pillar', 'categoria', 'categoría'],
  notas: ['notas', 'nota', 'notes'],
};
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Cabeceras del archivo → nuestras columnas. */
export function mapColumns(header: string[]): Partial<Record<keyof typeof COLS, number>> {
  const out: Partial<Record<keyof typeof COLS, number>> = {};
  header.forEach((h, i) => {
    const f = fold(h);
    for (const [k, names] of Object.entries(COLS)) if (out[k as keyof typeof COLS] == null && names.some((n) => fold(n) === f)) out[k as keyof typeof COLS] = i;
  });
  return out;
}

/** Fechas como 18/12/2026, 18-12-26, 2026-12-18 y horas 10:30 o 10.30. */
export function parseWhen(date: string, time: string): number | null {
  const d = date.trim();
  let y: number, m: number, day: number;
  let r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(d);
  if (r) { y = +r[1]; m = +r[2]; day = +r[3]; }
  else if ((r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(d))) { day = +r[1]; m = +r[2]; y = +r[3] < 100 ? 2000 + +r[3] : +r[3]; }
  else return null;
  const t = /(\d{1,2})[:.h](\d{2})/.exec(time || d.slice(r[0].length)) ?? null;
  const at = new Date(y, m - 1, day, t ? +t[1] : 10, t ? +t[2] : 0);
  return at.getMonth() === m - 1 && at.getDate() === day ? at.getTime() : null;
}

const NET_ALIAS: Record<string, PlatformId> = { ig: 'instagram', insta: 'instagram', tt: 'tiktok', twitter: 'x', yt: 'youtube', li: 'linkedin', fb: 'facebook', pin: 'pinterest' };
export function parseNetworks(s: string): PlatformId[] {
  const out: PlatformId[] = [];
  for (const raw of s.split(/[,;/|+\s]+/)) {
    const f = fold(raw);
    if (!f) continue;
    const pid = NET_ALIAS[f] ?? PLATFORM_ORDER.find((p) => p === f || fold(PLATFORMS[p].name) === f);
    if (pid && !out.includes(pid)) out.push(pid);
  }
  return out;
}

export interface CsvRow {
  line: number;
  text: string;
  title: string;
  scheduledAt: number | null;
  platforms: PlatformId[];
  files: string[];
  pillar?: string;
  notes?: string;
  errors: string[];
}

export function csvToRows(input: string, defaults: PlatformId[]): { rows: CsvRow[]; missing: string[] } {
  const all = parseCsv(input);
  if (!all.length) return { rows: [], missing: ['texto'] };
  const cols = mapColumns(all[0]);
  const missing = cols.texto == null ? ['texto'] : [];
  const get = (r: string[], k: keyof typeof COLS) => (cols[k] != null ? (r[cols[k]!] ?? '').trim() : '');
  const rows = all.slice(1).map((r, i) => {
    const errors: string[] = [];
    const date = get(r, 'fecha');
    const at = date ? parseWhen(date, get(r, 'hora')) : null;
    if (date && at == null) errors.push(`fecha no válida «${date}»`);
    const nets = get(r, 'redes');
    const platforms = nets ? parseNetworks(nets) : defaults;
    if (nets && !platforms.length) errors.push(`redes no reconocidas «${nets}»`);
    const text = get(r, 'texto');
    if (!text && !get(r, 'archivos')) errors.push('sin texto ni archivos');
    return {
      line: i + 2, text, title: get(r, 'titulo'), scheduledAt: at, platforms,
      files: get(r, 'archivos').split(/[|\n]+/).map((x) => x.trim()).filter(Boolean),
      pillar: get(r, 'pilar') || undefined, notes: get(r, 'notas') || undefined, errors,
    };
  });
  return { rows, missing };
}

/** Publicaciones del proyecto en CSV (se abre con Excel o Google Sheets). */
export function postsToCsv(posts: Post[], project: Project): string {
  const STATUS: Record<string, string> = { draft: 'Borrador', scheduled: 'Programada', published: 'Publicada', failed: 'Error' };
  const rows = [['fecha', 'hora', 'redes', 'titulo', 'texto', 'pilar', 'estado', 'archivos']];
  for (const p of [...posts].sort((a, b) => (a.scheduledAt ?? Infinity) - (b.scheduledAt ?? Infinity))) {
    const d = p.scheduledAt ? new Date(p.scheduledAt) : null;
    rows.push([
      d ? d.toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
      d ? d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }) : '',
      p.platforms.map((x) => PLATFORMS[x].name).join(', '),
      p.title, p.text,
      project.pillars.find((x) => x.id === p.pillarId)?.name ?? '',
      STATUS[p.status] ?? p.status,
      p.media.map((m) => m.path ?? m.name).join(' | '),
    ]);
  }
  return toCsv(rows);
}

export const CSV_TEMPLATE = toCsv([
  ['fecha', 'hora', 'redes', 'titulo', 'texto', 'pilar', 'archivos'],
  ['18/12/2026', '10:00', 'Instagram, TikTok', '', 'Texto de la publicación con #hashtags', '', 'C:\\Fotos\\foto1.jpg'],
  ['19/12/2026', '18:30', 'LinkedIn', '', 'Otra publicación', '', ''],
]);
