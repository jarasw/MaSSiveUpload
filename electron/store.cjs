// Almacenamiento local en JSON (sin bases de datos externas ni servicios de pago).
// Escritura atómica (archivo temporal + rename) para no corromper datos.
// Si el archivo está dañado no se sobrescribe: se aparta y se avisa para recuperar una copia.
const fs = require('node:fs');
const path = require('node:path');

let file = null;
let data = {};
let saveTimer = null;
/** Mientras se restaura una copia no se aceptan escrituras de la interfaz (podrían ser datos viejos). */
let locked = false;
let loadState = { status: 'ok', damagedFile: null };

function readJson(p) {
  const obj = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Formato no válido');
  return obj;
}

function init(userDataDir) {
  fs.mkdirSync(userDataDir, { recursive: true });
  file = path.join(userDataDir, 'massive-upload-data.json');
  const tmp = file + '.tmp';
  if (!fs.existsSync(file)) {
    // Un cierre a mitad de guardado puede dejar solo el temporal: se recupera.
    if (fs.existsSync(tmp)) {
      try { data = readJson(tmp); fs.renameSync(tmp, file); loadState = { status: 'ok', damagedFile: null }; return loadState; } catch { /* temporal inservible */ }
    }
    data = {};
    loadState = { status: 'empty', damagedFile: null };
    return loadState;
  }
  try {
    data = readJson(file);
    loadState = { status: 'ok', damagedFile: null };
  } catch {
    // Se aparta el archivo dañado (nunca se borra) y se arranca vacío hasta recuperar una copia.
    const damaged = file.replace(/\.json$/, `.danado-${Date.now()}.json`);
    try { fs.renameSync(file, damaged); } catch { /* sin permisos: se deja donde está */ }
    data = {};
    loadState = { status: 'damaged', damagedFile: damaged };
  }
  return loadState;
}

function get(key) {
  return data[key] ?? null;
}

function set(key, value) {
  if (locked) return false;
  data[key] = value;
  scheduleSave();
  return true;
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}

function flush() {
  if (!file) return;
  clearTimeout(saveTimer);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
  fs.renameSync(tmp, file);
}

/** Sustituye todos los datos (restaurar una copia) y los guarda ya. */
function replaceAll(obj) {
  data = obj;
  flush();
}

process.on('exit', () => {
  try { flush(); } catch { /* nada */ }
});

module.exports = {
  init, get, set, flush, replaceAll, readJson,
  file: () => file,
  loadState: () => loadState,
  lock: (on) => { locked = !!on; },
};
