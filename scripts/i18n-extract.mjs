// Extrae los textos de la interfaz (en español) para traducirlos. Uso: node scripts/i18n-extract.mjs [--stats]
// Recorre src/ con el analizador de rolldown y saca: texto de JSX, cadenas y plantillas `${}` con aspecto de frase.
import fs from 'node:fs';
import path from 'node:path';
import { parseAst } from 'rolldown/parseAst';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_FILES = /src[\\/](i18n|data[\\/]seo|lib[\\/](seoPrompts|prompts|claude|json|cover|planning-prompts))/;
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f) && !SKIP_FILES.test(p)) files.push(p); } })(path.join(ROOT, 'src'));

const LETTER = /[A-Za-zÁÉÍÓÚÜáéíóúüñÑ]/;
// Prompts para Claude (varias líneas), CSS y nombres de archivo no son texto de la interfaz.
const NOT_UI = /\n|\d+px|minmax\(|max-width|prefers-color|\.(jpe?g|png|pdf|json|csv)\b|^[\w-]+\.[\w-]+$/;
const digits = (t) => (t.match(/[\d.]/g) || []).length / t.length;
const looksUi = (t) => LETTER.test(t) && !NOT_UI.test(t) && digits(t) < 0.3 && !/^[a-z0-9_.:/#-]+$/.test(t) && !/^(https?:|\/|\.|#|msu|data:|var\(|[a-z-]+\(|\w+=)/.test(t) && !/[{};<>]/.test(t) && !/^[A-Z0-9_]+$/.test(t);
const strings = new Set();
const templates = new Set();

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  let ast;
  try { ast = parseAst(src, { lang: f.endsWith('x') ? 'tsx' : 'ts' }); } catch (e) { console.error('No se pudo leer', f, e.message); continue; }
  const visit = (n, parent, key) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const c of n) visit(c, parent, key); return; }
    if (n.type === 'JSXText') { const t = n.value.replace(/\s+/g, ' ').trim(); if (t && LETTER.test(t)) strings.add(t); }
    else if (n.type === 'Literal' && typeof n.value === 'string' && !n.value.includes('\n')) {
      const t = n.value.trim();
      // Atributos de importación, className, claves y rutas no son texto visible.
      const isClass = parent?.type === 'JSXAttribute' && /^(className|style|type|accept|role|href|src|id|htmlFor|key|value|name|rel|target|lang|dir|mode|inputMode|autoComplete|d|viewBox|points|fill|stroke|transform|path)$/.test(parent.name?.name);
      const isImport = parent?.type === 'ImportDeclaration' || parent?.type === 'ExportNamedDeclaration' || parent?.type === 'ExportAllDeclaration' || parent?.type === 'ImportExpression';
      // Palabras sueltas en minúscula solo en pares singular/plural: «n === 1 ? 'tema' : 'temas'».
      const plain = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const pair = parent?.type === 'ConditionalExpression' && parent.consequent?.type === 'Literal' && parent.alternate?.type === 'Literal' ? [plain(parent.consequent.value), plain(parent.alternate.value)].sort((x, y) => x.length - y.length) : null;
      const inTernary = key !== 'test' && /^[a-záéíóúñ]{3,}$/.test(t) && !!pair && (pair[1] === pair[0] + 's' || pair[1] === pair[0] + 'es');
      if (!isClass && !isImport && (inTernary || looksUi(t)) && (inTernary || /\s/.test(t) || /[ÁÉÍÓÚáéíóúñÑ¿¡]/.test(t) || /^[A-ZÁÉÍÓÚ][a-záéíóúñ]+$/.test(t))) strings.add(t);
    } else if (n.type === 'TemplateLiteral') {
      const parts = n.quasis.map((q) => q.value.cooked ?? q.value.raw);
      if (parts.some((p) => p.includes('\n'))) return;
      const joined = parts.join('{}').replace(/\s+/g, ' ').trim();
      if (n.expressions.length === 0) { if (looksUi(joined) && /\s/.test(joined)) strings.add(joined); }
      else if (parts.some((p) => /[A-Za-zÁÉÍÓÚáéíóúñ]{3,}/.test(p)) && !/[{};<>]/.test(parts.join('')) && !NOT_UI.test(joined) && !/^(https?:|\/|msu|[\w-]+:)/.test(joined)) templates.add(joined);
    }
    for (const k of Object.keys(n)) if (k !== 'type' && k !== 'start' && k !== 'end' && typeof n[k] === 'object') visit(n[k], n, k);
  };
  visit(ast.body, null, null);
}

const out = { strings: [...strings].sort(), templates: [...templates].sort() };
if (process.argv.includes('--stats')) {
  console.log('frases', out.strings.length, 'plantillas', out.templates.length, 'palabras', [...out.strings, ...out.templates].join(' ').split(/\s+/).length);
} else {
  fs.mkdirSync(path.join(ROOT, 'src', 'i18n'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src', 'i18n', 'catalog.json'), JSON.stringify(out, null, 1));
  console.log('Catálogo: src/i18n/catalog.json', out.strings.length, 'frases,', out.templates.length, 'plantillas');
}
