// Copias de seguridad de tus datos (proyectos, publicaciones, ideas, resultados…), en este equipo y gratis.
// - Una copia diaria automática (se guardan las últimas 14) y copias antes de cada operación arriesgada.
// - Opcional: una carpeta extra (por ejemplo, una de OneDrive o Google Drive) donde se duplica la copia diaria.
// - Restaurar siempre crea antes una copia del estado actual: nada se pierde al restaurar.
// Los archivos multimedia no se copian (siguen en sus carpetas): solo los datos de la app.
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store.cjs');

const PREFIX = 'massive-upload-copia-';
const KEEP = { diaria: 14, other: 20 };
let dir = null;

const REASONS = {
  diaria: 'Copia diaria',
  manual: 'Copia manual',
  'antes-de-restaurar': 'Antes de restaurar',
  'antes-de-importar': 'Antes de importar',
  'antes-de-vaciar': 'Antes de vaciar la papelera',
  'antes-de-borrar': 'Antes de borrar definitivamente',
  recuperada: 'Datos dañados apartados',
};

function init(userDataDir) {
  dir = path.join(userDataDir, 'copias');
  fs.mkdirSync(dir, { recursive: true });
}

const pad = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;

/** Lo que hay dentro de unos datos, para enseñarlo antes de restaurar. */
function summary(obj) {
  const projects = Array.isArray(obj.projects) ? obj.projects : [];
  return {
    projects: projects.length,
    projectNames: projects.map((p) => p?.name).filter(Boolean).slice(0, 8),
    posts: Array.isArray(obj.posts) ? obj.posts.length : 0,
    ideas: Array.isArray(obj.ideas) ? obj.ideas.length : 0,
  };
}

function parseName(name) {
  const m = new RegExp(`^${PREFIX}(\\d{4}-\\d{2}-\\d{2})_(\\d{2})-(\\d{2})-(\\d{2})-([\\w-]+)\\.json$`).exec(name);
  if (!m) return null;
  const [y, mo, d] = m[1].split('-').map(Number);
  return { at: +new Date(y, mo - 1, d, +m[2], +m[3], +m[4]), reason: m[5] };
}

function info(folder, name) {
  const p = parseName(name);
  if (!p) return null;
  const full = path.join(folder, name);
  let size = 0;
  try { size = fs.statSync(full).size; } catch { return null; }
  return { name, at: p.at, reason: p.reason, label: REASONS[p.reason] || p.reason, size };
}

function listIn(folder) {
  try {
    return fs.readdirSync(folder).map((n) => info(folder, n)).filter(Boolean).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

function list() {
  return listIn(dir).map((b) => {
    try { return { ...b, ...summary(store.readJson(path.join(dir, b.name))) }; } catch { return { ...b, damaged: true }; }
  });
}

/** Borra las copias más antiguas: 14 diarias y 20 del resto. */
function prune(folder) {
  const all = listIn(folder);
  const daily = all.filter((b) => b.reason === 'diaria').slice(KEEP.diaria);
  const other = all.filter((b) => b.reason !== 'diaria').slice(KEEP.other);
  for (const b of [...daily, ...other]) { try { fs.unlinkSync(path.join(folder, b.name)); } catch { /* en uso */ } }
}

/** Carpeta extra configurada por el usuario (si existe). */
function extraDir() {
  const d = store.get('backupExtraDir');
  return d && fs.existsSync(d) ? d : null;
}

/** Crea una copia del estado actual. reason: diaria, manual, antes-de-… */
function create(reason = 'manual') {
  store.flush();
  const src = store.file();
  if (!src || !fs.existsSync(src)) return null;
  const safe = String(reason).replace(/[^\w-]/g, '').slice(0, 30) || 'manual';
  const name = `${PREFIX}${stamp()}-${safe}.json`;
  fs.copyFileSync(src, path.join(dir, name));
  prune(dir);
  // La copia diaria y la manual también van a la carpeta extra, si la hay.
  const extra = extraDir();
  if (extra && (safe === 'diaria' || safe === 'manual')) {
    try { fs.copyFileSync(src, path.join(extra, name)); prune(extra); } catch { /* carpeta no disponible ahora */ }
  }
  return info(dir, name);
}

/** Hace la copia diaria si hoy aún no se ha hecho. */
function daily() {
  const today = stamp().slice(0, 10);
  if (listIn(dir).some((b) => b.reason === 'diaria' && b.name.startsWith(PREFIX + today))) return null;
  const data = summary({ projects: store.get('projects'), posts: store.get('posts'), ideas: store.get('ideas') });
  if (!data.projects && !data.posts && !data.ideas) return null; // nada que guardar todavía
  return create('diaria');
}

/** Lee y comprueba un archivo de copia antes de usarlo. */
function load(file) {
  const obj = store.readJson(file);
  if (!Array.isArray(obj.projects)) throw new Error('Ese archivo no es una copia de MaSSive Upload.');
  return obj;
}

/** Restaura una copia (de la carpeta de copias o un archivo elegido). Antes guarda el estado actual. */
function restore(fileOrName) {
  const file = path.isAbsolute(fileOrName) ? fileOrName : path.join(dir, path.basename(fileOrName));
  const obj = load(file);
  create('antes-de-restaurar');
  store.replaceAll(obj);
  return summary(obj);
}

/** Si los datos estaban dañados al arrancar, recupera la copia válida más reciente. */
function recoverLatest() {
  for (const b of listIn(dir)) {
    try {
      const obj = load(path.join(dir, b.name));
      store.replaceAll(obj);
      return { ...b, ...summary(obj) };
    } catch { /* probar la siguiente */ }
  }
  return null;
}

/** Guarda una copia completa donde elijas (para llevártela o guardarla en la nube). */
function exportTo(dest) {
  store.flush();
  fs.copyFileSync(store.file(), dest);
  return dest;
}

module.exports = { init, list, create, daily, restore, recoverLatest, exportTo, load, summary, dir: () => dir, extraDir };
