// Idioma de la interfaz. La app está escrita en español; para otros idiomas, un traductor cambia en pantalla los textos
// que reconoce del catálogo (src/i18n/catalog.json), sin tocar tu contenido (publicaciones, menciones, respuestas de
// Claude…: lo marcado con translate="no", los campos de texto y el Markdown).
// - Inglés: incluido (src/i18n/en.json).
// - Otros idiomas: Claude los traduce una vez con tu plan y se guardan en este equipo.
import catalog from './catalog.json';
import { acceptBatch, batchesOf, batchPrompt, parseArray } from './batch';

export interface Language { code: string; name: string; locale: string; english: string }
export const LANGUAGES: Language[] = [
  { code: 'es', name: 'Español', locale: 'es-ES', english: 'Spanish' },
  { code: 'en', name: 'English', locale: 'en-GB', english: 'English' },
  { code: 'fr', name: 'Français', locale: 'fr-FR', english: 'French' },
  { code: 'de', name: 'Deutsch', locale: 'de-DE', english: 'German' },
  { code: 'it', name: 'Italiano', locale: 'it-IT', english: 'Italian' },
  { code: 'pt', name: 'Português', locale: 'pt-PT', english: 'Portuguese (Portugal)' },
  { code: 'pt-BR', name: 'Português (Brasil)', locale: 'pt-BR', english: 'Brazilian Portuguese' },
  { code: 'ca', name: 'Català', locale: 'ca-ES', english: 'Catalan' },
  { code: 'eu', name: 'Euskara', locale: 'eu-ES', english: 'Basque' },
  { code: 'gl', name: 'Galego', locale: 'gl-ES', english: 'Galician' },
  { code: 'nl', name: 'Nederlands', locale: 'nl-NL', english: 'Dutch' },
  { code: 'pl', name: 'Polski', locale: 'pl-PL', english: 'Polish' },
];
export const BUILT_IN = ['es', 'en'];
export const langOf = (code?: string) => LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];

export interface Dict { strings: Record<string, string>; templates: Record<string, string> }
const STORE = (code: string) => `msu-i18n:${code}`;

let locale = 'es-ES';
let language = 'es';
/** Locale para fechas y cifras (toLocaleString). */
export const loc = () => locale;
export const uiLanguage = () => language;

// ---------- Diccionario ----------
let strings = new Map<string, string>();
let templates: { re: RegExp; out: string; hint: string }[] = [];
let cache = new Map<string, string | null>();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function setDict(d: Dict | null) {
  strings = new Map(Object.entries(d?.strings ?? {}));
  templates = Object.entries(d?.templates ?? {}).map(([src, out]) => {
    const parts = src.split('{}');
    const hint = parts.reduce((a, b) => (b.trim().length > a.trim().length ? b : a), '').trim();
    return { re: new RegExp('^' + parts.map((p) => esc(p).replace(/\s+/g, '\\s+')).join('(.+?)') + '$', 's'), out, hint };
  }).sort((a, b) => b.hint.length - a.hint.length);
  cache = new Map();
}

const fill = (out: string, groups: string[]) => {
  let i = 0;
  const g = groups.map((x) => strings.get(x.trim()) ?? x);
  return /\{\d+\}/.test(out) ? out.replace(/\{(\d+)\}/g, (_, n) => g[Number(n)] ?? '') : out.replace(/\{\}/g, () => g[i++] ?? '');
};

// ---------- Nombre de la IA ----------
// La app está escrita con «Claude»; si eliges otra IA (Ajustes → Inteligencia artificial), en pantalla se muestra su nombre.
// «Claude Code» (el programa) y lo marcado con data-keep-brand se quedan como están.
let brand = 'Claude';
const BRAND_RE = /\bClaude\b(?!\s+Code)/g;
const rebrand = (s: string) => brand === 'Claude' || !s.includes('Claude') ? s : s.replace(BRAND_RE, (_m, at: number, all: string) => {
  // Mayúscula a principio de frase («La IA…»), minúscula en medio («con la IA»).
  const before = all.slice(0, at).trimEnd();
  return !before || /[.!?¡¿:\n]$/.test(before) ? brand[0].toUpperCase() + brand.slice(1) : brand;
});
export const assistantName = () => brand;
/** Cambia el nombre de la IA en toda la pantalla. */
export function setAssistantName(name: string) {
  if (name === brand) return;
  brand = name || 'Claude';
  cache = new Map();
  if (typeof document === 'undefined') return;
  stop();
  if (language !== 'es' || brand !== 'Claude') start();
}

/** Traduce un texto si está en el diccionario (y pone el nombre de la IA elegida); si no cambia nada, devuelve null. */
export function translate(text: string, keepBrand = false): string | null {
  if (!text) return null;
  if (language === 'es') {
    if (keepBrand) return null;
    const r = rebrand(text);
    return r === text ? null : r;
  }
  if (keepBrand) return translateText(text);
  if (cache.has(text)) return cache.get(text)!;
  const tr = translateText(text);
  const out = tr != null ? rebrand(tr) : rebrand(text) !== text ? rebrand(text) : null;
  if (cache.size > 5000) cache.clear();
  cache.set(text, out);
  return out;
}

let plain = new Map<string, string | null>();
function translateText(text: string): string | null {
  if (plain.has(text)) return plain.get(text)!;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  const core = m[2].replace(/\s+/g, ' ');
  let out: string | null = null;
  if (/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(core)) {
    const hit = strings.get(core);
    if (hit != null) out = m[1] + hit + m[3];
    else {
      for (const t of templates) {
        if (t.hint && !core.includes(t.hint)) continue;
        const r = t.re.exec(core);
        if (r) { out = m[1] + fill(t.out, r.slice(1)) + m[3]; break; }
      }
    }
  }
  if (plain.size > 5000) plain.clear();
  plain.set(text, out);
  return out;
}
/** Para textos fuera de la pantalla (avisos de Windows, confirmaciones). */
export const t = (text: string) => translate(text) ?? text;

// ---------- Traductor en pantalla ----------
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = '[translate="no"], script, style, textarea, code, pre, .md, [contenteditable="true"]';
const original = new WeakMap<Node, string>();
const written = new WeakMap<Node, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();
const wroteAttr = new WeakMap<Element, Record<string, string>>();
let observer: MutationObserver | null = null;

function doText(n: Text) {
  const cur = n.data;
  if (written.get(n) === cur) return;
  const el = n.parentElement;
  if (!el || el.closest(SKIP)) return;
  const out = translate(cur, !!el.closest('[data-keep-brand]'));
  if (out == null || out === cur) { original.delete(n); written.delete(n); return; }
  original.set(n, cur);
  written.set(n, out);
  n.data = out;
}

function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur == null) continue;
    const w = wroteAttr.get(el) ?? {};
    if (w[a] === cur) continue;
    if (el.closest('[translate="no"]')) return;
    const out = translate(cur, !!el.closest('[data-keep-brand]'));
    if (out == null || out === cur) continue;
    const o = origAttr.get(el) ?? {};
    o[a] = cur; w[a] = out;
    origAttr.set(el, o); wroteAttr.set(el, w);
    el.setAttribute(a, out);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { doText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (el.closest(SKIP)) return;
    doAttrs(el);
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === Node.ELEMENT_NODE && (n as Element).matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text); else doAttrs(n as Element);
  }
}

function restore() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      const o = original.get(n);
      if (o != null && written.get(n) === (n as Text).data) (n as Text).data = o;
      original.delete(n); written.delete(n);
    } else {
      const el = n as Element, o = origAttr.get(el), w = wroteAttr.get(el);
      if (o && w) for (const a of Object.keys(o)) if (el.getAttribute(a) === w[a]) el.setAttribute(a, o[a]);
      origAttr.delete(el); wroteAttr.delete(el);
    }
  }
}

const nativeConfirm = typeof window !== 'undefined' && window.confirm ? window.confirm.bind(window) : null;
const nativeAlert = typeof window !== 'undefined' && window.alert ? window.alert.bind(window) : null;

function start() {
  if (observer) return;
  observer = new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'characterData') doText(r.target as Text);
      else if (r.type === 'attributes') doAttrs(r.target as Element);
      else r.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.body);
  if (nativeConfirm) window.confirm = (m?: string) => nativeConfirm(m == null ? m : t(String(m)));
  if (nativeAlert) window.alert = (m?: string) => nativeAlert(m == null ? m : t(String(m)));
}

function stop() {
  observer?.disconnect();
  observer = null;
  restore();
  if (nativeConfirm) window.confirm = nativeConfirm;
  if (nativeAlert) window.alert = nativeAlert;
}

// ---------- Cargar y cambiar de idioma ----------
/** Elige idioma y diccionario sin tocar la pantalla (lo usa applyLanguage y las pruebas). */
export function useDict(code: string, d: Dict | null) {
  const lang = langOf(code);
  language = lang.code;
  locale = lang.locale;
  setDict(d);
  plain = new Map();
}

export function savedDict(code: string): Dict | null {
  try { const raw = localStorage.getItem(STORE(code)); return raw ? JSON.parse(raw) as Dict : null; } catch { return null; }
}
async function dictFor(code: string): Promise<Dict | null> {
  if (code === 'en') return (await import('./en.json')).default as Dict;
  return savedDict(code);
}

/** Cuánto del catálogo hay traducido (0–1) para un idioma. */
export function coverage(d: Dict | null) {
  if (!d) return 0;
  const total = catalog.strings.length + catalog.templates.length;
  const done = catalog.strings.filter((s) => d.strings[s]).length + catalog.templates.filter((s) => d.templates[s]).length;
  return total ? done / total : 0;
}

/** Aplica un idioma a toda la interfaz (y al formato de fechas). Devuelve false si aún no hay traducción. */
export async function applyLanguage(code = 'es'): Promise<boolean> {
  const lang = langOf(code);
  const d = lang.code === 'es' ? null : await dictFor(lang.code);
  if (lang.code !== 'es' && !d) { await applyLanguage('es'); return false; }
  stop();
  useDict(lang.code, d);
  document.documentElement.lang = lang.code;
  if (lang.code !== 'es' || brand !== 'Claude') start();
  return true;
}

/**
 * Traduce lo que falte del catálogo a otro idioma con Claude (Haiku, con tu plan) y lo guarda en este equipo.
 * `ask` envía un prompt a Claude y devuelve su respuesta (src/lib/claude.ts).
 */
export async function translateCatalog(code: string, ask: (prompt: string) => Promise<string>, onProgress?: (done: number, total: number) => void, signal?: { cancelled: boolean }) {
  const lang = langOf(code);
  const d: Dict = savedDict(lang.code) ?? (code === 'en' ? await dictFor('en') ?? { strings: {}, templates: {} } : { strings: {}, templates: {} });
  const jobs: { kind: keyof Dict; items: string[] }[] = [];
  for (const kind of ['strings', 'templates'] as const) {
    const todo = (catalog[kind] as string[]).filter((s) => !d[kind][s]);
    for (const items of batchesOf(todo, 4000, 80)) jobs.push({ kind, items });
  }
  let done = 0;
  onProgress?.(0, jobs.length);
  for (const j of jobs) {
    if (signal?.cancelled) break;
    try {
      Object.assign(d[j.kind], acceptBatch(j.items, parseArray(await ask(batchPrompt(lang.english, j.items)))));
      localStorage.setItem(STORE(lang.code), JSON.stringify(d));
    } catch (e) {
      if (done === 0) throw e;
    }
    onProgress?.(++done, jobs.length);
  }
  return coverage(d);
}

export const forgetLanguage = (code: string) => localStorage.removeItem(STORE(code));
