// Separación por proyecto: cada proyecto tiene sus propias sesiones de redes y sus propias conexiones.
// Así, entrar en Instagram con la cuenta de un proyecto no afecta a los demás.
//
// Las sesiones creadas antes de separarlas (persist:msu-<red>) pertenecen a un único proyecto,
// el "dueño heredado", para no tener que volver a iniciar sesión en él.
const { AsyncLocalStorage } = require('node:async_hooks');
const store = require('./store.cjs');

/** Proyecto en curso durante una publicación por API (para leer sus credenciales). */
const current = new AsyncLocalStorage();

const clean = (id) => String(id || 'default').replace(/[^\w-]/g, '').slice(0, 40) || 'default';

/** Proyecto al que pertenecen las sesiones antiguas. Se decide una vez y se guarda. */
function legacyOwner() {
  let owner = store.get('sessionOwner');
  if (owner) return owner;
  const projects = store.get('projects') || [];
  // El proyecto con más cuentas leídas es el que ya usaba esas sesiones; si no, el activo.
  const count = (p) => Object.keys(p.accounts || {}).length + (p.competitors || []).length;
  const best = projects.slice().sort((a, b) => count(b) - count(a))[0];
  owner = (best && count(best) > 0 ? best.id : store.get('activeProject')) || projects[0]?.id || 'default';
  store.set('sessionOwner', owner);
  return owner;
}

function setLegacyOwner(projectId) {
  store.set('sessionOwner', clean(projectId));
  return clean(projectId);
}

/** Partición de Chromium (cookies y almacenamiento) de una red dentro de un proyecto. */
function partition(projectId, platform) {
  const p = clean(projectId);
  return p === legacyOwner() ? `persist:msu-${platform}` : `persist:msu-p-${p}-${platform}`;
}

/** Espacio de nombres de los secretos (tokens) de una red dentro de un proyecto. */
function secretsNs(ns, projectId = current.getStore()) {
  const p = clean(projectId);
  return p === legacyOwner() ? ns : `${ns}@${p}`;
}

module.exports = { current, clean, legacyOwner, setLegacyOwner, partition, secretsNs };
