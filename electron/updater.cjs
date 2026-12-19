// Actualizaciones automáticas con electron-updater desde GitHub Releases (gratis; el instalador NSIS admite descargas parciales).
// Al abrir la app busca una versión nueva y la descarga en segundo plano. Cuando está lista avisa para reiniciar.
// Si no reinicias, se instala sola al cerrar la app, así que la próxima vez se abre ya actualizada.
// Antes de instalar se hace una copia de seguridad de tus datos (los datos están en %APPDATA% y la actualización no los toca).
// Pruebas sin GitHub: MSU_UPDATE_URL=<carpeta web con latest.yml> usa ese servidor en lugar de GitHub.
const { app } = require('electron');

let updater = null;
let send = () => {};
let beforeInstall = () => {};
let state = { state: 'idle' };
let timer = null;
let enabled = true;
const SIX_HOURS = 6 * 3600 * 1000;

function set(next) {
  state = { ...next, current: app.getVersion(), at: Date.now() };
  send(state);
}

function notesText(n) {
  if (!n) return '';
  const raw = Array.isArray(n) ? n.map((x) => x.note).join('\n') : String(n);
  // GitHub manda las notas en HTML: se dejan en texto.
  return raw.replace(/<\/(p|li|h\d)>/g, '\n').replace(/<li>/g, '• ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();
}

/** Prepara el actualizador. `opts.send` recibe cada cambio de estado; `opts.beforeInstall` se llama antes de instalar. */
function init(opts = {}) {
  send = opts.send || send;
  beforeInstall = opts.beforeInstall || beforeInstall;
  enabled = opts.enabled !== false;
  const feed = process.env.MSU_UPDATE_URL;
  if (!app.isPackaged && !feed) { set({ state: 'dev' }); return; }
  if (process.env.MSU_SELFTEST && !feed) { set({ state: 'dev' }); return; }
  try {
    ({ autoUpdater: updater } = require('electron-updater'));
  } catch (e) {
    set({ state: 'error', error: 'No se pudo cargar el actualizador: ' + e.message });
    return;
  }
  if (feed) updater.setFeedURL({ provider: 'generic', url: feed });
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.allowPrerelease = /-/.test(app.getVersion()); // en beta también recibe las betas siguientes
  updater.logger = null;
  updater.on('checking-for-update', () => set({ state: 'checking' }));
  updater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0, notes: notesText(i.releaseNotes) }));
  updater.on('update-not-available', () => set({ state: 'latest' }));
  updater.on('download-progress', (p) => set({ ...state, state: 'downloading', percent: Math.round(p.percent || 0), bytesPerSecond: p.bytesPerSecond }));
  updater.on('update-downloaded', (i) => set({ state: 'ready', version: i.version, notes: notesText(i.releaseNotes) || state.notes }));
  updater.on('error', (e) => set({ state: 'error', error: friendly(e) }));
  if (enabled) {
    setTimeout(check, 4000); // al abrir, sin retrasar el arranque
    timer = setInterval(check, SIX_HOURS); // y cada 6 h si la app se queda en la bandeja
  } else set({ state: 'off' });
}

function friendly(e) {
  const m = String(e?.message || e);
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|net::ERR|EAI_AGAIN/i.test(m)) return 'Sin conexión: se volverá a intentar más tarde.';
  if (/404|Cannot find latest|No published versions/i.test(m)) return 'Aún no hay versiones publicadas.';
  return m.split('\n')[0].slice(0, 200);
}

async function check() {
  if (!updater) return state;
  if (state.state === 'downloading' || state.state === 'ready') return state;
  try { await updater.checkForUpdates(); } catch (e) { set({ state: 'error', error: friendly(e) }); }
  return state;
}

function setEnabled(on) {
  enabled = !!on;
  clearInterval(timer);
  if (!updater) return state;
  if (enabled) { timer = setInterval(check, SIX_HOURS); check(); } else if (state.state !== 'ready') set({ state: 'off' });
  return state;
}

let installing = false;
/** Copia de seguridad y reinicio con la versión nueva (instalación silenciosa). */
function install() {
  if (!updater || state.state !== 'ready' || installing) return false;
  installing = true;
  try { beforeInstall(state.version); } catch { /* la copia no debe impedir actualizar */ }
  setImmediate(() => updater.quitAndInstall(true, true));
  return true;
}

/** Al cerrar con una actualización descargada: copia antes de que el instalador la aplique. */
function onQuit() {
  if (updater && state.state === 'ready' && !installing) {
    installing = true;
    try { beforeInstall(state.version); } catch { /* sigue */ }
  }
}

module.exports = { init, check, install, setEnabled, onQuit, status: () => state };
