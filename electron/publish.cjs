// Registro de cuentas conectadas y ejecución de publicaciones.
const { ipcMain } = require('electron');
const youtube = require('./publishers/youtube.cjs');
const linkedin = require('./publishers/linkedin.cjs');
const scope = require('./scope.cjs');

const PUBLISHERS = { youtube, linkedin };
const running = new Set();

// Cada proyecto tiene sus propias cuentas conectadas: todo se ejecuta "dentro" de su proyecto.
const inProject = (projectId, fn) => scope.current.run(scope.clean(projectId), fn);

function list() {
  return Object.values(PUBLISHERS).map((p) => p.status());
}

function get(id) {
  const p = PUBLISHERS[id];
  if (!p) throw new Error(`La publicación automática en ${id} aún no está disponible.`);
  return p;
}

// Los errores se devuelven como valor para que lleguen legibles a la interfaz.
const wrap = (fn) => async (...args) => {
  try {
    return { ok: true, value: await fn(...args) };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
};

function register() {
  ipcMain.handle('accounts:list', wrap((_e, projectId) => inProject(projectId, () => list())));
  ipcMain.handle('accounts:setCredentials', wrap((_e, projectId, id, creds) => inProject(projectId, () => get(id).setCredentials(creds))));
  ipcMain.handle('accounts:connect', wrap((_e, projectId, id) => inProject(projectId, () => get(id).connect())));
  ipcMain.handle('accounts:disconnect', wrap((_e, projectId, id) => inProject(projectId, () => get(id).disconnect())));
  ipcMain.handle('publish:run', wrap((e, req) => inProject(req.projectId, () => run(e, req))));
}

async function run(e, { jobId, platform, job }) {
  const key = `${jobId}:${platform}`;
  if (running.has(key)) throw new Error('Ya se está publicando.');
  running.add(key);
  try {
    return await get(platform).publish(job, (p) => {
      if (!e.sender.isDestroyed()) e.sender.send('publish:progress', { jobId, platform, ...p });
    });
  } finally {
    running.delete(key);
  }
}

module.exports = { register, isBusy: () => running.size > 0 };
