// Guarda credenciales (client id/secret, tokens) cifradas con DPAPI de Windows
// mediante safeStorage de Electron. Nunca salen de este equipo.
const fs = require('node:fs');
const path = require('node:path');
const { safeStorage } = require('electron');

let file = null;
let cache = {};

function init(userDataDir) {
  file = path.join(userDataDir, 'secrets.bin');
  try {
    const raw = fs.readFileSync(file);
    const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    cache = JSON.parse(json);
  } catch {
    cache = {};
  }
}

function save() {
  const json = JSON.stringify(cache);
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(json) : Buffer.from(json, 'utf8');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function get(ns) {
  return cache[ns] ? { ...cache[ns] } : {};
}

function set(ns, patch) {
  cache[ns] = { ...(cache[ns] || {}), ...patch };
  for (const k of Object.keys(cache[ns])) if (cache[ns][k] == null) delete cache[ns][k];
  save();
  return get(ns);
}

function clear(ns, keys) {
  if (!cache[ns]) return;
  if (keys) for (const k of keys) delete cache[ns][k];
  else delete cache[ns];
  save();
}

// Por proyecto: la app de desarrollador (clientId/clientSecret) es común a todos los proyectos,
// pero la cuenta conectada y sus tokens son de cada proyecto (según scope.current).
const SHARED = ['clientId', 'clientSecret'];

function scoped(ns) {
  const { secretsNs } = require('./scope.cjs');
  return secretsNs(ns);
}

function getScoped(ns) {
  const shared = Object.fromEntries(SHARED.filter((k) => cache[ns]?.[k] != null).map((k) => [k, cache[ns][k]]));
  const own = Object.fromEntries(Object.entries(get(scoped(ns))).filter(([k]) => !SHARED.includes(k)));
  return { ...own, ...shared };
}

function setScoped(ns, patch) {
  const shared = Object.fromEntries(Object.entries(patch).filter(([k]) => SHARED.includes(k)));
  const own = Object.fromEntries(Object.entries(patch).filter(([k]) => !SHARED.includes(k)));
  if (Object.keys(shared).length) set(ns, shared);
  if (Object.keys(own).length) set(scoped(ns), own);
  return getScoped(ns);
}

function clearScoped(ns, keys) {
  clear(scoped(ns), keys);
}

/** Olvida todas las conexiones de un proyecto (al borrarlo). */
function clearProject(projectId) {
  const suffix = '@' + projectId;
  let changed = false;
  for (const k of Object.keys(cache)) if (k.endsWith(suffix)) { delete cache[k]; changed = true; }
  if (changed) save();
}

module.exports = { init, get, set, clear, getScoped, setScoped, clearScoped, clearProject };
